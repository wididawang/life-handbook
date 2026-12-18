// 首帧主题：在生产环境 CSP 禁止内联脚本，所以单独放成静态文件。
// 在样式表之前执行，深色下不会先闪一块亮纸；后续切换由 src/core/theme.ts 接管。
(function () {
  try {
    var mode = localStorage.getItem('lc_theme_v1') || 'auto';
    var preset = localStorage.getItem('lc_theme_preset_v1') || 'aurora';
    var dark =
      preset === 'nebula' ||
      (preset !== 'daylight' &&
        (mode === 'dark' ||
          (mode !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches)));
    var root = document.documentElement;
    root.dataset.theme = dark ? 'dark' : 'light';
    root.dataset.skin = preset;
    root.style.colorScheme = dark ? 'dark' : 'light';
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute(
        'content',
        preset === 'nebula' ? '#0d0b1a' : preset === 'daylight' ? '#f7f4ee' : dark ? '#08111f' : '#f3f7fc',
      );
    }
  } catch (e) {
    // 存不了、读不到都不该挡住页面打开。
  }
})();