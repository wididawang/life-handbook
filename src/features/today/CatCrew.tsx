// 今天页的猫咪值班室：五只猫同框，这个点值班的那只说一句今天的话；点别的猫就换成它。
import { useState } from 'react';
import { meow } from '../../core/meow';
import type { LifeStore } from '../../core/store';
import { useLifeOs } from '../../core/useLifeOs';
import { useTodayKey } from '../../core/useToday';
import { CAT_ROSTER, CAT_VOICE, CatFace, type CatTone } from '../../ui/cats';
import { catDuties, onDutyTone } from '../more/catDuty';

export default function CatCrew({
  store,
  lowPower,
  allDone,
}: {
  store: LifeStore;
  lowPower: boolean;
  allDone: boolean;
}) {
  const { os } = useLifeOs();
  const today = useTodayKey();
  const [picked, setPicked] = useState<CatTone | null>(null);
  const hour = new Date().getHours();
  const duties = catDuties({ state: store.state, os, today, hour, lowPower });
  const onDuty = onDutyTone({ hour, lowPower, allDone });
  const active = picked ?? onDuty;
  const cat = CAT_ROSTER.find((item) => item.tone === active) ?? CAT_ROSTER[0];

  const pick = (tone: CatTone): void => {
    setPicked(tone);
    meow('soft', CAT_VOICE[tone]);
  };

  return (
    <section className="card cat-crew" aria-label="猫咪值班室">
      <div className="cat-crew-head">
        <b>猫咪值班室</b>
        <span className="cat-crew-who">
          {cat.name} · {cat.role}
          {picked === null && <em>值班中</em>}
        </span>
      </div>
      <p className="cat-crew-line">{duties[cat.tone]}</p>
      <div className="cat-crew-row" role="group" aria-label="五只猫">
        {CAT_ROSTER.map((item) => (
          <button
            key={item.tone}
            type="button"
            className={item.tone === active ? 'on' : ''}
            aria-pressed={item.tone === active}
            aria-label={`${item.name}，${item.role}`}
            onClick={() => pick(item.tone)}
          >
            <CatFace tone={item.tone} mood={item.mood} size={item.tone === active ? 38 : 28} outfit />
            <span>{item.name}</span>
          </button>
        ))}
      </div>
    </section>
  );
}