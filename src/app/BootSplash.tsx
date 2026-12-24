// 启动动画：改编自 MIT 开源项目 chenyi6758-source/codex-claude-muse-boot 的 Codex 角色闪屏舞台
// （https://github.com/chenyi6758-source/codex-claude-muse-boot），原文案与品牌换成本项目。
// 角色立绘 public/boot/char-gpt.webp 来自该仓库 assets/ 目录（AI 生成，随仓库分发），许可证见 docs/boot-splash-license.txt。
// 纯视觉层：不读写任何业务数据，不参与路由；点击或按 Esc 跳过。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import './boot-splash.css';

const DURATION = 6800;
const EXIT_MS = 420;

const TERM_LINES: { t: number; html: string }[] = [
  { t: 1500, html: "> boot life handbook ........ <span class='ok'>ok</span>" },
  { t: 2350, html: "> load today's plan ......... <span class='ok'>ok</span>" },
  { t: 3200, html: "> sync local journal ........ <span class='ok'>ok</span>" },
  { t: 4050, html: "> restore memories .......... <span class='ok'>ok</span>" },
  { t: 4900, html: '> all systems ready' },
];

interface Props {
  dateLabel: string;
  onDone: () => void;
}

export function BootSplash({ dateLabel, onDone }: Props) {
  const [leaving, setLeaving] = useState(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const endedRef = useRef(false);
  const fillRef = useRef<HTMLDivElement>(null);
  const pctRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<HTMLDivElement>(null);

  const dust = useMemo(
    () =>
      Array.from({ length: 42 }, (_, i) => ({
        left: `${(i * 37) % 100}%`,
        top: `${15 + ((i * 53) % 80)}%`,
        animationDuration: `${4 + ((i * 17) % 50) / 10}s`,
        animationDelay: `-${((i * 23) % 60) / 10}s`,
        width: `${1.5 + ((i * 7) % 24) / 10}px`,
        height: `${1.5 + ((i * 7) % 24) / 10}px`,
      })),
    [],
  );

  const skip = useCallback(() => {
    if (endedRef.current) return;
    endedRef.current = true;
    setLeaving(true);
    window.setTimeout(() => doneRef.current(), EXIT_MS);
  }, []);

  useEffect(() => {
    let raf = 0;
    let start: number | null = null;
    let exitTimer = 0;
    let shown = 0;
    const term = termRef.current;
    if (term) term.innerHTML = '';

    const tick = (ts: number) => {
      if (endedRef.current) return;
      if (start === null) start = ts;
      const e = ts - start;

      if (term) {
        while (shown < TERM_LINES.length && e >= TERM_LINES[shown].t) {
          const div = document.createElement('div');
          div.innerHTML = TERM_LINES[shown].html;
          term.appendChild(div);
          shown += 1;
        }
      }

      const p = e > 2300 ? Math.min(100, Math.round(((e - 2300) / 3200) * 100)) : 0;
      if (fillRef.current) fillRef.current.style.width = `${p}%`;
      if (pctRef.current) {
        pctRef.current.innerHTML = `${e >= DURATION ? 'READY' : 'LOADING'}&nbsp;&nbsp;${p}%`;
      }

      if (e >= DURATION) {
        endedRef.current = true;
        setLeaving(true);
        exitTimer = window.setTimeout(() => doneRef.current(), EXIT_MS);
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    window.addEventListener('keydown', skip);
    const prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(exitTimer);
      window.removeEventListener('keydown', skip);
      document.documentElement.style.overflow = prevOverflow;
    };
  }, [skip]);

  return (
    <div
      className={`boot-splash${leaving ? ' is-leaving' : ''}`}
      onClick={skip}
      role="presentation"
    >
      <div className="boot-screen" aria-hidden="true">
        <div className="boot-char-layer">
          <img
            className="boot-char-img"
            src={`${import.meta.env.BASE_URL}boot/char-gpt.webp`}
            alt=""
            draggable={false}
          />
        </div>
        <div className="boot-char-sign">Life Log</div>
        <div className="boot-char-quote">「 把一天，过成自己喜欢的样子 」</div>
        <div className="boot-dust">
          {dust.map((style, i) => (
            <i key={i} style={style as CSSProperties} />
          ))}
        </div>
        <div className="boot-halo" />
        <div className="boot-sweep" />
        <div className="boot-corner">
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <g fill="none" stroke="#7ef0cd" strokeWidth="8" strokeLinejoin="round">
              <path d="M12 24 Q30 17 50 26 Q70 17 88 24 V76 Q70 69 50 78 Q30 69 12 76 Z" />
              <path d="M50 26 V78" />
            </g>
          </svg>
          <div className="boot-slogan">
            LIFE HANDBOOK
            <br />
            记录生活 · 珍藏时光
          </div>
        </div>
        <div className="boot-corner-r">
          TODAY
          <br />
          {dateLabel}
        </div>
        <div className="boot-rail">
          <span>记录</span>
          <span>计划</span>
          <span>复盘</span>
          <span>珍藏</span>
        </div>
        <div className="boot-center">
          <svg className="boot-mark" viewBox="0 0 100 100" aria-hidden="true">
            <g fill="none" stroke="#7ef0cd" strokeWidth="5.5" strokeLinejoin="round">
              <path
                className="boot-draw"
                pathLength={1}
                d="M14 24 Q34 16 50 26 Q66 16 86 24 V76 Q66 68 50 78 Q34 68 14 76 Z"
              />
              <path className="boot-draw" pathLength={1} d="M50 26 V78" />
            </g>
            <path
              className="boot-fillshape"
              stroke="none"
              d="M50 36l3.4 6.9 7.6 1.1-5.5 5.4 1.3 7.6-6.8-3.6-6.8 3.6 1.3-7.6-5.5-5.4 7.6-1.1z"
            />
          </svg>
          <div className="boot-wordmark" aria-label="生活手帐">
            {['生', '活', '手', '帐'].map((ch, i) => (
              <span key={ch} style={{ animationDelay: `${1.15 + i * 0.13}s` }}>
                {ch}
              </span>
            ))}
          </div>
          <div className="boot-tagline">
            <div className="zh">记录生活 · 珍藏时光</div>
            <div className="en">LIFE HANDBOOK · WRITE YOUR OWN DAYS</div>
          </div>
          <div className="boot-progress">
            <div className="boot-track">
              <div className="boot-fill" ref={fillRef} />
            </div>
            <div className="boot-pct" ref={pctRef}>
              LOADING&nbsp;&nbsp;0%
            </div>
          </div>
        </div>
        <div className="boot-term" ref={termRef} />
        <div className="boot-dock">
          <div className="boot-bar">
            <span>今天想记下点什么…</span>
            <span className="boot-caret" />
            <span className="boot-send">↑</span>
          </div>
        </div>
      </div>
      <button
        type="button"
        className="boot-skip"
        onClick={(event) => {
          event.stopPropagation();
          skip();
        }}
      >
        跳过
      </button>
    </div>
  );
}

export default BootSplash;
