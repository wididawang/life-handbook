import { useMemo, useState } from 'react';
import { useLifeApp, type LifeSection } from './app-context';
import { EmptyState, Modal, PhotoThumb, PhotoViewer, SectionTitle } from './common';
import { MoodChip, formatWishMeta } from './lifeBits';
import {
  CATEGORIES,
  CATEGORY_MAP,
  LIST_CATEGORY_MAP,
  WISH_CATEGORY_MAP,
} from '../../content/categories';
import { CHALLENGES } from '../../content/challenges';
import { buildFootprintEvents, onThisDay, type FootprintEvent } from '../../core/v3/discovery';
import { formatShoppingMeta } from '../../core/v3/home';
import { formatDateLabel, formatDateTime, formatMonthLabel, todayKey } from '../../core/time';
import type {
  ContentCollection,
  FavoriteSourceType,
  LifeMoment,
  LifestyleList,
  ListCategory,
  WishCategory,
  Wishlist,
} from '../../core/v3/types';
import { LIST_CATEGORIES, WISH_CATEGORIES } from '../../core/v3/types';

const LIFE_SECTIONS: { id: LifeSection; label: string }[] = [
  { id: 'moments', label: '生活片段' },
  { id: 'favorites', label: '我的收藏' },
  { id: 'wishes', label: '心愿清单' },
  { id: 'lists', label: '生活清单' },
  { id: 'footprints', label: '我的足迹' },
];

function ConfirmInline({
  text,
  onCancel,
  onConfirm,
}: {
  text: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="v3-confirm-row">
      <span>{text}</span>
      <button type="button" className="btn btn-sm" onClick={onCancel}>
        取消
      </button>
      <button type="button" className="btn btn-sm v3-danger-btn" onClick={onConfirm}>
        确认
      </button>
    </div>
  );
}

