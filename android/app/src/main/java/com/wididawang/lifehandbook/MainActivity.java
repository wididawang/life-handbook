package com.wididawang.lifehandbook;

import android.content.Intent;
import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // 必须在 super.onCreate 之前注册，BridgeActivity 初始化时才认得到这个插件。
        registerPlugin(ApkInstallerPlugin.class);
        registerPlugin(FastDownloadPlugin.class);
        registerPlugin(ReminderPlugin.class);
        registerPlugin(ChromePlugin.class);
        registerPlugin(FileExportPlugin.class);
        super.onCreate(savedInstanceState);
        handleProbe(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handleProbe(intent);
    }

    /**
     * 带 lh_test=remind 启动时，10 秒后排一条测试提醒。
     * 给「装完自己验一遍到底响不响」用，也方便从命令行验证；平时不会被触发。
     */
    private void handleProbe(Intent intent) {
        if (intent == null) return;
        String tag = intent.getStringExtra("lh_test");
        if (!"remind".equals(tag)) return;
        ReminderPlugin.scheduleTest(this, 10);
    }
}
