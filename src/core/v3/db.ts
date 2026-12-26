// Life Handbook 3.0 本地持久化：IndexedDB 分 store 存储，不再把所有业务数据塞进一个 localStorage 对象。
// 测试用 MemoryLifestyleDB 驱动同一套接口，业务层不直接碰浏览器 API。

export const LIFESTYLE_DB_NAME = 'life-handbook-3';
/**
 * v2（3.0.6）：新增 todos / events；v3（3.2）：新增 dailyAnswers（每日一问）。
 * 升级只补建缺失 store，不碰已有数据；旧版本打开新库会被 IndexedDB 拒绝（versionchange 关闭），不会丢数据。
 */
export const LIFESTYLE_DB_VERSION = 3;

export type StoreName =
  | 'profile'
  | 'moments'
  | 'favorites'
  | 'wishes'
  | 'lists'
  | 'listItems'
  | 'history'
  | 'challengeState'
  | 'contentCache'
  | 'preferences'
  | 'images'
  | 'intents'
  | 'dailyMoods'
  | 'dailySkips'
  | 'todos'
  | 'events'
  | 'dailyAnswers'
  | 'meta';

export const STORE_KEY_PATHS: Record<StoreName, string> = {
  profile: 'id',
  moments: 'id',
  favorites: 'id',
  wishes: 'id',
  lists: 'id',
  listItems: 'id',
  history: 'contentId',
  challengeState: 'challengeId',
  contentCache: 'id',
  preferences: 'id',
  images: 'id',
  intents: 'id',
  dailyMoods: 'date',
  dailySkips: 'id',
  todos: 'id',
  events: 'id',
  dailyAnswers: 'id',
  meta: 'key',
};

export interface StoredImage {
  id: string;
  blob: Blob;
  mime: string;
}

export interface MetaRecord {
  key: string;
  value: unknown;
}

export interface LifestyleDB {
  getAll<T>(store: StoreName): Promise<T[]>;
  get<T>(store: StoreName, key: string): Promise<T | undefined>;
  put<T>(store: StoreName, value: T): Promise<void>;
  delete(store: StoreName, key: string): Promise<void>;
  clear(store: StoreName): Promise<void>;
}

function cloneValue<T>(value: T): T {
  // 逐层复制普通对象/数组，保留 Blob/File 引用（Blob 不可变，无需深拷）。
  if (value instanceof Blob) return value;
  if (Array.isArray(value)) return value.map((item) => cloneValue(item)) as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      out[key] = cloneValue(item);
    }
    return out as T;
  }
  return value;
}

/** 内存实现：单元测试与浏览器 IndexedDB 不可用时的降级兜底（降级会在 UI 给出提示）。 */
export class MemoryLifestyleDB implements LifestyleDB {
  private stores = new Map<StoreName, Map<string, unknown>>();

  private of(store: StoreName): Map<string, unknown> {
    let map = this.stores.get(store);
    if (!map) {
      map = new Map();
      this.stores.set(store, map);
    }
    return map;
  }

  async getAll<T>(store: StoreName): Promise<T[]> {
    return [...this.of(store).values()].map((value) => cloneValue(value as T));
  }

  async get<T>(store: StoreName, key: string): Promise<T | undefined> {
    const value = this.of(store).get(key);
    return value === undefined ? undefined : cloneValue(value as T);
  }

  async put<T>(store: StoreName, value: T): Promise<void> {
    const key = (value as Record<string, unknown>)[STORE_KEY_PATHS[store]];
    if (typeof key !== 'string' || !key)
      throw new Error(`${store} 记录缺少主键 ${STORE_KEY_PATHS[store]}`);
    this.of(store).set(key, cloneValue(value));
  }

  async delete(store: StoreName, key: string): Promise<void> {
    this.of(store).delete(key);
  }

  async clear(store: StoreName): Promise<void> {
    this.of(store).clear();
  }
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB 请求失败'));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB 事务失败'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB 事务被中止'));
  });
}

/** 浏览器 IndexedDB 实现：每个业务实体独立 object store。 */
export class IndexedLifestyleDB implements LifestyleDB {
  private dbPromise: Promise<IDBDatabase> | null = null;

  constructor(
    private name = LIFESTYLE_DB_NAME,
    private version = LIFESTYLE_DB_VERSION,
  ) {}

  private open(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('当前环境不支持 IndexedDB'));
        return;
      }
      const req = indexedDB.open(this.name, this.version);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const [store, keyPath] of Object.entries(STORE_KEY_PATHS)) {
          if (!db.objectStoreNames.contains(store)) db.createObjectStore(store, { keyPath });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => db.close();
        resolve(db);
      };
      req.onerror = () => reject(req.error ?? new Error('打开本地数据库失败'));
      req.onblocked = () => reject(new Error('本地数据库被其他页面占用，请关掉旧标签页再试'));
    });
    return this.dbPromise;
  }

  async getAll<T>(store: StoreName): Promise<T[]> {
    const db = await this.open();
    const tx = db.transaction(store, 'readonly');
    return requestToPromise(tx.objectStore(store).getAll() as IDBRequest<T[]>);
  }

  async get<T>(store: StoreName, key: string): Promise<T | undefined> {
    const db = await this.open();
    const tx = db.transaction(store, 'readonly');
    const result = await requestToPromise(
      tx.objectStore(store).get(key) as IDBRequest<T | undefined>,
    );
    return result;
  }

  async put<T>(store: StoreName, value: T): Promise<void> {
    const db = await this.open();
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(value);
    await txDone(tx);
  }

  async delete(store: StoreName, key: string): Promise<void> {
    const db = await this.open();
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(key);
    await txDone(tx);
  }

  async clear(store: StoreName): Promise<void> {
    const db = await this.open();
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).clear();
    await txDone(tx);
  }

  async close(): Promise<void> {
    if (!this.dbPromise) return;
    try {
      const db = await this.dbPromise;
      db.close();
    } catch {
      // 没打开成功就不用关。
    }
    this.dbPromise = null;
  }
}