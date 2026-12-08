package com.wididawang.lifehandbook;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

import androidx.core.app.NotificationCompat;

/**
 * 下载期间的前台服务：自己不下东西，只把进程优先级顶到 FOREGROUND_SERVICE。
 *
 * 普通线程在系统内存吃紧时会被连同进程一起回收，更新下到一半就断；
 * 挂上前台服务之后，用户切到别的应用、息屏都不会被顺手清掉。
 * 进度通知由 FastDownloadPlugin 用同一个 id 更新，这里只负责「先站住」。
 */
public class DownloadService extends Service {

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        ensureChannel();
        Notification notice = new NotificationCompat.Builder(this, FastDownloadPlugin.CHANNEL_ID)
                .setSmallIcon(android.R.drawable.stat_sys_download)
                .setContentTitle("生活手帐 正在更新")
                .setContentText("正在下载新版本…")
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .build();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                    FastDownloadPlugin.NOTICE_ID,
                    notice,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
            );
        } else {
            startForeground(FastDownloadPlugin.NOTICE_ID, notice);
        }
        return START_NOT_STICKY;
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (manager == null) return;
        NotificationChannel channel = new NotificationChannel(
                FastDownloadPlugin.CHANNEL_ID, "应用更新", NotificationManager.IMPORTANCE_LOW);
        channel.setDescription("下载新版本安装包");
        manager.createNotificationChannel(channel);
    }
}
