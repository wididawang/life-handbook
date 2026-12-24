import { describe, expect, it } from 'vitest';
import { BOOT_TITLE_MAX, DEFAULT_BOOT_CONFIG, parseBootConfig } from './bootConfig';

describe('parseBootConfig', () => {
  it('没有记录时回到默认文案', () => {
    expect(parseBootConfig(null)).toEqual(DEFAULT_BOOT_CONFIG);
  });

  it('保留自定义的文字与图片', () => {
    const cfg = parseBootConfig(
      JSON.stringify({
        title: '我的启动页',
        caption: 'MY BOOT',
        subtitle: '今天也要好好过',
        background: 'data:image/jpeg;base64,AAAA',
        avatar: 'data:image/png;base64,BBBB',
      }),
    );
    expect(cfg.title).toBe('我的启动页');
    expect(cfg.caption).toBe('MY BOOT');
    expect(cfg.subtitle).toBe('今天也要好好过');
    expect(cfg.background).toBe('data:image/jpeg;base64,AAAA');
    expect(cfg.avatar).toBe('data:image/png;base64,BBBB');
  });

  it('允许留空文字，过长的文字会截断', () => {
    const cfg = parseBootConfig(
      JSON.stringify({ title: '', caption: '字'.repeat(80), subtitle: '' }),
    );
    expect(cfg.title).toBe('');
    expect(cfg.subtitle).toBe('');
    expect(Array.from(cfg.caption).length).toBeLessThanOrEqual(48);
    const long = parseBootConfig(JSON.stringify({ title: '题'.repeat(40) }));
    expect(Array.from(long.title).length).toBe(BOOT_TITLE_MAX);
  });

  it('坏 JSON 和非图片地址被丢弃', () => {
    expect(parseBootConfig('{oops')).toEqual(DEFAULT_BOOT_CONFIG);
    const cfg = parseBootConfig(
      JSON.stringify({ background: 'https://example.com/a.jpg', avatar: 'javascript:x' }),
    );
    expect(cfg.background).toBeUndefined();
    expect(cfg.avatar).toBeUndefined();
    expect(cfg.title).toBe(DEFAULT_BOOT_CONFIG.title);
  });
});
