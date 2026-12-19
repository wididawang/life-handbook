import { useMemo } from 'react';
import { quoteOf } from '../data/quotes';
import { WEEKDAY_LABELS, parseKey, todayKey } from '../core/time';
import { AnimatedCat } from '../ui/AnimatedCat';
import './intro.css';

interface Props {
  onDone: () => void;
}

/** 开场封面：首次安装或版本升级后出现一次，点一下翻进今天。 */
export function IntroScreen({ onDone }: Props) {
  const day = todayKey();
  const date = parseKey(day);
  const quote = useMemo(() => quoteOf(day), [day]);

  return (
    <div className="intro" role="dialog" aria-modal="true" aria-label="开场">
      <div className="intro-paper">
        <p className="intro-kicker">LIFE LOG</p>
        <AnimatedCat
          tone="calico"
          mood="happy"
          size={184}
          video="cat/video/intro-kitten.mp4"
          poster="cat/video/intro-kitten.webp"
          className="intro-cat"
          label="扑线团的小猫"
          pettable
          fallback={
            <img
              className="intro-cat-fallback"
              src={`${import.meta.env.BASE_URL}cat/video/intro-kitten.webp`}
              alt=""
              width={184}
              height={184}
              decoding="sync"
              draggable={false}
            />
          }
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
        <p className="intro-hint">以后打开直接进今天</p>
      </div>
    </div>
  );
}

export default IntroScreen;
