// 首帧主题：在生产环境 CSP 禁止内联脚本，所以单独放成静态文件。
// 在样式表之前执行，深色下不会先闪一块亮纸；后续切换由 src/core/theme.ts 接管。
(function () {
  try {
    var mode = localStorage.getItem('lc_theme_v1') || 'auto';
    var dark =
      mode === 'dark' ||
      (mode !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    var root = document.documentElement;
    root.dataset.theme = dark ? 'dark' : 'light';
    root.style.colorScheme = dark ? 'dark' : 'light';
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#15120e' : '#f6efe3');
  } catch (e) {
    // 存不了、读不到都不该挡住页面打开。
  }
})();
