// 启动动画（HTML / CSS / Canvas）：暗紫背景角色线稿描出 → 左侧品牌与星芒渐显 → 彩色立绘显现 → 进入页面。
// 版式参考用户提供的 Codex 启动画面：人物大特写线稿/色彩图 + 左侧标题、副标题与细进度线，不再使用分散碎片与 HUD。
// 默认立绘 public/boot/char-gpt.webp 来自 MIT 项目 chenyi6758-source/codex-claude-muse-boot（见 docs/boot-splash-license.txt）。
// 图片与文字配置存在本机 localStorage；点击或按 Esc 跳过；减少动效时直接显示成品画面后跳过。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { defaultBootImage, loadBootConfig } from './bootConfig';
import { type ContourPath, extractContours, smooth01 } from './bootOutline';
import './boot-splash.css';

const DURATION = 9000;
const EXIT_MS = 360;

/** 把线稿画到 1536×1024 画布：可按 reveal 从左到右描出，先紫色柔光再亮白主线。 */
function drawLineArt(ctx: CanvasRenderingContext2D, paths: ContourPath[], reveal: number): void {
  ctx.clearRect(0, 0, 1536, 1024);
  if (!paths.length || reveal <= 0) return;
  ctx.save();
  if (reveal < 1) {
    ctx.beginPath();
    ctx.rect(0, 0, 1536 * reveal, 1024);
    ctx.clip();
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const path of paths) {
    path.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(160, 112, 255, 0.36)';
  ctx.lineWidth = 7.2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(238, 226, 255, 0.95)';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.restore();

  if (reveal < 1) {
    const x = 1536 * reveal;
    const glow = ctx.createLinearGradient(x - 90, 0, x + 26, 0);
    glow.addColorStop(0, 'rgba(160, 112, 255, 0)');
    glow.addColorStop(0.72, 'rgba(206, 176, 255, 0.26)');
    glow.addColorStop(1, 'rgba(255, 246, 255, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 90, 0, 116, 1024);
    const core = ctx.createLinearGradient(0, 0, 0, 1024);
    core.addColorStop(0, 'rgba(255, 255, 255, 0)');
    core.addColorStop(0.5, 'rgba(255, 246, 255, 0.6)');
    core.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = core;
    ctx.fillRect(x - 1, 0, 2, 1024);
  }
}

interface Props {
  onDone: () => void;
}

export function BootSplash({ onDone }: Props) {
  const config = useMemo(loadBootConfig, []);
  const [leaving, setLeaving] = useState(false);
  const [contours, setContours] = useState<ContourPath[] | null>(null);
  const [reduced] = useState(
    () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
  );
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const endedRef = useRef(false);
  const exitTimerRef = useRef(0);

  const backgroundSrc = config.background || defaultBootImage();
  const avatarSrc = config.avatar || backgroundSrc;
  const hasCustomAvatar = Boolean(config.avatar);
  const title = config.title;
  const caption = config.caption;
  const subtitle = config.subtitle;

  const rootRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const artRef = useRef<HTMLImageElement>(null);
  const shadeRef = useRef<HTMLDivElement>(null);
  const brandInnerRef = useRef<HTMLDivElement>(null);
  const progressFillRef = useRef<HTMLDivElement>(null);
  const progressStarRef = useRef<HTMLSpanElement>(null);
  const glintRefs = useRef<Array<HTMLElement | null>>([]);

  const skip = useCallback(() => {
    if (endedRef.current) return;
    endedRef.current = true;
    setLeaving(true);
    window.clearTimeout(exitTimerRef.current);
    exitTimerRef.current = window.setTimeout(() => doneRef.current(), EXIT_MS);
  }, []);

  const finish = useCallback(() => {
    if (endedRef.current) return;
    endedRef.current = true;
    setLeaving(true);
    window.clearTimeout(exitTimerRef.current);
    exitTimerRef.current = window.setTimeout(() => doneRef.current(), EXIT_MS);
  }, []);

  useEffect(() => () => window.clearTimeout(exitTimerRef.current), []);

  // 载入背景图并自动生成线稿轮廓（640×427 采样，映射到 1536×1024）。
  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (cancelled) return;
      try {
        setContours(extractContours(img));
      } catch {
        setContours([]);
      }
    };
    img.onerror = () => {
      if (!cancelled) setContours([]);
    };
    img.src = backgroundSrc;
    return () => {
      cancelled = true;
    };
  }, [backgroundSrc]);

  // 减少动效：不播放动画，静态显示成品帧片刻后进入页面。
  useEffect(() => {
    if (!reduced) return;
    const timer = window.setTimeout(finish, 900);
    window.addEventListener('keydown', skip);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', skip);
    };
  }, [reduced, finish, skip]);

  useEffect(() => {
    if (reduced || contours === null) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d') ?? null;
    const paths = contours;
    const root = rootRef.current;
    let raf = 0;
    let start: number | null = null;
    endedRef.current = false;

    const render = (s: number) => {
      const reveal = smooth01(Math.min(1, s / 1.6));
      const brandIn = smooth01((s - 0.55) / 0.8);
      const progress = smooth01(Math.min(1, (s - 0.8) / 5.4));
      const color = smooth01((s - 3.6) / 1.6);
      const closing = smooth01((s - 8.55) / 0.45);

      if (root) {
        root.dataset.elapsed = s.toFixed(2);
        root.dataset.stage =
          s < 3.6 ? 'outline' : s < 5.2 ? 'reveal' : closing >= 1 ? 'closing' : 'portrait';
        root.classList.toggle('is-closing', closing > 0);
      }
      if (sceneRef.current) {
        sceneRef.current.style.opacity = String(1 - closing);
        sceneRef.current.style.transform = `scale(${1 + 0.014 * closing})`;
      }
      if (canvas) {
        const lineAlpha = (1 - color) * smooth01(s / 0.35);
        canvas.style.opacity = String(Math.max(0, lineAlpha));
        if (ctx) {
          if (s >= 0.02 && color < 1) drawLineArt(ctx, paths, reveal);
          else ctx.clearRect(0, 0, 1536, 1024);
        }
      }
      if (artRef.current) {
        artRef.current.style.opacity = String(color);
        artRef.current.style.transform = `scale(${1.04 - 0.04 * color + 0.012 * smooth01((s - 5.2) / 3.3)})`;
      }
      if (shadeRef.current) shadeRef.current.style.opacity = String(0.5 + 0.5 * color);
      if (brandInnerRef.current) {
        brandInnerRef.current.style.opacity = String(brandIn);
        brandInnerRef.current.style.transform = `translate3d(${(1 - brandIn) * -18}px, 0, 0)`;
      }
      if (progressFillRef.current) {
        progressFillRef.current.style.transform = `scaleX(${progress})`;
      }
      if (progressStarRef.current) {
        progressStarRef.current.style.left = `${progress * 100}%`;
        progressStarRef.current.style.opacity = String(progress > 0 ? 0.95 : 0);
      }
      glintRefs.current.forEach((el, idx) => {
        if (!el) return;
        const phase = idx === 0 ? -2.2 : idx === 1 ? -2.85 : -1.2;
        const speed = idx === 2 ? 1.15 : 1.571;
        const wave = Math.pow(Math.max(0, Math.sin(s * speed + phase)), 2.4);
        const base = smooth01((s - 1.15 - idx * 0.35) / 0.6);
        el.style.opacity = String(base * (0.16 + 0.84 * wave));
        el.style.transform = `translate(-50%, -50%) rotate(${wave * 14}deg) scale(${0.7 + wave * 0.5})`;
      });
    };

    const tick = (ts: number) => {
      if (endedRef.current) return;
      if (start === null) start = ts;
      const s = (ts - start) / 1000;
      render(s);
      if (s >= DURATION / 1000) {
        finish();
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    render(0);
    raf = requestAnimationFrame(tick);
    window.addEventListener('keydown', skip);
    const prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', skip);
      document.documentElement.style.overflow = prevOverflow;
    };
  }, [contours, reduced, finish, skip]);

  return (
    <div
      ref={rootRef}
      className={`boot2${leaving ? ' is-leaving' : ''}${reduced ? ' is-reduced' : ''}${config.background ? ' has-custom-bg' : ''}`}
      onClick={skip}
      role="presentation"
    >
      <div className="boot2-scene" ref={sceneRef}>
        <img className="boot2-artwork" ref={artRef} src={backgroundSrc} alt="" draggable={false} />
        <canvas className="boot2-canvas" ref={canvasRef} width={1536} height={1024} />
        <div className="boot2-shade" ref={shadeRef} />
        <div className="boot2-vignette" />

        <div className="boot2-particles" aria-hidden="true">
          {Array.from({ length: 26 }, (_, i) => (
            <i
              key={i}
              className={i % 5 === 0 ? 'is-bright' : ''}
              style={{
                left: `${(i * 37 + 11) % 100}%`,
                top: `${(i * 23 + 9) % 100}%`,
                width: i % 5 === 0 ? 3 : i % 3 === 0 ? 2 : 1,
                height: i % 5 === 0 ? 3 : i % 3 === 0 ? 2 : 1,
                animationDelay: `${-((i * 0.7) % 6)}s`,
                animationDuration: `${4 + (i % 5) * 0.8}s`,
              }}
            />
          ))}
        </div>

        <div className="boot2-glints" aria-hidden="true">
          {['g1', 'g2', 'g3'].map((cls, idx) => (
            <i
              key={cls}
              className={`boot2-glint ${cls}`}
              ref={(el) => {
                glintRefs.current[idx] = el;
              }}
            />
          ))}
        </div>

        <div className="boot2-brand">
          <div className="boot2-brand-inner" ref={brandInnerRef}>
            <div className="boot2-brand-top">
              {hasCustomAvatar ? (
                <img className="boot2-brand-avatar" src={avatarSrc} alt="" draggable={false} />
              ) : (
                <svg className="boot2-brand-star" viewBox="0 0 48 48" aria-hidden="true">
                  <circle cx="24" cy="24" r="15.5" />
                  <path d="M24 4.5c1.4 11.2 7.8 18.2 19.5 19.5C31.8 25.3 25.4 32.3 24 43.5 22.6 32.3 16.2 25.3 4.5 24 16.2 22.7 22.6 15.7 24 4.5Z" />
                </svg>
              )}
              {caption && <span className="boot2-caption">{caption}</span>}
            </div>
            {title && (
              <div className={`boot2-title${Array.from(title).length > 6 ? ' is-long' : ''}`}>
                {title}
              </div>
            )}
            {subtitle && <p className="boot2-subtitle">{subtitle}</p>}
            <div className="boot2-progress" aria-hidden="true">
              <div className="boot2-progress-track">
                <div className="boot2-progress-fill" ref={progressFillRef} />
              </div>
              <span className="boot2-progress-star" ref={progressStarRef}>
                ✦
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          className="boot2-skip"
          onClick={(event) => {
            event.stopPropagation();
            skip();
          }}
        >
          <kbd>Esc</kbd> 跳过
        </button>
      </div>
    </div>
  );
}

export default BootSplash;