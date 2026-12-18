// 用 WebAudio 现场合成一声短猫叫，不带音频文件，包体不涨。
import { readCatSound } from './catStyle';

export type MeowKind = 'happy' | 'soft' | 'done' | 'night';

/** 频率起点 → 中间 → 收尾，最后一个是时长（秒）。 */
const SHAPES: Record<MeowKind, [number, number, number, number]> = {
  happy: [620, 940, 520, 0.34],
  soft: [430, 560, 380, 0.3],
  done: [700, 1080, 640, 0.42],
  night: [340, 470, 300, 0.38],
};

let ctx: AudioContext | null = null;
let last = 0;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    ctx = ctx ?? new Ctor();
    return ctx;
  } catch {
    return null;
  }
}

/** 完成一件事、切低电量、收尾时叫一声；静音或浏览器不给音频时安静跳过。 */
export function meow(kind: MeowKind = 'happy'): void {
  if (!readCatSound()) return;
  const now = Date.now();
  if (now - last < 220) return;
  last = now;

  const ac = audio();
  if (!ac) return;
  if (ac.state === 'suspended') void ac.resume();

  const [f0, f1, f2, dur] = SHAPES[kind];
  const t0 = ac.currentTime + 0.01;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  const filter = ac.createBiquadFilter();

  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(f0, t0);
  osc.frequency.exponentialRampToValueAtTime(f1, t0 + dur * 0.32);
  osc.frequency.exponentialRampToValueAtTime(f2, t0 + dur * 0.92);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(2200, t0);
  filter.frequency.exponentialRampToValueAtTime(900, t0 + dur);
  filter.Q.value = 5;

  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(0.13, t0 + 0.045);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

/** 设置页的试听按钮：不管静音开关，直接叫一声。 */
export function meowPreview(): void {
  const ac = audio();
  if (!ac) return;
  const [f0, f1, f2, dur] = SHAPES.happy;
  const t0 = ac.currentTime + 0.01;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  const filter = ac.createBiquadFilter();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(f0, t0);
  osc.frequency.exponentialRampToValueAtTime(f1, t0 + dur * 0.32);
  osc.frequency.exponentialRampToValueAtTime(f2, t0 + dur * 0.92);
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(2200, t0);
  filter.frequency.exponentialRampToValueAtTime(900, t0 + dur);
  filter.Q.value = 5;
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(0.13, t0 + 0.045);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}