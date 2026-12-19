// 会动的猫：有循环视频就播视频（静音、循环、滚出屏幕暂停），没有就显示实拍图 + CSS 微动效；取不到素材就退回静态猫图。
import { useCallback, useEffect, useRef, useState, type AnimationEvent, type KeyboardEvent, type ReactNode } from 'react';
import { onCatChange, readCatAnim } from '../core/catStyle';
import { meow } from '../core/meow';
import { CatFace, type CatMood, type CatTone } from './cats';
import './animated-cat.css';

interface Props {
  tone: CatTone;
  mood?: CatMood;
  size: number;
  /** 循环视频，相对 public 的路径（如 cat/video/intro-kitten.mp4）。不给就只显示实拍图。 */
  video?: string;
  /** 视频首帧占位图，相对 public 的路径。 */
  poster?: string;
  className?: string;
  /** 视频/图片还没到或拿不到时显示的静态内容。 */
  fallback?: ReactNode;
  label?: string;
  /** 点一下会弹起来晃一晃，再轻轻叫一声（受音效开关管）。 */
  pettable?: boolean;
}

const BASE = import.meta.env.BASE_URL;

function usePrefersReduced(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(query);
    const onChange = (): void => setReduced(media.matches);
    media.addEventListener?.('change', onChange);
    return () => media.removeEventListener?.('change', onChange);
  }, []);
  return reduced;
}

/** 循环播放；滚出屏幕自动暂停，回来接着播；pettable 时点一下会弹起来叫一声。 */
export function AnimatedCat({ tone, mood = 'open', size, video, poster, className = '', fallback, label = '猫', pettable = false }: Props) {
  const root = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [animOn, setAnimOn] = useState<boolean>(() => readCatAnim());
  const reduced = usePrefersReduced();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => onCatChange(() => setAnimOn(readCatAnim())), []);

  const wantVideo = Boolean(video) && animOn && !reduced;

  // 滚出屏幕就停，省电；回来再接着播。
  useEffect(() => {
    if (!wantVideo || failed) return;
    const el = videoRef.current;
    const host = root.current;
    if (!el || !host) return;
    let visible = true;
    const sync = (): void => {
      if (visible && !document.hidden) {
        const p = el.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } else {
        el.pause();
      }
    };
    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(
        (rows) => {
          for (const row of rows) visible = row.isIntersecting;
          sync();
        },
        { threshold: 0.1 },
      );
      io.observe(host);
    }
    document.addEventListener('visibilitychange', sync);
    sync();
    return () => {
      io?.disconnect();
      document.removeEventListener('visibilitychange', sync);
    };
  }, [wantVideo, failed]);

  // 换片或关掉再打开时，重新等首帧。
  useEffect(() => {
    setReady(false);
    setFailed(false);
  }, [video, animOn]);

  // 点一下：弹起来晃一晃，再轻轻叫一声；动画清掉后滑回原来的节奏。
  const handlePet = useCallback(() => {
    if (!pettable) return;
    meow('soft');
    const el = root.current;
    if (!el) return;
    el.classList.remove('is-pet');
    // 读一次布局，让动画能重新从头播。
    void el.offsetWidth;
    el.classList.add('is-pet');
  }, [pettable]);
  const handleKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    handlePet();
  };
  const handleAnimEnd = (event: AnimationEvent<HTMLDivElement>) => {
    if (event.animationName === 'ac-pet-hop') event.currentTarget.classList.remove('is-pet');
  };

  const still = fallback ?? <CatFace tone={tone} mood={mood} size={Math.round(size * 0.92)} />;
  const showVideo = wantVideo && !failed;

  return (
    <div
      ref={root}
      className={`ac ${showVideo ? 'ac-video' : 'ac-still'}${pettable ? ' ac-pet' : ''}${className ? ` ${className}` : ''}`}
      style={{ width: size, height: size }}
      role={pettable ? 'button' : 'img'}
      tabIndex={pettable ? 0 : undefined}
      aria-label={pettable ? `${label}，点一下会叫` : label}
      onClick={pettable ? handlePet : undefined}
      onKeyDown={pettable ? handleKey : undefined}
      onAnimationEnd={pettable ? handleAnimEnd : undefined}
    >
      {showVideo ? (
        <>
          <div className="ac-stage" data-ready={ready ? '1' : '0'} aria-hidden="true">
            <video
              ref={videoRef}
              className="ac-video-el"
              src={`${BASE}${video}`}
              poster={poster ? `${BASE}${poster}` : undefined}
              autoPlay
              muted
              loop
              playsInline
              preload="auto"
              disablePictureInPicture
              onLoadedData={() => setReady(true)}
              onCanPlay={() => setReady(true)}
              onError={() => setFailed(true)}
            />
          </div>
          {!ready && fallback ? <div className="ac-fallback">{fallback}</div> : null}
        </>
      ) : (
        <div className="ac-fallback ac-fallback-still">{still}</div>
      )}
    </div>
  );
}

export default AnimatedCat;