package com.wididawang.lifehandbook;

import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Android 16 强制沉浸，状态栏那条底色由窗口背景决定，StatusBar.setBackgroundColor 已经改不动；
 * 这里只改窗口背景色，让顶上的状态栏跟主题是一个颜色。
 */
@CapacitorPlugin(name = "Chrome")
public class ChromePlugin extends Plugin {
    @PluginMethod
    public void setBackground(PluginCall call) {
        String color = call.getString("color");
        if (color == null) {
            call.resolve();
            return;
        }
        try {
            int parsed = Color.parseColor(color);
            getActivity().runOnUiThread(() -> getActivity().getWindow().getDecorView().setBackground(new ColorDrawable(parsed)));
        } catch (IllegalArgumentException ignored) {
            // 颜色写错就不改，保持原样。
        }
        call.resolve();
    }
}