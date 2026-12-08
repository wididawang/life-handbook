package com.wididawang.lifehandbook;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.util.Log;

import androidx.core.app.NotificationCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;

/**
 * 多线程下载安装包。
 *
 * 三件事一起解决：
 * 1. 慢——单连接在国内链路上只有几十 KB/s，拆成 4 段并发能快上几倍；
 * 2. 断——每个分段单独落一个文件，断了再从各自长度接着下，不用从头再来；
 * 3. 被掐进程——下载期间挂一个前台服务，进程不容易被系统回收，切走也照下。
 *
 * 只用 HttpURLConnection，不额外引网络库，省得和 Capacitor 自带的 okhttp 打架。
 */
@CapacitorPlugin(name = "FastDownload")
public class FastDownloadPlugin extends Plugin {

    private static final String TAG = "LhDownload";
    static final String CHANNEL_ID = "lh-update";
    static final int NOTICE_ID = 2001;
    /** 文件够大才值得拆分，太小反而多几次握手。 */
    private static final long SPLIT_MIN = 1_000_000L;
    private static final int PARTS = 4;
    /** 一个地址最多试三次：两次退避重试，还不行才换源。 */
    private static final int MAX_ATTEMPT = 3;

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

    /** 算安装包的 SHA-256：下完先核一遍内容，对不上就不交给安装器。 */
    @PluginMethod
    public void sha256(PluginCall call) {
        String raw = call.getString("path");
        if (raw == null || raw.isEmpty()) {
            call.reject("缺少文件路径");
            return;
        }
        File file = new File(raw.replace("file://", ""));
        if (!file.exists()) {
            call.reject("安装包已经不在了");
            return;
        }
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            InputStream in = new FileInputStream(file);
            try {
                byte[] buffer = new byte[64 * 1024];
                int read;
                while ((read = in.read(buffer)) > 0) digest.update(buffer, 0, read);
            } finally {
                in.close();
            }
            byte[] hash = digest.digest();
            StringBuilder hex = new StringBuilder(hash.length * 2);
            for (byte value : hash) hex.append(String.format("%02X", value));
            JSObject ret = new JSObject();
            ret.put("hash", hex.toString());
            ret.put("size", file.length());
            call.resolve(ret);
        } catch (Exception error) {
            call.reject("算哈希失败：" + error.getMessage());
        }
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
        boolean ok = false;

        startKeepAlive();
        try {
            for (String url : urls) {
                for (int attempt = 1; attempt <= MAX_ATTEMPT; attempt += 1) {
                    try {
                        fetch(url, out, call);
                        ok = true;
                        break;
                    } catch (Exception error) {
                        lastError = text(error);
                        Log.w(TAG, "第 " + attempt + " 次失败：" + lastError);
                        // 退避一下再试：多半是网络抖了一下，原地重试就能接上
                        if (attempt < MAX_ATTEMPT) sleep(attempt == 1 ? 2000 : 5000);
                    }
                }
                if (ok) break;
            }
        } catch (Throwable error) {
            lastError = text(error);
        }
        stopKeepAlive();

