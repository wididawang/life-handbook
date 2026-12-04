import { useMemo } from 'react';
import { quoteOf } from '../data/quotes';
import { todayKey } from '../lib/time';

/** 每天换一句的鼓励文案卡。 */
export function QuoteCard() {
  const quote = useMemo(() => quoteOf(todayKey()), []);
  return (
    <section className="quote-card" aria-label="今日一句">
      <span className="quote-mark">“</span>
      <p className="quote-text">{quote.text}</p>
      <div className="quote-foot">
        <span>{quote.from ? `—— ${quote.from}` : '—— 今日一句'}</span>
      </div>
    </section>
  );
}

export default QuoteCard;
