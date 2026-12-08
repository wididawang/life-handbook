// 照片统一走这里：拍照/选图 -> 缩放 -> （可选）自动美化 -> 存档。
//
// App 里放私有数据目录，网页版放 IndexedDB。localStorage 只存容量很小的
// 图片 id，所以备份 JSON 不会因为几张照片就变成几十 MB，
// 卸载或清缓存丢图的概率也和记录本身一样：只在本机。

import { Directory, Filesystem } from '@capacitor/filesystem';
import { IS_NATIVE } from './native';

export type Preset = 'original' | 'natural' | 'bright';

/** 三档：原图 / 自然（自动曝光 + 轻提亮）/ 通透（更亮更饱和）。 */
const FILTERS: Record<Preset, string> = {
  original: 'none',
  natural: 'brightness(1.06) contrast(1.04) saturate(1.06)',
  bright: 'brightness(1.12) contrast(1.08) saturate(1.18)',
};

const MAX_SIDE = 1280;
const QUALITY = 0.82;

export function newPhotoId(): string {
  return `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/** 读成可绘制的图；优先 createImageBitmap，老 WebView 退回 Image。 */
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
  img instanceof HTMLImageElement ? { w: img.naturalWidth, h: img.naturalHeight } : { w: img.width, h: img.height };

/** 缩放 + 美化，返回 JPEG dataURL。整个过程在本地完成，不上传。 */
export async function preparePhoto(file: Blob, preset: Preset): Promise<{ id: string; dataUrl: string }> {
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
const cache = new Map<string, string>();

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

async function webPut(id: string, dataUrl: string): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(dataUrl, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('存图失败'));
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
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } finally {
    db.close();
  }
}

export async function savePhoto(id: string, dataUrl: string): Promise<void> {
  cache.set(id, dataUrl);
  if (IS_NATIVE) {
    try {
      await Filesystem.mkdir({ path: DIR, directory: Directory.Data, recursive: true });
    } catch {
      // 目录已存在会报错，忽略即可。
    }
    await Filesystem.writeFile({
      path: `${DIR}/${id}.jpg`,
      directory: Directory.Data,
      data: base64Of(dataUrl),
    });
    return;
  }
  await webPut(id, dataUrl);
}

export async function readPhoto(id: string): Promise<string | null> {
  const hit = cache.get(id);
  if (hit) return hit;
  let dataUrl: string | null = null;
  if (IS_NATIVE) {
    try {
      const file = await Filesystem.readFile({ path: `${DIR}/${id}.jpg`, directory: Directory.Data });
      dataUrl = typeof file.data === 'string' ? `data:image/jpeg;base64,${file.data}` : null;
    } catch {
      dataUrl = null;
    }
  } else {
    dataUrl = await webGet(id);
  }
  if (dataUrl) cache.set(id, dataUrl);
  return dataUrl;
}

export async function removePhoto(id: string): Promise<void> {
  cache.delete(id);
  if (IS_NATIVE) {
    try {
      await Filesystem.deleteFile({ path: `${DIR}/${id}.jpg`, directory: Directory.Data });
    } catch {
      // 已经不在就算了。
    }
    return;
  }
  await webDel(id);
}