        if (ok) {
            pending.set(out);
            clearNotice();
            JSObject ret = new JSObject();
            ret.put("path", out.getAbsolutePath());
            ret.put("size", out.length());
            call.resolve(ret);
            return;
        }
        failNotice(lastError);
        // 半截文件留着，下次同一版本再下能从断点接着走
        call.reject("下载失败：" + lastError);
    }

    /** 先探总大小：够大就分四段，探不出来就走单流。 */
    private void fetch(String url, File out, PluginCall call) throws Exception {
        long total = probe(url);
        if (total >= SPLIT_MIN) {
            parts(url, out, total, call);
            return;
        }
        single(url, out, total, call);
    }

    /** 四段并行，每段一个文件，长度就是各自的进度。 */
    private void parts(String url, File out, long total, PluginCall call) throws Exception {
        File dir = new File(getContext().getCacheDir(), out.getName() + ".parts");
        if (!dir.exists() && !dir.mkdirs()) throw new IOException("建不了临时目录");

        File meta = new File(dir, "meta");
        // 换了地址或换了包，之前的分段就不能再用，否则拼出来是两份数据
        if (!sameMeta(meta, url, total)) {
            wipeContents(dir);
            writeMeta(meta, url, total);
        }

        long chunk = total / PARTS;
        AtomicLong done = new AtomicLong(0);
        for (int i = 0; i < PARTS; i += 1) done.addAndGet(partFile(dir, i).length());

        AtomicReference<Exception> failure = new AtomicReference<>();
        CountDownLatch latch = new CountDownLatch(PARTS);
        ExecutorService pool = Executors.newFixedThreadPool(PARTS);
        long started = System.currentTimeMillis();

        for (int i = 0; i < PARTS; i += 1) {
            final int index = i;
            final long start = i * chunk;
            final long end = i == PARTS - 1 ? total - 1 : (i + 1) * chunk - 1;
            pool.submit(() -> {
                try {
                    pull(url, dir, index, start, end, total, done, started, call);
                } catch (Exception error) {
                    failure.compareAndSet(null, error);
                } finally {
                    latch.countDown();
                }
            });
        }

        latch.await();
        pool.shutdown();

        Exception failed = failure.get();
        if (failed != null) throw failed;

        join(dir, out, total);
        wipeContents(dir);
    }

    /** 单段：从自己已下的长度接着补。 */
    private void pull(String url, File dir, int index, long start, long end, long total,
                      AtomicLong done, long started, PluginCall call) throws IOException {
        long expected = end - start + 1;
        File part = partFile(dir, index);
        long offset = part.length();
        if (offset > expected) {
            // 比该有的还长，说明是脏数据，别在上面接着写
            part.delete();
            offset = 0;
        }
        if (offset >= expected) return;

        HttpURLConnection conn = open(url);
        try {
            conn.setRequestProperty("Range", "bytes=" + (start + offset) + "-" + end);
            int code = conn.getResponseCode();
            if (code == 200) throw new IOException("服务端不支持分段");
            if (code != 206) throw new IOException("HTTP " + code);

            InputStream in = conn.getInputStream();
            FileOutputStream fos = new FileOutputStream(part, true);
            try {
                byte[] buffer = new byte[32 * 1024];
                long pos = offset;
                long lastPush = 0;
                int read;
                while ((read = in.read(buffer)) > 0) {
                    long room = expected - pos;
                    if (room <= 0) break;
                    if (read > room) read = (int) room;
                    fos.write(buffer, 0, read);
                    pos += read;
                    long got = done.addAndGet(read);
                    // 每 400ms 推一次进度，免得把桥刷爆
                    if (System.currentTimeMillis() - lastPush > 400 || got >= total) {
                        lastPush = System.currentTimeMillis();
                        push(call, got, total, started);
                    }
                }
                fos.flush();
            } finally {
                fos.close();
                in.close();
            }
            if (pos < expected) throw new IOException("这一段没下全");
        } finally {
            conn.disconnect();
        }
    }

    /** 服务端不支持分块时的兜底：一条流顺序写，断了也能从断点续。 */
    private void single(String url, File out, long total, PluginCall call) throws IOException {
        File temp = new File(getContext().getCacheDir(), out.getName() + ".single");
        File meta = new File(getContext().getCacheDir(), out.getName() + ".single.meta");
        if (!sameMeta(meta, url, total)) {
            if (temp.exists() && !temp.delete()) throw new IOException("删不掉旧的临时文件");
            writeMeta(meta, url, total);
        }

        long offset = temp.exists() ? temp.length() : 0;
        if (total > 0 && offset > total) {
            temp.delete();
            offset = 0;
        }

        HttpURLConnection conn = open(url);
        int code;
        try {
            if (offset > 0) conn.setRequestProperty("Range", "bytes=" + offset + "-");
            code = conn.getResponseCode();
        } catch (IOException error) {
            conn.disconnect();
            throw error;
        }

        if (code == 200 && offset > 0) {
            // 服务端不理 Range，那只能从头来一遍
            conn.disconnect();
            temp.delete();
            writeMeta(meta, url, total);
            single(url, out, total, call);
            return;
        }
        if (code != 200 && code != 206) {
            conn.disconnect();
            throw new IOException("HTTP " + code);
        }

        long length = total > 0 ? total : conn.getContentLengthLong() + (code == 206 ? offset : 0);
        InputStream in = null;
        try {
            in = conn.getInputStream();
            FileOutputStream fos = new FileOutputStream(temp, offset > 0);
            try {
                byte[] buffer = new byte[32 * 1024];
                long got = offset;
                long started = System.currentTimeMillis();
                int read;
                while ((read = in.read(buffer)) > 0) {
                    fos.write(buffer, 0, read);
                    got += read;
                    push(call, got, length, started);
                }
                fos.flush();
            } finally {
                fos.close();
            }
        } finally {
            if (in != null) in.close();
            conn.disconnect();
        }

        if (total > 0 && temp.length() != total) {
            throw new IOException("包不完整：" + temp.length() + "/" + total);
        }
        if (out.exists()) out.delete();
        if (!temp.renameTo(out)) throw new IOException("收尾失败");
        meta.delete();
    }

    /** 四段拼回一整包。 */
    private void join(File dir, File out, long total) throws IOException {
        if (out.exists()) out.delete();
        FileOutputStream fos = new FileOutputStream(out);
        try {
            byte[] buffer = new byte[32 * 1024];
            for (int i = 0; i < PARTS; i += 1) {
                InputStream in = new FileInputStream(partFile(dir, i));
                try {
                    int read;
                    while ((read = in.read(buffer)) > 0) fos.write(buffer, 0, read);
                } finally {
                    in.close();
                }
            }
            fos.flush();
        } finally {
            fos.close();
        }
        if (out.length() != total) throw new IOException("包不完整：" + out.length() + "/" + total);
    }

    private File partFile(File dir, int index) {
        return new File(dir, "p" + index);
    }

    private boolean sameMeta(File meta, String url, long total) {
        if (!meta.exists()) return false;
        try {
            StringBuilder text = new StringBuilder();
            InputStream in = new FileInputStream(meta);
            try {
                byte[] buffer = new byte[1024];
                int read;
                while ((read = in.read(buffer)) > 0) {
                    text.append(new String(buffer, 0, read, StandardCharsets.UTF_8));
                }
            } finally {
                in.close();
            }
            String[] lines = text.toString().trim().split("\n");
            if (lines.length < 2) return false;
            long stored = Long.parseLong(lines[1].trim());
            return lines[0].trim().equals(url) && (total <= 0 || stored == total);
        } catch (Exception ignored) {
            return false;
        }
    }

    private void writeMeta(File meta, String url, long total) {
        try {
            FileOutputStream out = new FileOutputStream(meta, false);
            try {
                out.write((url + "\n" + total + "\n").getBytes(StandardCharsets.UTF_8));
                out.flush();
            } finally {
                out.close();
            }
        } catch (Exception ignored) {
            // 记不下就每次从头下一遍，不影响正确性
        }
    }

    /** 只清目录里的文件，目录本身留着，好接着写 meta。 */
    private void wipeContents(File dir) {
        File[] files = dir.listFiles();
        if (files == null) return;
        for (File file : files) file.delete();
    }

    private HttpURLConnection open(String url) throws IOException {
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(30000);
        conn.setInstanceFollowRedirects(true);
        conn.setRequestProperty("User-Agent", "LifeHandbook-Android");
        conn.setRequestProperty("Accept-Encoding", "identity");
        return conn;
    }

    /** 用 Range 0-0 探一下总大小，顺便确认支不支持分块。 */
    private long probe(String url) {
        HttpURLConnection conn = null;
        try {
            conn = open(url);
            conn.setRequestProperty("Range", "bytes=0-0");
            int code = conn.getResponseCode();
            String range = conn.getHeaderField("Content-Range");
            if (code == 206 && range != null) {
                int slash = range.lastIndexOf('/');
                if (slash > 0) return Long.parseLong(range.substring(slash + 1).trim());
            }
            if (code == 200) {
                long length = conn.getContentLengthLong();
                if (length > 0) return length;
            }
        } catch (Exception ignored) {
            // 探不出来就走单流
        } finally {
            if (conn != null) conn.disconnect();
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
        if (percent >= 0) showProgress(percent);
    }

    /** 下载期间挂一个前台服务，进程优先级拉高，切到别的应用也不容易被回收。 */
    private void startKeepAlive() {
        try {
            Intent intent = new Intent(getContext(), DownloadService.class);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                getContext().startForegroundService(intent);
            } else {
                getContext().startService(intent);
            }
        } catch (Exception ignored) {
            // 后台启动被系统拦住就算了，下载本身还在跑
        }
    }

    private void stopKeepAlive() {
        try {
            getContext().stopService(new Intent(getContext(), DownloadService.class));
        } catch (Exception ignored) {
            // 忽略
        }
    }

    private void sleep(long millis) {
        try {
            Thread.sleep(millis);
        } catch (InterruptedException ignored) {
            Thread.currentThread().interrupt();
        }
    }

    private String text(Throwable error) {
        if (error == null) return "未知原因";
        String message = error.getMessage();
        return message == null || message.isEmpty() ? error.toString() : message;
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

    private void showProgress(int percent) {
        NotificationManager manager = (NotificationManager) getContext()
                .getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        try {
            manager.notify(NOTICE_ID, build("已下载 " + percent + "%", percent));
        } catch (Exception ignored) {
            // 没给通知权限就安静地下，不影响下载
        }
    }

    private void clearNotice() {
        NotificationManager manager = (NotificationManager) getContext()
                .getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        try {
            manager.cancel(NOTICE_ID);
        } catch (Exception ignored) {
            // 忽略
        }
    }

    private void failNotice(String message) {
        clearNotice();
        JSObject data = new JSObject();
        data.put("message", message == null ? "未知原因" : message);
        notifyListeners("failed", data);
    }
}
