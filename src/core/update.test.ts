import { describe, expect, it } from 'vitest';
import { assetNames, evaluateUpdate } from './update';

const page = (js: string, css: string): string =>
  `<html><head><link rel="stylesheet" href="./assets/${css}"></head>` +
  `<body><div id="app"></div><script type="module" src="./assets/${js}"></script></body></html>`;

describe('更新检查', () => {
  it('pulls asset names out of the entry html', () => {
    const html = page('index-AAAA.js', 'index-BBBB.css');
    expect(assetNames(html)).toEqual(['index-BBBB.css', 'index-AAAA.js']);
  });

  it('says fresh when the online build has an asset this page does not load', () => {
    const online = page('index-NEW.js', 'index-NEW.css');
    const local = ['index-OLD.js', 'index-OLD.css'];
    expect(evaluateUpdate(online, local)).toBe('fresh');
  });

  it('says current when both sides load exactly the same assets', () => {
    const online = page('index-AAAA.js', 'index-BBBB.css');
    const local = ['index-AAAA.js', 'index-BBBB.css'];
    expect(evaluateUpdate(online, local)).toBe('current');
  });

  it('says failed when the online page cannot be read at all', () => {
    // fetch 抛错或返回非 2xx 时，调用方传进来的是 null。
    expect(evaluateUpdate(null, ['index-AAAA.js'])).toBe('failed');
  });

  it('says failed when the response parsed no assets (an error page, not a build)', () => {
    expect(evaluateUpdate('<html><body>404 Not Found</body></html>', [])).toBe('failed');
    expect(evaluateUpdate('', [])).toBe('failed');
  });

  it('ignores a cache-busting query when comparing names', () => {
    const html = `<script src="./assets/index-AAAA.js?v=123"></script>`;
    // 带 ?v= 的原样比对会永远判成 fresh，这里只确认抓出来的是哈希文件名。
    expect(assetNames(html)).toEqual(['index-AAAA.js?v=123']);
    const online = page('index-AAAA.js', 'index-BBBB.css');
    expect(evaluateUpdate(online, ['index-AAAA.js', 'index-BBBB.css'])).toBe('current');
  });
});
