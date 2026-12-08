package com.wididawang.lifehandbook;

import android.Manifest;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * 到点提醒的原生一半。
 *
 * 网页版只能在应用开着的时候用页面里的定时器弹通知；装成 App 之后可以交给系统的闹钟：
 * 时间一到，即使应用没开、屏幕黑着，系统也会把广播发过来，再由 ReminderReceiver 发通知。
 *
 * 排进去的清单同时也存一份在 SharedPreferences 里，手机重启后由 BootReceiver 重新排，
 * 不然重启一次所有提醒就静默消失了。
 */
@CapacitorPlugin(
        name = "Reminder",
        permissions = {
                @Permission(alias = "notifications", strings = {Manifest.permission.POST_NOTIFICATIONS})
        }
)
public class ReminderPlugin extends Plugin {

    static final String PREFS = "lh_reminder";
    static final String KEY_ITEMS = "items";
    static final String CHANNEL_ID = "lh-remind";
    private static final int MAX_ITEMS = 60;

    /** 请求通知权限：Android 13 起不主动要就是静默丢弃。 */
    @PluginMethod
    public void ensurePermission(PluginCall call) {
        JSObject ret = new JSObject();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        if (getPermissionState("notifications") == PermissionState.GRANTED) {
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        requestPermissionForAlias("notifications", call, "afterPermission");
    }

    @PermissionCallback
    private void afterPermission(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", getPermissionState("notifications") == PermissionState.GRANTED);
        call.resolve(ret);
    }

    /**
     * 把未来的提醒整批换成新的。
     *
     * 每次都全量替换而不是增量：计划一改，旧的那些时间点就都不作数了，
     * 留着反而会在错的时间响。
     */
    @PluginMethod
    public void sync(PluginCall call) {
        JSArray items = call.getArray("items");
        if (items == null) {
            call.reject("缺少提醒列表");
            return;
        }

        cancelAll(getContext());
        JSONArray saved = new JSONArray();
        AlarmManager manager = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
        boolean exact = true;
        long now = System.currentTimeMillis();

        for (int i = 0; i < items.length() && saved.length() < MAX_ITEMS; i += 1) {
            try {
                JSONObject item = items.getJSONObject(i);
                String id = item.optString("id", "");
                long at = item.optLong("at", 0);
                if (id.isEmpty() || at <= now + 30_000) continue;
                saved.put(item);
                exact = scheduleOne(getContext(), manager, item) && exact;
            } catch (Exception ignored) {
                // 一条排不进去不影响其余的
            }
        }

        writeItems(getContext(), saved);
        JSObject ret = new JSObject();
        ret.put("count", saved.length());
        ret.put("exact", exact);
        call.resolve(ret);
    }

    @PluginMethod
    public void clear(PluginCall call) {
        cancelAll(getContext());
        writeItems(getContext(), new JSONArray());
        call.resolve();
    }

    static boolean scheduleOne(Context context, AlarmManager manager, JSONObject item) {
        if (manager == null) return false;
        String id = item.optString("id", "");
        long at = item.optLong("at", 0);
        if (id.isEmpty() || at <= System.currentTimeMillis()) return false;

        Intent intent = new Intent(context, ReminderReceiver.class);
        intent.putExtra("id", id);
        intent.putExtra("title", item.optString("title", "该做点什么"));
        intent.putExtra("body", item.optString("body", ""));
        PendingIntent pending = PendingIntent.getBroadcast(
                context,
                id.hashCode(),
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        // Android 12 起「精确闹钟」是单独一个开关，没开就只能排个大概时间。
        // 差几分钟也比不响强，所以这里降级而不是直接放弃。
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !manager.canScheduleExactAlarms()) {
            manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending);
            return false;
        }
        manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending);
        return true;
    }

    static void cancelAll(Context context) {
        JSONArray items = readItems(context);
        AlarmManager manager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        for (int i = 0; i < items.length(); i += 1) {
            try {
                JSONObject item = items.getJSONObject(i);
                String id = item.optString("id", "");
                if (id.isEmpty()) continue;
                Intent intent = new Intent(context, ReminderReceiver.class);
                PendingIntent pending = PendingIntent.getBroadcast(
                        context,
                        id.hashCode(),
                        intent,
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );
                if (manager != null) manager.cancel(pending);
                pending.cancel();
            } catch (Exception ignored) {
                // 这一条取消失败就算了
            }
        }
    }

    static JSONArray readItems(Context context) {
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            String raw = prefs.getString(KEY_ITEMS, "[]");
            return new JSONArray(raw == null ? "[]" : raw);
        } catch (Exception error) {
            return new JSONArray();
        }
    }

    static void writeItems(Context context, JSONArray items) {
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            prefs.edit().putString(KEY_ITEMS, items.toString()).apply();
        } catch (Exception ignored) {
            // 存不下只影响重启后补排，界面照常
        }
    }
}
