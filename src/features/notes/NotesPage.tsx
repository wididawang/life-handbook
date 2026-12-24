import { useEffect, useMemo, useRef, useState } from 'react';
import { TAGS } from '../../data/builtin';
import { NOTE_TEMPLATES } from '../../data/templates';
import { toggleFavNote } from '../../core/lifeos';
import { useLifeOs } from '../../core/useLifeOs';
import type { DateKey, Note } from '../../core/types';
import { addNote, removeNote, restoreNote, updateNote } from '../../core/mutations';
import { preparePhoto, readPhoto, savePhoto } from '../../core/photos';
import { WEEKDAY_LABELS, nowClock, parseKey } from '../../core/time';
import type { LifeStore } from '../../core/store';
import { useTodayKey } from '../../core/useToday';
import { Toast } from '../../ui/Toast';
import { useFlash } from '../../ui/useFlash';
import { NOTE_SPANS, spanStart, type NoteSpan } from './range';
import './notes.css';

/** 一条记录的字数上限：够写清楚一天，又不至于把 localStorage 撑爆。 */
const MAX_NOTE = 500;
const MAX_PICS = 9;
const MOODS = ['开心', '平静', '充实', '疲惫', '低落', '焦虑'];

/** 一条记录的所有配图（兼容旧版单图 pic 与 V2 多图 pics）。 */
function notePhotoIds(note: Note): string[] {
  return [...new Set([...(note.pics ?? []), ...(note.pic ? [note.pic] : [])])];
}

/**
 * 一次先画几天的记录。
 *
 * 攒了几百天后，把所有分组一次性渲染出来会明显卡（每条都有输入框和两个按钮）。
 * 先画最近的一批，想看更早的点一下再往下接。
 */
const PAGE_DAYS = 8;

function formatDay(key: DateKey, today: DateKey): string {
  const date = parseKey(key);
  const prefix = key === today ? '今天 · ' : '';
  return `${prefix}${date.getMonth() + 1}月${date.getDate()}日 ${WEEKDAY_LABELS[date.getDay()]}`;
}

/** 记录配图的小缩略图，点了看大图。 */
function NotePhoto({ id, onOpen }: { id: string; onOpen: (src: string) => void }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void readPhoto(id).then((value) => {
      if (alive) setSrc(value);
    });
    return () => {
      alive = false;
    };
  }, [id]);
  if (!src) return null;
  return (
    <button type="button" className="note-photo" onClick={() => onOpen(src)} aria-label="看大图">
      <img src={src} alt="" />
    </button>
  );
}

const DRAFT_KEY = 'lc_note_draft_v1';

function readDraft(): { text: string; tag: string } {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return { text: '', tag: '' };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { text: '', tag: '' };
    const value = parsed as { text?: unknown; tag?: unknown };
    return {
      text: typeof value.text === 'string' ? value.text.slice(0, MAX_NOTE) : '',
      tag: typeof value.tag === 'string' ? value.tag : '',
    };
  } catch {
    return { text: '', tag: '' };
  }
}

const initialDraft = readDraft();

