package com.wididawang.lifehandbook;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.util.Log;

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

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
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
    static final String KEY_REQUEST_CODE_MIGRATED = "request_code_fnv_migrated";
    static final String CHANNEL_ID = "lh-remind";
    /** 和 JS 侧 MAX_REMINDERS 保持一致。 */
    static final int MAX_ITEMS = 120;
    private static final String TAG = "LifeHandbookReminder";

    /**
     * 闹钟类通道：重要性拉到 HIGH，声音用系统闹钟铃声、走闹钟音轨。
     * 用 DEFAULT 的话，免打扰一开就静音，用户以为「开了却没响」。
     */
    static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID, "到点提醒", NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("时间块开始时提醒；免打扰下也能响");
        channel.enableVibration(true);
        channel.setVibrationPattern(new long[]{0, 800, 400, 800});
        try {
            channel.setBypassDnd(true);
        } catch (Exception ignored) {
            // 没拿到免打扰访问权限时忽略；通道本身仍是 HIGH，前台照样弹
        }
        AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
        Uri sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        if (sound == null) sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        try {
            channel.setSound(sound, attrs);
        } catch (Exception ignored) {
            // 取不到铃声就留给系统默认
        }
        manager.createNotificationChannel(channel);
    }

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
     * 把未来的提醒对齐成新的清单。
     *
     * 只取消真正被删掉的那几条：以前每次全量 cancelAll 再重排，
     * 赶上正好要到点的闹钟，会把它撤掉重设，那一响就丢了。
     */
    @PluginMethod
    public void sync(PluginCall call) {
        JSArray items = call.getArray("items");
        if (items == null) {
            call.reject("缺少提醒列表");
            return;
        }

        Context context = getContext();
        ensureChannel(context);
        AlarmManager manager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);

        // 新清单里的 id
        Set<String> keep = new HashSet<>();
        JSONArray saved = new JSONArray();
        List<JSONObject> incoming = new ArrayList<>();
        if (items.length() > MAX_ITEMS) {
            Log.w(TAG, "提醒超过上限，已截断：" + items.length() + " -> " + MAX_ITEMS);
        }
        for (int i = 0; i < items.length() && saved.length() < MAX_ITEMS; i += 1) {
            try {
                JSONObject item = items.getJSONObject(i);
                String id = item.optString("id", "");
                if (id.isEmpty()) continue;
                keep.add(id);
                incoming.add(item);
            } catch (Exception ignored) {
                // 坏一条不影响其余
            }
        }

        JSONArray old = readItems(context);
        // 旧版用 String.hashCode() 当 requestCode，升级后先一次性取消旧闹钟，
        // 再按新算法重排，避免同一条提醒新旧两个闹钟各响一次。
        migrateLegacyAlarmsOnce(context, manager);
        for (int i = 0; i < old.length(); i += 1) {
            JSONObject item = old.optJSONObject(i);
            if (item == null) continue;
            String id = item.optString("id", "");
            if (id.isEmpty() || keep.contains(id)) continue;
            cancelOne(context, manager, id);
        }

        boolean exact = true;
        for (JSONObject item : incoming) {
            try {
                long at = item.optLong("at", 0);
                if (at <= System.currentTimeMillis() + 30_000) continue;
                saved.put(item);
                exact = scheduleOne(context, manager, item) && exact;
            } catch (Exception ignored) {
                // 一条排不进去不影响其余的
            }
        }

        writeItems(context, saved);
        JSObject ret = new JSObject();
        ret.put("count", saved.length());
        ret.put("exact", exact);
        call.resolve(ret);
    }

    /** 当前的真实状态，给界面上「能不能真响」那几行用。 */
    @PluginMethod
    public void status(PluginCall call) {
        Context context = getContext();
        AlarmManager manager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        NotificationManager notifier =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);

        JSObject ret = new JSObject();
        ret.put("granted", getPermissionState("notifications") == PermissionState.GRANTED);
        ret.put("exact", canExact(manager));
        JSONArray saved = readItems(context);
        ret.put("count", saved.length());

        int importance = 0;
        boolean sound = false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && notifier != null) {
            NotificationChannel channel = notifier.getNotificationChannel(CHANNEL_ID);
            if (channel != null) {
                importance = channel.getImportance();
                sound = channel.getSound() != null;
            }
        }
        ret.put("channel", importance);
        ret.put("sound", sound);

        long next = 0;
        for (int i = 0; i < saved.length(); i += 1) {
            JSONObject item = saved.optJSONObject(i);
            if (item == null) continue;
            long at = item.optLong("at", 0);
            if (next == 0 || (at > 0 && at < next)) next = at;
        }
        ret.put("nextAt", next);
        call.resolve(ret);
    }

    /** 去系统设置：通知开关 / 精确闹钟。 */
    @PluginMethod
    public void openSettings(PluginCall call) {
        String target = call.getString("target", "notifications");
        Context context = getContext();
        try {
            Intent open = new Intent();
            if ("exact".equals(target) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                open.setAction(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
                open.setData(Uri.parse("package:" + context.getPackageName()));
            } else {
                open.setAction("android.settings.APP_NOTIFICATION_SETTINGS");
                open.putExtra("android.provider.extra.APP_PACKAGE", context.getPackageName());
            }
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(open);
        } catch (Exception error) {
            call.reject("打不开设置页", error);
            return;
        }
        call.resolve();
    }

    @PluginMethod
    public void clear(PluginCall call) {
        cancelAll(getContext());
        writeItems(getContext(), new JSONArray());
        call.resolve();
    }

    /** 自测：多少秒之后响一声，用来确认权限、通道、音量这一路是不是真的通。 */
    @PluginMethod
    public void test(PluginCall call) {
        Integer given = call.getInt("seconds", 10);
        int seconds = given == null ? 10 : given;
        int delay = Math.max(3, Math.min(600, seconds));
        JSObject ret = new JSObject();
        ret.put("at", scheduleTest(getContext(), delay));
        call.resolve(ret);
    }

    static long scheduleTest(Context context, int seconds) {
        ensureChannel(context);
        AlarmManager manager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        long at = System.currentTimeMillis() + seconds * 1000L;
        try {
            JSONObject item = new JSONObject();
            item.put("id", "test-" + at);
            item.put("at", at);
            item.put("title", "测试提醒 · 生活手帐");
            item.put("body", "看到这条就说明到点提醒真的能响");
            scheduleOne(context, manager, item);
        } catch (Exception ignored) {
            // JSON 拼不出来不该发生，兜住不影响调用方
        }
        return at;
    }

    static boolean canExact(AlarmManager manager) {
        if (manager == null) return false;
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true;
        try {
            return manager.canScheduleExactAlarms();
        } catch (Exception ignored) {
            return false;
        }
    }

    /** 旧版 requestCode：String.hashCode()，相邻日期的 id 容易撞号。仅用于取消旧闹钟。 */
    static int legacyRequestCode(String id) {
        return id.hashCode();
    }

    /** 新版 requestCode：FNV-1a 32 位散列，取正数，id 分布更均匀。 */
    static int requestCode(String id) {
        int hash = 0x811c9dc5;
        for (int i = 0; i < id.length(); i += 1) {
            hash ^= id.charAt(i);
            hash *= 0x01000193;
        }
        return hash & 0x7fffffff;
    }

    /**
     * 升级迁移：把 SharedPreferences 里旧版排过的闹钟按旧 requestCode 全部取消一次，
     * 之后由 sync / BootReceiver 用新的 requestCode 重排。只做一次。
     */
    static void migrateLegacyAlarmsOnce(Context context, AlarmManager manager) {
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            if (prefs.getBoolean(KEY_REQUEST_CODE_MIGRATED, false)) return;
            JSONArray old = readItems(context);
            for (int i = 0; i < old.length(); i += 1) {
                JSONObject item = old.optJSONObject(i);
                if (item == null) continue;
                String id = item.optString("id", "");
                if (id.isEmpty()) continue;
                cancelWithCode(context, manager, legacyRequestCode(id));
            }
            prefs.edit().putBoolean(KEY_REQUEST_CODE_MIGRATED, true).apply();
        } catch (Exception ignored) {
            // 迁移失败下次 sync / 开机再试
        }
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
                requestCode(id),
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        // Android 12 起「精确闹钟」是单独一个开关，没开就只能排个大概时间。
        // 差几分钟也比不响强，所以这里降级而不是直接放弃。
        if (!canExact(manager)) {
            manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending);
            return false;
        }
        manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending);
        return true;
    }

    private static void cancelWithCode(Context context, AlarmManager manager, int code) {
        try {
            Intent intent = new Intent(context, ReminderReceiver.class);
            PendingIntent pending = PendingIntent.getBroadcast(
                    context,
                    code,
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            if (manager != null) manager.cancel(pending);
            pending.cancel();
        } catch (Exception ignored) {
            // 这一条取消失败就算了
        }
    }

    static void cancelOne(Context context, AlarmManager manager, String id) {
        cancelWithCode(context, manager, requestCode(id));
        // 迁移前留下的旧闹钟也顺手取消，避免 clear 之后还响。
        cancelWithCode(context, manager, legacyRequestCode(id));
    }

    static void cancelAll(Context context) {
        AlarmManager manager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        JSONArray items = readItems(context);
        for (int i = 0; i < items.length(); i += 1) {
            JSONObject item = items.optJSONObject(i);
            if (item == null) continue;
            String id = item.optString("id", "");
            if (id.isEmpty()) continue;
            cancelOne(context, manager, id);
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
