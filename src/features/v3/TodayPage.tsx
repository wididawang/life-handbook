import { useMemo, useState } from 'react';
import { useLifeApp } from './app-context';
import { ContentCard, EmptyState, SectionTitle } from './common';
import { CATEGORY_MAP, MOODS, assetUrl } from '../../content/categories';
import { CHALLENGES } from '../../content/challenges';
import {
  buildDailyContext,
  buildFootprintEvents,
  onThisDay,
  type FootprintEvent,
} from '../../core/v3/discovery';
import {
  formatDateLabel,
  greetingOf,
  seasonOf,
  todayKey,
  WEEKDAY_LABELS,
} from '../../core/time';

export function TodayPage() {
  const { service, state, toast, openContent, openWish, openListPicker, openMoment, openQuick, goInspire } =
    useLifeApp();
  const [intentText, setIntentText] = useState('');
  const [busyIntent, setBusyIntent] = useState(false);
  const now = new Date();
  const dateKey = todayKey();
  const weekday = WEEKDAY_LABELS[now.getDay()];
  const season = seasonOf(now);
  const pool = service.contentPool();

  const daily = useMemo(
    () =>
      buildDailyContext(
        pool,
        {
          dateKey,
          interests: state.profile.interests,
          favorites: state.favorites,
          history: state.history,
        },
        state.dailySkips,
      ),
    [pool, dateKey, state.profile.interests, state.favorites, state.history, state.dailySkips],
  );

  const intents = state.intents.filter((i) => i.date === dateKey);
  const mood = state.dailyMoods.find((m) => m.date === dateKey)?.mood ?? null;

  const footprints = useMemo(() => {
    const challengeRecords = state.challenges.flatMap((c) => {
      const def = CHALLENGES.find((x) => x.id === c.challengeId);
      if (!def) return [];
      return c.completions.map((date) => ({ challengeId: c.challengeId, date, title: def.title }));
    });
    return buildFootprintEvents(state.moments, state.wishes, state.favorites, challengeRecords);
  }, [state.moments, state.wishes, state.favorites, state.challenges]);
  const memories = useMemo(() => onThisDay(footprints, dateKey), [footprints, dateKey]);
  const latestMoments = state.moments.slice(0, 2);

  if (!daily) {
    return (
      <div className="v3-page">
        <EmptyState title="今天的内容还在路上" hint="内置精选内容暂时没有加载出来，刷新一下试试。" />
      </div>
    );
  }

  const favContent = state.favorites.some((f) => f.id === `content:${daily.content.id}`);
  const favTheme = state.favorites.some((f) => f.id === `theme:${daily.theme.id}`);
  const favAdvice = state.favorites.some((f) => f.id === `advice:${daily.advice.id}`);
  const challengeProgress = state.challenges.find((c) => c.challengeId === daily.challenge.id);
  const challengeDoneToday = challengeProgress?.completions.includes(dateKey) ?? false;

  const toggleContentFav = async () => {
    try {
      const added = await service.toggleContentFavorite(daily.content);
      toast(added ? '已收藏，可在「生活 · 我的收藏」查看' : '已取消收藏');
    } catch (error) {
      toast(error instanceof Error ? error.message : '收藏失败');
    }
  };

  const skipContent = async () => {
    try {
      await service.addDailySkip(dateKey, 'content', daily.content.id);
      toast('已换一条今日灵感，今天不会再推荐这条');
    } catch (error) {
      toast(error instanceof Error ? error.message : '换一条失败');
    }
  };

  const skipAdvice = async () => {
    try {
      await service.addDailySkip(dateKey, 'advice', daily.advice.id);
      toast('换了一条今日建议');
    } catch (error) {
      toast(error instanceof Error ? error.message : '换一条失败');
    }
  };

  const addIntent = async () => {
    if (!intentText.trim()) return;
    setBusyIntent(true);
    try {
      await service.addIntent(intentText, dateKey);
      setIntentText('');
    } catch (error) {
      toast(error instanceof Error ? error.message : '添加失败');
    } finally {
      setBusyIntent(false);
    }
  };

  const renderMemory = (event: FootprintEvent) => (
    <li key={event.id} className="v3-memory-item">
      <span className="v3-memory-date">{formatDateLabel(event.date)}</span>
      <div>
        <strong>{event.title}</strong>
        <p>{event.detail}</p>
      </div>
    </li>
  );

  return (
    <div className="v3-page v3-today">
      <section className="v3-today-hero">
        <div className="v3-today-date">
          <span className="v3-date-pill">
            {now.getMonth() + 1} 月 {now.getDate()} 日 · {weekday} · {season}季
          </span>
          <span className="v3-hero-stars" aria-hidden="true">
            ✦
          </span>
        </div>
        <h1>{greetingOf(now, state.profile.nickname)}</h1>
        <p className="v3-today-sub">把普通日子，过得更有意思。今天不用完成任务，先看看有什么好内容。</p>
        <div className="v3-hero-actions">
          <button type="button" className="btn btn-primary" onClick={() => openMoment()}>
            ＋ 记录此刻
          </button>
          <button type="button" className="btn" onClick={() => openQuick()}>
            快捷记录
          </button>
        </div>
      </section>

      {state.preferences.notifyDaily && (
        <p className="v3-daily-reminder">
          <span aria-hidden="true">✦</span> 今日内容已更新：一条灵感、一句短句和一个小建议。
        </p>
      )}

      <section className="v3-daily-inspire">
        <div className="v3-daily-head">
          <div>
            <p className="v3-kicker">DAILY INSPIRATION · 今日灵感</p>
            <h2>今天，试试这样的生活</h2>
          </div>
          <div className="v3-daily-head-actions">
            <button type="button" className="btn btn-sm" onClick={() => void toggleContentFav()}>
              {favContent ? '★ 已收藏' : '☆ 收藏'}
            </button>
            <button type="button" className="btn btn-sm" onClick={() => void skipContent()}>
              换一条
            </button>
          </div>
        </div>
        <article
          className="v3-daily-feature"
          style={{
            ['--cat-accent' as string]: CATEGORY_MAP[daily.content.category].accent,
            ['--cat-soft' as string]: CATEGORY_MAP[daily.content.category].soft,
          }}
        >
          <button
            type="button"
            className="v3-daily-cover"
            onClick={() => openContent({ content: daily.content })}
            aria-label={`阅读：${daily.content.title}`}
          >
            <img src={assetUrl(daily.content.cover)} alt="" />
          </button>
          <div className="v3-daily-copy">
            <div className="v3-content-chips">
              <span className="v3-cat-badge v3-cat-badge-inline">
                {CATEGORY_MAP[daily.content.category].name}
              </span>
              {daily.content.tags.slice(0, 2).map((tag) => (
                <span key={tag} className="v3-mini-tag">
                  {tag}
                </span>
              ))}
            </div>
            <h3>{daily.content.title}</h3>
            <p className="v3-daily-summary">{daily.content.summary}</p>
            <p className="v3-daily-body-preview">{daily.content.body.split('\n')[0]}</p>
            <div className="v3-daily-copy-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => openContent({ content: daily.content })}
              >
                阅读全文
              </button>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  openListPicker({ title: daily.content.title, summary: daily.content.summary })
                }
              >
                ＋ 加入清单
              </button>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  openWish(undefined, {
                    title: daily.content.title.slice(0, 40),
                    note: daily.content.summary.slice(0, 120),
                  })
                }
              >
                ♡ 加入心愿
              </button>
            </div>
          </div>
        </article>
      </section>

      <div className="v3-today-grid">
        <section className="v3-quote-card">
          <p className="v3-kicker">DAILY NOTE · 今日一句</p>
          <blockquote>
            <span aria-hidden="true">“</span>
            {daily.quote.text}
          </blockquote>
          <div className="v3-quote-actions">
            <button
              type="button"
              className="v3-link-btn"
              onClick={() => {
                void navigator.clipboard
                  ?.writeText(daily.quote.text)
                  .then(() => toast('短句已复制'))
                  .catch(() => toast('复制失败，可以手动记下这句话'));
              }}
            >
              复制这句话
            </button>
          </div>
        </section>

        <section className="v3-advice-card">
          <div className="v3-daily-head">
            <div>
              <p className="v3-kicker">LIFE TIP · 今日生活建议</p>
              <h2>{daily.advice.title}</h2>
            </div>
            <div className="v3-daily-head-actions">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  void service
                    .toggleAdviceFavorite(daily.advice)
                    .then((added) => toast(added ? '已收藏这条生活建议' : '已取消收藏'))
                    .catch((error) => toast(error instanceof Error ? error.message : '收藏失败'));
                }}
              >
                {favAdvice ? '★ 已收藏' : '☆ 收藏'}
              </button>
              <button type="button" className="btn btn-sm" onClick={() => void skipAdvice()}>
                换一条
              </button>
            </div>
          </div>
          <p className="v3-advice-text">{daily.advice.text}</p>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              void service
                .addIntent(daily.advice.title, dateKey)
                .then(() => toast('已加入今天想做的事'))
                .catch((error) => toast(error instanceof Error ? error.message : '添加失败'));
            }}
          >
            ＋ 加入今天想做的事
          </button>
        </section>
      </div>

      <div className="v3-today-grid">
        <section className="card v3-intent-card">
          <SectionTitle title="今天想做的事" hint="只记下想做的，不追求完成率" />
          <div className="v3-intent-add">
            <input
              type="text"
              value={intentText}
              maxLength={80}
              placeholder="加一件今天想做的小事…"
              onChange={(event) => setIntentText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void addIntent();
              }}
            />
            <button
              type="button"
              className="btn btn-sm btn-primary"
              disabled={busyIntent || !intentText.trim()}
              onClick={() => void addIntent()}
            >
              添加
            </button>
          </div>
          {intents.length > 0 ? (
            <ul className="v3-intent-list">
              {intents.map((item) => (
                <li key={item.id} className={item.done ? 'is-done' : ''}>
                  <button
                    type="button"
                    className="v3-check"
                    aria-label={item.done ? '恢复未完成' : '标记完成'}
                    aria-pressed={item.done}
                    onClick={() => void service.toggleIntent(item.id)}
                  >
                    {item.done ? '✓' : ''}
                  </button>
                  <span>{item.text}</span>
                  <button
                    type="button"
                    className="v3-x-btn"
                    aria-label="删除这件事"
                    onClick={() => void service.deleteIntent(item.id)}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="v3-soft-tip">还没有安排，想到什么就写一件，没写也完全没关系。</p>
          )}
        </section>

        <section className="card v3-mood-card">
          <SectionTitle title="今日心情" hint="选一个此刻的感觉，也可以不选" />
          <div className="v3-mood-grid">
            {MOODS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`v3-mood-btn${mood === item.id ? ' on' : ''}`}
                aria-pressed={mood === item.id}
                onClick={() => {
                  const next = mood === item.id ? null : item.id;
                  void service
                    .setDailyMood(dateKey, next)
                    .then(() => {
                      if (next) toast(`记下了：今天${item.label}`);
                    })
                    .catch((error) => toast(error instanceof Error ? error.message : '心情保存失败'));
                }}
              >
                <span aria-hidden="true">{item.glyph}</span>
                <small>{item.label}</small>
              </button>
            ))}
          </div>
        </section>
      </div>

      <section className="v3-rec-section">
        <SectionTitle
          title="最近值得看的灵感"
          hint="按你感兴趣的分类和收藏偏好挑选"
          action={
            <button type="button" className="btn btn-sm" onClick={() => goInspire('discover')}>
              去灵感中心 →
            </button>
          }
        />
        <div className="v3-card-scroll">
          {daily.recommendations.map((item) => (
            <ContentCard key={item.id} content={item} onOpen={() => openContent({ content: item })} compact />
          ))}
        </div>
      </section>

      <section className="v3-weekly-section">
        <SectionTitle title="本周生活主题" hint="每周换一个轻轻的生活方向" />
        <div
          className="v3-theme-card"
          style={{
            ['--cat-accent' as string]: CATEGORY_MAP[daily.theme.category].accent,
            ['--cat-soft' as string]: CATEGORY_MAP[daily.theme.category].soft,
          }}
        >
          <img src={assetUrl(daily.theme.cover)} alt="" className="v3-theme-cover" />
          <div className="v3-theme-copy">
            <p className="v3-kicker">WEEKLY THEME · 本周主题</p>
            <h3>{daily.theme.title}</h3>
            <p>{daily.theme.description}</p>
            <div className="v3-theme-actions">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  void service
                    .toggleThemeFavorite(daily.theme)
                    .then((added) => toast(added ? '已收藏本周主题' : '已取消收藏'))
                    .catch((error) => toast(error instanceof Error ? error.message : '收藏失败'));
                }}
              >
                {favTheme ? '★ 已收藏主题' : '☆ 收藏主题'}
              </button>
              {daily.theme.relatedContentIds.slice(0, 3).map((id) => {
                const related = pool.find((item) => item.id === id);
                if (!related) return null;
                return (
                  <button
                    key={id}
                    type="button"
                    className="v3-link-chip"
                    onClick={() => openContent({ content: related })}
                  >
                    {related.title}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="v3-challenge-card">
          <div className="v3-challenge-head">
            <div>
              <p className="v3-kicker">LIGHT CHALLENGE · 今日轻挑战</p>
              <h3>{daily.challenge.title}</h3>
            </div>
            <span className="v3-duration-tag">{daily.challenge.durationLabel}</span>
          </div>
          <p>{daily.challenge.description}</p>
          <div className="v3-challenge-actions">
            <button
              type="button"
              className={`btn btn-sm${challengeProgress?.joined ? '' : ' btn-primary'}`}
              onClick={() => {
                void service
                  .toggleJoinChallenge(daily.challenge.id)
                  .then(() => toast(challengeProgress?.joined ? '已退出这个挑战' : '已加入，随心完成就好'))
                  .catch((error) => toast(error instanceof Error ? error.message : '操作失败'));
              }}
            >
              {challengeProgress?.joined ? '已参与' : '参加挑战'}
            </button>
            <button
              type="button"
              className={`btn btn-sm${challengeDoneToday ? ' btn-primary' : ''}`}
              onClick={() => {
                void service
                  .toggleChallengeDone(daily.challenge.id, dateKey)
                  .then(() => toast(challengeDoneToday ? '已取消今天的完成记录' : '今天也认真生活了一下'))
                  .catch((error) => toast(error instanceof Error ? error.message : '记录失败'));
              }}
            >
              {challengeDoneToday ? '✓ 今天完成了' : '今天完成了'}
            </button>
            <span className="v3-challenge-hint">不设连续打卡，想起来再做也没关系。</span>
          </div>
        </div>
      </section>

      <section className="v3-memory-section">
        <SectionTitle title="每日生活记忆回放" hint="只展示真实记录过的日子" />
        {memories.length > 0 ? (
          <ul className="v3-memory-list">
            {memories.slice(0, 4).map(renderMemory)}
          </ul>
        ) : latestMoments.length > 0 ? (
          <div className="v3-recent-memories">
            <p className="v3-soft-tip">往年今天还没有记录，先回看最近留下的片段：</p>
            <div className="v3-memory-cards">
              {latestMoments.map((m) => (
                <div key={m.id} className="v3-memory-card">
                  <span className="v3-date-chip">{formatDateLabel(m.date)}</span>
                  <p>{m.text || `保存了 ${m.imageIds.length} 张照片`}</p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <EmptyState
            title="这里还空着"
            hint="等你留下第一条生活片段，明年今天会在这里再遇见它。"
            action={
              <button type="button" className="btn btn-sm" onClick={() => openMoment()}>
                记录第一条生活片段
              </button>
            }
          />
        )}
      </section>
    </div>
  );
}