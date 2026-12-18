// 会动的猫：从 public/cats 里取 Lottie 动画，播放器按需加载，取不到就退回静态图标。
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { readCatAnim } from '../core/catStyle';
import './animated-cat.css';

export type CatClip = 'cat2' | 'cat3';

interface Props {
  clip: CatClip;
  size: number;
  /** 猫在画面里占得比较小，默认放大一点填满，1 是不裁。 */
  zoom?: number;
  className?: string;
  /** 动画还没到、或者拿不到动画时显示的静态猫。 */
  fallback?: ReactNode;
  label?: string;
}

const BASE = import.meta.env.BASE_URL;

// 同一个动画只取一次、播放器只加载一次；空状态一屏可能挂好几个。
const dataCache = new Map<CatClip, Promise<object>>();
type LottieModule = typeof import('lottie-web/build/player/lottie_light');
let lottiePromise: Promise<LottieModule> | null = null;

function loadData(clip: CatClip): Promise<object> {
  const hit = dataCache.get(clip);
  if (hit) return hit;
  const task = fetch(`${BASE}cats/${clip}.json`).then((res) => {
    if (!res.ok) throw new Error(`动画 ${res.status}`);
    return res.json() as Promise<object>;
  });
  dataCache.set(clip, task);
  return task;
}

function loadLottie(): Promise<LottieModule> {
  lottiePromise = lottiePromise ?? import('lottie-web/build/player/lottie_light');
  return lottiePromise;
}

/** 动画只播一次：进场那只会先探头再缩回，循环会显得抽风，所以默认单次 + 停住。 */
export function AnimatedCat({ clip, size, zoom = 1.18, className = '', fallback = null, label = '猫' }: Props) {
  const box = useRef<HTMLDivElement | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!readCatAnim()) return;
    const host = box.current;
    if (!host) return;

    let alive = true;
    let anim: { destroy: () => void } | null = null;
    let observer: IntersectionObserver | null = null;

    (async () => {
      try {
        const [{ default: lottie }, data] = await Promise.all([loadLottie(), loadData(clip)]);
        if (!alive) return;

        const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const item = lottie.loadAnimation({
          container: host,
          renderer: 'svg',
          loop: true,
          autoplay: !reduce,
          animationData: data,
          rendererSettings: { preserveAspectRatio: 'xMidYMid meet', progressiveLoad: true },
        });
        anim = item;
        setReady(true);

        // 滚出屏幕就停，省电；回来再接着播。
        if (!reduce && typeof IntersectionObserver !== 'undefined') {
          const io = new IntersectionObserver(
            (rows) => {
              for (const row of rows) {
                if (row.isIntersecting) item.play();
                else item.pause();
              }
            },
            { threshold: 0.1 },
          );
          io.observe(host);
          observer = io;
        }
      } catch {
        if (alive) setFailed(true);
      }
    })();

    return () => {
      alive = false;
      observer?.disconnect();
      anim?.destroy();
    };
  }, [clip]);

  return (
    <div
      className={`ac ${className}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label={label}
    >
      {/* 播放台一直在，动画好了就盖住回落图；这样 ref 不会因为等动画而拿不到。 */}
      <div
        className="ac-stage"
        ref={box}
        style={{ transform: `scale(${zoom})`, opacity: failed ? 0 : ready ? 1 : 0 }}
        aria-hidden="true"
      />
      {(!ready || failed) && fallback ? <div className="ac-fallback">{fallback}</div> : null}
    </div>
  );
}

export default AnimatedCat;