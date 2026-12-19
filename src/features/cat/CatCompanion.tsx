// 全局猫咪伙伴：左下角唯一一只，只看事件和设置；不碰 LifeState / LifeOs，出错也不影响主应用。
import { useEffect, useRef, useState } from 'react';
import { nowMinutes } from '../../core/time';
import { quietRule } from '../../core/remind';
import { CatFace } from '../../ui/cats';
import { CatAnimation } from './CatAnimation';
import { CAT_MOODS } from './catClips';
import { playCatSound } from './catAudio';
import {
  acceptCatEvent,
  createCatGate,
  dispatchCatEvent,
  isRestMinute,
  LAST_GREET_KEY,
  onCatEvent,
  shouldDailyGreet,
  CELEBRATION_EVENTS,
  type CatEventName,
  type CatState,
} from './catEvents';
import {
  onCatSettingsChange,
  readCatSettings,
  type CatSettings,
} from './catSettings';
import './cat.css';

/**
 * 弹层、抽屉、引导页这些场景打开时，猫咪先收起，不跟用户抢点击。
 * 带 aria-modal="true" 的对话框自动算；其余遮挡层（点击遮罩、下载进度、看大图）统一加 data-cat-cover 标记。
 */
const COVER_SELECTOR = '[data-cat-cover], [aria-modal="true"]';

/**
 * 仅供测试：URL 带 ?catStatic=1 时固定渲染静态猫脸，不加载 Lottie、不发声。
 * 视觉回归截图靠它拿到可复现的画面（Lottie 是 JS 逐帧更新，截到哪一帧不确定）。生产不带这个参数，不生效。
 */
function isCatStatic(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('catStatic') === '1';
  } catch {
    return false;
  }
}

const BUBBLES: Partial<Record<CatState, string>> = {
  greet: '早呀，今天也在。',
  pet: '呼噜呼噜～',
  empty: '今天还空着，慢慢来。',
};

function todayKey(): string {
  const d = new Date();
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function inRestWindow(): boolean {
  try {
    const rule = quietRule();
    return rule.night && isRestMinute(nowMinutes(), rule.from, rule.to);
  } catch {
    return false;
  }
}

/** 弹层/抽屉打开，或手机端输入框获焦（软键盘弹起）时返回 true。 */
function useCovered(): boolean {
  const [covered, setCovered] = useState(false);
  useEffect(() => {
    const isTyping = (): boolean => {
      const el = document.activeElement as HTMLElement | null;
      if (!el) return false;
      const tag = el.tagName;
      if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
      if (el.isContentEditable) return true;
      return tag === 'INPUT' && !['checkbox', 'radio', 'range', 'button', 'submit', 'file', 'color'].includes((el as HTMLInputElement).type);
    };
    const check = (): void => {
      let hide = false;
      try {
        hide = !!document.querySelector(COVER_SELECTOR);
      } catch {
        hide = false;
      }
      if (!hide && isTyping() && typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 899px)').matches) {
        hide = true;
      }
      setCovered(hide);
    };
    // 页面里任何 DOM 变动都会触发 observer，同一帧里来再多条也只查一次。
    let frame = 0;
    const schedule = (): void => {
      if (frame) return;
      frame = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => {
        frame = 0;
        check();
      }) : (check(), 0);
    };
    check();
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-modal', 'data-cat-cover'] });
    window.addEventListener('resize', schedule);
    window.addEventListener('orientationchange', schedule);
    document.addEventListener('focusin', schedule);
    document.addEventListener('focusout', schedule);
    return () => {
      if (frame && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', schedule);
      window.removeEventListener('orientationchange', schedule);
      document.removeEventListener('focusin', schedule);
      document.removeEventListener('focusout', schedule);
    };
  }, []);
  return covered;
}

function useReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia(query).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(query);
    const onChange = (): void => setReduced(media.matches);
    media.addEventListener?.('change', onChange);
    return () => media.removeEventListener?.('change', onChange);
  }, []);
  return reduced;
}

