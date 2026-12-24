// 启动动画：播放冷却塔项目同款 4K 60fps 原版影片（aemeath_startup.mp4，7.5 秒），
// 手机竖屏/小屏改播同一影片的 1080p H.264 版本；若视频被 iOS 自动播放策略拦截、解码失败或迟迟未开播，
// 自动切到由同一影片抽帧生成的 Canvas 逐帧动画（15fps / 114 帧），保证 iPhone 主屏幕 PWA 也能看到完整动画。
// 原片烧录的标题与左下提示由遮罩盖掉，再叠加「生活手账」等可配置文字；其余画面保持原样。
// 点击任意处、Esc、播放结束都走同一个 finish 出口；加载失败、解码异常、硬超时都直接放行到业务界面。
import { Component, useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { loadBootConfig, type BootConfig } from './bootConfig';
import { APP_VERSION } from '../core/version';
import './boot-splash.css';

/** 原片 7.5 秒，按倍速换算兜底超时 */
const CLIP_DURATION_S = 7.5;
/** 逐帧动画：与 public/boot/boot-frames-*.jpg 的抽帧规格一致 */
const FRAME_FPS = 20;
const FRAME_TOTAL = 151;
const FRAME_W = 480;
const FRAME_H = 270;
const SHEET_COLS = 5;
const FRAME_PER_SHEET = 60;
const FRAME_SHEETS = ['boot-frames-1.jpg', 'boot-frames-2.jpg', 'boot-frames-3.jpg'];

/** 手机/小屏直接走逐帧 Canvas，不依赖浏览器视频自动播放；桌面仍播 4K 原片视频。 */
function isSmallScreen(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(max-width: 1024px)').matches
  );
}

function pickVideoSrc(): string {
  return `${import.meta.env.BASE_URL}boot/aemeath_startup.mp4`;
}

interface Props {
  onDone: () => void;
}

