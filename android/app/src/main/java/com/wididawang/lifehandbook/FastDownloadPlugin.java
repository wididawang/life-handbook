package com.wididawang.lifehandbook;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.os.Build;

import androidx.core.app.NotificationCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;

import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.ResponseBody;

/**
 * 多线程下载安装包。
 *
 * 两个问题一起解决：
 * 1. 慢——单连接在国内链路上只有几十 KB/s，拆成 4 段并发能快上几倍；
 * 2. 退到后台被掐——下载跑在原生线程池里，不依赖 WebView，App 切走照样下，
 *    通知栏一直显示百分比，下完把路径交回 JS 去拉起系统安装器。
 */
@CapacitorPlugin(name = "FastDownload")
public class FastDownloadPlugin extends Plugin {

    private static final String CHANNEL_ID = "lh-update";
    private static final int NOTICE_ID = 2001;
    /** 文件够大才值得拆分，太小反而多几次握手。 */
    private static final long SPLIT_MIN = 1_000_000L;

    private final OkHttpClient client = new OkHttpClient.Builder()
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(30, TimeUnit.SECONDS)
            .retryOnConnectionFailure(true)
            .build();

    private final AtomicReference<File> pending = new AtomicReference<>();

    @Override
    public void load() {
        ensureChannel();
    }

