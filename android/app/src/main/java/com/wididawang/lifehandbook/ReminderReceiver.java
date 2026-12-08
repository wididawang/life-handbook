package com.wididawang.lifehandbook;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import androidx.core.app.NotificationCompat;

/**
 * 闹钟到点：发一条通知，点一下回到 App。
 *
 * 这条广播是系统的，App 没在前台也能收到，所以「关掉应用就不再提醒」的老毛病到这里才算解决。
 */
public class ReminderReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        String title = intent.getStringExtra("title");
        String body = intent.getStringExtra("body");
        String id = intent.getStringExtra("id");
        if (title == null || title.isEmpty()) title = "该做点什么";

        NotificationManager manager =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        ensureChannel(context, manager);

        Intent open = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (open != null) open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent tap = open == null ? null : PendingIntent.getActivity(
                context,
                id == null ? 0 : id.hashCode(),
                open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, ReminderPlugin.CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_popup_reminder)
                .setContentTitle(title)
                .setContentText(body == null ? "" : body)
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC);
        if (tap != null) builder.setContentIntent(tap);

        Notification notice = builder.build();
        try {
            manager.notify(id == null ? 3001 : 3001 + Math.abs(id.hashCode() % 1000), notice);
        } catch (Exception ignored) {
            // 没给通知权限就什么都不显示，闹钟本身不算失败
        }
    }

    private void ensureChannel(Context context, NotificationManager manager) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationChannel channel = new NotificationChannel(
                ReminderPlugin.CHANNEL_ID, "到点提醒", NotificationManager.IMPORTANCE_DEFAULT);
        channel.setDescription("时间块开始时提醒");
        manager.createNotificationChannel(channel);
    }
}
