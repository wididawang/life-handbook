import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { commitImport, type ImportTransactionDeps } from './importTransaction';
import { applyPreferences } from './preferences';
import { addOsTask, emptyLifeOs, setModuleEnabled, type LifeOs } from './lifeos';
import { emptyState } from './schema';
import { exportBackup, importBackup, type ImportResult } from './storage';
import { STORAGE_KEYS, type LifeState } from './types';

interface Memory {
  stateRaw: string | null;
  photos: Map<string, string>;
  osRaw: string;
}

function makeDeps(
  mem: Memory,
  overrides: Partial<ImportTransactionDeps> = {},
): ImportTransactionDeps {
  const beforeState = mem.stateRaw ? (JSON.parse(mem.stateRaw) as LifeState) : emptyState();
  return {
    beforeState,
    saveState: (next) => {
      mem.stateRaw = JSON.stringify(next);
      return { local: 'saved', native: 'not-applicable' };
    },
    readPersistedState: () => mem.stateRaw,
    readPhoto: async (id) => mem.photos.get(id) ?? null,
    savePhoto: async (id, src) => {
      mem.photos.set(id, src);
    },
    removePhotoFile: async (id) => {
      mem.photos.delete(id);
    },
    saveLifeOs: (os) => {
      mem.osRaw = JSON.stringify(os);
      return true;
    },
    readLifeOs: () => JSON.parse(mem.osRaw) as LifeOs,
    ...overrides,
  };
}

function resultWith(
  photos: Record<string, string>,
  lifeOs?: LifeOs,
): Extract<ImportResult, { ok: true }> {
  const state = emptyState();
  state.notes['2026-12-18'] = [{ id: 'n1', hm: '10:00', tag: '记录', text: '导入' }];
  const raw = exportBackup(state, lifeOs ?? emptyLifeOs());
  const parsed = importBackup(JSON.stringify({ ...JSON.parse(raw), photos }));
  if (!parsed.ok) throw new Error(`bad fixture: ${parsed.error}`);
  return parsed;
}

const photoA = 'data:image/jpeg;base64,AAAA';
const photoB = 'data:image/jpeg;base64,BBBB';

