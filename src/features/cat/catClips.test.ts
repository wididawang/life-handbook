import { describe, expect, it } from 'vitest';
import { CAT_ANIMATION_FILES, CAT_CLIPS, CAT_CLIP_FPS, CAT_MOODS } from './catClips';
import { CAT_REACTIONS, type CatState } from './catEvents';

const STATES: CatState[] = ['idle', 'greet', 'pet', 'happy', 'celebrate', 'focus', 'sleep', 'empty'];

describe('catClips', () => {
  it('has a clip and a static mood for every state, and nothing else', () => {
    expect(Object.keys(CAT_CLIPS).sort()).toEqual([...STATES].sort());
    expect(Object.keys(CAT_MOODS).sort()).toEqual([...STATES].sort());
  });

  it('uses local same-origin files only, inside the precached cat folder', () => {
    for (const file of CAT_ANIMATION_FILES) {
      expect(file.startsWith('cat/animations/')).toBe(true);
      expect(file.endsWith('.json')).toBe(true);
      expect(file).not.toMatch(/^https?:|^\/\//);
    }
    expect(CAT_ANIMATION_FILES).toHaveLength(4);
    expect(new Set(CAT_ANIMATION_FILES).size).toBe(CAT_ANIMATION_FILES.length);
  });

  it('segments are ordered and cover exactly the expected markers in companion-main', () => {
    // 与 docs/assets/cat-assets.md 里的 markers 对应，改一处就得两边一起改。
    expect(CAT_CLIPS.idle.segment).toEqual([0, 99]);
    expect(CAT_CLIPS.focus.segment).toEqual([100, 235]);
    expect(CAT_CLIPS.sleep.segment).toEqual([631, 956]);
    expect(CAT_CLIPS.empty.segment).toEqual([994, 1054]);
    for (const state of STATES) {
      const [start, end] = CAT_CLIPS[state].segment;
      expect(Number.isInteger(start)).toBe(true);
      expect(Number.isInteger(end)).toBe(true);
      expect(start).toBeGreaterThanOrEqual(0);
      expect(end).toBeGreaterThan(start);
      if (CAT_CLIPS[state].loop) {
        // 循环段不能长过 60 秒，免得一个片段把整段动画都吞进去。
        expect((end - start) / CAT_CLIP_FPS).toBeLessThan(60);
      }
    }
  });

  it('loops only the resting states; actions and celebrations play once', () => {
    expect(CAT_CLIPS.idle.loop).toBe(true);
    expect(CAT_CLIPS.focus.loop).toBe(true);
    expect(CAT_CLIPS.sleep.loop).toBe(true);
    expect(CAT_CLIPS.empty.loop).toBe(true);
    for (const once of ['greet', 'pet', 'happy', 'celebrate'] as CatState[]) {
      expect(CAT_CLIPS[once].loop).toBe(false);
    }
  });

  it('every state a reaction can reach has a clip', () => {
    for (const reaction of Object.values(CAT_REACTIONS)) {
      expect(CAT_CLIPS[reaction.state]).toBeDefined();
    }
  });
});