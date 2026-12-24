import { describe, expect, it, vi } from 'vitest';

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => false },
  registerPlugin: () => ({}),
}));
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Data: 'DATA' },
  Encoding: { UTF8: 'utf8' },
  Filesystem: {},
}));
vi.mock('@capacitor/splash-screen', () => ({ SplashScreen: {} }));
vi.mock('@capacitor/status-bar', () => ({ StatusBar: {}, Style: {} }));

import { classifyDiskReadError } from './native';

describe('classifyDiskReadError', () => {
  it('treats missing-file errors as missing', () => {
    expect(classifyDiskReadError(new Error('File does not exist'))).toBe('missing');
    expect(classifyDiskReadError(new Error('ENOENT: no such file'))).toBe('missing');
    expect(classifyDiskReadError('文件不存在')).toBe('missing');
  });

  it('treats any other failure as a read error instead of missing data', () => {
    expect(classifyDiskReadError(new Error('Permission denied'))).toBe('read-error');
    expect(classifyDiskReadError(new Error('EACCES'))).toBe('read-error');
    expect(classifyDiskReadError('disk I/O failure')).toBe('read-error');
    expect(classifyDiskReadError(null)).toBe('read-error');
  });
});