// commitImport 会先预检 localStorage 容量，这里给一个够用的假存储。
const backing = new Map<string, string>();
beforeEach(() => {
  backing.clear();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => backing.get(key) ?? null,
      setItem: (key: string, value: string) => {
        backing.set(key, value);
      },
      removeItem: (key: string) => {
        backing.delete(key);
      },
    },
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('commitImport transaction', () => {
  it('writes photos, state and lifeOs on success', async () => {
    const mem: Memory = { stateRaw: null, photos: new Map(), osRaw: JSON.stringify(emptyLifeOs()) };
    const os = addOsTask(emptyLifeOs(), { title: '导入任务' });
    const result = await commitImport(resultWith({ p_abcdef1: photoA }, os), makeDeps(mem));
    expect(result.ok).toBe(true);
    expect(mem.photos.get('p_abcdef1')).toBe(photoA);
    expect(mem.stateRaw).toContain('导入');
    expect(JSON.parse(mem.osRaw).tasks[0].title).toBe('导入任务');
  });

  it('rolls back photos and leaves state untouched when a photo write fails', async () => {
    const mem: Memory = {
      stateRaw: null,
      photos: new Map([['p_abcdef1', 'old']]),
      osRaw: JSON.stringify(emptyLifeOs()),
    };
    const result = await commitImport(
      resultWith({ p_abcdef1: photoA, p_abcdef2: photoB }),
      makeDeps(mem, {
        savePhoto: async (id, src) => {
          if (id === 'p_abcdef2') throw new Error('disk full');
          mem.photos.set(id, src);
        },
      }),
    );
    expect(result.ok).toBe(false);
    expect(mem.photos.get('p_abcdef1')).toBe('old');
    expect(mem.photos.has('p_abcdef2')).toBe(false);
    expect(mem.stateRaw).toBeNull();
  });

  it('rolls back written photos when localStorage refuses to save', async () => {
    const mem: Memory = { stateRaw: null, photos: new Map(), osRaw: JSON.stringify(emptyLifeOs()) };
    const result = await commitImport(
      resultWith({ p_abcdef1: photoA }),
      makeDeps(mem, { saveState: () => ({ local: 'failed', native: 'not-applicable' }) }),
    );
    expect(result.ok).toBe(false);
    expect(mem.photos.has('p_abcdef1')).toBe(false);
    expect(mem.stateRaw).toBeNull();
  });

  it('restores the prior state and photos when read-back verification mismatches', async () => {
    const mem: Memory = {
      stateRaw: null,
      photos: new Map([['p_abcdef1', 'old']]),
      osRaw: JSON.stringify(emptyLifeOs()),
    };
    const deps = makeDeps(mem, {
      readPersistedState: () => JSON.stringify(emptyState()),
    });
    const result = await commitImport(resultWith({ p_abcdef1: photoA }), deps);
    expect(result.ok).toBe(false);
    expect(mem.photos.get('p_abcdef1')).toBe('old');
    expect(JSON.parse(mem.stateRaw ?? 'null')).toEqual(emptyState());
  });

  it('rolls back state, photos and lifeOs when lifeOs save fails', async () => {
    const previousOs = setModuleEnabled(emptyLifeOs(), 'mood', true);
    const mem: Memory = {
      stateRaw: JSON.stringify(emptyState()),
      photos: new Map([['p_abcdef1', 'old']]),
      osRaw: JSON.stringify(previousOs),
    };
    const nextOs = addOsTask(previousOs, { title: '新任务' });
    const result = await commitImport(
      resultWith({ p_abcdef1: photoA }, nextOs),
      makeDeps(mem, {
        saveLifeOs: (os) => {
          if (os.tasks.length) return false;
          mem.osRaw = JSON.stringify(os);
          return true;
        },
      }),
    );
    expect(result.ok).toBe(false);
    expect(mem.photos.get('p_abcdef1')).toBe('old');
    expect(JSON.parse(mem.stateRaw ?? 'null')).toEqual(emptyState());
    expect(JSON.parse(mem.osRaw)).toEqual(previousOs);
    expect(STORAGE_KEYS.life).toBe('lc_life_v1');
  });

  it('imports a backup carrying old cat fields without error and leaves old cat keys untouched', async () => {
    const oldCat = {
      version: 1,
      enabled: false,
      soundEnabled: true,
      volume: 80,
      updatedAt: 1700000000000,
    };
    const raw = JSON.parse(exportBackup(emptyState(), emptyLifeOs())) as Record<string, unknown>;
    raw.preferences = { theme: 'dark', catCompanion: oldCat, catLastGreetDay: '2026-12-19' };
    const parsed = importBackup(JSON.stringify(raw));
    if (!parsed.ok) throw new Error(parsed.error);
    backing.set('lc_cat_settings_v1', JSON.stringify({ volume: 60 }));
    backing.set('lc_cat_greeted_v1', '2026-12-01');
    const mem: Memory = { stateRaw: null, photos: new Map(), osRaw: JSON.stringify(emptyLifeOs()) };
    const result = await commitImport(parsed, makeDeps(mem, { applyPreferences }));
    expect(result.ok).toBe(true);
    expect(backing.get('lc_theme_v1')).toBe('dark');
    expect(JSON.parse(backing.get('lc_cat_settings_v1') ?? '{}').volume).toBe(60);
    expect(backing.get('lc_cat_greeted_v1')).toBe('2026-12-01');
  });

  it('rolls back to the exact original raw string when read-back verification mismatches', async () => {
    const base = emptyState();
    base.notes['2026-12-18'] = [{ id: 'n0', hm: '09:00', tag: '记录', text: '原始' }];
    const originalRaw = JSON.stringify(base);
    const mem: Memory = {
      stateRaw: originalRaw,
      photos: new Map(),
      osRaw: JSON.stringify(emptyLifeOs()),
    };
    const deps = makeDeps(mem, {
      beforeRaw: originalRaw,
      savePersistedRaw: (raw) => {
        mem.stateRaw = raw;
        return true;
      },
      readPersistedState: () => JSON.stringify(emptyState()),
    });
    const result = await commitImport(resultWith({ p_abcdef1: photoA }), deps);
    expect(result.ok).toBe(false);
    expect(mem.stateRaw).toBe(originalRaw);
    expect(mem.photos.has('p_abcdef1')).toBe(false);
  });

  it('falls back to beforeState when the raw rollback cannot be written', async () => {
    const base = emptyState();
    base.notes['2026-12-18'] = [{ id: 'n0', hm: '09:00', tag: '记录', text: '原始' }];
    const originalRaw = JSON.stringify(base);
    const mem: Memory = {
      stateRaw: originalRaw,
      photos: new Map(),
      osRaw: JSON.stringify(emptyLifeOs()),
    };
    const deps = makeDeps(mem, {
      beforeRaw: originalRaw,
      savePersistedRaw: () => false,
      readPersistedState: () => JSON.stringify(emptyState()),
    });
    const result = await commitImport(resultWith({ p_abcdef1: photoA }), deps);
    expect(result.ok).toBe(false);
    expect(JSON.parse(mem.stateRaw ?? 'null').notes['2026-12-18']?.[0]?.text).toBe('原始');
  });

  it('reports rollback failure instead of claiming success when both writes fail', async () => {
    const base = emptyState();
    base.notes['2026-12-18'] = [{ id: 'n0', hm: '09:00', tag: '记录', text: '原始' }];
    const originalRaw = JSON.stringify(base);
    const mem: Memory = {
      stateRaw: originalRaw,
      photos: new Map(),
      osRaw: JSON.stringify(emptyLifeOs()),
    };
    let writes = 0;
    const deps = makeDeps(mem, {
      beforeRaw: originalRaw,
      savePersistedRaw: () => false,
      readPersistedState: () => JSON.stringify(emptyState()),
      saveState: () => {
        writes += 1;
        if (writes > 1) throw new Error('disk full');
        mem.stateRaw = JSON.stringify(emptyState());
        return { local: 'saved', native: 'not-applicable' as const };
      },
    });
    const result = await commitImport(resultWith({ p_abcdef1: photoA }), deps);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain('回滚失败');
  });
});
