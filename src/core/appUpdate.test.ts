import { afterEach, describe, expect, it, vi } from 'vitest';
import { describe as describeError, isNewer, normalizeHash, pickFastest } from './appUpdate';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('isNewer', () => {
  it('compares numeric core segments', () => {
    expect(isNewer('0.3.10', '0.3.9')).toBe(true);
    expect(isNewer('0.5.1', '0.5.1')).toBe(false);
    expect(isNewer('0.5.0', '0.5.1')).toBe(false);
  });

  it('treats prerelease as older than the same stable version', () => {
    expect(isNewer('0.5.1-beta.1', '0.5.1')).toBe(false);
    expect(isNewer('0.5.1', '0.5.1-beta.1')).toBe(true);
    expect(isNewer('0.5.2', '0.5.1-beta.1')).toBe(true);
  });

  it('orders prerelease identifiers numerically', () => {
    expect(isNewer('0.5.1-beta.10', '0.5.1-beta.2')).toBe(true);
    expect(isNewer('0.5.1-beta.2', '0.5.1-beta.10')).toBe(false);
  });

  it('accepts a v prefix and rejects malformed input', () => {
    expect(isNewer('v0.6.0', '0.5.1')).toBe(true);
    expect(isNewer('not-a-version', '0.5.1')).toBe(false);
    expect(isNewer('0.5.1', '')).toBe(false);
  });
});

describe('normalizeHash', () => {
  const hash = 'a'.repeat(64);

  it('strips sha256 prefix, trims and uppercases', () => {
    expect(normalizeHash(`sha256:${hash}`)).toBe(hash.toUpperCase());
    expect(normalizeHash(`  ${hash}  `)).toBe(hash.toUpperCase());
  });

  it('rejects empty and wrong-length values', () => {
    expect(normalizeHash(undefined)).toBeUndefined();
    expect(normalizeHash('abc123')).toBeUndefined();
    expect(normalizeHash('g'.repeat(64))).toBeUndefined();
  });
});

describe('describe errors', () => {
  it('maps common failures to readable messages', () => {
    expect(describeError(new Error('request timed out'))).toBe('连接超时');
    expect(describeError(new Error('Unable to resolve host'))).toBe('网络连不上');
    expect(describeError(new Error('HTTP 404 not found'))).toBe('文件不存在');
    expect(describeError(new Error('something odd'))).toBe('something odd');
    expect(describeError(42)).toBe('未知原因');
  });
});

describe('pickFastest', () => {
  it('puts the fastest reachable source first and non-range sources last', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === 'slow') {
        await new Promise((resolve) => setTimeout(resolve, 30));
        return { status: 206, blob: async () => ({ size: 9000 }) };
      }
      if (url === 'fast') {
        return { status: 206, blob: async () => ({ size: 9000 }) };
      }
      return { status: 200, body: { cancel: async () => undefined } };
    });
    vi.stubGlobal('fetch', fetchMock);
    const result = await pickFastest(['slow', 'fast', 'whole']);
    expect(result.order[0]).toBe('fast');
    expect(result.order[1]).toBe('slow');
    expect(result.order[2]).toBe('whole');
  });
});
