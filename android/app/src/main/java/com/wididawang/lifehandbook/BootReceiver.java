package com.wididawang.lifehandbook;

import android.app.AlarmManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * 开完机把提醒重新排一遍。
 *
 * AlarmManager 里排的闹钟在重启后会全部清空，不补这一步，用户会觉得
 * 「重启一次之后再也提醒不响了」，而且完全没有提示。
 */
public class BootReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (action == null) return;
        if (!Intent.ACTION_BOOT_COMPLETED.equals(action)
                && !Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
                && !"android.intent.action.QUICKBOOT_POWERON".equals(action)) {
            return;
        }

        AlarmManager manager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (manager == null) return;

        // 覆盖安装新版后，先把旧 requestCode 排的闹钟取消一次，再按新算法重排。
        ReminderPlugin.migrateLegacyAlarmsOnce(context, manager);

        JSONArray items = ReminderPlugin.readItems(context);
        JSONArray keep = new JSONArray();
        long now = System.currentTimeMillis();
        for (int i = 0; i < items.length(); i += 1) {
            try {
                JSONObject item = items.getJSONObject(i);
                long at = item.optLong("at", 0);
                // 重启前已经过点的提醒不用再排，排了会立刻响一串
                if (at <= now) continue;
                keep.put(item);
                ReminderPlugin.scheduleOne(context, manager, item);
            } catch (Exception ignored) {
                // 一条坏了不影响其余的
            }
        }
        ReminderPlugin.writeItems(context, keep);
    }
}
