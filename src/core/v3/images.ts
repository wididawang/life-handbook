// 3.0 受管图片：用户上传的图片压缩后存入 IndexedDB images store，业务记录只保存图片 id。
import type { LifestyleDB, StoredImage } from './db';
import { newId } from '../ids';

export const MAX_IMAGE_FILES = 9;
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const MAX_EDGE = 1600;

export function isImageFile(file: File): boolean {
  return file.type.startsWith('image/');
}

export function validateImageFile(file: File): string | null {
  if (!isImageFile(file)) return '只能添加图片文件';
  if (file.size > MAX_IMAGE_BYTES) return '单张图片不能超过 20 MB';
  return null;
}

function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片读取失败'));
    img.src = url;
  });
}

/** 压缩到最长边 1600 的 JPEG；压缩不可用或变大时保留原图。 */
export async function processImageFile(file: File): Promise<{ blob: Blob; mime: string }> {
  const error = validateImageFile(file);
  if (error) throw new Error(error);
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return { blob: file, mime: file.type || 'image/jpeg' };
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(url);
    const scale = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { blob: file, mime: file.type || 'image/jpeg' };
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.84));
    if (blob && blob.size < file.size) return { blob, mime: 'image/jpeg' };
    return { blob: file, mime: file.type || 'image/jpeg' };
  } catch {
    return { blob: file, mime: file.type || 'image/jpeg' };
  } finally {
    URL.revokeObjectURL(url);
  }
}

const B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triple = (a << 16) | (b << 8) | c;
    out += B64_ALPHABET[(triple >> 18) & 63];
    out += B64_ALPHABET[(triple >> 12) & 63];
    out += i + 1 < bytes.length ? B64_ALPHABET[(triple >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? B64_ALPHABET[triple & 63] : '=';
  }
  return out;
}

export function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length % 4 !== 0) {
    throw new Error('图片数据格式不正确');
  }
  const len = (clean.length / 4) * 3 - (clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0);
  const bytes = new Uint8Array(len);
  let pos = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = B64_ALPHABET.indexOf(clean[i]);
    const c1 = B64_ALPHABET.indexOf(clean[i + 1]);
    const c2 = clean[i + 2] === '=' ? 0 : B64_ALPHABET.indexOf(clean[i + 2]);
    const c3 = clean[i + 3] === '=' ? 0 : B64_ALPHABET.indexOf(clean[i + 3]);
    if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0) throw new Error('图片数据格式不正确');
    const triple = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    if (pos < len) bytes[pos++] = (triple >> 16) & 255;
    if (pos < len) bytes[pos++] = (triple >> 8) & 255;
    if (pos < len) bytes[pos++] = triple & 255;
  }
  return bytes;
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  return bytesToBase64(new Uint8Array(buffer));
}

export function base64ToBlob(dataBase64: string, mime: string): Blob {
  const bytes = base64ToBytes(dataBase64);
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return new Blob([buffer], { type: mime || 'application/octet-stream' });
}

export class ImageManager {
  private urls = new Map<string, string>();

  constructor(private db: LifestyleDB) {}

  async saveFile(file: File): Promise<string> {
    const { blob, mime } = await processImageFile(file);
    const id = newId('img');
    const record: StoredImage = { id, blob, mime };
    await this.db.put('images', record);
    return id;
  }

  async saveBlob(id: string, blob: Blob, mime: string): Promise<void> {
    const record: StoredImage = { id, blob, mime };
    await this.db.put('images', record);
  }

  async getRecord(id: string): Promise<StoredImage | undefined> {
    return this.db.get<StoredImage>('images', id);
  }

  async getUrl(id: string): Promise<string | null> {
    const cached = this.urls.get(id);
    if (cached) return cached;
    const record = await this.getRecord(id);
    if (!record || typeof URL.createObjectURL !== 'function') return null;
    const url = URL.createObjectURL(record.blob);
    this.urls.set(id, url);
    return url;
  }

  getCachedUrl(id: string): string | null {
    return this.urls.get(id) ?? null;
  }

  async delete(id: string): Promise<void> {
    const url = this.urls.get(id);
    if (url) {
      URL.revokeObjectURL(url);
      this.urls.delete(id);
    }
    await this.db.delete('images', id);
  }

  releaseAll(): void {
    for (const url of this.urls.values()) URL.revokeObjectURL(url);
    this.urls.clear();
  }
}