export default function CatCompanion() {
  const [settings, setSettings] = useState<CatSettings>(() => readCatSettings());
  const [state, setState] = useState<CatState>(() => (inRestWindow() ? 'sleep' : 'idle'));
  const [bubble, setBubble] = useState<string | null>(null);
  const covered = useCovered();
  const reduced = useReducedMotion();
  const staticOnly = isCatStatic();

  const stateRef = useRef(state);
  stateRef.current = state;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const gateRef = useRef(createCatGate());
  const holdTimer = useRef<number | undefined>(undefined);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  const applyState = (next: CatState, holdMs: number | null): void => {
    stateRef.current = next;
    setState(next);
    setBubble(BUBBLES[next] ?? null);
    window.clearTimeout(holdTimer.current);
    holdTimer.current = undefined;
    if (holdMs !== null) {
      holdTimer.current = window.setTimeout(() => {
        if (stateRef.current === next) {
          stateRef.current = 'idle';
          setState('idle');
          setBubble(null);
        }
      }, holdMs);
    }
  };

  // 设置变了立刻跟上（关掉就整个不渲染，也不加载播放器）。
  useEffect(() => onCatSettingsChange(() => setSettings(readCatSettings())), []);

  // 页面事件。
  useEffect(
    () =>
      onCatEvent((raw) => {
        const current = settingsRef.current;
        if (!current.enabled) return;
        const now = Date.now();
        const reaction = acceptCatEvent(raw, now, stateRef.current, current.interactionLevel, gateRef.current);
        if (!reaction) return;
        if (!current.celebrationEnabled && CELEBRATION_EVENTS.has(raw as CatEventName)) return;
        applyState(reaction.state, reaction.holdMs);
        if (reaction.sound && !staticOnly) playCatSound(reaction.sound, { settings: current, now });
      }),
    [],
  );

  // 当天第一次打开：轻轻招呼一次，不出声；只记一次。
  useEffect(() => {
    if (!settings.enabled) return;
    const timer = window.setTimeout(() => {
      const current = settingsRef.current;
      if (!current.enabled) return;
      let last: string | null = null;
      try {
        last = window.localStorage.getItem(LAST_GREET_KEY);
      } catch {
        last = null;
      }
      const today = todayKey();
      if (!shouldDailyGreet(current.dailyGreeting, today, last)) return;
      if (stateRef.current !== 'idle' && stateRef.current !== 'sleep' && stateRef.current !== 'empty') return;
      const reaction = acceptCatEvent('greet', Date.now(), stateRef.current, current.interactionLevel, gateRef.current);
      if (!reaction) return;
      try {
        window.localStorage.setItem(LAST_GREET_KEY, today);
      } catch {
        // 记不下就算了，无非下次再招呼一声。
      }
      applyState(reaction.state, reaction.holdMs);
    }, 1600);
    return () => window.clearTimeout(timer);
    // 只在「从隐藏变成显示」的那一次看设置快照，之后改开关不再重复招呼。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.enabled]);

  // 到了休息时段自己睡，天亮自己醒。
  useEffect(() => {
    const sync = (): void => {
      const rest = inRestWindow();
      const now = stateRef.current;
      if (rest && (now === 'idle' || now === 'greet')) applyState('sleep', null);
      else if (!rest && now === 'sleep') applyState('idle', null);
    };
    sync();
    const timer = window.setInterval(sync, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // 气泡按 Escape 收起，焦点还给猫咪按钮。监听只挂一次（跟着组件走），
  // 免得气泡刚出现、effect 还没跑时按下 Escape 没人应。
  const bubbleRef = useRef<string | null>(null);
  bubbleRef.current = bubble;
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || !bubbleRef.current) return;
      setBubble(null);
      buttonRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(
    () => () => {
      window.clearTimeout(holdTimer.current);
    },
    [],
  );

  if (!settings.enabled) return null;

  const sizePx = settings.size === 'small' ? 48 : 64;
  const face = (
    <CatFace tone="orange" mood={CAT_MOODS[state]} size={Math.round(sizePx * 0.8)} outfit className="cat-companion-face" />
  );

  return (
    <div
      className={`cat-companion cat-companion-${settings.size}${covered ? ' is-away' : ''}`}
      data-cat-state={state}
      aria-hidden={covered ? true : undefined}
    >
      {bubble && !covered ? (
        <div className="cat-bubble" id="cat-bubble" role="status">
          {bubble}
        </div>
      ) : null}
      <button
        ref={buttonRef}
        type="button"
        className="cat-companion-btn"
        aria-label="猫咪伙伴，点一下摸摸"
        aria-describedby={bubble && !covered ? 'cat-bubble' : undefined}
        tabIndex={covered ? -1 : 0}
        onClick={() => dispatchCatEvent('pet')}
      >
        {reduced || staticOnly ? (
          face
        ) : (
          <CatAnimation state={state} size={sizePx} paused={covered} fallback={face} />
        )}
        {state === 'sleep' ? (
          <span className="cat-zzz" aria-hidden="true">
            z z
          </span>
        ) : null}
      </button>
    </div>
  );
}