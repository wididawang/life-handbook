import { describe, expect, it } from 'vitest';
import { addOsTask, emptyLifeOs } from './lifeos';
import { decideOsRestore, packOsMirror, unpackOsMirror } from './lifeosMirror';

describe('lifeos mirror', () => {
  it('round-trips a life OS mirror', () => {
    const os = addOsTask(emptyLifeOs(), { title: '写周报' });
    const packed = packOsMirror(os, 1234);
    const parsed = unpackOsMirror(packed);
    expect(parsed?.savedAt).toBe(1234);
    expect(parsed?.lifeOs.tasks[0].title).toBe('写周报');
  });

  it('returns null for broken or empty text', () => {
    expect(unpackOsMirror('{broken')).toBeNull();
    expect(unpackOsMirror('')).toBeNull();
    expect(unpackOsMirror('{"foo":1}')).toBeNull();
  });

  it('accepts a legacy bare LifeOs object', () => {
    const os = addOsTask(emptyLifeOs(), { title: '旧数据' });
    const parsed = unpackOsMirror(JSON.stringify(os));
    expect(parsed?.savedAt).toBe(0);
    expect(parsed?.lifeOs.tasks[0].title).toBe('旧数据');
  });

  it('uses local when both sides are valid', () => {
    const local = addOsTask(emptyLifeOs(), { title: '本地' });
    const disk = packOsMirror(addOsTask(emptyLifeOs(), { title: '磁盘' }));
    const result = decideOsRestore(JSON.stringify(local), disk);
    expect(result.status).toBe('restored');
    expect(result.use).toBe('local');
    expect(result.os?.tasks[0].title).toBe('本地');
  });

  it('falls back to disk when local is corrupt and keeps a snapshot', () => {
    const disk = packOsMirror(addOsTask(emptyLifeOs(), { title: '救回来' }));
    const result = decideOsRestore('{broken', disk);
    expect(result.status).toBe('restored');
    expect(result.use).toBe('disk');
    expect(result.os?.tasks[0].title).toBe('救回来');
    expect(result.writeLocal).toContain('救回来');
    expect(result.snapshotLocal).toBe('{broken');
  });

  it('keeps local and asks to rewrite disk when disk is corrupt', () => {
    const local = addOsTask(emptyLifeOs(), { title: '留着' });
    const result = decideOsRestore(JSON.stringify(local), '{broken');
    expect(result.status).toBe('restored');
    expect(result.use).toBe('local');
    expect(result.mirrorLocal).toBe(true);
    expect(result.snapshotDisk).toBe('{broken');
  });

  it('fails with snapshots when both sides are corrupt', () => {
    const result = decideOsRestore('{local', '{disk');
    expect(result.status).toBe('failed');
    expect(result.use).toBe('none');
    expect(result.snapshotLocal).toBe('{local');
    expect(result.snapshotDisk).toBe('{disk');
  });

  it('reports empty when neither side has data', () => {
    expect(decideOsRestore(null, null).status).toBe('empty');
    expect(decideOsRestore('', '').status).toBe('empty');
  });
});
