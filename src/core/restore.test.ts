import { describe, expect, it } from 'vitest';
import { checksumText } from './checksum';
import { decideRestore } from './restore';
import { emptyState, normalizeState } from './schema';

const valid = JSON.stringify(emptyState());
const validWithTask = JSON.stringify(
  normalizeState({ tasks: [{ id: 't1', t: '写周报', s: '09:00', e: '09:30' }] }).state,
);

describe('decideRestore', () => {
  it('uses local when both copies are valid', () => {
    const result = decideRestore(validWithTask, valid);
    expect(result.status).toBe('restored');
    expect(result.use).toBe('local');
    expect(result.state?.tasks[0].id).toBe('t1');
    expect(result.mirrorLocal).toBeTruthy();
    expect(result.writeLocal).toBeUndefined();
  });

  it('falls back to disk when local is corrupt and asks to rewrite local', () => {
    const result = decideRestore('{broken', validWithTask);
    expect(result.status).toBe('restored');
    expect(result.use).toBe('disk');
    expect(result.writeLocal).toBeTruthy();
    expect(result.snapshotLocal).toBe('{broken');
    expect(result.warnings.some((w) => w.includes('磁盘'))).toBe(true);
  });

  it('keeps local and marks disk snapshot when disk is corrupt', () => {
    const result = decideRestore(validWithTask, 'not-json');
    expect(result.status).toBe('restored');
    expect(result.use).toBe('local');
    expect(result.snapshotDisk).toBe('not-json');
    expect(result.mirrorLocal).toBeTruthy();
  });

  it('returns empty only when both sides are blank', () => {
    expect(decideRestore(null, '').status).toBe('empty');
    expect(decideRestore(undefined, undefined).status).toBe('empty');
  });

  it('fails and keeps both snapshots when both sides are unreadable', () => {
    const result = decideRestore('{"days":[]}', '{oops');
    expect(result.status).toBe('failed');
    expect(result.use).toBe('none');
    expect(result.state).toBeUndefined();
    expect(result.snapshotLocal).toBe('{"days":[]}');
    expect(result.snapshotDisk).toBe('{oops');
  });

  it('prefers the copy matching last-saved checksum when both are valid', () => {
    const meta = { version: 1, revision: 3, savedAt: 1, checksum: checksumText(validWithTask) };
    const result = decideRestore(valid, validWithTask, meta);
    expect(result.status).toBe('restored');
    expect(result.use).toBe('disk');
    expect(result.state?.tasks[0].id).toBe('t1');
    expect(result.writeLocal).toContain('写周报');
    expect(result.snapshotLocal).toBe(valid);
    expect(result.mirrorLocal).toBeUndefined();
  });

  it('keeps local and asks to mirror when only local matches checksum', () => {
    const meta = { version: 1, revision: 3, savedAt: 1, checksum: checksumText(validWithTask) };
    const result = decideRestore(validWithTask, valid, meta);
    expect(result.use).toBe('local');
    expect(result.mirrorLocal).toBeTruthy();
    expect(result.warnings.some((w) => w.includes('磁盘'))).toBe(true);
  });

  it('falls back to local when metadata is missing or neither copy matches', () => {
    expect(decideRestore(validWithTask, valid, null).use).toBe('local');
    const stale = { version: 1, revision: 1, savedAt: 1, checksum: 'deadbeef' };
    expect(decideRestore(valid, validWithTask, stale).use).toBe('local');
  });
});
