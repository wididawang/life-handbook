// 猫咪伙伴的舞台：静止状态循环播实拍视频，动作状态显示实拍半身图 + CSS 微动效。
// 失败或加载中退回静态猫脸；弹层打开、切到后台、滚出屏幕时暂停。
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CAT_CLIPS } from './catClips';
import type { CatState } from './catEvents';

const BASE = import.meta.env.BASE_URL;

interface Props {
  state: CatState;
  size: number;
  /** 弹层打开或键盘弹起时暂停（由外层控制）。 */
  paused?: boolean;
  /** 加载中或失败时露出的静态猫。 */
  fallback?: ReactNode;
  className?: string;
}

type Status = 'loading' | 'ready' | 'failed';

export function CatAnimation({ state, size, paused = false, fallback = null, className = '' }: Props) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const visibleRef = useRef(true);
  const look = CAT_CLIPS[state];
  const [status, setStatus] = useState<Status>(() => (look.video ? 'loading' : 'ready'));

  // 换片：有视频就重新等首帧，换成静态图就直接算就绪。
  useEffect(() => {
    setStatus(look.video ? 'loading' : 'ready');
  }, [look.video]);

  // 弹层打开、切后台、滚出屏幕时暂停视频；回来后接着播。
  const sync = (): void => {
    const el = videoRef.current;
    if (!el) return;
    if (pausedRef.current || document.hidden || !visibleRef.current) {
      el.pause();
      return;
    }
    const p = el.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  };

  useEffect(() => {
    sync();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, state, status]);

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

  const showFallback = status !== 'ready' && Boolean(fallback);

  return (
    <div
      ref={rootRef}
      className={`cat-anim${className ? ` ${className}` : ''}`}
      style={{ width: size, height: size }}
      data-paused={paused ? '1' : undefined}
    >
      <div className="cat-anim-stage" data-kind={look.video ? 'video' : 'photo'} data-status={status} aria-hidden="true">
        {look.video ? (
          <video
            key={look.video}
            ref={videoRef}
            className="cat-anim-video"
            src={`${BASE}${look.video}`}
            poster={look.poster ? `${BASE}${look.poster}` : undefined}
            muted
            loop
            playsInline
            preload="auto"
            disablePictureInPicture
            tabIndex={-1}
            onLoadedData={() => setStatus('ready')}
            onCanPlay={() => setStatus('ready')}
            onError={() => setStatus('failed')}
          />
        ) : (
          <img
            key={look.photo}
            className="cat-anim-photo"
            data-motion={look.motion}
            src={`${BASE}${look.photo}`}
            alt=""
            draggable={false}
            decoding="async"
            onLoad={() => setStatus('ready')}
            onError={() => setStatus('failed')}
          />
        )}
      </div>
      {showFallback ? <div className="cat-anim-fallback">{fallback}</div> : null}
    </div>
  );
}

export default CatAnimation;