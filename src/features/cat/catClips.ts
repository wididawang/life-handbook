// 猫咪各状态对应的本地动画文件与帧区间：动画全部来自同一作者笔下的橘猫。
// companion-main.json 自带 markers，按段播放；其余三支是同作者的独立动作（见 docs/assets/cat-assets.md）。
import type { CatState } from './catEvents';
import type { CatMood } from '../../ui/cats';

/** 各状态对应的静态表情（减少动效或动画加载失败时用）。 */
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
  /** 相对 BASE_URL 的同源路径。 */
  file: string;
  /** [起始帧, 结束帧]，闭区间，按 60fps 记。 */
  segment: [number, number];
  loop: boolean;
}

export const CAT_CLIPS: Record<CatState, CatClip> = {
  idle: { file: 'cat/animations/companion-main.json', segment: [0, 99], loop: true },
  greet: { file: 'cat/animations/companion-greet.json', segment: [0, 419], loop: false },
  pet: { file: 'cat/animations/companion-pet.json', segment: [0, 239], loop: false },
  happy: { file: 'cat/animations/companion-happy.json', segment: [0, 190], loop: false },
  celebrate: { file: 'cat/animations/companion-happy.json', segment: [0, 299], loop: false },
  focus: { file: 'cat/animations/companion-main.json', segment: [100, 235], loop: true },
  sleep: { file: 'cat/animations/companion-main.json', segment: [631, 956], loop: true },
  empty: { file: 'cat/animations/companion-main.json', segment: [994, 1054], loop: true },
};

export const CAT_CLIP_FPS = 60;

/** 动画文件名（去重后用，预缓存清单也按这个核对）。 */
export const CAT_ANIMATION_FILES: string[] = [...new Set(Object.values(CAT_CLIPS).map((clip) => clip.file))];