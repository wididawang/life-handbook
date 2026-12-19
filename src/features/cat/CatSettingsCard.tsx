// 「更多」页的猫咪陪伴设置卡：实时预览 + 开关、音量、大小、互动频率、试听、恢复默认。
import { useEffect, useRef, useState } from 'react';
import { CatFace } from '../../ui/cats';
import { Toast } from '../../ui/Toast';
import { useFlash } from '../../ui/useFlash';
import { CatAnimation } from './CatAnimation';
import { previewCatSound, type CatSoundId } from './catAudio';
import { CAT_MOODS } from './catClips';
import type { CatState } from './catEvents';
import {
  onCatSettingsChange,
  readCatSettings,
  resetCatSettings,
  writeCatSettings,
  type CatInteractionLevel,
  type CatSettings,
  type CatSize,
} from './catSettings';
import './cat.css';

type PreviewState = Exclude<CatState, 'idle'>;

const PREVIEW_CHIPS: { state: PreviewState; label: string; holdMs: number }[] = [
  { state: 'pet', label: '摸摸', holdMs: 4000 },
  { state: 'greet', label: '招手', holdMs: 5000 },
  { state: 'happy', label: '开心', holdMs: 3200 },
  { state: 'celebrate', label: '收工', holdMs: 5000 },
  { state: 'focus', label: '专注', holdMs: 4500 },
  { state: 'sleep', label: '犯困', holdMs: 4500 },
  { state: 'empty', label: '空着', holdMs: 3500 },
];

const TEST_SOUNDS: { id: CatSoundId; label: string }[] = [
  { id: 'meow', label: '轻喵' },
  { id: 'purr', label: '呼噜' },
  { id: 'chime', label: '短铃' },
];

const SIZE_OPTIONS: { id: CatSize; label: string }[] = [
  { id: 'small', label: '小' },
  { id: 'standard', label: '标准' },
];

const LEVEL_OPTIONS: { id: CatInteractionLevel; label: string; desc: string }[] = [
  { id: 'low', label: '低频', desc: '只在专注结束、全部收尾时回应，平时安静。' },
  { id: 'normal', label: '温和', desc: '做一件事、存一条记录也会轻轻回应一下，带冷却，不会一直闹。' },
];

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