    /** 上一次下完还没装的包：App 在后台下完、回前台时靠这个接上。 */
    @PluginMethod
    public void peek(PluginCall call) {
        File file = pending.get();
        JSObject ret = new JSObject();
        if (file != null && file.exists()) {
            ret.put("path", file.getAbsolutePath());
            ret.put("size", file.length());
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void consume(PluginCall call) {
        File file = pending.getAndSet(null);
        JSObject ret = new JSObject();
        if (file != null) ret.put("path", file.getAbsolutePath());
        call.resolve(ret);
    }

    @PluginMethod
    public void download(PluginCall call) {
        JSArray urls = call.getArray("urls");
        String fileName = call.getString("fileName");
        if (urls == null || urls.length() == 0 || fileName == null) {
            call.reject("缺少下载地址");
            return;
        }

        List<String> list = new ArrayList<>();
        for (int i = 0; i < urls.length(); i += 1) {
            try {
                String url = urls.getString(i);
                if (url != null && !url.isEmpty()) list.add(url);
            } catch (Exception ignored) {
                // 数组里有一条坏的，跳过就行
            }
        }

        // 线程里跑，别堵住 JS 桥
        new Thread(() -> run(list, fileName, call), "lh-download").start();
    }

    private void run(List<String> urls, String fileName, PluginCall call) {
        File out = new File(getContext().getCacheDir(), fileName);
        String lastError = null;

        for (String url : urls) {
            try {
                if (out.exists() && !out.delete()) {
                    // 删不掉就换个名字，免得写旧包
                    out = new File(getContext().getCacheDir(), System.currentTimeMillis() + "-" + fileName);
                }
                fetch(url, out, call);
                pending.set(out);
                notifyDone();

                JSObject ret = new JSObject();
                ret.put("path", out.getAbsolutePath());
                ret.put("size", out.length());
                call.resolve(ret);
                return;
            } catch (Exception error) {
                lastError = error.getMessage() == null ? error.toString() : error.getMessage();
                // 这个源不行，换下一个
            }
        }

        notifyFail(lastError);
        call.reject("下载失败：" + lastError);
    }

    private void fetch(String url, File out, PluginCall call) throws Exception {
        long total = probe(url);
        if (total <= 0) {
            stream(url, out, call, 0);
            return;
        }
        int parts = total >= SPLIT_MIN ? 4 : 1;
        if (parts == 1) {
            stream(url, out, call, total);
            return;
        }

        long chunk = total / parts;
        ExecutorService pool = Executors.newFixedThreadPool(parts);
        RandomAccessFile raf = new RandomAccessFile(out, "rw");
        raf.setLength(total);

        AtomicLong done = new AtomicLong(0);
        AtomicReference<Exception> failure = new AtomicReference<>();
        CountDownLatch latch = new CountDownLatch(parts);
        long started = System.currentTimeMillis();

        for (int i = 0; i < parts; i += 1) {
            long start = i * chunk;
            long end = i == parts - 1 ? total - 1 : (i + 1) * chunk - 1;
            pool.submit(() -> {
                try {
                    pull(url, raf, start, end, total, done, started, call);
                } catch (Exception error) {
                    failure.compareAndSet(null, error);
                } finally {
                    latch.countDown();
                }
            });
        }

        latch.await();
        pool.shutdown();
        raf.close();

        if (failure.get() != null) throw failure.get();
        if (out.length() != total) throw new IOException("包不完整：" + out.length() + "/" + total);
    }

    /** 单段：Range 请求写到文件指定偏移。 */
    private void pull(String url, RandomAccessFile raf, long start, long end, long total,
                      AtomicLong done, long started, PluginCall call) throws IOException {
        Request request = new Request.Builder()
                .url(url)
                .addHeader("Range", "bytes=" + start + "-" + end)
                .build();
        try (Response response = client.newCall(request).execute()) {
            if (response.code() != 206 && response.code() != 200) {
                throw new IOException("HTTP " + response.code());
            }
            ResponseBody body = response.body();
            if (body == null) throw new IOException("没有响应内容");
            InputStream in = body.byteStream();
            byte[] buffer = new byte[32 * 1024];
            long pos = start;
            int read;
            long lastPush = 0;
            while ((read = in.read(buffer)) > 0) {
                synchronized (raf) {
                    raf.seek(pos);
                    raf.write(buffer, 0, read);
                }
                pos += read;
                long got = done.addAndGet(read);
                // 每 400ms 推一次进度，免得把桥刷爆
                if (System.currentTimeMillis() - lastPush > 400 || got >= total) {
                    lastPush = System.currentTimeMillis();
                    push(call, got, total, started);
                }
            }
            body.close();
            if (pos < end + 1) throw new IOException("这一段没下全");
        }
    }

    /** 服务端不支持分块时的兜底：一条流顺序写。 */
    private void stream(String url, File out, PluginCall call, long total) throws IOException {
        Request request = new Request.Builder().url(url).build();
        try (Response response = client.newCall(request).execute()) {
            if (!response.isSuccessful()) throw new IOException("HTTP " + response.code());
            ResponseBody body = response.body();
            if (body == null) throw new IOException("没有响应内容");
            long length = total > 0 ? total : body.contentLength();
            try (RandomAccessFile raf = new RandomAccessFile(out, "rw")) {
                raf.setLength(0);
                InputStream in = body.byteStream();
                byte[] buffer = new byte[32 * 1024];
                long got = 0;
                long started = System.currentTimeMillis();
                int read;
                while ((read = in.read(buffer)) > 0) {
                    raf.write(buffer, 0, read);
                    got += read;
                    push(call, got, length, started);
                }
            }
            body.close();
        }
    }

    /** 用 Range 0-0 探一下总大小，顺便确认支不支持分块。 */
    private long probe(String url) {
        Request request = new Request.Builder()
                .url(url)
                .addHeader("Range", "bytes=0-0")
                .build();
        try (Response response = client.newCall(request).execute()) {
            String range = response.header("Content-Range");
            if (response.code() == 206 && range != null) {
                int slash = range.lastIndexOf('/');
                if (slash > 0) return Long.parseLong(range.substring(slash + 1).trim());
            }
            if (response.code() == 200) {
                long length = response.body() != null ? response.body().contentLength() : -1;
                if (length > 0) return length;
            }
        } catch (Exception ignored) {
            // 探不出来就走单流
        }
        return -1;
    }

    private void push(PluginCall call, long bytes, long total, long started) {
        int percent = total > 0 ? (int) Math.min(100, bytes * 100 / total) : -1;
        JSObject data = new JSObject();
        data.put("bytes", bytes);
        data.put("contentLength", total);
        data.put("percent", percent);
        long elapsed = Math.max(1, System.currentTimeMillis() - started);
        data.put("speed", bytes * 1000 / elapsed);
        notifyListeners("progress", data);
        if (percent >= 0) notifyProgress(percent);
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = (NotificationManager) getContext()
                .getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID, "应用更新", NotificationManager.IMPORTANCE_LOW);
        channel.setDescription("下载新版本安装包");
        manager.createNotificationChannel(channel);
    }

    private Notification build(String text, int percent) {
        NotificationCompat.Builder builder = new NotificationCompat.Builder(getContext(), CHANNEL_ID)
                .setSmallIcon(android.R.drawable.stat_sys_download)
                .setContentTitle("生活手帐 正在更新")
                .setContentText(text)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setPriority(NotificationCompat.PRIORITY_LOW);
        if (percent >= 0) builder.setProgress(100, percent, false);
        return builder.build();
    }

    private void notifyProgress(int percent) {
        NotificationManager manager = (NotificationManager) getContext()
                .getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        try {
            manager.notify(NOTICE_ID, build("已下载 " + percent + "%", percent));
        } catch (Exception ignored) {
            // 没给通知权限就安静地下，不影响下载
        }
    }

    private void notifyDone() {
        NotificationManager manager = (NotificationManager) getContext()
                .getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        try {
            manager.cancel(NOTICE_ID);
        } catch (Exception ignored) {
            // 忽略
        }
    }

    private void notifyFail(String message) {
        notifyDone();
        JSObject data = new JSObject();
        data.put("message", message == null ? "未知原因" : message);
        notifyListeners("failed", data);
    }
}
