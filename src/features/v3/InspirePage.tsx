import { useMemo, useState } from 'react';
import { useLifeApp } from './app-context';
import { ContentCard, EmptyState, SectionTitle } from './common';
import { CATEGORIES } from '../../content/categories';
import { recommendContents, searchContent, sortHistory } from '../../core/v3/discovery';
import { formatDateTime, todayKey } from '../../core/time';
import type { CategoryId } from '../../core/v3/types';

export function InspirePage() {
  const { service, state, toast, openContent, inspireMode, setInspireMode } = useLifeApp();
  const [category, setCategory] = useState<CategoryId | 'all'>('all');
  const [query, setQuery] = useState('');
  const pool = service.contentPool();
  const dateKey = todayKey();
  const network = state.networkStatus;

  const ctx = useMemo(
    () => ({
      dateKey,
      interests: state.profile.interests,
      favorites: state.favorites,
      history: state.history,
    }),
    [dateKey, state.profile.interests, state.favorites, state.history],
  );

  const recommended = useMemo(() => recommendContents(pool, ctx, { limit: 4 }), [pool, ctx]);
  const results = useMemo(() => searchContent(pool, query, category), [pool, query, category]);
  const filtering = Boolean(query.trim()) || category !== 'all';

  const historyItems = useMemo(() => {
    const map = new Map(pool.map((item) => [item.id, item]));
    return sortHistory(state.history)
      .map((h) => ({ record: h, content: map.get(h.contentId) }))
      .filter((item): item is { record: typeof item.record; content: NonNullable<typeof item.content> } => Boolean(item.content));
  }, [pool, state.history]);

  const refresh = async () => {
    const result = await service.refreshNetwork();
    toast(result.message);
  };

  const recommendedRest = useMemo(() => {
    const recIds = new Set(recommended.map((item) => item.id));
    return results.filter((item) => !recIds.has(item.id));
  }, [recommended, results]);

  return (
    <div className="v3-page v3-inspire">
      <section className="v3-page-head">
        <div>
          <p className="v3-kicker">INSPIRATION · 灵感</p>
          <h1>今天想发现点什么？</h1>
          <p className="v3-page-sub">穿搭、美食、城市、居家、兴趣与情绪，慢慢翻，总有一条适合今天。</p>
        </div>
        <button
          type="button"
          className="btn btn-sm"
          disabled={network.loading}
          onClick={() => void refresh()}
        >
          {network.loading ? '正在刷新…' : '↻ 刷新网络内容'}
        </button>
      </section>

      <div className="v3-network-status" role="status">
        <span>
          {network.lastError
            ? network.lastError
            : network.lastResult}
        </span>
        <span className="v3-network-meta">
          {network.sourceName}
          {network.lastFetchedAt ? ` · ${formatDateTime(network.lastFetchedAt)}` : ''}
        </span>
      </div>

      <div className="v3-inspire-toolbar">
        <div className="segmented v3-mode-switch">
          <button
            type="button"
            className={inspireMode === 'discover' ? 'on' : ''}
            onClick={() => setInspireMode('discover')}
          >
            发现灵感
          </button>
          <button
            type="button"
            className={inspireMode === 'recent' ? 'on' : ''}
            onClick={() => setInspireMode('recent')}
          >
            最近浏览{state.history.length ? ` ${state.history.length}` : ''}
          </button>
        </div>
        {inspireMode === 'discover' && (
          <label className="v3-search">
            <span className="v3-search-ico" aria-hidden="true">
              ⌕
            </span>
            <input
              type="search"
              value={query}
              placeholder="搜索标题、摘要、标签…"
              aria-label="搜索灵感内容"
              onChange={(event) => setQuery(event.target.value)}
            />
            {query && (
              <button type="button" className="v3-search-clear" aria-label="清除搜索" onClick={() => setQuery('')}>
                ×
              </button>
            )}
          </label>
        )}
      </div>

      {inspireMode === 'discover' && (
        <>
          <div className="v3-cat-row" role="tablist" aria-label="灵感分类">
            <button
              type="button"
              className={`v3-cat-chip${category === 'all' ? ' on' : ''}`}
              onClick={() => setCategory('all')}
            >
              全部
            </button>
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`v3-cat-chip${category === cat.id ? ' on' : ''}`}
                style={{ ['--cat-accent' as string]: cat.accent, ['--cat-soft' as string]: cat.soft }}
                onClick={() => setCategory(cat.id)}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {!filtering ? (
            <>
              <section className="v3-rec-block">
                <SectionTitle
                  title="为你推荐"
                  hint={
                    state.profile.interests.length
                      ? '优先展示你感兴趣的分类'
                      : '在「我的」里选择感兴趣的类别，推荐会更贴近你'
                  }
                />
                <div className="v3-grid-2">
                  {recommended.map((item) => (
                    <ContentCard key={item.id} content={item} onOpen={() => openContent({ content: item })} />
                  ))}
                </div>
              </section>

              <section className="v3-all-block">
                <SectionTitle
                  title="全部灵感"
                  hint={`共 ${pool.length} 条 · 内置精选 + 已缓存的网络内容`}
                />
                <div className="v3-grid-2">
                  {recommendedRest.map((item) => (
                    <ContentCard key={item.id} content={item} onOpen={() => openContent({ content: item })} />
                  ))}
                </div>
              </section>
            </>
          ) : (
            <section className="v3-all-block">
              <SectionTitle
                title={query.trim() ? `搜索「${query.trim()}」` : CATEGORIES.find((c) => c.id === category)?.name ?? '筛选结果'}
                hint={`找到 ${results.length} 条内容`}
                action={
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      setQuery('');
                      setCategory('all');
                    }}
                  >
                    清除筛选
                  </button>
                }
              />
              {results.length ? (
                <div className="v3-grid-2">
                  {results.map((item) => (
                    <ContentCard key={item.id} content={item} onOpen={() => openContent({ content: item })} />
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="没有找到相关内容"
                  hint="换一个关键词，或者点上面的「全部」看看其他分类。"
                  action={
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        setQuery('');
                        setCategory('all');
                      }}
                    >
                      查看全部灵感
                    </button>
                  }
                />
              )}
            </section>
          )}
        </>
      )}

      {inspireMode === 'recent' && (
        <section className="v3-recent-block">
          <SectionTitle
            title="最近浏览"
            hint="只记录你打开过的内容"
            action={
              state.history.length ? (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    void service
                      .clearHistory()
                      .then(() => toast('浏览记录已清空'))
                      .catch((error) => toast(error instanceof Error ? error.message : '清空失败'));
                  }}
                >
                  清空记录
                </button>
              ) : undefined
            }
          />
          {historyItems.length ? (
            <div className="v3-grid-2">
              {historyItems.map(({ record, content }) => (
                <div key={record.contentId} className="v3-recent-row">
                  <ContentCard content={content} onOpen={() => openContent({ content })} />
                  <small className="v3-recent-time">浏览于 {formatDateTime(record.viewedAt)}</small>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="还没有浏览记录"
              hint="打开任意一条灵感，它就会出现在这里，方便回来再看。"
              action={
                <button type="button" className="btn btn-sm" onClick={() => setInspireMode('discover')}>
                  去发现灵感
                </button>
              }
            />
          )}
        </section>
      )}
    </div>
  );
}