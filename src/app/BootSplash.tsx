// 启动动画：桌面端播放 1080p 版本（7.5 秒）；手机/小屏直接用同一影片的逐帧图片
// （public/boot/frames/f001.jpg … f151.jpg，20fps / 480×270 / 每帧约 20 KB）以 <img> 轮播，完全不创建 <video>、
// 不用 Canvas，绕开 iOS 主屏幕 PWA 的视频自动播放、Canvas 大图解码和图层限制。
// 原片烧录的标题与左下提示由遮罩盖掉，再叠加「生活手账」等可配置文字；其余画面保持原样。
// 点击任意处、Esc、播放结束都走同一个 finish 出口；加载失败、解码异常、硬超时都直接放行到业务界面。
import { Component, useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { loadBootConfig, type BootConfig } from './bootConfig';
import { APP_VERSION } from '../core/version';
import './boot-splash.css';

/** 原片 7.5 秒，按倍速换算兜底超时 */
const CLIP_DURATION_S = 7.5;
/** 逐帧图片规格：public/boot/frames/f001.jpg … f151.jpg（20fps） */
const FRAME_FPS = 20;
const FRAME_TOTAL = 151;

function frameUrl(index: number): string {
  return `${import.meta.env.BASE_URL}boot/frames/f${String(index + 1).padStart(3, '0')}.jpg`;
}

function pickVideoSrc(): string {
  return `${import.meta.env.BASE_URL}boot/aemeath_startup-mobile.mp4`;
}

function coverUrl(): string {
  return `${import.meta.env.BASE_URL}boot/boot-cover.jpg`;
}

/** 手机/小屏直接用逐帧图片，不依赖视频自动播放也不依赖 Canvas 绘制；桌面仍播 1080p 视频。 */
function isSmallScreen(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(max-width: 1024px)').matches
  );
}

interface Props {
  onDone: () => void;
}

function SplashInner({ onDone }: Props) {
  const [config] = useState<BootConfig>(loadBootConfig);
  const [leaving, setLeaving] = useState(false);
  const [frameMode] = useState<boolean>(() => isSmallScreen());
  const [fallback, setFallback] = useState<boolean>(() => isSmallScreen());
  const [coverHidden, setCoverHidden] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);
  const frameImgRef = useRef<HTMLImageElement>(null);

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

  // 桌面端视频被拦截/失败时切到逐帧图片。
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

  // 桌面端播放原片：监听 ended / error，任何加载或解码失败都切到逐帧兜底；二次挂载会重新播放。
  // 手机/小屏不走视频（直接逐帧图片），避免 iOS 主屏幕 PWA 的视频自动播放限制。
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
      setCoverHidden(true);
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

  // 逐帧图片动画（手机/小屏主路径，桌面视频失败时也走这里）：
  // 按播放顺序用 6 路并发预加载 151 张独立小 JPEG，播放用“帧时钟”：下一帧没加载完就停在当前帧等它，
  // 不跳帧、不抢跑、不用 Canvas，也不依赖视频播放。
  useEffect(() => {
    if (!fallback || !skipActive) return;
    const img = frameImgRef.current;
    if (!img) return;
    let cancelled = false;
    const urls = Array.from({ length: FRAME_TOTAL }, (_, i) => frameUrl(i));
    const preloads: HTMLImageElement[] = [];
    const failed: boolean[] = [];
    let nextToLoad = 0;
    const CONCURRENCY = 6;
    const loadOne = (): void => {
      if (cancelled || nextToLoad >= FRAME_TOTAL) return;
      const index = nextToLoad;
      nextToLoad += 1;
      const im = new Image();
      preloads[index] = im;
      const next = (): void => loadOne();
      im.onload = next;
      im.onerror = () => {
        failed[index] = true;
        loadOne();
      };
      im.src = urls[index];
    };
    for (let i = 0; i < CONCURRENCY; i++) loadOne();
    const ready = (index: number): boolean => {
      const im = preloads[index];
      return Boolean(im && im.complete && im.naturalWidth > 0);
    };
    let raf = 0;
    let start: number | null = null;
    let lastTs = 0;
    let elapsed = 0;
    let frameIndex = 0;
    let lastDrawn = -1;
    const frameMs = 1000 / FRAME_FPS;
    const mountedAt = performance.now();
    const draw = (now: number): void => {
      if (cancelled || endedRef.current) return;
      if (start === null) {
        if (!ready(0)) {
          // 首帧 3 KB 左右；超过 4 秒还没拿到就放行，避免卡在黑底。
          if (now - mountedAt > 4000) {
            finish();
            return;
          }
          raf = window.requestAnimationFrame(draw);
          return;
        }
        start = now;
        lastTs = now;
        elapsed = 0;
        frameIndex = 0;
        img.src = urls[0];
        lastDrawn = 0;
      } else {
        const dt = Math.min(now - lastTs, 200);
        lastTs = now;
        elapsed += dt * config.playbackRate;
        const target = Math.min(FRAME_TOTAL - 1, Math.floor(elapsed / frameMs));
        if (target > frameIndex) {
          let next = frameIndex + 1;
          while (next <= target && (ready(next) || failed[next])) next += 1;
          const advanced = next - 1;
          if (advanced > frameIndex) {
            frameIndex = advanced;
            if (frameIndex !== lastDrawn) {
              img.src = urls[frameIndex];
              lastDrawn = frameIndex;
            }
          }
          if (frameIndex < target) {
            // 下一帧还没加载完：把时间停在当前帧末尾，等下一帧就绪后继续，保证动画完整不被跳过。
            elapsed = Math.min(elapsed, (frameIndex + 1) * frameMs);
          }
        }
      }
      if (frameIndex >= FRAME_TOTAL - 1) {
        finish();
        return;
      }
      raf = window.requestAnimationFrame(draw);
    };
    raf = window.requestAnimationFrame(draw);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
    };
  }, [fallback, skipActive, finish, config.playbackRate]);

  // 兜底硬超时：按播放倍速换算，绝不卡在启动页；手机逐帧允许慢速缓冲，给更长上限。
  useEffect(() => {
    if (!skipActive) return;
    const baseMs = Math.ceil((CLIP_DURATION_S / config.playbackRate) * 1000);
    const hardStopMs = frameMode ? Math.max(20000, baseMs + 12000) : Math.max(10000, baseMs + 2500);
    const timer = window.setTimeout(finish, hardStopMs);
    return () => window.clearTimeout(timer);
  }, [skipActive, frameMode, finish, config.playbackRate]);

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
  // 桌面端才创建 video；手机/小屏走逐帧图片，不请求视频。
  const videoHtml = frameMode
    ? ''
    : `<video class="boot-video-el" src="${pickVideoSrc()}" poster="${coverUrl()}" muted autoplay playsinline webkit-playsinline preload="auto" disablepictureinpicture tabindex="-1"></video>`;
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
        {!fallback ? (
          <img
            className={`boot-cover-img${coverHidden ? ' is-hidden' : ''}`}
            src={coverUrl()}
            alt=""
            draggable={false}
          />
        ) : null}
        {fallback ? (
          <img
            ref={frameImgRef}
            className="boot-frame-img"
            src={frameUrl(0)}
            alt=""
            draggable={false}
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