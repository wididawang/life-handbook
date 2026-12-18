import { describe, expect, it } from 'vitest';
import { addOsTask, emptyLifeOs, setModuleEnabled } from './lifeos';
import { emptyState } from './schema';
import { exportBackup, importBackup } from './storage';

describe('importBackup', () => {
  it('accepts a backup exported by the app, including an empty one', () => {
    const result = importBackup(exportBackup(emptyState()));
    expect(result.ok).toBe(true);
  });

  it('refuses JSON that is not a handbook backup', () => {
    const result = importBackup('{"a":1}');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('备份缺少必要内容');
  });

  it('rejects wrong field types and reports a per-field overview', () => {
    const bad = importBackup(JSON.stringify({ days: [], tasks: {}, notes: [] }));
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error).toContain('不对');

    const state = emptyState();
    state.tasks.push({ id: 't1', t: '写周报', s: '09:00', e: '09:30' });
    const good = importBackup(exportBackup(state));
    expect(good.ok).toBe(true);
    if (good.ok) {
      expect(good.overview.tasks).toBe(1);
      expect(good.overview.days).toBe(0);
    }
  });

  it('refuses malformed JSON and non-object payloads', () => {
    expect(importBackup('[').ok).toBe(false);
    expect(importBackup('[1,2]').ok).toBe(false);
  });

  it('round-trips life OS data with backup files and still accepts old backups without it', () => {
    const os = addOsTask(setModuleEnabled(emptyLifeOs(), 'focus', true), { title: '背单词' });
    const result = importBackup(exportBackup(emptyState(), os));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.lifeOs?.modules.focus).toBe(true);
      expect(result.lifeOs?.tasks[0].title).toBe('背单词');
    }
    const old = importBackup(JSON.stringify(emptyState()));
    expect(old.ok).toBe(true);
    if (old.ok) expect(old.lifeOs).toBeUndefined();
  });
});
