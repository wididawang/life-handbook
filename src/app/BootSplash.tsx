// 启动动画：播放冷却塔项目同款 4K 60fps 原版影片（aemeath_startup.mp4，7.5 秒），
// 手机竖屏/小屏改播同一影片的 1080p H.264 版本，避免 4K 解码或大文件加载失败。
// 原片烧录的标题与左下提示由遮罩盖掉，再叠加「生活手账」等可配置文字；其余画面保持原样。
// 点击任意处、Esc、播放结束都走同一个 finish 出口；加载失败、解码异常、硬超时都直接放行到业务界面。
// 注意：<video> 用原始 HTML 创建，保证 muted / playsinline / webkit-playsinline 在插入 DOM 前就存在（iOS 自动播放策略要求）。
import { Component, useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { loadBootConfig, type BootConfig } from './bootConfig';
import './boot-splash.css';

/** 原片 7.5 秒，按倍速换算兜底超时 */
const CLIP_DURATION_S = 7.5;

function pickVideoSrc(): string {
  const base = import.meta.env.BASE_URL;
  const smallScreen =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(max-width: 900px)').matches;
  return `${base}boot/${smallScreen ? 'aemeath_startup-mobile.mp4' : 'aemeath_startup.mp4'}`;
}

interface Props {
  onDone: () => void;
}

function SplashInner({ onDone }: Props) {
  const [config] = useState<BootConfig>(loadBootConfig);
  const [leaving, setLeaving] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);

  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const endedRef = useRef(false);
  const doneCalledRef = useRef(false);
  const exitTimerRef = useRef(0);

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

  // 播放原片：监听 ended / error，任何加载或解码失败都直接放行；二次挂载会重新播放。
  useEffect(() => {
    if (!skipActive) return;
    const video = hostRef.current?.querySelector('video') ?? null;
    if (!video) return;
    let cancelled = false;
    const onEnded = (): void => finish();
    const onError = (): void => {
      if (!cancelled) finish();
    };
    const applyRate = (): void => {
      try {
        video.playbackRate = config.playbackRate;
      } catch {
        // 个别环境下设置倍速失败不影响正常播放
      }
    };
    const tryPlay = (): void => {
      if (cancelled || endedRef.current) return;
      applyRate();
      try {
        const played = video.play();
        if (played && typeof played.catch === 'function') {
          void played.catch((err: DOMException) => {
            if (cancelled) return;
            // 编解码不支持：直接放行；窗口在后台被暂停时，切回窗口获得焦点会再次尝试
            if (err?.name === 'NotSupportedError') finish();
          });
        }
      } catch {
        finish();
      }
    };
    const onForeground = (): void => {
      if (video.paused && !video.ended) tryPlay();
    };
    video.addEventListener('ended', onEnded);
    video.addEventListener('error', onError);
    video.addEventListener('loadedmetadata', applyRate);
    window.addEventListener('focus', onForeground);
    document.addEventListener('visibilitychange', onForeground);
    tryPlay();
    return () => {
      cancelled = true;
      video.removeEventListener('ended', onEnded);
      video.removeEventListener('error', onError);
      video.removeEventListener('loadedmetadata', applyRate);
      window.removeEventListener('focus', onForeground);
      document.removeEventListener('visibilitychange', onForeground);
      video.pause();
    };
  }, [skipActive, finish, config.playbackRate]);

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
  // 原始 HTML 写法确保 muted / playsinline 在元素插入前就是真实特性，iOS 主屏幕 PWA 才会允许自动播放。
  const videoHtml = `<video class="boot-video-el" src="${pickVideoSrc()}" muted autoplay playsinline webkit-playsinline preload="auto" disablepictureinpicture tabindex="-1"></video>`;
  const stageStyle = {
    '--boot-title-scale': String(config.titleScale),
  } as CSSProperties;

  return (
    <div
      className={`boot-video${leaving ? ' is-leaving' : ''}`}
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