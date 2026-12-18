package com.wididawang.lifehandbook;

import android.content.ContentValues;
import android.content.Context;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * 网页里用 <a download> 存文字文件，套进 WebView 以后点了没反应。
 * 这里改成真的写到系统「下载」目录：Android 10 以上走 MediaStore，老系统放应用自己的下载目录。
 */
@CapacitorPlugin(name = "FileExport")
public class FileExportPlugin extends Plugin {
    @PluginMethod
    public void saveText(PluginCall call) {
        String name = call.getString("fileName");
        String text = call.getString("text");
        String mime = call.getString("mime", "text/plain");
        if (name == null || text == null) {
            call.reject("缺少文件名或内容");
            return;
        }
        Context ctx = getContext();
        try {
            byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
            JSObject ret = new JSObject();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, name);
                values.put(MediaStore.Downloads.MIME_TYPE, mime);
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                values.put(MediaStore.Downloads.IS_PENDING, 1);
                Uri uri = ctx.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri == null) throw new IOException("无法创建下载文件");
                try (OutputStream out = ctx.getContentResolver().openOutputStream(uri)) {
                    if (out == null) throw new IOException("无法写入下载文件");
                    out.write(bytes);
                }
                values.clear();
                values.put(MediaStore.Downloads.IS_PENDING, 0);
                ctx.getContentResolver().update(uri, values, null, null);
                ret.put("name", name);
                ret.put("path", Environment.DIRECTORY_DOWNLOADS + "/" + name);
            } else {
                File dir = ctx.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                if (dir == null) dir = new File(ctx.getFilesDir(), "downloads");
                if (!dir.exists() && !dir.mkdirs()) throw new IOException("无法创建下载目录");
                File outFile = new File(dir, name);
                try (FileOutputStream out = new FileOutputStream(outFile)) {
                    out.write(bytes);
                }
                ret.put("name", name);
                ret.put("path", outFile.getAbsolutePath());
            }
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("保存失败", e);
        }
    }
}