import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.wididawang.lifehandbook',
  appName: '生活手帐',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    // 排查启动卡住：先开日志与 WebView 调试，定位完再关。
    loggingEnabled: true,
    webContentsDebuggingEnabled: true,
  },
  plugins: {
    // 输入框被键盘顶起来时用系统原生压缩，比 JS 自己算高度稳。
    Keyboard: {
      resize: 'native',
      resizeOnFullScreen: true,
    },
    // 启动屏不自动收，等 React 挂完再收，避免白屏一闪。
    SplashScreen: {
      launchAutoHide: false,
      backgroundColor: '#f6efe3',
      androidSplashResourceName: 'splash',
      showSpinner: false,
    },
  },
};

export default config;
