import { describe, expect, it } from 'vitest';
import { QUOTES, quoteOf } from './quotes';

describe('每日一句', () => {
  it('同一天永远同一句', () => {
    expect(quoteOf('2026-12-04')).toEqual(quoteOf('2026-12-04'));
  });

  it('相邻日期会换文案', () => {
    const texts = new Set(
      ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'].map((key) => quoteOf(key).text),
    );
    expect(texts.size).toBeGreaterThan(1);
  });

  it('文案不重复且都非空', () => {
    expect(new Set(QUOTES.map((item) => item.text)).size).toBe(QUOTES.length);
    expect(QUOTES.every((item) => item.text.trim().length > 0)).toBe(true);
  });
});