function SplashInner({ onDone }: Props) {
  const [config] = useState<BootConfig>(loadBootConfig);
  const [leaving, setLeaving] = useState(false);
  const [frameMode] = useState<boolean>(() => isSmallScreen());
  const [fallback, setFallback] = useState<boolean>(() => isSmallScreen());
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const endedRef = useRef(false);
  const doneCalledRef = useRef(false);
  const exitTimerRef = useRef(0);
  const videoStartedRef = useRef(false);
  const fallbackStartedRef = useRef(false);

  const exitMs = config.exitMs;
  const skipActive = config.enabled;

  // 点击、Esc、播放结束、异常、超时都走这一个出口：只执行一次，清理旧定时器后再淡出。
  const finish = useCallback(() => {
    if (endedRef.current) return;
    endedRef.current = true;
    setLeaving(true);
    window.clearTimeout(exitTimerRef.current);
    exitTimerRef.current = window.setTimeout(() => {
      if (doneCalledRef.current) return;
      doneCalledRef.current = true;
      doneRef.current();
    }, exitMs);
  }, [exitMs]);

  // 视频被拦截/失败时的兜底：暂停视频并显示逐帧 Canvas。
  const startFallback = useCallback(() => {
    if (fallbackStartedRef.current || endedRef.current) return;
    fallbackStartedRef.current = true;
    const video = hostRef.current?.querySelector('video');
    if (video) {
      try {
        video.pause();
      } catch {
        // 忽略暂停失败
      }
    }
    setFallback(true);
  }, []);

  // 卸载时清掉淡出定时器，避免卸载后继续回调父组件。
  useEffect(
    () => () => {
      window.clearTimeout(exitTimerRef.current);
    },
    [],
  );

  // 关闭动画：直接进入业务界面。
  useEffect(() => {
    if (skipActive) return;
    if (endedRef.current) return;
    endedRef.current = true;
    if (doneCalledRef.current) return;
    doneCalledRef.current = true;
    doneRef.current();
  }, [skipActive]);

  // 播放原片：监听 ended / error，任何加载或解码失败都切到逐帧兜底；二次挂载会重新播放。
  // 手机/小屏不走视频（直接 Canvas 逐帧），避免 iOS 主屏幕 PWA 的视频自动播放限制。
  useEffect(() => {
    if (!skipActive || frameMode) return;
    const video = hostRef.current?.querySelector('video') ?? null;
    if (!video) return;
    let cancelled = false;
    const onEnded = (): void => finish();
    const onError = (): void => {
      if (!cancelled) startFallback();
    };
    const onPlaying = (): void => {
      videoStartedRef.current = true;
    };
    const applyRate = (): void => {
      try {
        video.playbackRate = config.playbackRate;
      } catch {
        // 个别环境下设置倍速失败不影响正常播放
      }
    };
    const tryPlay = (): void => {
      if (cancelled || endedRef.current || fallbackStartedRef.current) return;
      applyRate();
      try {
        const played = video.play();
        if (played && typeof played.catch === 'function') {
          void played.catch((err: DOMException) => {
            if (cancelled || endedRef.current) return;
            // 自动播放被拒（NotAllowedError）、编解码不支持（NotSupportedError）等：直接切逐帧兜底
            if (err?.name !== 'AbortError') startFallback();
          });
        }
      } catch {
        startFallback();
      }
    };
    const retryOnReady = (): void => {
      if (video.paused && !video.ended && !fallbackStartedRef.current) tryPlay();
    };
    const onForeground = (): void => {
      if (fallbackStartedRef.current) return;
      if (video.paused && !video.ended) tryPlay();
    };
    video.addEventListener('ended', onEnded);
    video.addEventListener('error', onError);
    video.addEventListener('playing', onPlaying);
    video.addEventListener('loadedmetadata', applyRate);
    video.addEventListener('canplay', retryOnReady);
    video.addEventListener('loadeddata', retryOnReady);
    window.addEventListener('focus', onForeground);
    document.addEventListener('visibilitychange', onForeground);
    tryPlay();
    // 迟迟没有真正开始播放（卡加载/被系统静默拦截）：超时切逐帧兜底，避免黑屏等到硬超时。
    const fallbackTimer = window.setTimeout(() => {
      if (cancelled || endedRef.current) return;
      if (!videoStartedRef.current || video.currentTime < 0.05) startFallback();
    }, 1000);
    return () => {
      cancelled = true;
      window.clearTimeout(fallbackTimer);
      video.removeEventListener('ended', onEnded);
      video.removeEventListener('error', onError);
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('loadedmetadata', applyRate);
      video.removeEventListener('canplay', retryOnReady);
      video.removeEventListener('loadeddata', retryOnReady);
      window.removeEventListener('focus', onForeground);
      document.removeEventListener('visibilitychange', onForeground);
      video.pause();
    };
  }, [skipActive, frameMode, finish, startFallback, config.playbackRate]);

  // 逐帧 Canvas 动画（手机/小屏主路径，桌面视频失败时也走这里）：三张 JPEG 精灵图（各 5×12 格，480×270），按 20fps 播放 7.5 秒。
  useEffect(() => {
    if (!fallback || !skipActive) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d') ?? null;
    if (!canvas || !ctx) {
      finish();
      return;
    }
    let cancelled = false;
    const base = import.meta.env.BASE_URL;
    const sheets = FRAME_SHEETS.map((name) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = `${base}boot/${name}`;
      return img;
    });
    sheets[0].onerror = () => {
      if (!cancelled) finish();
    };
    let raf = 0;
    let start: number | null = null;
    const draw = (now: number): void => {
      if (cancelled || endedRef.current) return;
      const elapsed = start === null ? 0 : ((now - start) / 1000) * config.playbackRate;
      if (elapsed >= CLIP_DURATION_S) {
        finish();
        return;
      }
      let index = Math.min(FRAME_TOTAL - 1, Math.floor(elapsed * FRAME_FPS));
      let sheetIndex = Math.floor(index / FRAME_PER_SHEET);
      const ready = (im: HTMLImageElement): boolean => im.complete && im.naturalWidth > 0;
      if (!ready(sheets[sheetIndex])) {
        // 后面的精灵图还没加载完：先用已就绪的最后一张，避免黑屏或跳帧。
        let prev = sheetIndex - 1;
        while (prev >= 0 && !ready(sheets[prev])) prev--;
        if (prev < 0) {
          raf = window.requestAnimationFrame(draw);
          return;
        }
        sheetIndex = prev;
        index = (prev + 1) * FRAME_PER_SHEET - 1;
      }
      if (start === null) start = now;
      const local = index % FRAME_PER_SHEET;
      const sx = (local % SHEET_COLS) * FRAME_W;
      const sy = Math.floor(local / SHEET_COLS) * FRAME_H;
      ctx.drawImage(sheets[sheetIndex], sx, sy, FRAME_W, FRAME_H, 0, 0, FRAME_W, FRAME_H);
      raf = window.requestAnimationFrame(draw);
    };
    raf = window.requestAnimationFrame(draw);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
    };
  }, [fallback, skipActive, finish, config.playbackRate]);

  // 兜底硬超时：按播放倍速换算，绝不卡在启动页。
  useEffect(() => {
    if (!skipActive) return;
    const hardStopMs = Math.max(10000, Math.ceil((CLIP_DURATION_S / config.playbackRate) * 1000) + 2500);
    const timer = window.setTimeout(finish, hardStopMs);
    return () => window.clearTimeout(timer);
  }, [skipActive, finish, config.playbackRate]);

  // Esc 随时可跳过。
  useEffect(() => {
    if (!skipActive) return;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') finish();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [skipActive, finish]);

  if (!skipActive) return null;

  const title = config.title.trim();
  const skipHint = config.skipHint.trim();
  // 桌面端才创建 video；手机/小屏走 Canvas 逐帧，不请求 4K/1080p 视频。
  const videoHtml = frameMode
    ? ''
    : `<video class="boot-video-el" src="${pickVideoSrc()}" muted autoplay playsinline webkit-playsinline preload="auto" disablepictureinpicture tabindex="-1"></video>`;
  const stageStyle = {
    '--boot-title-scale': String(config.titleScale),
  } as CSSProperties;

  return (
    <div
      className={`boot-video${leaving ? ' is-leaving' : ''}${fallback ? ' is-fallback' : ''}`}
      style={{ transitionDuration: `${exitMs}ms` }}
      onClick={finish}
      role="presentation"
      aria-hidden="true"
    >
      <div className="boot-stage" style={stageStyle}>
        <div
          ref={hostRef}
          className="boot-video-el-host"
          dangerouslySetInnerHTML={{ __html: videoHtml }}
        />
        {fallback ? (
          <canvas
            ref={canvasRef}
            className="boot-fallback-canvas"
            width={FRAME_W}
            height={FRAME_H}
            aria-hidden="true"
          />
        ) : null}

        <div className="boot-title-mask boot-mask">
          <i className="boot-glow" />
        </div>
        {title ? <span className="boot-title-text">{title}</span> : null}

        <div className={`boot-skip-mask boot-mask${config.showSkipHint && skipHint ? '' : ' is-silent'}`}>
          <i className="boot-glow" />
        </div>
        <div className="boot-credit-mask boot-mask">
          <i className="boot-glow" />
        </div>
        {config.showSkipHint && skipHint ? <span className="boot-skip-text">{skipHint}</span> : null}
        <span className="boot-version-tag">v{APP_VERSION}</span>
      </div>
    </div>
  );
}

interface BoundaryProps {
  onFail: () => void;
  children: ReactNode;
}

interface BoundaryState {
  failed: boolean;
}

/** 动画自身出任何渲染错误都直接退出，不影响下面的业务界面。 */
class SplashBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { failed: false };

  static getDerivedStateFromError(): BoundaryState {
    return { failed: true };
  }

  componentDidCatch(): void {
    this.props.onFail();
  }

  render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

export function BootSplash({ onDone }: Props) {
  return (
    <SplashBoundary onFail={onDone}>
      <SplashInner onDone={onDone} />
    </SplashBoundary>
  );
}

export default BootSplash;