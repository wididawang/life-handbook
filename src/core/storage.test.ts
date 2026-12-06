import { describe, expect, it } from 'vitest';
import { emptyState } from './schema';
import { exportBackup, importBackup } from './storage';

describe('importBackup', () => {
  it('accepts a backup exported by the app, including an empty one', () => {
    const result = importBackup(exportBackup(emptyState()));
    expect(result.ok).toBe(true);
  });

  it('refuses JSON that is not a handbook backup', () => {
    expect(importBackup('{"a":1}')).toEqual({
      ok: false,
      error: '这份文件里没有手帐数据，先确认选对了文件。',
    });
  });

  it('refuses malformed JSON and non-object payloads', () => {
    expect(importBackup('[').ok).toBe(false);
    expect(importBackup('[1,2]').ok).toBe(false);
  });
});
