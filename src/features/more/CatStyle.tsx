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
import { meowPreview } from '../../core/meow';
import { CatFace } from '../../ui/cats';
import { AnimatedCat } from '../../ui/AnimatedCat';
import './tools.css';

export default function CatStyle() {
  const [density, setDensity] = useState<CatDensity>(() => readCatDensity());
  const [sound, setSound] = useState<boolean>(() => readCatSound());
  const [anim, setAnim] = useState<boolean>(() => readCatAnim());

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
        <p className="hint">开场和空状态里的猫是逐帧动画；关掉就只留静态图标，省电也省流量。</p>
        <div className="cat-preview-row" aria-hidden="true">
          <AnimatedCat clip="cat3" size={72} label="白猫在饭盆边上" fallback={<CatFace tone="cream" mood="happy" size={44} />} />
          <AnimatedCat clip="cat2" size={72} label="箱子里探头的小猫" fallback={<CatFace tone="gray" mood="open" size={44} />} />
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

      <div className="cat-row" aria-hidden="true">
        <CatFace tone="orange" mood="open" size={30} />
        <CatFace tone="ink" mood="calm" size={30} />
        <CatFace tone="cream" mood="happy" size={30} />
        <CatFace tone="calico" mood="sleepy" size={30} />
        <CatFace tone="gray" mood="open" size={30} />
      </div>

      <p className="hint cat-credit">
        猫动画来自 LottieFiles 免费素材，猫叫录音来自 Wikimedia Commons（CC BY-SA 3.0）。
      </p>
    </section>
  );
}