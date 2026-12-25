import { describe, expect, it } from 'vitest';
import { DEFAULT_THEME_MODE, DEFAULT_THEME_PRESET, THEME_PRESETS, readTheme, readThemePreset } from './theme';

describe('3.1 默认主题（沿用旧版视觉）', () => {
  it('新安装默认星云深色（nebula / auto）', () => {
    expect(DEFAULT_THEME_PRESET).toBe('nebula');
    expect(DEFAULT_THEME_MODE).toBe('auto');
  });

  it('预设列表保持旧版顺序，商务作为末尾可选项保留', () => {
    expect(THEME_PRESETS.map((p) => p.id)).toEqual(['aurora', 'nebula', 'daylight', 'business']);
  });

  it('没有本地缓存时读取默认星云预设与跟随系统模式', () => {
    expect(readThemePreset()).toBe('nebula');
    expect(readTheme()).toBe('auto');
  });
});