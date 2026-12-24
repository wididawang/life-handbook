// 照片统一走这里：拍照/选图 -> 缩放 -> （可选）自动美化 -> 存档。
// App 里放私有数据目录，网页版放 IndexedDB。localStorage 只存图片 id。

import { Directory, Filesystem } from '@capacitor/filesystem';
import { IS_NATIVE } from './native';
import { isValidPhotoId } from './schema';

export type Preset = 'original' | 'natural' | 'bright';

const FILTERS: Record<Preset, string> = {
  original: 'none',
  natural: 'brightness(1.06) contrast(1.04) saturate(1.06)',
  bright: 'brightness(1.12) contrast(1.08) saturate(1.18)',
};

const MAX_SIDE = 1280;
const QUALITY = 0.82;
const MAX_CACHE = 24;

export function newPhotoId(): string {
  return `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

function assertPhotoId(id: string): void {
  if (!isValidPhotoId(id)) throw new Error('照片编号格式不对');
}

async function loadBitmap(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file);
    } catch {
      // 某些 HEIC 之类解不开，退回 Image 再试一次。
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'sync';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('图片解不开'));
      img.src = url;
    });
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
}

const sizeOf = (img: ImageBitmap | HTMLImageElement): { w: number; h: number } =>
  img instanceof HTMLImageElement
    ? { w: img.naturalWidth, h: img.naturalHeight }
    : { w: img.width, h: img.height };

/** 缩放 + 美化，返回 JPEG dataURL。整个过程在本地完成，不上传。 */
export async function preparePhoto(
  file: Blob,
  preset: Preset,
): Promise<{ id: string; dataUrl: string }> {
  const img = await loadBitmap(file);
  const { w, h } = sizeOf(img);
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
  const width = Math.max(1, Math.round(w * scale));
  const height = Math.max(1, Math.round(h * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('图片处理不可用');

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);
  ctx.filter = FILTERS[preset];
  ctx.drawImage(img as CanvasImageSource, 0, 0, width, height);
  if (typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap) img.close();

  return { id: newPhotoId(), dataUrl: canvas.toDataURL('image/jpeg', QUALITY) };
}

// ---------- 存放 ----------

const DIR = 'photos';
const DB_NAME = 'lc-photos';
const STORE = 'photos';
/** 只缓存最近看过的几张，内存有上限。 */
const cache = new Map<string, string>();

function cachePut(id: string, dataUrl: string): void {
  cache.delete(id);
  cache.set(id, dataUrl);
  while (cache.size > MAX_CACHE) {
    const first = cache.keys().next().value;
    if (first === undefined) break;
    cache.delete(first);
  }
}

export function evictPhotoCache(id: string): void {
  cache.delete(id);
}

/** 只认 JPEG / PNG，扩展名跟着 MIME 走，不会把 PNG 存成 .jpg。 */
export function photoExt(dataUrl: string): 'jpg' | 'png' {
  const match = /^data:image\/(jpeg|jpg|png);base64,/i.exec(dataUrl);
  if (!match) throw new Error('照片格式不支持');
  return match[1].toLowerCase() === 'png' ? 'png' : 'jpg';
}

function base64Of(dataUrl: string): string {
  const comma = dataUrl.indexOf(',');
  return comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('打不开图片库'));
  });
}

/** 等事务真正提交完成才算存好。 */
async function webPut(id: string, dataUrl: string): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('存图失败'));
      tx.onabort = () => reject(tx.error ?? new Error('存图被中止'));
      tx.objectStore(STORE).put(dataUrl, id);
    });
  } finally {
    db.close();
  }
}

async function webGet(id: string): Promise<string | null> {
  const db = await openDb();
  try {
    return await new Promise<string | null>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(id);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => reject(req.error ?? new Error('读图失败'));
    });
  } finally {
    db.close();
  }
}

async function webDel(id: string): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
      tx.objectStore(STORE).delete(id);
    });
  } finally {
    db.close();
  }
}

async function webKeys(): Promise<string[]> {
  const db = await openDb();
  try {
    return await new Promise<string[]>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAllKeys();
      req.onsuccess = () => resolve(req.result.filter((k): k is string => typeof k === 'string'));
      req.onerror = () => reject(req.error ?? new Error('读图库失败'));
    });
  } finally {
    db.close();
  }
}

/** 先真正写进 IndexedDB / 私有目录，成功后才放内存缓存。 */
export async function savePhoto(id: string, dataUrl: string): Promise<void> {
  assertPhotoId(id);
  const ext = photoExt(dataUrl);
  if (IS_NATIVE) {
    try {
      await Filesystem.mkdir({ path: DIR, directory: Directory.Data, recursive: true });
    } catch {
      // 目录已存在会报错，忽略即可。
    }
    const final = `${DIR}/${id}.${ext}`;
    const tmp = `${final}.tmp`;
    await Filesystem.writeFile({ path: tmp, directory: Directory.Data, data: base64Of(dataUrl) });
    const stat = await Filesystem.stat({ path: tmp, directory: Directory.Data });
    if (!stat.size) throw new Error('照片没写进去');
    await Filesystem.rename({
      from: tmp,
      to: final,
      directory: Directory.Data,
      toDirectory: Directory.Data,
    });
    cachePut(id, dataUrl);
    return;
  }
  await webPut(id, dataUrl);
  cachePut(id, dataUrl);
}

async function readNativeExt(id: string): Promise<string | null> {
  for (const ext of ['jpg', 'png'] as const) {
    try {
      const file = await Filesystem.readFile({
        path: `${DIR}/${id}.${ext}`,
        directory: Directory.Data,
      });
      const mime = ext === 'png' ? 'image/png' : 'image/jpeg';
      if (typeof file.data === 'string' && file.data.length > 0)
        return `data:${mime};base64,${file.data}`;
    } catch {
      // 换下一个扩展名。
    }
  }
  return null;
}

export async function readPhoto(id: string): Promise<string | null> {
  if (!isValidPhotoId(id)) return null;
  const hit = cache.get(id);
  if (hit) {
    cachePut(id, hit);
    return hit;
  }
  let dataUrl: string | null;
  if (IS_NATIVE) {
    dataUrl = await readNativeExt(id);
  } else {
    try {
      dataUrl = await webGet(id);
    } catch {
      dataUrl = null;
    }
  }
  if (dataUrl) cachePut(id, dataUrl);
  return dataUrl;
}

/** 物理删除单张照片；只给清理孤立照片用，调用前必须先核对引用。 */
export async function removePhotoFile(id: string): Promise<void> {
  assertPhotoId(id);
  cache.delete(id);
  if (IS_NATIVE) {
    for (const ext of ['jpg', 'png'] as const) {
      try {
        await Filesystem.deleteFile({ path: `${DIR}/${id}.${ext}`, directory: Directory.Data });
      } catch {
        // 已经不在就算了。
      }
    }
    return;
  }
  await webDel(id);
}

/** 列出本机存着的所有照片 id（网页版和 App 都支持）。 */
export async function listPhotoIds(): Promise<string[]> {
  if (IS_NATIVE) {
    try {
      const listing = await Filesystem.readdir({ path: DIR, directory: Directory.Data });
      const ids = new Set<string>();
      for (const item of listing.files) {
        const m = /^(p[a-zA-Z0-9_-]{4,40})\.(jpg|png)$/.exec(item.name);
        if (m) ids.add(m[1]);
      }
      return [...ids];
    } catch {
      return [];
    }
  }
  try {
    return (await webKeys()).filter(isValidPhotoId);
  } catch {
    return [];
  }
}

/** 找出没有任何记录引用的照片。 */
export async function findOrphanPhotos(referenced: Iterable<string>): Promise<string[]> {
  const keep = new Set(referenced);
  const all = await listPhotoIds();
  return all.filter((id) => !keep.has(id));
}

/** 清理孤立照片：只删传进来的 id，且再核对一遍不在引用集合里。 */
export async function cleanupOrphanPhotos(
  referenced: Iterable<string>,
  candidates: Iterable<string>,
): Promise<number> {
  const keep = new Set(referenced);
  let removed = 0;
  for (const id of new Set(candidates)) {
    if (keep.has(id) || !isValidPhotoId(id)) continue;
    await removePhotoFile(id);
    removed += 1;
  }
  return removed;
}

/** 旧调用名：只清缓存不删文件，避免界面误删被别人引用的照片。 */
export async function removePhoto(id: string): Promise<void> {
  evictPhotoCache(id);
}
