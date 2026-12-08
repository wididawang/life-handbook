package com.wididawang.lifehandbook;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // 必须在 super.onCreate 之前注册，BridgeActivity 初始化时才认得到这个插件。
        registerPlugin(ApkInstallerPlugin.class);
        registerPlugin(FastDownloadPlugin.class);
        registerPlugin(ReminderPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
