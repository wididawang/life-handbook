import { describe, expect, it } from 'vitest';
import {
  base64ToBlob,
  base64ToBytes,
  blobToBase64,
  bytesToBase64,
  validateImageFile,
} from './images';

describe('3.0 图片编码与校验', () => {
  it('字节与 base64 双向转换正确（含中文二进制与大文件分块）', async () => {
    const bytes = new Uint8Array(1025);
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = i % 256;
    const encoded = bytesToBase64(bytes);
    const decoded = base64ToBytes(encoded);
    expect(decoded.length).toBe(bytes.length);
    expect([...decoded.slice(0, 32)]).toEqual([...bytes.slice(0, 32)]);
    expect([...decoded.slice(-32)]).toEqual([...bytes.slice(-32)]);

    const blob = new Blob([new Uint8Array([1, 2, 3, 250, 251, 252])], { type: 'image/png' });
    const base64 = await blobToBase64(blob);
    const round = base64ToBlob(base64, 'image/png');
    expect(round.type).toBe('image/png');
    expect(round.size).toBe(6);
    expect([...new Uint8Array(await round.arrayBuffer())]).toEqual([1, 2, 3, 250, 251, 252]);
  });

  it('非法 base64 会报错，不会静默生成损坏图片', () => {
    expect(() => base64ToBytes('!!!not-base64!!!')).toThrow(/格式不正确/);
    expect(() => base64ToBytes('abc')).toThrow(/格式不正确/);
  });

  it('图片上传校验只接受图片类型并限制体积', () => {
    const ok = new Blob(['x'], { type: 'image/webp' }) as unknown as File;
    expect(validateImageFile(ok)).toBeNull();
    const text = new Blob(['x'], { type: 'text/plain' }) as unknown as File;
    expect(validateImageFile(text)).toContain('只能添加图片');
    const huge = { type: 'image/png', size: 21 * 1024 * 1024 } as File;
    expect(validateImageFile(huge)).toContain('20 MB');
  });
});