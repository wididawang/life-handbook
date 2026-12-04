import { useMemo } from 'react';
import introCat from '../assets/intro-cat.png';
import { quoteOf } from '../data/quotes';
import { WEEKDAY_LABELS, parseKey, todayKey } from '../lib/time';

interface Props {
  onDone: () => void;
}

/** 开场封面：每天第一次打开出现一次。 */
export function IntroScreen({ onDone }: Props) {
  const day = todayKey();
  const date = parseKey(day);
  const quote = useMemo(() => quoteOf(day), [day]);

  return (
    <div className="intro" role="dialog" aria-modal="true" aria-label="开场">
      <div className="intro-paper">
        <p className="intro-kicker">LIFE LOG</p>
        <img className="intro-cat" src={introCat} alt="橘猫" draggable={false} />
        <h1 className="intro-title">生活手帐</h1>
        <p className="intro-sub">把一天，过成自己喜欢的样子</p>

        <p className="intro-date">
          {date.getMonth() + 1} 月 {date.getDate()} 日 · {WEEKDAY_LABELS[date.getDay()]}
        </p>
        <p className="intro-quote">“{quote.text}”</p>

        <button type="button" className="btn intro-btn" onClick={onDone}>
          翻开今天
        </button>
        <p className="intro-hint">每天第一次打开只出现一次</p>
      </div>
    </div>
  );
}

export default IntroScreen;
