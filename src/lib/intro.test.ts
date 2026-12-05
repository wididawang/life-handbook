import { describe, expect, it } from 'vitest';
import { INTRO_VERSION, shouldShowIntro } from './intro';

describe('shouldShowIntro', () => {
  it('shows on a first visit', () => {
    expect(shouldShowIntro(null)).toBe(true);
  });

  it('stays hidden after the same version has been seen', () => {
    expect(shouldShowIntro(INTRO_VERSION)).toBe(false);
  });

  it('shows again when the version changes', () => {
    expect(shouldShowIntro('older-version')).toBe(true);
  });
});
