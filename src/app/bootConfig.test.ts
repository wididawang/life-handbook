import { describe, expect, it } from 'vitest';
import {
  BOOT_SKIP_MAX,
  BOOT_TITLE_MAX,
  DEFAULT_BOOT_CONFIG,
  normalizeBootConfig,
  parseBootConfig,
} from './bootConfig';

describe('视频版启动动画配置', () => {
  it('没有记录时回到默认值：生活手账 / 隐藏跳过提示 / 原速', () => {
    expect(parseBootConfig(null)).toEqual(DEFAULT_BOOT_CONFIG);
    expect(DEFAULT_BOOT_CONFIG).toMatchObject({
      enabled: true,
      title: '生活手账',
      titleScale: 1,
      showSkipHint: false,
      skipHint: 'ESC 跳过',
      playbackRate: 1,
      exitMs: 280,
    });
  });

  it('保留自定义文字与播放参数', () => {
    const cfg = parseBootConfig(
      JSON.stringify({
        enabled: false,
        title: '我的启动页',
        titleScale: 1.15,
        showSkipHint: false,
        skipHint: '按 Esc 跳过',
        playbackRate: 1.25,
        exitMs: 400,
      }),
    );
    expect(cfg).toEqual({
      enabled: false,
      title: '我的启动页',
      titleScale: 1.15,
      showSkipHint: false,
      skipHint: '按 Esc 跳过',
      playbackRate: 1.25,
      exitMs: 400,
    });
  });

  it('允许留空文字，过长的文字会截断', () => {
    const cfg = parseBootConfig(JSON.stringify({ title: '', skipHint: '' }));
    expect(cfg.title).toBe('');
    expect(cfg.skipHint).toBe('');
    const long = parseBootConfig(
      JSON.stringify({ title: '题'.repeat(40), skipHint: '字'.repeat(80) }),
    );
    expect(Array.from(long.title).length).toBe(BOOT_TITLE_MAX);
    expect(Array.from(long.skipHint).length).toBe(BOOT_SKIP_MAX);
  });

  it('数值超出范围会被夹到合法区间', () => {
    const low = normalizeBootConfig({ titleScale: 0.2, playbackRate: 0.1, exitMs: -50 });
    expect(low.titleScale).toBe(0.7);
    expect(low.playbackRate).toBe(0.5);
    expect(low.exitMs).toBe(0);
    const high = normalizeBootConfig({ titleScale: 9, playbackRate: 9, exitMs: 9999 });
    expect(high.titleScale).toBe(1.3);
    expect(high.playbackRate).toBe(1.5);
    expect(high.exitMs).toBe(1000);
    const bad = normalizeBootConfig({ titleScale: 'oops', playbackRate: {}, exitMs: Number.NaN });
    expect(bad.titleScale).toBe(1);
    expect(bad.playbackRate).toBe(1);
    expect(bad.exitMs).toBe(280);
  });

  it('坏 JSON 与非对象值回退默认配置', () => {
    expect(parseBootConfig('{oops')).toEqual(DEFAULT_BOOT_CONFIG);
    expect(parseBootConfig('"hello"')).toEqual(DEFAULT_BOOT_CONFIG);
    expect(parseBootConfig('null')).toEqual(DEFAULT_BOOT_CONFIG);
    expect(normalizeBootConfig(undefined)).toEqual(DEFAULT_BOOT_CONFIG);
  });
});