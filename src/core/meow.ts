// 猫叫：先用一段真猫叫录音（public/sounds/meow.ogg，约 14KB），拿不到或播放被拦就退回实时合成。
import { readCatSound } from './catStyle';

export type MeowKind = 'happy' | 'soft' | 'done' | 'night';

const BASE = import.meta.env.BASE_URL;
const FILE = `${BASE}sounds/meow.ogg`;

/** 每种状态的速度与音量：软一点的就放慢、压低。 */
const TONE: Record<MeowKind, { rate: number; volume: number }> = {
  happy: { rate: 1, volume: 0.5 },
  soft: { rate: 0.86, volume: 0.36 },
  done: { rate: 1.06, volume: 0.55 },
  night: { rate: 0.76, volume: 0.3 },
};

let el: HTMLAudioElement | null = null;
let recorderOk = true;
let last = 0;

function audioEl(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  try {
    if (!el) {
      el = new Audio(FILE);
      el.preload = 'auto';
    }
    return el;
  } catch {
    return null;
  }
}

function playFile(kind: MeowKind, pitch: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const node = audioEl();
    if (!node || !recorderOk) {
      reject(new Error('没有音频'));
      return;
    }
    const { rate, volume } = TONE[kind];
    try {
      node.pause();
      node.currentTime = 0;
      // 每次微调一点点速度和音高，连着叫几声不会像复读。
      node.playbackRate = rate * pitch * (0.97 + Math.random() * 0.06);
      node.volume = volume;
      node.onerror = () => {
        recorderOk = false;
        reject(new Error('音频读不了'));
      };
      const p = node.play();
      if (p && typeof p.then === 'function') p.then(resolve, reject);
      else resolve();
    } catch (error) {
      reject(error instanceof Error ? error : new Error('播放失败'));
    }
  });
}

// ── 兜底：用 WebAudio 合成，只在不带音频文件时用 ───────────────────
const SHAPES: Record<MeowKind, [number, number, number, number]> = {
  happy: [620, 940, 520, 0.34],
  soft: [430, 560, 380, 0.3],
  done: [700, 1080, 640, 0.42],
  night: [340, 470, 300, 0.38],
};

let ctx: AudioContext | null = null;

function audioCtx(): AudioContext | null {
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

function synth(kind: MeowKind, gainPeak: number, pitch: number): void {
  const ac = audioCtx();
  if (!ac) return;
  if (ac.state === 'suspended') void ac.resume();

  const [f0, f1, f2, dur] = SHAPES[kind];
  const t0 = ac.currentTime + 0.01;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  const filter = ac.createBiquadFilter();

  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(f0 * pitch, t0);
  osc.frequency.exponentialRampToValueAtTime(f1 * pitch, t0 + dur * 0.32);
  osc.frequency.exponentialRampToValueAtTime(f2 * pitch, t0 + dur * 0.92);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(2200, t0);
  filter.frequency.exponentialRampToValueAtTime(900, t0 + dur);
  filter.Q.value = 5;

  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(gainPeak, t0 + 0.045);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

/** 完成一件事、切低电量、收尾时叫一声；静音或浏览器不给声音时安静跳过。pitch 用来让每只猫有自己的音高。 */
export function meow(kind: MeowKind = 'happy', pitch = 1): void {
  if (!readCatSound()) return;
  const now = Date.now();
  if (now - last < 220) return;
  last = now;

  playFile(kind, pitch).catch(() => synth(kind, 0.13, pitch));
}

/** 设置页的试听按钮：不管静音开关，直接叫一声。 */
export function meowPreview(): void {
  playFile('happy', 1).catch(() => synth('happy', 0.13, 1));
}