export default function NotesPage({ store }: { store: LifeStore }) {
  const { state, update } = store;
  const { os, update: updateLife } = useLifeOs();
  const today = useTodayKey();
  const [favOnly, setFavOnly] = useState(false);
  const [tag, setTag] = useState(initialDraft.tag);
  // 没点「记下来」的草稿跨页面保留，切走再回来还在。
  const [text, setText] = useState(initialDraft.text);
  const [query, setQuery] = useState('');
  const [filterTag, setFilterTag] = useState('');
  const [filterMood, setFilterMood] = useState('');
  const [span, setSpan] = useState<NoteSpan>('all');
  const [mood, setMood] = useState('');
  const [editing, setEditing] = useState<{ key: DateKey; id: string } | null>(null);
  const [draft, setDraft] = useState('');
  const [draftTag, setDraftTag] = useState('');
  const [draftHm, setDraftHm] = useState('');
  const [draftMood, setDraftMood] = useState('');
  const [draftPics, setDraftPics] = useState<string[]>([]);
  const { items: notices, say: setNotice } = useFlash(5000);
  const [shownDays, setShownDays] = useState(PAGE_DAYS);
  const [pics, setPics] = useState<string[]>([]);
  const [picBusy, setPicBusy] = useState(false);
  const [bigPic, setBigPic] = useState<string | null>(null);
  const picRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      if (text || tag) {
        window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ text, tag }));
      } else {
        window.localStorage.removeItem(DRAFT_KEY);
      }
    } catch {
      // 存不下就只在当前页面里保留。
    }
  }, [text, tag]);

  useEffect(() => {
    if (!bigPic) return;
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setBigPic(null);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, [bigPic]);

  // 编辑标签时给已有标签留个下拉，手打过的自定义标签也能直接选回来。
  const tagOptions = useMemo(() => {
    const used = new Set<string>(TAGS);
    for (const notes of Object.values(state.notes)) {
      for (const note of notes) if (note.tag) used.add(note.tag);
    }
    return [...used].sort((a, b) => a.localeCompare(b, 'zh'));
  }, [state.notes]);

  const groups = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    const start = spanStart(today, span);
    return (
      Object.keys(state.notes)
        .filter((key) => state.notes[key].length)
        // 日期键就是 YYYY-MM-DD，字符串比大小等于比日期，不用造 Date。
        .filter((key) => !start || key >= start)
        .sort((a, b) => b.localeCompare(a))
        .map((key) => ({
          key,
          notes: [...state.notes[key]].reverse().filter((note) => {
            if (favOnly && !os.favNotes.includes(note.id)) return false;
            if (filterTag && note.tag !== filterTag) return false;
            if (filterMood && note.mood !== filterMood) return false;
            if (!keyword) return true;
            return (
              note.text.toLowerCase().includes(keyword) ||
              note.tag.toLowerCase().includes(keyword) ||
              (note.mood ?? '').toLowerCase().includes(keyword)
            );
          }),
        }))
        .filter((group) => group.notes.length)
    );
  }, [state.notes, query, filterTag, filterMood, span, today, favOnly, os.favNotes]);

  const total = groups.reduce((sum, group) => sum + group.notes.length, 0);
  // 换筛选条件就回到第一批，不然筛完之后可能一片空白
  useEffect(() => {
    setShownDays(PAGE_DAYS);
  }, [query, filterTag, filterMood, span, favOnly]);
  const visible = groups.slice(0, shownDays);
  const filtering = Boolean(query.trim() || filterTag || filterMood || span !== 'all' || favOnly);
  const monthStats = useMemo(() => {
    const start = spanStart(today, 'month');
    if (!start) return null;
    let count = 0;
    let days = 0;
    const moodCount = new Map<string, number>();
    for (const [key, list] of Object.entries(state.notes)) {
      if (key < start) continue;
      if (list.length) days += 1;
      for (const n of list) {
        count += 1;
        if (n.mood) moodCount.set(n.mood, (moodCount.get(n.mood) ?? 0) + 1);
      }
    }
    const topMood =
      [...moodCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
    return { count, days, topMood };
  }, [state.notes, today]);
  // 一条都还没写过的时候，搜索和标签都是摆设，先把它们收起来。
  const saved = useMemo(
    () => Object.values(state.notes).reduce((sum, list) => sum + list.length, 0),
    [state.notes],
  );

  const submit = () => {
    const value = text.trim();
    if (!value) {
      setNotice('先写一句');
      return;
    }
    update((prev) =>
      addNote(prev, today, value.slice(0, MAX_NOTE), tag, nowClock(), pics[0], pics, mood),
    );
    setText('');
    setTag('');
    setPics([]);
    setMood('');
    setNotice('记下了');
  };

  const attach = async (files: FileList | null): Promise<void> => {
    if (!files || files.length === 0) return;
    const remaining = MAX_PICS - pics.length;
    if (remaining <= 0) {
      setNotice(`一条记录最多 ${MAX_PICS} 张照片`);
      return;
    }
    setPicBusy(true);
    const added: string[] = [];
    try {
      for (const file of Array.from(files).slice(0, remaining)) {
        const photo = await preparePhoto(file, 'natural');
        await savePhoto(photo.id, photo.dataUrl);
        added.push(photo.id);
      }
      if (added.length) setPics((prev) => [...prev, ...added].slice(0, MAX_PICS));
      if (files.length > remaining) setNotice(`一条记录最多 ${MAX_PICS} 张，多的没收进来`);
    } catch {
      if (added.length) setPics((prev) => [...prev, ...added].slice(0, MAX_PICS));
      setNotice('有张图没处理成功，换一张试试');
    } finally {
      setPicBusy(false);
      if (picRef.current) picRef.current.value = '';
    }
  };

  const startEdit = (key: DateKey, note: Note) => {
    setEditing({ key, id: note.id });
    setDraft(note.text);
    setDraftTag(note.tag);
    setDraftHm(note.hm);
    setDraftMood(note.mood ?? '');
    setDraftPics(notePhotoIds(note));
  };

  const saveEdit = (key: DateKey, id: string) => {
    update((prev) =>
      updateNote(prev, key, id, draft, draftTag.slice(0, 12), draftHm, {
        mood: draftMood,
        pics: draftPics,
      }),
    );
    setEditing(null);
    setNotice('改好了');
  };

  const remove = (key: DateKey, note: Note) => {
    const index = (state.notes[key] ?? []).findIndex((item) => item.id === note.id);
    update((prev) => removeNote(prev, key, note.id));
    setNotice('已删除这条记录', {
      label: '撤销',
      run: () => update((prev) => restoreNote(prev, key, note, index)),
    });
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
        <div className="note-templates" aria-label="记录模板">
          <span className="hint">模板：</span>
          {NOTE_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              className="chip"
              onClick={() => {
                setTag(tpl.tag);
                setText((prev) =>
                  prev.trim() ? `${prev.trimEnd()}\n${tpl.scaffold}` : tpl.scaffold,
                );
              }}
            >
              {tpl.title}
            </button>
          ))}
        </div>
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
        <div className="day-chips" role="group" aria-label="心情（可不选）">
          {MOODS.map((item) => (
            <button
              key={item}
              type="button"
              className={`chip${mood === item ? ' on' : ''}`}
              aria-pressed={mood === item}
              onClick={() => setMood(mood === item ? '' : item)}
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
          <button
            type="button"
            className="btn"
            onClick={() => picRef.current?.click()}
            disabled={picBusy || pics.length >= MAX_PICS}
          >
            {picBusy ? '处理中…' : pics.length ? `加照片（${pics.length}/${MAX_PICS}）` : '加张照片'}
          </button>
          {pics.length > 0 && (
            <button type="button" className="btn btn-sm" onClick={() => setPics([])}>
              清空照片
            </button>
          )}
          <input
            ref={picRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            className="file-input"
            onChange={(e) => void attach(e.target.files)}
          />
          <span
            className={`note-count${text.length >= MAX_NOTE - 50 ? ' note-count-near' : ''}`}
            aria-live="off"
          >
            {text.length}/{MAX_NOTE}
          </span>
        </div>
        {pics.length > 0 && (
          <div className="note-pending">
            <div className="note-pending-grid">
              {pics.map((id) => (
                <div key={id} className="note-pending-item">
                  <NotePhoto id={id} onOpen={setBigPic} />
                  <button
                    type="button"
                    className="btn btn-sm"
                    aria-label="移除这张待保存照片"
                    onClick={() => setPics((prev) => prev.filter((x) => x !== id))}
                  >
                    移除
                  </button>
                </div>
              ))}
            </div>
            <p className="hint">这些会跟这条记录一起存着，只在你自己手机里。</p>
          </div>
        )}
      </div>

      {monthStats && span === 'month' && (
        <section className="card note-month-summary" aria-label="近 30 天记录回顾">
          <p className="os-kicker">近 30 天回顾</p>
          <p className="hint">
            记了 {monthStats.count} 条，覆盖 {monthStats.days} 天
            {monthStats.topMood ? `；出现最多的心情是「${monthStats.topMood}」` : '；还没选过心情'}
            。
          </p>
        </section>
      )}

      <div className="section-head section-gap">
        <div>
          <h2>过往记录</h2>
          {saved > 0 && (
            <p className="hint">
              共 {total} 条{filtering ? ' · 筛选中' : ''}
            </p>
          )}
        </div>
      </div>

      {saved > 0 && (
        <div className="note-filter">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜内容或标签"
            aria-label="搜索记录"
          />
          <div className="segmented span-switch" role="group" aria-label="按时间筛选">
            {NOTE_SPANS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={span === item.id ? 'on' : ''}
                aria-pressed={span === item.id}
                onClick={() => setSpan(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="day-chips">
            <button
              type="button"
              className={`chip${filterTag === '' ? ' on' : ''}`}
              aria-pressed={filterTag === ''}
              onClick={() => setFilterTag('')}
            >
              所有标签
            </button>
            <button
              type="button"
              className={`chip${favOnly ? ' on' : ''}`}
              aria-pressed={favOnly}
              onClick={() => setFavOnly((v) => !v)}
            >
              ★ 只看收藏
            </button>
            {tagOptions.map((item) => (
              <button
                key={item}
                type="button"
                className={`chip${filterTag === item ? ' on' : ''}`}
                aria-pressed={filterTag === item}
                onClick={() => setFilterTag(filterTag === item ? '' : item)}
              >
                {item}
              </button>
            ))}
          </div>
          <div className="day-chips" role="group" aria-label="按心情筛选">
            <button
              type="button"
              className={`chip${filterMood === '' ? ' on' : ''}`}
              aria-pressed={filterMood === ''}
              onClick={() => setFilterMood('')}
            >
              所有心情
            </button>
            {MOODS.map((item) => (
              <button
                key={item}
                type="button"
                className={`chip${filterMood === item ? ' on' : ''}`}
                aria-pressed={filterMood === item}
                onClick={() => setFilterMood(filterMood === item ? '' : item)}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
      )}

      {groups.length === 0 && (
        <p className="empty">
          {favOnly
            ? '还没有收藏的记录，点记录旁边的星星就能收进来。'
            : query.trim()
              ? '没有符合条件的记录，换个词试试。'
              : span !== 'all'
                ? '这段时间还没有记录，换成「全部」看看。'
                : '还没有记录，写下第一句试试。'}
        </p>
      )}

      {visible.map((group) => (
        <div key={group.key} className="note-group">
          <p className="note-group-title">{formatDay(group.key, today)}</p>
          <ul className="list">
            {group.notes.map((note) => {
              const isEditing = editing?.key === group.key && editing.id === note.id;
              return (
                <li key={note.id} className="item">
                  <div className="item-time">{note.hm}</div>
                  {isEditing ? (
                    <div className="item-body note-edit">
                      <textarea
                        rows={3}
                        maxLength={MAX_NOTE}
                        value={draft}
                        aria-label="编辑记录"
                        onChange={(e) => setDraft(e.target.value)}
                      />
                      <div className="note-edit-meta">
                        <label>
                          <span>标签</span>
                          <input
                            list="note-tag-options"
                            value={draftTag}
                            maxLength={12}
                            placeholder="可不填"
                            onChange={(e) => setDraftTag(e.target.value)}
                          />
                        </label>
                        <label>
                          <span>时间</span>
                          <input
                            type="time"
                            value={draftHm}
                            onChange={(e) => setDraftHm(e.target.value)}
                          />
                        </label>
                      </div>
                      <div className="note-edit-mood">
                        <span>心情</span>
                        <div className="day-chips" role="group" aria-label="编辑心情">
                          <button
                            type="button"
                            className={`chip${draftMood === '' ? ' on' : ''}`}
                            aria-pressed={draftMood === ''}
                            onClick={() => setDraftMood('')}
                          >
                            不选
                          </button>
                          {MOODS.map((item) => (
                            <button
                              key={item}
                              type="button"
                              className={`chip${draftMood === item ? ' on' : ''}`}
                              aria-pressed={draftMood === item}
                              onClick={() => setDraftMood(draftMood === item ? '' : item)}
                            >
                              {item}
                            </button>
                          ))}
                        </div>
                      </div>
                      {draftPics.length > 0 && (
                        <div className="note-pending-grid">
                          {draftPics.map((id) => (
                            <div key={id} className="note-pending-item">
                              <NotePhoto id={id} onOpen={setBigPic} />
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() =>
                                  setDraftPics((prev) => prev.filter((x) => x !== id))
                                }
                              >
                                移除
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="form-actions">
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => saveEdit(group.key, note.id)}
                        >
                          保存
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => setEditing(null)}
                        >
                          取消
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="item-body">
                      <div className="note-tags-line">
                        {note.tag && <span className="tag tag-custom">{note.tag}</span>}
                        {note.mood && <span className="tag tag-mood">心情 · {note.mood}</span>}
                      </div>
                      <div className="note-text">{note.text}</div>
                      {notePhotoIds(note).length > 0 && (
                        <div className="note-photos">
                          {notePhotoIds(note).map((id) => (
                            <NotePhoto key={id} id={id} onOpen={setBigPic} />
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  {!isEditing && (
                    <div className="item-actions">
                      <button
                        type="button"
                        className="btn btn-sm"
                        aria-label={
                          os.favNotes.includes(note.id)
                            ? `取消收藏 ${note.hm} 的记录`
                            : `收藏 ${note.hm} 的记录`
                        }
                        aria-pressed={os.favNotes.includes(note.id)}
                        onClick={() => updateLife((prev) => toggleFavNote(prev, note.id))}
                      >
                        {os.favNotes.includes(note.id) ? '★' : '☆'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        aria-label={`修改 ${note.hm} 的记录`}
                        onClick={() => startEdit(group.key, note)}
                      >
                        改
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        aria-label={`删除 ${note.hm} 的记录`}
                        onClick={() => remove(group.key, note)}
                      >
                        删
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}

      <datalist id="note-tag-options">
        {tagOptions.map((item) => (
          <option key={item} value={item} />
        ))}
      </datalist>

      {groups.length > visible.length && (
        <div className="form-actions">
          <button
            type="button"
            className="btn"
            onClick={() => setShownDays((days) => days + PAGE_DAYS)}
          >
            加载更早的记录（还有 {groups.length - visible.length} 天）
          </button>
        </div>
      )}

      <Toast items={notices} />

      {bigPic && (
        <div
          className="photo-mask"
          onClick={() => setBigPic(null)}
          role="dialog"
          aria-modal="true"
          aria-label="看大图"
        >
          <img src={bigPic} alt="记录照片大图" />
          <button
            type="button"
            className="photo-close"
            aria-label="关闭大图"
            autoFocus
            onClick={(e) => {
              e.stopPropagation();
              setBigPic(null);
            }}
          >
            关闭
          </button>
        </div>
      )}

      <footer className="foot">
        <span>记录会存在这个浏览器里。</span>
        <span>清缓存前记得备份。</span>
      </footer>
    </>
  );
}
