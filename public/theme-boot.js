// 首帧主题：在生产环境 CSP 禁止内联脚本，所以单独放成静态文件。
// 在样式表之前执行；默认值与 src/core/theme.ts 保持一致（新安装 = 星云深色 nebula / auto）。
// 已有用户的 lc_theme_v1 / lc_theme_preset_v1 会被原样读取；服务初始化后会从 IndexedDB 偏好再同步并回写。
(function () {
  try {
    var mode = localStorage.getItem('lc_theme_v1') || 'auto';
    var preset = localStorage.getItem('lc_theme_preset_v1') || 'nebula';
    var dark;
    if (preset === 'nebula') dark = true;
    else if (preset === 'daylight') dark = false;
    else {
      dark =
        mode === 'dark' ||
        (mode !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    }
    var root = document.documentElement;
    root.dataset.theme = dark ? 'dark' : 'light';
    root.dataset.skin = preset;
    root.style.colorScheme = dark ? 'dark' : 'light';
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute(
        'content',
        preset === 'business'
          ? dark
            ? '#0b1220'
            : '#f4f6f9'
          : preset === 'nebula'
            ? '#0d0b1a'
            : preset === 'daylight'
              ? '#f7f4ee'
              : dark
                ? '#08111f'
                : '#f3f7fc',
      );
    }
  } catch (e) {
    // 存不了、读不到都不该挡住页面打开。
  }
})();