import { describe, expect, it } from 'vitest';
import { fixEnd, partOf } from './plan';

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

describe('partOf', () => {
  it('puts the morning in the am part', () => {
    expect(partOf('00:00')).toBe('am');
    expect(partOf('08:30')).toBe('am');
    expect(partOf('11:59')).toBe('am');
  });

  it('moves the afternoon at noon sharp', () => {
    expect(partOf('12:00')).toBe('pm');
    expect(partOf('17:59')).toBe('pm');
  });

  it('moves the evening at six sharp', () => {
    expect(partOf('18:00')).toBe('night');
    expect(partOf('23:59')).toBe('night');
  });

  it('still answers when the clock is malformed', () => {
    expect(partOf('')).toBe('am');
  });
});
