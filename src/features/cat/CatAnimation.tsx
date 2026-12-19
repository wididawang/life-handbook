// 猫咪动画台：按状态切本地 Lottie，播放器动态加载；失败退回静态猫，切走/不可见/被遮住就暂停或销毁。
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CAT_CLIPS } from './catClips';
import type { CatState } from './catEvents';

const BASE = import.meta.env.BASE_URL;

type LottieModule = typeof import('lottie-web/build/player/lottie_light');
type Player = ReturnType<LottieModule['default']['loadAnimation']>;

let lottiePromise: Promise<LottieModule> | null = null;
const textCache = new Map<string, Promise<string>>();

function loadLottie(): Promise<LottieModule> {
  lottiePromise = lottiePromise ?? import('lottie-web/build/player/lottie_light');
  return lottiePromise;
}

// 缓存原始 JSON 文本：lottie 播放时会改动画对象，每次从文本重新 parse 一份新对象给它，
// 比每次 JSON.parse(JSON.stringify(data)) 深拷贝整份对象便宜，也不用把解析好的对象常驻内存。
function loadClipText(file: string): Promise<string> {
  const hit = textCache.get(file);
  if (hit) return hit;
  const task = fetch(`${BASE}${file}`).then((res) => {
    if (!res.ok) throw new Error(`猫动画 ${res.status}`);
    return res.text();
  });
  textCache.set(file, task);
  // 失败了别把坏结果留在缓存里，下次事件还能再试。
  task.catch(() => textCache.delete(file));
  return task;
}

interface Props {
  state: CatState;
  size: number;
  /** 弹层打开或键盘弹起时暂停（由外层控制）。 */
  paused?: boolean;
  /** 加载中或失败时露出的静态猫。 */
  fallback?: ReactNode;
  className?: string;
}

export function CatAnimation({ state, size, paused = false, fallback = null, className = '' }: Props) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<Player | null>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const visibleRef = useRef(true);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');

  const sync = (): void => {
    const anim = playerRef.current;
    if (!anim) return;
    if (pausedRef.current || document.hidden || !visibleRef.current) anim.pause();
    else anim.play();
  };

  useEffect(() => {
    const clip = CAT_CLIPS[state];
    const host = hostRef.current;
    let alive = true;
    let item: Player | null = null;
    setStatus('loading');
    if (host) host.replaceChildren();

    (async () => {
      try {
        const [{ default: lottie }, text] = await Promise.all([loadLottie(), loadClipText(clip.file)]);
        if (!alive || !host) return;
        const anim = lottie.loadAnimation({
          container: host,
          renderer: 'svg',
          loop: clip.loop,
          autoplay: false,
          // 每次从缓存文本 parse 一份新对象：状态来回切不会互相污染。
          animationData: JSON.parse(text) as object,
          initialSegment: clip.segment,
          rendererSettings: { preserveAspectRatio: 'xMidYMid meet', progressiveLoad: true },
        });
        item = anim;
        playerRef.current = anim;
        anim.play();
        if (pausedRef.current || document.hidden || !visibleRef.current) anim.pause();
        if (alive) setStatus('ready');
      } catch {
        if (alive) setStatus('failed');
      }
    })();

    return () => {
      alive = false;
      if (playerRef.current === item) playerRef.current = null;
      item?.destroy();
    };
  }, [state]);

  useEffect(() => {
    sync();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, status]);

  useEffect(() => {
    const host = rootRef.current;
    document.addEventListener('visibilitychange', sync);
    let io: IntersectionObserver | null = null;
    if (host && typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(
        (rows) => {
          for (const row of rows) visibleRef.current = row.isIntersecting;
          sync();
        },
        { threshold: 0.1 },
      );
      io.observe(host);
    }
    return () => {
      document.removeEventListener('visibilitychange', sync);
      io?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={rootRef}
      className={`cat-anim${className ? ` ${className}` : ''}`}
      style={{ width: size, height: size }}
    >
      <div ref={hostRef} className="cat-anim-stage" data-status={status} aria-hidden="true" />
      {status !== 'ready' && fallback ? <div className="cat-anim-fallback">{fallback}</div> : null}
    </div>
  );
}

export default CatAnimation;