// —— 生活片段 ——
function MomentsSection() {
  const { state, service, toast, openMoment, openMomentDetail } = useLifeApp();
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('');
  const [month, setMonth] = useState('all');
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    state.moments.forEach((m) => m.tags.forEach((t) => set.add(t)));
    return [...set].sort();
  }, [state.moments]);
  const months = useMemo(() => {
    const set = new Set(state.moments.map((m) => m.date.slice(0, 7)));
    return [...set].sort().reverse();
  }, [state.moments]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.moments
      .filter((m) => {
        if (month !== 'all' && !m.date.startsWith(month)) return false;
        if (tag && !m.tags.includes(tag)) return false;
        if (!q) return true;
        return [m.text, m.tags.join(' '), m.date, m.mood ?? ''].join(' ').toLowerCase().includes(q);
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [state.moments, query, tag, month]);

  const grouped = useMemo(() => {
    const map = new Map<string, LifeMoment[]>();
    for (const m of filtered) {
      const key = m.date.slice(0, 7);
      const list = map.get(key) ?? [];
      list.push(m);
      map.set(key, list);
    }
    return [...map.entries()];
  }, [filtered]);

  const remove = async (id: string) => {
    try {
      await service.deleteMoment(id);
      setPendingDelete(null);
      toast('生活片段已删除，图片也已清理');
    } catch (error) {
      toast(error instanceof Error ? error.message : '删除失败');
    }
  };

  return (
    <section>
      <SectionTitle
        title={`生活片段${state.moments.length ? ` · ${state.moments.length}` : ''}`}
        hint="一张照片、一句话，都可以是一条生活片段"
        action={
          <button type="button" className="btn btn-primary btn-sm" onClick={() => openMoment()}>
            ＋ 记录生活
          </button>
        }
      />
      {state.moments.length > 0 && (
        <div className="v3-filter-bar">
          <label className="v3-search v3-search-grow">
            <span className="v3-search-ico" aria-hidden="true">⌕</span>
            <input
              type="search"
              value={query}
              placeholder="搜索文字、标签或日期…"
              aria-label="搜索生活片段"
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <select value={month} aria-label="按月份筛选" onChange={(event) => setMonth(event.target.value)}>
            <option value="all">全部月份</option>
            {months.map((m) => (
              <option key={m} value={m}>
                {formatMonthLabel(m)}
              </option>
            ))}
          </select>
          <select value={tag} aria-label="按标签筛选" onChange={(event) => setTag(event.target.value)}>
            <option value="">全部标签</option>
            {allTags.map((t) => (
              <option key={t} value={t}>
                #{t}
              </option>
            ))}
          </select>
        </div>
      )}

      {!state.moments.length ? (
        <EmptyState
          title="还没有生活片段"
          hint="不用想标题，也不用写很多字，拍一张照片就能保存下来。"
          action={
            <button type="button" className="btn btn-primary btn-sm" onClick={() => openMoment()}>
              记录第一条生活片段
            </button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="没有找到符合条件的生活片段"
          hint="换个关键词或清除筛选看看。"
          action={
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setQuery('');
                setTag('');
                setMonth('all');
              }}
            >
              清除筛选
            </button>
          }
        />
      ) : (
        grouped.map(([ym, list]) => (
          <div key={ym} className="v3-moment-group">
            <h3 className="v3-month-title">{formatMonthLabel(ym)}</h3>
            <div className="v3-moment-list">
              {list.map((moment) => (
                <article key={moment.id} className="v3-moment-card card">
                  <div className="v3-moment-head">
                    <span className="v3-date-chip">{formatDateLabel(moment.date)}</span>
                    {moment.mood && <MoodChip mood={moment.mood} />}
                  </div>
                  {moment.imageIds.length > 0 && (
                    <div className={`v3-moment-photos n${Math.min(3, moment.imageIds.length)}`}>
                      {moment.imageIds.map((id, index) => (
                        <PhotoThumb
                          key={id}
                          id={id}
                          alt={`生活片段图片 ${index + 1}`}
                          onClick={() => setLightbox(id)}
                        />
                      ))}
                    </div>
                  )}
                  {moment.text && <p className="v3-moment-text">{moment.text}</p>}
                  {moment.tags.length > 0 && (
                    <div className="v3-tag-row">
                      {moment.tags.map((t) => (
                        <button
                          key={t}
                          type="button"
                          className="v3-mini-tag v3-mini-tag-btn"
                          onClick={() => setTag(t)}
                        >
                          #{t}
                        </button>
                      ))}
                    </div>
                  )}
                  {pendingDelete === moment.id ? (
                    <ConfirmInline
                      text="删除这条生活片段？关联图片也会清理。"
                      onCancel={() => setPendingDelete(null)}
                      onConfirm={() => void remove(moment.id)}
                    />
                  ) : (
                    <div className="v3-moment-actions">
                      <button type="button" className="btn btn-sm" onClick={() => openMomentDetail(moment)}>
                        查看
                      </button>
                      <button type="button" className="btn btn-sm" onClick={() => openMoment(moment)}>
                        编辑
                      </button>
                      <button
                        type="button"
                        className="v3-text-danger"
                        onClick={() => setPendingDelete(moment.id)}
                      >
                        删除
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          </div>
        ))
      )}
      {lightbox && <PhotoViewer id={lightbox} onClose={() => setLightbox(null)} />}
    </section>
  );
}

// —— 我的收藏 ——
const FAV_TYPES: { id: FavoriteSourceType | 'all'; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'content', label: '灵感' },
  { id: 'advice', label: '生活建议' },
  { id: 'theme', label: '生活主题' },
];

function FavoritesSection() {
  const { state, service, toast, openContent, openWish } = useLifeApp();
  const [type, setType] = useState<FavoriteSourceType | 'all'>('all');
  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const pool = service.contentPool();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.favorites.filter((fav) => {
      if (type !== 'all' && fav.sourceType !== type) return false;
      if (category !== 'all' && fav.snapshot.category !== category) return false;
      if (!q) return true;
      return [fav.snapshot.title, fav.snapshot.summary, fav.snapshot.tags.join(' '), fav.snapshot.sourceName]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [state.favorites, type, category, query]);

  const viewFavorite = (fav: ContentCollection) => {
    const content = fav.sourceType === 'content' ? pool.find((c) => c.id === fav.sourceId) ?? null : null;
    if (content) openContent({ content });
    else openContent({ content: null, snapshot: fav.snapshot, favoriteId: fav.id });
  };

  return (
    <section>
      <SectionTitle
        title={`我的收藏${state.favorites.length ? ` · ${state.favorites.length}` : ''}`}
        hint="首页、灵感、生活建议和每周主题的收藏都汇总在这里"
      />
      {state.favorites.length > 0 && (
        <div className="v3-filter-bar">
          <label className="v3-search v3-search-grow">
            <span className="v3-search-ico" aria-hidden="true">⌕</span>
            <input
              type="search"
              value={query}
              placeholder="搜索收藏内容…"
              aria-label="搜索我的收藏"
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <select value={category} aria-label="按分类筛选收藏" onChange={(event) => setCategory(event.target.value)}>
            <option value="all">全部分类</option>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="v3-chip-wrap v3-fav-type-row">
        {FAV_TYPES.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`chip${type === item.id ? ' on' : ''}`}
            onClick={() => setType(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {!state.favorites.length ? (
        <EmptyState
          title="收藏夹还是空的"
          hint="在「今天」或「灵感」看到喜欢的内容，点一下收藏就会出现在这里。"
        />
      ) : filtered.length === 0 ? (
        <EmptyState title="没有符合条件的收藏" hint="换个类型或分类看看。" />
      ) : (
        <div className="v3-fav-list">
          {filtered.map((fav) => {
            const cat = fav.snapshot.category ? CATEGORY_MAP[fav.snapshot.category] : null;
            const typeLabel =
              fav.sourceType === 'content' ? '灵感' : fav.sourceType === 'advice' ? '生活建议' : '生活主题';
            return (
              <article key={fav.id} className="card v3-fav-card">
                <div
                  className="v3-fav-cover"
                  style={
                    cat
                      ? { ['--cat-accent' as string]: cat.accent, ['--cat-soft' as string]: cat.soft }
                      : undefined
                  }
                >
                  <img src={`${import.meta.env.BASE_URL}${fav.snapshot.cover ?? 'covers/style.svg'}`} alt="" />
                </div>
                <div className="v3-fav-copy">
                  <div className="v3-content-chips">
                    <span className="v3-mini-tag">{typeLabel}</span>
                    {cat && <span className="v3-cat-text">{cat.name}</span>}
                    <span className="v3-soft-tip">收藏于 {formatDateTime(fav.savedAt)}</span>
                  </div>
                  <h3>{fav.snapshot.title}</h3>
                  <p>{fav.snapshot.summary}</p>
                  <small className="v3-source-line">来源：{fav.snapshot.sourceName}</small>
                  {pendingDelete === fav.id ? (
                    <ConfirmInline
                      text="取消收藏这条内容？"
                      onCancel={() => setPendingDelete(null)}
                      onConfirm={() => {
                        void service
                          .removeFavorite(fav.id)
                          .then(() => {
                            setPendingDelete(null);
                            toast('已取消收藏');
                          })
                          .catch((error) => toast(error instanceof Error ? error.message : '操作失败'));
                      }}
                    />
                  ) : (
                    <div className="v3-moment-actions">
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => viewFavorite(fav)}>
                        查看内容
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          openWish(undefined, {
                            title: fav.snapshot.title.slice(0, 40),
                            note: fav.snapshot.summary.slice(0, 120),
                            linkedFavoriteId: fav.id,
                          })
                        }
                      >
                        ♡ 加入心愿
                      </button>
                      <button
                        type="button"
                        className="v3-text-danger"
                        onClick={() => setPendingDelete(fav.id)}
                      >
                        取消收藏
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

// —— 心愿清单 ——
function WishesSection() {
  const { state, service, toast, openWish } = useLifeApp();
  const [filter, setFilter] = useState<'all' | 'active' | 'done'>('all');
  const [category, setCategory] = useState<WishCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.wishes.filter((w) => {
      if (filter === 'active' && w.done) return false;
      if (filter === 'done' && !w.done) return false;
      if (category !== 'all' && w.category !== category) return false;
      if (!q) return true;
      return [w.title, w.note, WISH_CATEGORY_MAP[w.category]].join(' ').toLowerCase().includes(q);
    });
  }, [state.wishes, filter, category, query]);

  const linkedTitle = (wish: Wishlist): string | null => {
    if (!wish.linkedFavoriteId) return null;
    return state.favorites.find((f) => f.id === wish.linkedFavoriteId)?.snapshot.title ?? null;
  };

  return (
    <section>
      <SectionTitle
        title={`心愿清单${state.wishes.length ? ` · ${state.wishes.length}` : ''}`}
        hint="想去的城市、想看的电影、想尝的店，都可以先放在这里"
        action={
          <button type="button" className="btn btn-primary btn-sm" onClick={() => openWish()}>
            ＋ 添加心愿
          </button>
        }
      />
      {state.wishes.length > 0 && (
        <div className="v3-filter-bar">
          <label className="v3-search v3-search-grow">
            <span className="v3-search-ico" aria-hidden="true">⌕</span>
            <input
              type="search"
              value={query}
              placeholder="搜索心愿或备注…"
              aria-label="搜索心愿"
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <select value={category} aria-label="按分类筛选心愿" onChange={(event) => setCategory(event.target.value as WishCategory | 'all')}>
            <option value="all">全部分类</option>
            {WISH_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="v3-chip-wrap">
        {(['all', 'active', 'done'] as const).map((id) => (
          <button
            key={id}
            type="button"
            className={`chip${filter === id ? ' on' : ''}`}
            onClick={() => setFilter(id)}
          >
            {id === 'all' ? '全部' : id === 'active' ? '想完成' : '已完成'}
          </button>
        ))}
      </div>

      {!state.wishes.length ? (
        <EmptyState
          title="还没有心愿"
          hint="把想做的事写下来，有空的时候慢慢完成。"
          action={
            <button type="button" className="btn btn-primary btn-sm" onClick={() => openWish()}>
              写下第一个心愿
            </button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState title="没有找到符合条件的心愿" hint="换个筛选或关键词试试。" />
      ) : (
        <div className="v3-wish-list">
          {filtered.map((wish) => (
            <article key={wish.id} className={`card v3-wish-card${wish.done ? ' is-done' : ''}`}>
              <button
                type="button"
                className="v3-check v3-wish-check"
                aria-label={wish.done ? '恢复未完成' : '标记已完成'}
                aria-pressed={wish.done}
                onClick={() => {
                  void service
                    .toggleWish(wish.id)
                    .then(() => toast(wish.done ? '已恢复为想完成' : '太棒了，又完成一个心愿'))
                    .catch((error) => toast(error instanceof Error ? error.message : '操作失败'));
                }}
              >
                {wish.done ? '✓' : ''}
              </button>
              <div className="v3-wish-main">
                {wish.imageId && (
                  <PhotoThumb id={wish.imageId} alt="心愿配图" className="v3-wish-thumb" />
                )}
                <div>
                  <h3>{wish.title}</h3>
                  <p className="v3-wish-meta">{formatWishMeta(wish)}</p>
                  {wish.note && <p className="v3-wish-note">{wish.note}</p>}
                  {linkedTitle(wish) && (
                    <span className="v3-mini-tag">来自收藏：{linkedTitle(wish)}</span>
                  )}
                </div>
              </div>
              {pendingDelete === wish.id ? (
                <ConfirmInline
                  text="删除这个心愿？"
                  onCancel={() => setPendingDelete(null)}
                  onConfirm={() => {
                    void service
                      .deleteWish(wish.id)
                      .then(() => {
                        setPendingDelete(null);
                        toast('心愿已删除');
                      })
                      .catch((error) => toast(error instanceof Error ? error.message : '删除失败'));
                  }}
                />
              ) : (
                <div className="v3-wish-actions">
                  <button type="button" className="btn btn-sm" onClick={() => openWish(wish)}>
                    编辑
                  </button>
                  <button type="button" className="v3-text-danger" onClick={() => setPendingDelete(wish.id)}>
                    删除
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

// —— 生活清单 ——
function ListsSection() {
  const { state, service, toast } = useLifeApp();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [listModal, setListModal] = useState<{ edit?: LifestyleList } | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ListCategory>('custom');
  const [newItem, setNewItem] = useState('');
  const [editingItem, setEditingItem] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [pendingDeleteList, setPendingDeleteList] = useState<string | null>(null);
  const [error, setError] = useState('');

  const selected = state.lists.find((l) => l.id === selectedId) ?? null;
  const items = useMemo(
    () => (selected ? state.listItems.filter((i) => i.listId === selected.id).sort((a, b) => a.order - b.order) : []),
    [selected, state.listItems],
  );

  const openListModal = (edit?: LifestyleList) => {
    setListModal({ edit });
    setName(edit?.name ?? '');
    setCategory(edit?.category ?? 'custom');
    setError('');
  };

  const saveList = async () => {
    try {
      if (listModal?.edit) {
        await service.updateList(listModal.edit.id, { name, category });
        toast('清单已更新');
      } else {
        const created = await service.addList(name, category);
        setSelectedId(created.id);
        toast('已创建空白清单');
      }
      setListModal(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    }
  };

  const addItem = async () => {
    if (!selected || !newItem.trim()) return;
    try {
      await service.addListItem(selected.id, newItem);
      setNewItem('');
    } catch (err) {
      toast(err instanceof Error ? err.message : '添加失败');
    }
  };

  if (selected) {
    const doneCount = items.filter((i) => i.done).length;
    const pct = items.length ? Math.round((doneCount / items.length) * 100) : 0;
    return (
      <section>
        <SectionTitle
          title={selected.name}
          hint={`${LIST_CATEGORY_MAP[selected.category]} · ${doneCount}/${items.length} 项完成${items.length ? ` · ${pct}%` : ''}`}
          action={
            <button type="button" className="btn btn-sm" onClick={() => setSelectedId(null)}>
              ← 全部清单
            </button>
          }
        />
        <div className="v3-list-detail card">
          <div className="v3-list-head-actions">
            <button type="button" className="btn btn-sm" onClick={() => openListModal(selected)}>
              编辑清单
            </button>
            {pendingDeleteList === selected.id ? (
              <ConfirmInline
                text="删除这个清单和全部事项？"
                onCancel={() => setPendingDeleteList(null)}
                onConfirm={() => {
                  void service
                    .deleteList(selected.id)
                    .then(() => {
                      setPendingDeleteList(null);
                      setSelectedId(null);
                      toast('清单已删除');
                    })
                    .catch((err) => toast(err instanceof Error ? err.message : '删除失败'));
                }}
              />
            ) : (
              <button type="button" className="v3-text-danger" onClick={() => setPendingDeleteList(selected.id)}>
                删除清单
              </button>
            )}
          </div>
          <div className="v3-progress-line" aria-label={`清单完成度 ${pct}%`}>
            <div style={{ width: `${pct}%` }} />
          </div>
          <div className="v3-list-add">
            <input
              type="text"
              value={newItem}
              maxLength={120}
              placeholder="添加一个事项…"
              onChange={(event) => setNewItem(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void addItem();
              }}
            />
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!newItem.trim()}
              onClick={() => void addItem()}
            >
              添加
            </button>
          </div>
          {items.length ? (
            <ul className="v3-list-items">
              {items.map((item, index) => (
                <li key={item.id} className={item.done ? 'is-done' : ''}>
                  <button
                    type="button"
                    className="v3-check"
                    aria-label={item.done ? '恢复未完成' : '勾选完成'}
                    aria-pressed={item.done}
                    onClick={() => void service.toggleListItem(item.id)}
                  >
                    {item.done ? '✓' : ''}
                  </button>
                  {editingItem === item.id ? (
                    <div className="v3-item-edit">
                      <input
                        type="text"
                        value={editText}
                        maxLength={120}
                        autoFocus
                        onChange={(event) => setEditText(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            void service.updateListItem(item.id, editText).then(() => {
                              setEditingItem(null);
                              toast('清单事项已更新');
                            });
                          }
                          if (event.key === 'Escape') setEditingItem(null);
                        }}
                      />
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => {
                          void service.updateListItem(item.id, editText).then(() => {
                            setEditingItem(null);
                            toast('清单事项已更新');
                          });
                        }}
                      >
                        保存
                      </button>
                      <button type="button" className="btn btn-sm" onClick={() => setEditingItem(null)}>
                        取消
                      </button>
                    </div>
                  ) : (
                    <span className="v3-item-text">
                      {item.text}
                      {formatShoppingMeta(item) && (
                        <small className="v3-item-meta">{formatShoppingMeta(item)}</small>
                      )}
                      {item.note && <small className="v3-item-meta">{item.note}</small>}
                    </span>
                  )}
                  <div className="v3-item-actions">
                    <button
                      type="button"
                      className="v3-icon-btn"
                      aria-label="上移"
                      disabled={index === 0}
                      onClick={() => void service.moveListItem(selected.id, item.id, -1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="v3-icon-btn"
                      aria-label="下移"
                      disabled={index === items.length - 1}
                      onClick={() => void service.moveListItem(selected.id, item.id, 1)}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="v3-icon-btn"
                      aria-label="编辑事项"
                      onClick={() => {
                        setEditingItem(item.id);
                        setEditText(item.text);
                      }}
                    >
                      ✎
                    </button>
                    <button
                      type="button"
                      className="v3-icon-btn"
                      aria-label="删除事项"
                      onClick={() => {
                        void service
                          .deleteListItem(item.id)
                          .then(() => toast('事项已删除'))
                          .catch((err) => toast(err instanceof Error ? err.message : '删除失败'));
                      }}
                    >
                      ×
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="v3-soft-tip">这个清单还是空的，从上面加第一件想做的事吧。</p>
          )}
        </div>
        {listModal && (
          <Modal
            title={listModal.edit ? '编辑清单' : '新建清单'}
            onClose={() => setListModal(null)}
            footer={
              <div className="v3-modal-actions">
                <span className="v3-grow" />
                <button type="button" className="btn" onClick={() => setListModal(null)}>
                  取消
                </button>
                <button type="button" className="btn btn-primary" onClick={() => void saveList()}>
                  保存
                </button>
              </div>
            }
          >
            <div className="v3-form">
              <label className="field">
                <span>清单名称</span>
                <input type="text" maxLength={50} value={name} onChange={(e) => setName(e.target.value)} />
              </label>
              <label className="field">
                <span>清单分类</span>
                <select value={category} onChange={(e) => setCategory(e.target.value as ListCategory)}>
                  {LIST_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              {error && <p className="v3-form-error">{error}</p>}
            </div>
          </Modal>
        )}
      </section>
    );
  }

  return (
    <section>
      <SectionTitle
        title={`生活清单${state.lists.length ? ` · ${state.lists.length}` : ''}`}
        hint="周末计划、旅行准备、购物或整理房间，列个简单的清单就清楚多了"
        action={
          <button type="button" className="btn btn-primary btn-sm" onClick={() => openListModal()}>
            ＋ 新建清单
          </button>
        }
      />
      {state.lists.length ? (
        <div className="v3-lists-grid">
          {state.lists.map((list) => {
            const items = state.listItems.filter((i) => i.listId === list.id);
            const done = items.filter((i) => i.done).length;
            const pct = items.length ? Math.round((done / items.length) * 100) : 0;
            return (
              <button
                key={list.id}
                type="button"
                className="card v3-list-card"
                onClick={() => setSelectedId(list.id)}
              >
                <span className="v3-mini-tag">{LIST_CATEGORY_MAP[list.category]}</span>
                <h3>{list.name}</h3>
                <p className="v3-wish-meta">
                  {items.length ? `${done}/${items.length} 项完成` : '空清单，点开添加事项'}
                </p>
                <div className="v3-progress-line">
                  <div style={{ width: `${pct}%` }} />
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <EmptyState
          title="还没有生活清单"
          hint="可以创建一个空白清单，也可以在灵感详情里点「加入生活清单」。"
          action={
            <button type="button" className="btn btn-primary btn-sm" onClick={() => openListModal()}>
              创建第一个清单
            </button>
          }
        />
      )}
      {listModal && (
        <Modal
          title={listModal.edit ? '编辑清单' : '新建空白清单'}
          onClose={() => setListModal(null)}
          footer={
            <div className="v3-modal-actions">
              <span className="v3-grow" />
              <button type="button" className="btn" onClick={() => setListModal(null)}>
                取消
              </button>
              <button type="button" className="btn btn-primary" onClick={() => void saveList()}>
                创建
              </button>
            </div>
          }
        >
          <div className="v3-form">
            <label className="field">
              <span>清单名称</span>
              <input
                type="text"
                maxLength={50}
                value={name}
                placeholder="比如：周末小出行"
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label className="field">
              <span>清单分类</span>
              <select value={category} onChange={(e) => setCategory(e.target.value as ListCategory)}>
                {LIST_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            {error && <p className="v3-form-error">{error}</p>}
          </div>
        </Modal>
      )}
    </section>
  );
}

// —— 我的足迹 ——
function FootprintsSection() {
  const { state } = useLifeApp();
  const [year, setYear] = useState('all');
  const [month, setMonth] = useState('all');
  const today = todayKey();

  const events = useMemo(() => {
    const challengeRecords = state.challenges.flatMap((c) => {
      const def = CHALLENGES.find((x) => x.id === c.challengeId);
      if (!def) return [];
      return c.completions.map((date) => ({ challengeId: c.challengeId, date, title: def.title }));
    });
    return buildFootprintEvents(state.moments, state.wishes, state.favorites, challengeRecords);
  }, [state.moments, state.wishes, state.favorites, state.challenges]);

  const years = useMemo(() => {
    const set = new Set(events.map((e) => e.date.slice(0, 4)));
    set.add(today.slice(0, 4));
    return [...set].sort().reverse();
  }, [events, today]);

  const filtered = useMemo(
    () =>
      events.filter((e) => {
        if (year !== 'all' && !e.date.startsWith(year)) return false;
        if (month !== 'all' && e.date.slice(5, 7) !== month) return false;
        return true;
      }),
    [events, year, month],
  );

  const histories = useMemo(() => onThisDay(events, today), [events, today]);

  const grouped = useMemo(() => {
    const map = new Map<string, FootprintEvent[]>();
    for (const e of filtered) {
      const list = map.get(e.date) ?? [];
      list.push(e);
      map.set(e.date, list);
    }
    return [...map.entries()];
  }, [filtered]);

  const typeLabel = (type: FootprintEvent['type']): string =>
    type === 'moment' ? '生活片段' : type === 'wish' ? '完成心愿' : type === 'favorite' ? '收藏灵感' : '生活挑战';

  return (
    <section>
      <SectionTitle title="我的足迹" hint="按时间回看你真实记录和完成的生活" />
      <div className="v3-history-today">
        <h3>历史上的今天</h3>
        {histories.length ? (
          <ul className="v3-memory-list">
            {histories.map((e) => (
              <li key={e.id} className="v3-memory-item">
                <span className="v3-memory-date">{formatDateLabel(e.date)}</span>
                <div>
                  <strong>{e.title}</strong>
                  <p>{e.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="v3-soft-tip">往年今天还没有留下记录。没有关系，今年可以慢慢开始。</p>
        )}
      </div>

      {events.length === 0 ? (
        <EmptyState
          title="足迹还是空的"
          hint="记录一条生活片段、完成一个心愿或收藏一条灵感，都会在这里留下真实的脚印。"
        />
      ) : (
        <>
          <div className="v3-filter-bar">
            <select value={year} aria-label="按年份浏览足迹" onChange={(e) => setYear(e.target.value)}>
              <option value="all">全部年份</option>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y} 年
                </option>
              ))}
            </select>
            <select value={month} aria-label="按月份浏览足迹" onChange={(e) => setMonth(e.target.value)}>
              <option value="all">全部月份</option>
              {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map((m) => (
                <option key={m} value={m}>
                  {Number(m)} 月
                </option>
              ))}
            </select>
          </div>
          {grouped.length ? (
            <div className="v3-footprint-timeline">
              {grouped.map(([date, list]) => (
                <div key={date} className="v3-footprint-day">
                  <div className="v3-footprint-dot" aria-hidden="true" />
                  <div className="v3-footprint-content">
                    <h3>{formatDateLabel(date)}</h3>
                    {list.map((e) => (
                      <div key={e.id} className="v3-footprint-event">
                        <span className="v3-mini-tag">{typeLabel(e.type)}</span>
                        <div>
                          <strong>{e.title}</strong>
                          <p>{e.detail}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="这个时间段没有记录" hint="换一个年份或月份看看。" />
          )}
        </>
      )}
    </section>
  );
}

export function LifePage() {
  const { state, lifeSection, setLifeSection } = useLifeApp();
  const counts: Record<LifeSection, number> = {
    moments: state.moments.length,
    favorites: state.favorites.length,
    wishes: state.wishes.length,
    lists: state.lists.length,
    footprints: state.moments.length + state.wishes.filter((w) => w.done).length + state.favorites.length,
  };
  return (
    <div className="v3-page v3-life">
      <section className="v3-page-head">
        <div>
          <p className="v3-kicker">MY SPACE · 生活</p>
          <h1>我的私人生活空间</h1>
          <p className="v3-page-sub">照片、心愿、清单和收藏，只保存在这台设备。</p>
        </div>
      </section>
      <div className="v3-life-tabs" role="tablist" aria-label="生活子空间">
        {LIFE_SECTIONS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={lifeSection === tab.id}
            className={`v3-life-tab${lifeSection === tab.id ? ' on' : ''}`}
            onClick={() => setLifeSection(tab.id)}
          >
            {tab.label}
            {counts[tab.id] > 0 && <span>{counts[tab.id]}</span>}
          </button>
        ))}
      </div>
      {lifeSection === 'moments' && <MomentsSection />}
      {lifeSection === 'favorites' && <FavoritesSection />}
      {lifeSection === 'wishes' && <WishesSection />}
      {lifeSection === 'lists' && <ListsSection />}
      {lifeSection === 'footprints' && <FootprintsSection />}
    </div>
  );
}