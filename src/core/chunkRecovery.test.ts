import { describe, expect, it } from 'vitest';
import { decideChunkRecovery } from './chunkRecovery';

describe('decideChunkRecovery', () => {
  it('reloads once when online with a fresh version', () => {
    expect(decideChunkRecovery(true, '0.4.0', null)).toBe('reload');
    expect(decideChunkRecovery(true, '0.4.0', '0.3.27')).toBe('reload');
  });

  it('does not reload while offline', () => {
    expect(decideChunkRecovery(false, '0.4.0', null)).toBe('offline');
  });

  it('gives up when this version already reloaded once', () => {
    expect(decideChunkRecovery(true, '0.4.0', '0.4.0')).toBe('give-up');
  });
});
