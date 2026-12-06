import { useMemo, useState } from 'react';
import { TAGS } from '../../data/builtin';
import type { DateKey } from '../../core/types';
import { addNote, removeNote } from '../../core/mutations';
import { WEEKDAY_LABELS, nowClock, parseKey } from '../../core/time';
import type { LifeStore } from '../../core/store';
import { useTodayKey } from '../../core/useToday';
import { useFlash } from '../../ui/useFlash';
import './notes.css';

/** 一条记录的字数上限：够写清楚一天，又不至于把 localStorage 撑爆。 */
const MAX_NOTE = 500;

function formatDay(key: DateKey, today: DateKey): string {
  const date = parseKey(key);
  const prefix = key === today ? '今天 · ' : '';
  return `${prefix}${date.getMonth() + 1}月${date.getDate()}日 ${WEEKDAY_LABELS[date.getDay()]}`;
}

export default function NotesPage({ store }: { store: LifeStore }) {
  const { state, update } = store;
  const today = useTodayKey();
  const [tag, setTag] = useState('');
  const [text, setText] = useState('');
  const { message: notice, say: setNotice } = useFlash();

  const groups = useMemo(
    () =>
      Object.keys(state.notes)
        .filter((key) => state.notes[key].length)
        .sort((a, b) => b.localeCompare(a))
        .map((key) => ({ key, notes: [...state.notes[key]].reverse() })),
    [state.notes],
  );

  const total = groups.reduce((sum, group) => sum + group.notes.length, 0);

  const submit = () => {
    const value = text.trim();
    if (!value) {
      setNotice('先写一句');
      return;
    }
    update((prev) => addNote(prev, today, value.slice(0, MAX_NOTE), tag, nowClock()));
    setText('');
    setNotice('记下了');
  };

  return (
    <>
      <div className="section-head">
        <div>
          <h2>留下今天的证据</h2>
          <p className="hint">不必写成文章，一句话也值得被收好。</p>
        </div>
      </div>

      <div className="card form-card">
        <div className="day-chips">
          {TAGS.map((item) => (
            <button
              key={item}
              type="button"
              className={`chip${tag === item ? ' on' : ''}`}
              aria-pressed={tag === item}
              onClick={() => setTag(tag === item ? '' : item)}
            >
              {item}
            </button>
          ))}
        </div>
        <label className="field field-wide note-input">
          <span>今天想记点什么</span>
          <textarea
            value={text}
            maxLength={MAX_NOTE}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            placeholder="一句话就好"
          />
        </label>
        <div className="form-actions">
          <button type="button" className="btn btn-primary" onClick={submit}>
            记下来
          </button>
          {notice && <span className="hint">{notice}</span>}
          <span
            className={`note-count${text.length >= MAX_NOTE - 50 ? ' note-count-near' : ''}`}
            aria-live="off"
          >
            {text.length}/{MAX_NOTE}
          </span>
        </div>
      </div>

      <div className="section-head section-gap">
        <div>
          <h2>过往记录</h2>
          <p className="hint">共 {total} 条</p>
        </div>
      </div>

      {groups.length === 0 && <p className="empty">还没有记录，写下第一句试试。</p>}

      {groups.map((group) => (
        <div key={group.key} className="note-group">
          <p className="note-group-title">{formatDay(group.key, today)}</p>
          <ul className="list">
            {group.notes.map((note) => (
              <li key={note.id} className="item">
                <div className="item-time">{note.hm}</div>
                <div className="item-body">
                  {note.tag && <span className="tag tag-custom">{note.tag}</span>}
                  <div className="note-text">{note.text}</div>
                </div>
                <div className="item-actions">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      if (!window.confirm('删掉这条记录？删了就找不回来。')) return;
                      update((prev) => removeNote(prev, group.key, note.id));
                      setNotice('已删');
                    }}
                  >
                    删
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}

      <footer className="foot">
        <span>记录会存在这个浏览器里。</span>
        <span>清缓存前记得备份。</span>
      </footer>
    </>
  );
}
