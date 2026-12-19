// 猫咪伙伴各状态的素材：待着/专注/空着/打盹用实拍循环视频，招呼/被摸/开心/收工用实拍半身图 + CSS 微动效。
// 素材来源与许可见 docs/assets/cat-assets.md。
import type { CatState } from './catEvents';
import type { CatMood } from '../../ui/cats';

/** 各状态对应的静态表情（减少动效或视频加载失败时用）。 */
export const CAT_MOODS: Record<CatState, CatMood> = {
  idle: 'open',
  greet: 'happy',
  pet: 'happy',
  happy: 'happy',
  celebrate: 'happy',
  focus: 'calm',
  sleep: 'sleepy',
  empty: 'calm',
};

export interface CatClip {
  /** 静止时循环的实拍视频（相对 BASE_URL 的同源路径）；没有就只显示静态实拍图。 */
  video?: string;
  /** 视频首帧占位图。 */
  poster?: string;
  /** 静态实拍半身图，也用作视频加载中/失败时的兜底。 */
  photo: string;
  /** 静态图上的微动效，对应 cat.css 里的 keyframes。 */
  motion: 'breathe' | 'greet' | 'pet' | 'happy' | 'celebrate' | 'calm' | 'sleep';
  loop: boolean;
}

const ORANGE = 'cat/real/bust-orange.webp';

export const CAT_CLIPS: Record<CatState, CatClip> = {
  idle: { video: 'cat/video/companion-idle.mp4', poster: 'cat/video/companion-idle.webp', photo: ORANGE, motion: 'breathe', loop: true },
  greet: { photo: ORANGE, motion: 'greet', loop: false },
  pet: { photo: ORANGE, motion: 'pet', loop: false },
  happy: { photo: ORANGE, motion: 'happy', loop: false },
  celebrate: { photo: ORANGE, motion: 'celebrate', loop: false },
  focus: { video: 'cat/video/companion-idle.mp4', poster: 'cat/video/companion-idle.webp', photo: ORANGE, motion: 'calm', loop: true },
  sleep: { video: 'cat/video/companion-sleep.mp4', poster: 'cat/video/companion-sleep.webp', photo: ORANGE, motion: 'sleep', loop: true },
  empty: { video: 'cat/video/companion-idle.mp4', poster: 'cat/video/companion-idle.webp', photo: ORANGE, motion: 'breathe', loop: true },
};

/** 猫咪伙伴用到的全部素材文件（去重后用，预缓存清单和测试按这个核对）。 */
export const CAT_MEDIA_FILES: string[] = [
  ...new Set(
    Object.values(CAT_CLIPS).flatMap((clip) => [clip.video, clip.poster, clip.photo].filter((file): file is string => Boolean(file))),
  ),
];