import { describe, expect, it } from 'vitest';
import { fixEnd } from './plan';

describe('fixEnd', () => {
  it('leaves a valid range alone', () => {
    expect(fixEnd('09:00', '09:30')).toEqual({ e: '09:30', fixed: false });
  });

  it('adds 30 minutes when the end is not after the start', () => {
    expect(fixEnd('09:00', '00:00')).toEqual({ e: '09:30', fixed: true });
    expect(fixEnd('09:00', '08:59')).toEqual({ e: '09:30', fixed: true });
  });

  it('never wraps past midnight', () => {
    expect(fixEnd('23:50', '00:00')).toEqual({ e: '23:59', fixed: true });
    expect(fixEnd('23:50', '23:50')).toEqual({ e: '23:59', fixed: true });
  });
});
