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
  const [span, setSpan] = useState<NoteSpan>('all');
  const [editing, setEditing] = useState<{ key: DateKey; id: string } | null>(null);
  const [draft, setDraft] = useState('');
  const [draftTag, setDraftTag] = useState('');
  const [draftHm, setDraftHm] = useState('');
  const { items: notices, say: setNotice } = useFlash(5000);
  const [shownDays, setShownDays] = useState(PAGE_DAYS);
  const [pic, setPic] = useState<string | null>(null);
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
            if (!keyword) return true;
            return (
              note.text.toLowerCase().includes(keyword) || note.tag.toLowerCase().includes(keyword)
            );
          }),
        }))
        .filter((group) => group.notes.length)
    );
  }, [state.notes, query, filterTag, span, today, favOnly, os.favNotes]);

  const total = groups.reduce((sum, group) => sum + group.notes.length, 0);
  // 换筛选条件就回到第一批，不然筛完之后可能一片空白
  useEffect(() => {
    setShownDays(PAGE_DAYS);
  }, [query, filterTag, span, favOnly]);
  const visible = groups.slice(0, shownDays);
  const filtering = Boolean(query.trim() || filterTag || span !== 'all' || favOnly);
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
      addNote(prev, today, value.slice(0, MAX_NOTE), tag, nowClock(), pic ?? undefined),
    );
    setText('');
    setTag('');
    setPic(null);
    setNotice('记下了');
  };

  const attach = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    setPicBusy(true);
    try {
      const photo = await preparePhoto(file, 'natural');
      await savePhoto(photo.id, photo.dataUrl);
      setPic(photo.id);
    } catch {
      setNotice('这张图没处理成功，换一张试试');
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
  };

  const saveEdit = (key: DateKey, id: string) => {
    update((prev) => updateNote(prev, key, id, draft, draftTag.slice(0, 12), draftHm));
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
            disabled={picBusy}
          >
            {picBusy ? '处理中…' : pic ? '换张照片' : '加张照片'}
          </button>
          {pic && (
            <button type="button" className="btn btn-sm" onClick={() => setPic(null)}>
              去掉照片
            </button>
          )}
          <input
            ref={picRef}
            type="file"
            accept="image/*"
            hidden
            className="file-input"
            onChange={(e) => void attach(e.target.files?.[0])}
          />
          <span
            className={`note-count${text.length >= MAX_NOTE - 50 ? ' note-count-near' : ''}`}
            aria-live="off"
          >
            {text.length}/{MAX_NOTE}
          </span>
        </div>
        {pic && (
          <div className="note-pending">
            <NotePhoto id={pic} onOpen={setBigPic} />
            <p className="hint">这张会跟这条记录一起存着，只在你自己手机里。</p>
          </div>
        )}
      </div>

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
            {TAGS.map((item) => (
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
                      {note.tag && <span className="tag tag-custom">{note.tag}</span>}
                      <div className="note-text">{note.text}</div>
                      {note.pic && <NotePhoto id={note.pic} onOpen={setBigPic} />}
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