export default function CatSettingsCard() {
  const [settings, setSettings] = useState<CatSettings>(() => readCatSettings());
  const [preview, setPreview] = useState<CatState>('idle');
  const reduced = useReducedMotion();
  const { items: notices, say } = useFlash(2400);
  const previewTimer = useRef<number | undefined>(undefined);

  useEffect(() => onCatSettingsChange(() => setSettings(readCatSettings())), []);
  useEffect(
    () => () => {
      window.clearTimeout(previewTimer.current);
    },
    [],
  );

  const patch = (next: Partial<CatSettings>): CatSettings => {
    const saved = writeCatSettings(next);
    setSettings(saved);
    return saved;
  };

  const showPreview = (next: PreviewState): void => {
    window.clearTimeout(previewTimer.current);
    setPreview(next);
    const hold = PREVIEW_CHIPS.find((chip) => chip.state === next)?.holdMs ?? 3600;
    previewTimer.current = window.setTimeout(() => setPreview('idle'), hold);
  };

  const toggleEnabled = (): void => {
    patch({ enabled: !settings.enabled });
  };

  const toggleSound = (): void => {
    const next = !settings.soundEnabled;
    const saved = patch({ soundEnabled: next });
    if (next) {
      const result = previewCatSound('meow', saved);
      if (!result.played && result.reason === 'zero-volume') say('音量是 0，先把音量调大再试听');
    }
  };

  const trySound = (id: CatSoundId): void => {
    const result = previewCatSound(id, settings);
    if (!result.played) {
      say(result.reason === 'zero-volume' ? '音量是 0，先把音量调大再试听' : '这台设备暂时放不出声音');
    }
  };

  const reset = (): void => {
    window.clearTimeout(previewTimer.current);
    setSettings(resetCatSettings());
    setPreview('idle');
    say('已恢复默认（默认静音）');
  };

  const previewSize = settings.size === 'small' ? 64 : 86;
  const face = <CatFace tone="orange" mood={CAT_MOODS[preview]} size={Math.round(previewSize * 0.8)} outfit />;
  const levelDesc = LEVEL_OPTIONS.find((item) => item.id === settings.interactionLevel)?.desc ?? '';
  const soundLine = settings.soundEnabled
    ? settings.volume > 0
      ? `音效开，音量 ${settings.volume}%`
      : '音效开着，但音量是 0，还听不见'
    : '默认静音';
  const status = `${settings.enabled ? '左下角显示中' : '已关闭，左下角不显示'} · ${soundLine}`;

  return (
    <section className="card cat-settings" id="sec-cat-companion" aria-label="猫咪陪伴">
      <div className="section-head">
        <div>
          <h3>猫咪陪伴</h3>
          <p className="hint">左下角那只橘猫：会动，也会回应你，默认不出声。不想看见它，关掉开关就行。</p>
        </div>
        <CatFace tone="orange" mood="happy" size={34} className="cat-deco" outfit />
      </div>

      <div className="cat-settings-preview">
        <div className="cat-settings-stage" aria-hidden="true">
          {reduced ? (
            face
          ) : (
            <CatAnimation state={preview} size={previewSize} fallback={face} />
          )}
        </div>
        <div className="cat-settings-side">
          <p className="hint" role="status">
            {status}
          </p>
          <div className="cat-settings-states" role="group" aria-label="预览动作">
            {PREVIEW_CHIPS.map((chip) => (
              <button
                key={chip.state}
                type="button"
                className={`cat-state-chip${preview === chip.state ? ' on' : ''}`}
                aria-pressed={preview === chip.state}
                onClick={() => showPreview(chip.state)}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="cat-set-row">
        <div>
          <b>显示猫咪伙伴</b>
          <p className="hint">关掉后左下角不再出现，也不会去加载动画播放器。</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={settings.enabled}
          aria-label={settings.enabled ? '关闭猫咪陪伴' : '开启猫咪陪伴'}
          className={`module-switch${settings.enabled ? ' on' : ''}`}
          onClick={toggleEnabled}
        >
          <span aria-hidden="true" />
        </button>
      </div>

      <div className="cat-set-row">
        <div>
          <b>猫咪音效</b>
          <p className="hint">默认静音，开了才出声；一小时内最多偶尔几声，连续操作会合并成一次。</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={settings.soundEnabled}
          aria-label={settings.soundEnabled ? '关闭猫咪音效' : '开启猫咪音效'}
          className={`module-switch${settings.soundEnabled ? ' on' : ''}`}
          onClick={toggleSound}
        >
          <span aria-hidden="true" />
        </button>
      </div>

      <label className="cat-field">
        <span className="cat-field-label">音量</span>
        <span className="cat-vol">
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={settings.volume}
            aria-label="猫咪音量"
            aria-valuetext={`${settings.volume}%`}
            onChange={(event) => patch({ volume: Number(event.target.value) })}
          />
          <b>{settings.volume}%</b>
        </span>
      </label>

      <div className="cat-field">
        <span className="cat-field-label">大小</span>
        <div className="segmented" role="group" aria-label="猫咪大小">
          {SIZE_OPTIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={settings.size === item.id ? 'on' : ''}
              aria-pressed={settings.size === item.id}
              onClick={() => patch({ size: item.id })}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="cat-field">
        <span className="cat-field-label">互动频率</span>
        <div className="segmented" role="group" aria-label="互动频率">
          {LEVEL_OPTIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={settings.interactionLevel === item.id ? 'on' : ''}
              aria-pressed={settings.interactionLevel === item.id}
              onClick={() => patch({ interactionLevel: item.id })}
            >
              {item.label}
            </button>
          ))}
        </div>
        <p className="hint">{levelDesc}</p>
      </div>

      <div className="cat-set-row">
        <div>
          <b>每日问候</b>
          <p className="hint">当天第一次打开时轻轻招个手，一天只一次，不出声。</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={settings.dailyGreeting}
          aria-label={settings.dailyGreeting ? '关闭每日问候' : '开启每日问候'}
          className={`module-switch${settings.dailyGreeting ? ' on' : ''}`}
          onClick={() => patch({ dailyGreeting: !settings.dailyGreeting })}
        >
          <span aria-hidden="true" />
        </button>
      </div>

      <div className="cat-set-row">
        <div>
          <b>完成反馈</b>
          <p className="hint">完成任务、保存记录、专注收工时做个动作；关掉后就只安静待着。</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={settings.celebrationEnabled}
          aria-label={settings.celebrationEnabled ? '关闭完成反馈' : '开启完成反馈'}
          className={`module-switch${settings.celebrationEnabled ? ' on' : ''}`}
          onClick={() => patch({ celebrationEnabled: !settings.celebrationEnabled })}
        >
          <span aria-hidden="true" />
        </button>
      </div>

      <div className="cat-field">
        <span className="cat-field-label">试听音效</span>
        <div className="cat-test-row" role="group" aria-label="试听音效">
          {TEST_SOUNDS.map((item) => (
            <button key={item.id} type="button" className="btn btn-sm" onClick={() => trySound(item.id)}>
              试听{item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="cat-settings-foot">
        <button type="button" className="btn btn-sm" onClick={reset}>
          恢复默认
        </button>
      </div>
      <Toast items={notices} />
    </section>
  );
}