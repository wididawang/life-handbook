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

import { isValidPhotoId } from './schema';
import { evictPhotoCache, newPhotoId, photoExt } from './photos';

describe('photoExt', () => {
  it('maps jpeg and jpg to jpg', () => {
    expect(photoExt('data:image/jpeg;base64,AAAA')).toBe('jpg');
    expect(photoExt('data:image/jpg;base64,AAAA')).toBe('jpg');
    expect(photoExt('data:image/JPEG;base64,AAAA')).toBe('jpg');
  });

  it('keeps png as png', () => {
    expect(photoExt('data:image/png;base64,AAAA')).toBe('png');
  });

  it('rejects unsupported formats', () => {
    expect(() => photoExt('data:image/webp;base64,AAAA')).toThrow('照片格式不支持');
    expect(() => photoExt('https://example.com/a.jpg')).toThrow('照片格式不支持');
    expect(() => photoExt('')).toThrow('照片格式不支持');
  });
});

describe('photo ids', () => {
  it('generates valid, distinct ids and evicts cache entries safely', () => {
    const a = newPhotoId();
    const b = newPhotoId();
    expect(a).not.toBe(b);
    expect(isValidPhotoId(a)).toBe(true);
    expect(isValidPhotoId(b)).toBe(true);
    expect(() => evictPhotoCache(a)).not.toThrow();
  });
});
