// 猫元素与音效设置：密度三档 + 猫叫开关，改完立刻生效。
import { useState } from 'react';
import {
  CAT_DENSITIES,
  readCatDensity,
  readCatSound,
  writeCatDensity,
  writeCatSound,
  type CatDensity,
} from '../../core/catStyle';
import { meowPreview } from '../../core/meow';
import { CatFace } from '../../ui/cats';
import './tools.css';

export default function CatStyle() {
  const [density, setDensity] = useState<CatDensity>(() => readCatDensity());
  const [sound, setSound] = useState<boolean>(() => readCatSound());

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

      <div className="cat-sound-row">
        <div>
          <b>猫叫音效</b>
          <p className="hint">完成任务、切低电量时叫一声。声音是实时合成的，不联网、不带音频文件。</p>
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
    </section>
  );
}