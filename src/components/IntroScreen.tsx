import { useEffect, useMemo } from 'react';
import { quoteOf } from '../data/quotes';
import { WEEKDAY_LABELS, parseKey, todayKey } from '../lib/time';

interface Props {
  onDone: () => void;
}

/** 开场封面：每次打开都出现，点一下翻进今天。 */
export function IntroScreen({ onDone }: Props) {
  const day = todayKey();
  const date = parseKey(day);
  const quote = useMemo(() => quoteOf(day), [day]);

  useEffect(() => {
    // 静态开机封面用完即撤，避免和 React 的卡片叠着。
    document.getElementById('boot')?.remove();
  }, []);

  return (
    <div className="intro" role="dialog" aria-modal="true" aria-label="开场">
      <div className="intro-paper">
        <p className="intro-kicker">LIFE LOG</p>
        <img
          className="intro-cat"
          src={`${import.meta.env.BASE_URL}intro-cat.webp`}
          alt="橘猫"
          width={168}
          height={168}
          decoding="sync"
          draggable={false}
        />
        <h1 className="intro-title">生活手帐</h1>
        <p className="intro-sub">把一天，过成自己喜欢的样子</p>

        <p className="intro-date">
          {date.getMonth() + 1} 月 {date.getDate()} 日 · {WEEKDAY_LABELS[date.getDay()]}
        </p>
        <p className="intro-quote">“{quote.text}”</p>

        <button type="button" className="btn intro-btn" onClick={onDone}>
          翻开今天
        </button>
        <p className="intro-hint">每次打开都从这一页开始</p>
      </div>
    </div>
  );
}

export default IntroScreen;
