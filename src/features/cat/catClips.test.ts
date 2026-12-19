import { describe, expect, it } from 'vitest';
import { CAT_CLIPS, CAT_MEDIA_FILES, CAT_MOODS } from './catClips';
import { CAT_REACTIONS, type CatState } from './catEvents';

const STATES: CatState[] = ['idle', 'greet', 'pet', 'happy', 'celebrate', 'focus', 'sleep', 'empty'];

describe('catClips', () => {
  it('has a clip and a static mood for every state, and nothing else', () => {
    expect(Object.keys(CAT_CLIPS).sort()).toEqual([...STATES].sort());
    expect(Object.keys(CAT_MOODS).sort()).toEqual([...STATES].sort());
  });

  it('uses local same-origin files only, inside the precached cat folder', () => {
    for (const file of CAT_MEDIA_FILES) {
      expect(file.startsWith('cat/')).toBe(true);
      expect(file).toMatch(/\.(mp4|webp)$/);
      expect(file).not.toMatch(/^https?:|^\/\//);
    }
    // 2 条循环视频 + 2 张视频首帧 + 1 张半身图。
    expect(CAT_MEDIA_FILES).toHaveLength(5);
    expect(new Set(CAT_MEDIA_FILES).size).toBe(CAT_MEDIA_FILES.length);
    expect(CAT_MEDIA_FILES.filter((file) => file.endsWith('.mp4'))).toHaveLength(2);
  });

  it('resting states loop a real video, actions show a still photo with a one-shot motion', () => {
    for (const resting of ['idle', 'focus', 'sleep', 'empty'] as CatState[]) {
      const clip = CAT_CLIPS[resting];
      expect(clip.loop).toBe(true);
      expect(clip.video).toMatch(/^cat\/video\/.+\.mp4$/);
      expect(clip.poster).toMatch(/^cat\/video\/.+\.webp$/);
    }
    expect(CAT_CLIPS.idle.video).toBe(CAT_CLIPS.focus.video);
    expect(CAT_CLIPS.sleep.video).not.toBe(CAT_CLIPS.idle.video);
    for (const once of ['greet', 'pet', 'happy', 'celebrate'] as CatState[]) {
      const clip = CAT_CLIPS[once];
      expect(clip.loop).toBe(false);
      expect(clip.video).toBeUndefined();
      expect(clip.photo).toMatch(/^cat\/real\/.+\.webp$/);
    }
  });

  it('every state a reaction can reach has a clip', () => {
    for (const reaction of Object.values(CAT_REACTIONS)) {
      expect(CAT_CLIPS[reaction.state]).toBeDefined();
    }
  });
});