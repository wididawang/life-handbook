// 猫元素与音效设置：密度三档 + 会动的猫 + 猫叫开关，改完立刻生效。
import { useState } from 'react';
import {
  CAT_DENSITIES,
  readCatAnim,
  readCatDensity,
  readCatSound,
  writeCatAnim,
  writeCatDensity,
  writeCatSound,
  type CatDensity,
} from '../../core/catStyle';
import { meow, meowPreview } from '../../core/meow';
import { useLifeOs } from '../../core/useLifeOs';
import { useTodayKey } from '../../core/useToday';
import type { LifeStore } from '../../core/store';
import { CAT_ROSTER, CAT_VOICE, CatFace, type CatTone } from '../../ui/cats';
import { AnimatedCat } from '../../ui/AnimatedCat';
import { catDuties, onDutyTone } from './catDuty';
import './tools.css';

export default function CatStyle({ store }: { store: LifeStore }) {
  const { os } = useLifeOs();
  const today = useTodayKey();
  const [density, setDensity] = useState<CatDensity>(() => readCatDensity());
  const [sound, setSound] = useState<boolean>(() => readCatSound());
  const [anim, setAnim] = useState<boolean>(() => readCatAnim());
  const [picked, setPicked] = useState<CatTone>('orange');
  const pickedCat = CAT_ROSTER.find((cat) => cat.tone === picked) ?? CAT_ROSTER[0];

  let lowPower = false;
  try {
    lowPower = window.localStorage.getItem('lc_lowpower_day') === today;
  } catch {
    // 读不到就当不是低电量日。
  }
  const hour = new Date().getHours();
  const duties = catDuties({ state: store.state, os, today, hour, lowPower });
  const onDuty = onDutyTone({ hour, lowPower });

  const petCat = (tone: CatTone): void => {
    setPicked(tone);
    meow('soft', CAT_VOICE[tone]);
  };

  const pick = (id: CatDensity): void => {
    setDensity(id);
    writeCatDensity(id);
  };

  const toggleSound = (): void => {
    const next = !sound;
    setSound(next);
    writeCatSound(next);
    if (next) meowPreview();
  };

  const toggleAnim = (): void => {
    const next = !anim;
    setAnim(next);
    writeCatAnim(next);
  };

  return (
    <section className="card cat-style" id="sec-cat" aria-label="猫元素">
      <div className="section-head">
        <div>
          <h3>猫元素</h3>
          <p className="hint">想加满还是收一收，都你说了算；猫只在装饰和反馈上，不影响看数据。</p>
        </div>
        <CatFace tone="calico" mood="happy" size={34} className="cat-deco" />
      </div>

      <div className="segmented cat-density-seg" role="group" aria-label="猫元素密度">
        {CAT_DENSITIES.map((item) => (
          <button
            key={item.id}
            type="button"
            className={density === item.id ? 'on' : ''}
            aria-pressed={density === item.id}
            onClick={() => pick(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <p className="hint cat-density-desc">
        {CAT_DENSITIES.find((item) => item.id === density)?.desc}
      </p>

      <div className="cat-anim-block">
        <div className="cat-anim-head">
          <b>会动的猫</b>
          <button
            type="button"
            role="switch"
            aria-checked={anim}
            aria-label={`${anim ? '关闭' : '开启'}会动的猫`}
            className={`module-switch${anim ? ' on' : ''}`}
            onClick={toggleAnim}
          >
            <span aria-hidden="true" />
          </button>
        </div>
        <p className="hint">开场里那只是实拍小猫的循环视频；关掉就只留静态实拍图，省电也省流量。</p>
        <div className="cat-preview-row">
          <AnimatedCat tone="calico" mood="happy" size={72} label="小花歪头看你" pettable fallback={<CatFace tone="calico" mood="happy" size={66} />} />
          <AnimatedCat tone="gray" mood="open" size={72} label="灰灰坐着陪你" pettable fallback={<CatFace tone="gray" mood="open" size={66} />} />
        </div>
      </div>

      <div className="cat-sound-row">
        <div>
          <b>猫叫音效</b>
          <p className="hint">完成任务、切低电量时叫一声，用的是真猫叫录音；没有声音的环境会自动换成合成音。</p>
        </div>
        <div className="os-row">
          <button type="button" className="btn btn-sm" onClick={meowPreview}>
            试听
          </button>
          <button
            type="button"
            role="switch"
            aria-checked={sound}
            aria-label={`${sound ? '关闭' : '开启'}猫叫音效`}
            className={`module-switch${sound ? ' on' : ''}`}
            onClick={toggleSound}
          >
            <span aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="cat-row cat-roster" role="group" aria-label="五只猫">
        {CAT_ROSTER.map((cat) => (
          <button
            key={cat.tone}
            type="button"
            className={`cat-roster-item${picked === cat.tone ? ' on' : ''}${cat.tone === onDuty ? ' on-duty' : ''}`}
            aria-pressed={picked === cat.tone}
            onClick={() => petCat(cat.tone)}
          >
            <CatFace tone={cat.tone} mood={cat.mood} size={36} />
            <b>{cat.name}</b>
            <span>{cat.role}</span>
          </button>
        ))}
      </div>
      <p className="cat-roster-line">
        <b>{pickedCat.name}</b>：{duties[pickedCat.tone]}
      </p>
      <p className="hint cat-roster-sub">{pickedCat.line}</p>

      <p className="hint cat-credit">
        猫照片和视频来自 Pexels 免费素材（可商用，无需署名）；猫叫录音来自 Wikimedia Commons（CC BY-SA 3.0）。
      </p>
    </section>
  );
}