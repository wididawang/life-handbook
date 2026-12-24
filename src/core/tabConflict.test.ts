import { describe, expect, it } from 'vitest';
import { resolveRemote } from './tabConflict';

describe('resolveRemote', () => {
  it('adopts when there is no local pending edit', () => {
    expect(resolveRemote({ pending: false, localRaw: null, remoteRaw: '{"a":1}' })).toBe('adopt');
  });

  it('clears when the remote key is removed', () => {
    expect(resolveRemote({ pending: true, localRaw: '{"a":1}', remoteRaw: null })).toBe('clear');
  });

  it('keeps local and snapshots remote when both have edits', () => {
    expect(resolveRemote({ pending: true, localRaw: '{"a":2}', remoteRaw: '{"a":1}' })).toBe(
      'keep-local',
    );
  });

  it('adopts when the remote equals the pending edit', () => {
    expect(resolveRemote({ pending: true, localRaw: '{"a":1}', remoteRaw: '{"a":1}' })).toBe(
      'adopt',
    );
  });
});
