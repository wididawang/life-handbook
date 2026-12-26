import { useEffect, useRef, useState } from 'react';
import { useLifeApp } from './app-context';
import { EmptyState, PhotoThumb, SectionTitle } from './common';
import { CATEGORIES } from '../../content/categories';
import { SERIOUS_NOTE } from '../../content/categories';
import { downloadText } from '../../core/download';
import { APP_BUILD, APP_VERSION } from '../../core/version';
import { setThemeMode, setThemePreset, THEME_MODES, THEME_PRESETS } from '../../core/theme';
import { formatDateTime, todayKey } from '../../core/time';
import type { CategoryId, HolidayRegion, ThemeMode, ThemePreset } from '../../core/v3/types';
import { HOLIDAY_REGION_OPTIONS } from '../../core/v3/almanac';
import { weatherCitiesByCountry } from '../../core/weather/cities';
import type { WeatherPlace } from '../../core/weather/types';
import type { BackupPreview } from '../../core/v3/lifestyle';
import { Modal } from './common';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export function MePage() {
  const { service, state, toast, goLife, goInspire, openBootSettings } = useLifeApp();
  const [nickname, setNickname] = useState(state.profile.nickname);
  const [bio, setBio] = useState(state.profile.bio);
  const [savingProfile, setSavingProfile] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const restoreInputRef = useRef<HTMLInputElement>(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  // 文件同步（3.2）：先预览对比、人工确认后才导入，不静默覆盖。
  const [pendingImport, setPendingImport] = useState<{
    json: string;
    preview: BackupPreview;
  } | null>(null);

  useEffect(() => {
    setNickname(state.profile.nickname);
    setBio(state.profile.bio);
  }, [state.profile.nickname, state.profile.bio]);

  const saveProfile = async () => {
    setSavingProfile(true);
    try {
      await service.updateProfile({ nickname, bio });
      toast('个人资料已保存');
    } catch (error) {
      toast(error instanceof Error ? error.message : '保存失败');
    } finally {
      setSavingProfile(false);
    }
  };

  const changeAvatar = async (file: File | undefined) => {
    if (!file) return;
    try {
      await service.setAvatar(file);
      toast('头像已更新');
    } catch (error) {
      toast(error instanceof Error ? error.message : '头像更新失败');
    }
  };

  const toggleInterest = async (id: CategoryId) => {
    const current = state.profile.interests;
    const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
    try {
      await service.updateProfile({ interests: next });
    } catch (error) {
      toast(error instanceof Error ? error.message : '偏好保存失败');
    }
  };

  const changeThemeMode = async (mode: ThemeMode) => {
    try {
      await service.updatePreferences({ theme: mode });
      if (typeof document !== 'undefined') setThemeMode(mode);
      toast('主题已切换');
    } catch (error) {
      toast(error instanceof Error ? error.message : '主题切换失败');
    }
  };

  const changeThemePreset = async (preset: ThemePreset) => {
    try {
      await service.updatePreferences({ themePreset: preset });
      if (typeof document !== 'undefined') setThemePreset(preset);
      toast('配色预设已切换');
    } catch (error) {
      toast(error instanceof Error ? error.message : '配色切换失败');
    }
  };

  const activeHolidayRegions = state.preferences.holidayRegions ?? ['CN'];
  const toggleHolidayRegion = async (region: HolidayRegion) => {
    const has = activeHolidayRegions.includes(region);
    if (has && activeHolidayRegions.length <= 1) {
      toast('至少保留一个节日日历地区');
      return;
    }
    const next = (['CN', 'JP'] as HolidayRegion[]).filter((item) =>
      item === region ? !has : activeHolidayRegions.includes(item),
    );
    try {
      await service.updatePreferences({ holidayRegions: next });
      toast('节日日历地区已更新');
    } catch (error) {
      toast(error instanceof Error ? error.message : '节日地区保存失败');
    }
  };

  const selectedWeatherCity = state.preferences.weatherLocation ?? null;
  const changeWeatherCity = async (city: WeatherPlace | null) => {
    try {
      await service.updatePreferences({ weatherLocation: city });
      toast(city ? `天气城市已设为${city.name}` : '已清除天气城市');
    } catch (error) {
      toast(error instanceof Error ? error.message : '天气城市保存失败');
    }
  };

  const exportData = async () => {
    setExporting(true);
    try {
      const result = await service.exportBackup();
      if (!result.ok || !result.json) {
        toast(result.error ?? '导出失败');
        return;
      }
      downloadText(`生活手帐备份-${todayKey()}.json`, result.json, 'application/json');
      toast(`备份已导出：${formatBytes(result.bytes ?? 0)}，含 ${result.imageCount ?? 0} 张图片`);
    } catch (error) {
      toast(error instanceof Error ? error.message : '导出失败');
    } finally {
      setExporting(false);
    }
  };

  const importData = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 64 * 1024 * 1024) {
      toast('文件超过 64 MB，无法作为备份导入');
      return;
    }
    try {
      const text = await file.text();
      const preview = service.previewBackup(text);
      if (!preview.ok) {
        toast(preview.error ?? '备份文件不正确');
        return;
      }
      setPendingImport({ json: text, preview });
    } catch (error) {
      toast(error instanceof Error ? error.message : '导入失败');
    } finally {
      if (restoreInputRef.current) restoreInputRef.current.value = '';
    }
  };

  const confirmImport = async () => {
    if (!pendingImport) return;
    setImporting(true);
    try {
      const result = await service.importBackup(pendingImport.json);
      toast(result.message);
      if (result.ok) setPendingImport(null);
    } catch (error) {
      toast(error instanceof Error ? error.message : '导入失败');
    } finally {
      setImporting(false);
    }
  };

  const currentCounts = {
    moments: state.moments.length,
    favorites: state.favorites.length,
    wishes: state.wishes.length,
    lists: state.lists.length,
    todos: state.todos.length,
    events: state.events.length,
    dailyAnswers: state.dailyAnswers.length,
  };

  const downloadLegacyBackup = async () => {
    try {
      const stored = await service.getLegacyBackup();
      if (!stored) {
        toast('没有找到旧版数据备份');
        return;
      }
      downloadText(
        `生活手帐-旧版数据备份-${stored.savedAt.slice(0, 10)}.json`,
        stored.envelope,
        'application/json',
      );
      toast('旧版数据备份已导出');
    } catch (error) {
      toast(error instanceof Error ? error.message : '旧版备份导出失败');
    }
  };

  const historyItems = state.history.slice(0, 5);
  const pool = service.contentPool();
  const legacy = state.legacyReport;

  return (
    <div className="v3-page v3-me">
      <section className="v3-page-head">
        <div>
          <p className="v3-kicker">ME · 我的</p>
          <h1>把这里变成你的生活空间</h1>
          <p className="v3-page-sub">个人资料、内容偏好、主题和数据管理都在这一页。</p>
        </div>
      </section>

      <section className="card v3-profile-card">
        <div className="v3-profile-top">
          <div className="v3-avatar-wrap">
            {state.profile.avatarImageId ? (
              <PhotoThumb id={state.profile.avatarImageId} alt="我的头像" className="v3-avatar" />
            ) : (
              <span className="v3-avatar v3-avatar-placeholder" aria-hidden="true">
                {state.profile.nickname.trim().slice(0, 1) || '生'}
              </span>
            )}
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => avatarInputRef.current?.click()}
            >
              换头像
            </button>
            {state.profile.avatarImageId && (
              <button
                type="button"
                className="v3-text-danger"
                onClick={() => {
                  void service
                    .setAvatar(null)
                    .then(() => toast('头像已移除'))
                    .catch((error) => toast(error instanceof Error ? error.message : '移除失败'));
                }}
              >
                移除
              </button>
            )}
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                void changeAvatar(file);
              }}
            />
          </div>
          <div className="v3-form v3-profile-form">
            <label className="field">
              <span>昵称</span>
              <input
                type="text"
                maxLength={24}
                value={nickname}
                placeholder="想让首页怎么称呼你？"
                onChange={(event) => setNickname(event.target.value)}
              />
            </label>
            <label className="field">
              <span>个人简介</span>
              <textarea
                rows={2}
                maxLength={120}
                value={bio}
                placeholder="一句话介绍此刻的自己（可留空）"
                onChange={(event) => setBio(event.target.value)}
              />
            </label>
            <div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={savingProfile}
                onClick={() => void saveProfile()}
              >
                {savingProfile ? '保存中…' : '保存资料'}
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="card v3-pref-card">
        <SectionTitle title="内容偏好" hint="选几个你感兴趣的类别，首页和灵感会优先推荐" />
        <div className="v3-chip-wrap">
          {CATEGORIES.map((cat) => {
            const active = state.profile.interests.includes(cat.id);
            return (
              <button
                key={cat.id}
                type="button"
                className={`chip${active ? ' on' : ''}`}
                aria-pressed={active}
                onClick={() => void toggleInterest(cat.id)}
              >
                {cat.name}
              </button>
            );
          })}
        </div>
      </section>

      <div className="v3-me-grid">
        <button type="button" className="card v3-entry-card" onClick={() => goLife('favorites')}>
          <span className="v3-entry-ico" aria-hidden="true">
            ★
          </span>
          <div>
            <strong>我的收藏</strong>
            <small>{state.favorites.length} 条灵感、建议和主题</small>
          </div>
          <span aria-hidden="true">→</span>
        </button>
        <button type="button" className="card v3-entry-card" onClick={() => goInspire('recent')}>
          <span className="v3-entry-ico" aria-hidden="true">
            ◷
          </span>
          <div>
            <strong>浏览记录</strong>
            <small>
              {state.history.length ? `最近浏览 ${state.history.length} 条` : '还没有浏览记录'}
            </small>
          </div>
          <span aria-hidden="true">→</span>
        </button>
      </div>

      {historyItems.length > 0 && (
        <section className="card v3-recent-mini">
          <h3>最近看过</h3>
          <ul>
            {historyItems.map((h) => {
              const item = pool.find((c) => c.id === h.contentId);
              return (
                <li key={h.contentId}>
                  <span>{item?.title ?? '已失效的网络内容'}</span>
                  <small>{formatDateTime(h.viewedAt)}</small>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="card v3-settings-card">
        <SectionTitle title="通知与显示" hint="只在本机生效，不会发送系统推送" />
        <label className="v3-switch-row">
          <div>
            <strong>每日内容提示</strong>
            <small>每天打开应用时，在「今天」页显示一条内容已更新的提示。</small>
          </div>
          <input
            type="checkbox"
            checked={state.preferences.notifyDaily}
            onChange={(event) => {
              void service
                .updatePreferences({ notifyDaily: event.target.checked })
                .then(() =>
                  toast(event.target.checked ? '已打开每日内容提示' : '已关闭每日内容提示'),
                )
                .catch((error) => toast(error instanceof Error ? error.message : '保存失败'));
            }}
          />
        </label>
        <label className="v3-switch-row">
          <div>
            <strong>紧凑显示</strong>
            <small>让卡片间距和字号更紧凑，适合想看更多内容时。</small>
          </div>
          <input
            type="checkbox"
            checked={state.preferences.displayDensity === 'compact'}
            onChange={(event) => {
              void service
                .updatePreferences({ displayDensity: event.target.checked ? 'compact' : 'comfy' })
                .then(() => toast(event.target.checked ? '已切换为紧凑显示' : '已恢复舒展显示'))
                .catch((error) => toast(error instanceof Error ? error.message : '保存失败'));
            }}
          />
        </label>
      </section>

      <section className="card v3-settings-card">
        <SectionTitle title="主题与配色" hint="和现有主题体系保持一致" />
        <div className="v3-setting-block">
          <span className="v3-setting-label">深浅模式</span>
          <div className="v3-chip-wrap">
            {THEME_MODES.map((mode) => (
              <button
                key={mode.id}
                type="button"
                className={`chip${state.preferences.theme === mode.id ? ' on' : ''}`}
                onClick={() => void changeThemeMode(mode.id)}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>
        <div className="v3-setting-block">
          <span className="v3-setting-label">配色预设</span>
          <div className="v3-preset-grid">
            {THEME_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`v3-preset-btn${state.preferences.themePreset === preset.id ? ' on' : ''}`}
                onClick={() => void changeThemePreset(preset.id)}
              >
                <strong>{preset.label}</strong>
                <small>{preset.desc}</small>
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="card v3-settings-card" data-settings-section="holiday-region">
        <SectionTitle
          title="节日日历地区"
          hint="与天气所在地无关，可同时开启中国和日本；法定假日、调休上班、传统节日、国际纪念日会分类标注"
        />
        <div className="v3-chip-wrap">
          {HOLIDAY_REGION_OPTIONS.map((option) => {
            const on = activeHolidayRegions.includes(option.id);
            return (
              <button
                key={option.id}
                type="button"
                className={`chip${on ? ' on' : ''}`}
                aria-pressed={on}
                title={option.desc}
                onClick={() => void toggleHolidayRegion(option.id)}
              >
                {on ? '✓ ' : ''}
                {option.label}
              </button>
            );
          })}
        </div>
        <p className="v3-soft-tip">
          首次安装按设备语言默认：中文设备优先中国，日文设备优先日本；已有选择会一直保留，后续不会跟随天气定位自动切换。
        </p>
      </section>

      <section className="card v3-settings-card" data-settings-section="weather-city">
        <SectionTitle
          title="天气城市"
          hint="手动选择，不请求定位；首页显示该城市真实天气（Open-Meteo），与节日日历地区相互独立"
        />
        <p className="v3-soft-tip">
          {selectedWeatherCity
            ? `当前城市：${selectedWeatherCity.name}（${selectedWeatherCity.admin1}）`
            : '尚未选择城市，首页不会显示天气，也不会发起天气请求。'}
        </p>
        <div className="v3-setting-block">
          <span className="v3-setting-label">中国</span>
          <div className="v3-chip-wrap">
            {weatherCitiesByCountry('CN').map((city) => (
              <button
                key={city.cityId}
                type="button"
                className={`chip${selectedWeatherCity?.cityId === city.cityId ? ' on' : ''}`}
                aria-pressed={selectedWeatherCity?.cityId === city.cityId}
                onClick={() => void changeWeatherCity(city)}
              >
                {city.name}
              </button>
            ))}
          </div>
        </div>
        <div className="v3-setting-block">
          <span className="v3-setting-label">日本</span>
          <div className="v3-chip-wrap">
            {weatherCitiesByCountry('JP').map((city) => (
              <button
                key={city.cityId}
                type="button"
                className={`chip${selectedWeatherCity?.cityId === city.cityId ? ' on' : ''}`}
                aria-pressed={selectedWeatherCity?.cityId === city.cityId}
                onClick={() => void changeWeatherCity(city)}
              >
                {city.name}
              </button>
            ))}
          </div>
        </div>
        {selectedWeatherCity && (
          <div className="v3-setting-actions">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => void changeWeatherCity(null)}
            >
              清除天气城市
            </button>
            <span className="v3-soft-tip">
              清除后首页不再显示天气；重新进入页面或网络恢复时会自动刷新（30 分钟内不重复请求）。
            </span>
          </div>
        )}
      </section>

      <section className="card v3-settings-card">
        <SectionTitle title="网络灵感源" hint="内置精选始终可用，联网时再补充新内容" />
        <label className="v3-switch-row">
          <div>
            <strong>联网更新灵感内容</strong>
            <small>读取公开的静态 JSON 内容源；失败或断网时自动使用本地缓存和内置内容。</small>
          </div>
          <input
            type="checkbox"
            checked={state.preferences.networkEnabled}
            onChange={(event) => {
              void service
                .updatePreferences({ networkEnabled: event.target.checked })
                .then(() => toast(event.target.checked ? '已开启联网更新' : '已关闭联网更新'))
                .catch((error) => toast(error instanceof Error ? error.message : '保存失败'));
            }}
          />
        </label>
        <dl className="v3-meta-list">
          <div>
            <dt>内容源</dt>
            <dd>{state.networkStatus.sourceName}</dd>
          </div>
          <div>
            <dt>数据地址</dt>
            <dd className="v3-break">{state.preferences.feedUrl || 'content/feed.json'}</dd>
          </div>
          <div>
            <dt>最近状态</dt>
            <dd>
              {state.networkStatus.lastError || state.networkStatus.lastResult}
              {state.networkStatus.lastFetchedAt
                ? ` · ${formatDateTime(state.networkStatus.lastFetchedAt)}`
                : ''}
            </dd>
          </div>
        </dl>
        <div className="v3-setting-actions">
          <button
            type="button"
            className="btn btn-sm"
            disabled={state.networkStatus.loading}
            onClick={() => {
              void service
                .refreshNetwork()
                .then((result) => toast(result.message))
                .catch((error) => toast(error instanceof Error ? error.message : '刷新失败'));
            }}
          >
            {state.networkStatus.loading ? '刷新中…' : '刷新网络内容'}
          </button>
          <span className="v3-soft-tip">
            内容源使用同源静态 JSON，不需要也不会在前端保存任何密钥。
          </span>
        </div>
      </section>

      <section className="card v3-settings-card">
        <SectionTitle title="数据同步与备份" hint="本地优先：用备份文件在设备间同步，不上传云端" />
        <div className="v3-setting-actions">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={exporting}
            onClick={() => void exportData()}
          >
            {exporting ? '正在生成备份…' : '导出同步文件（备份）'}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={importing}
            onClick={() => restoreInputRef.current?.click()}
          >
            {importing ? '正在导入…' : '导入同步文件（备份）'}
          </button>
          <input
            ref={restoreInputRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              void importData(file);
            }}
          />
        </div>
        <p className="v3-soft-tip">
          同步方式：在一台设备导出文件，传到另一台设备导入。文件包含个人资料、生活片段与图片、收藏、心愿、生活清单、待办、日程、每日一问和设置；导出前检查
          64 MB
          上限，导入前先显示备份时间与条数对比、由你确认，绝不静默覆盖；导入校验失败会自动回滚。云同步（WebDAV
          等）方案见 docs/sync-plan.md，本版未启用。
        </p>

        <div className="v3-legacy-box">
          <h3>旧版数据归档</h3>
          {legacy ? (
            <p className="v3-soft-tip">{legacy.message}</p>
          ) : (
            <EmptyState
              title="没有旧版数据记录"
              hint="如果这台设备从未安装过旧版，3.0 会直接从空白个人空间开始。"
            />
          )}
          {legacy?.backedUpKeys ? (
            <p className="v3-soft-tip">
              归档时间 {formatDateTime(legacy.at)} · 本地键 {legacy.backedUpKeys} 个 · 旧照片{' '}
              {legacy.backedUpPhotos} 张
              {legacy.backedUpNativeFiles ? ` · 本机镜像 ${legacy.backedUpNativeFiles} 个` : ''} ·
              校验码 {legacy.backupChecksum}
            </p>
          ) : null}
          {state.legacyBackupAvailable && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => void downloadLegacyBackup()}
            >
              下载旧版数据备份
            </button>
          )}
        </div>
      </section>

      <section className="card v3-settings-card">
        <SectionTitle title="隐私说明" />
        <ul className="v3-privacy-list">
          <li>
            个人资料、照片、生活片段、收藏、心愿和清单默认只保存在本机 IndexedDB，不上传到第三方。
          </li>
          <li>网络内容只请求内容源 JSON，不上传你的私人照片或生活记录。</li>
          <li>不提供社区、公开主页、聊天功能；数据同步只通过你手动导出的备份文件，不经过云端。</li>
          <li>{SERIOUS_NOTE}</li>
        </ul>
      </section>

      <section className="card v3-settings-card">
        <SectionTitle title="启动画面与关于" />
        <div className="v3-setting-actions">
          <button type="button" className="btn btn-sm" onClick={openBootSettings}>
            启动动画设置
          </button>
        </div>
        <dl className="v3-meta-list">
          <div>
            <dt>应用</dt>
            <dd>Life Handbook · 生活手帐</dd>
          </div>
          <div>
            <dt>版本</dt>
            <dd>
              {APP_VERSION}（{APP_BUILD}）
            </dd>
          </div>
          <div>
            <dt>定位</dt>
            <dd>个人生活仪表盘：简洁、高级、实用。</dd>
          </div>
        </dl>
        <p className="v3-soft-tip">启动动画、离线缓存、主题和手帐视觉沿用原有能力。</p>
      </section>

      {pendingImport?.preview.counts && (
        <Modal
          title="确认导入同步文件"
          onClose={() => {
            if (!importing) setPendingImport(null);
          }}
          footer={
            <>
              <button
                type="button"
                className="btn btn-sm"
                disabled={importing}
                onClick={() => setPendingImport(null)}
              >
                取消，保留当前数据
              </button>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                disabled={importing}
                onClick={() => void confirmImport()}
              >
                {importing ? '正在导入…' : '确认覆盖导入'}
              </button>
            </>
          }
        >
          <p className="v3-soft-tip">
            备份导出时间：
            {pendingImport.preview.exportedAt
              ? formatDateTime(pendingImport.preview.exportedAt)
              : '未知'}
            {pendingImport.preview.appVersion
              ? ` · 导出版本 ${pendingImport.preview.appVersion}`
              : ''}
            。导入会用备份内容整体替换当前设备数据，请先核对条数；建议导入前先导出一份当前数据。
          </p>
          <table className="v3-sync-compare">
            <thead>
              <tr>
                <th>数据</th>
                <th>当前设备</th>
                <th>备份文件</th>
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ['生活片段', currentCounts.moments, pendingImport.preview.counts.moments],
                  ['收藏', currentCounts.favorites, pendingImport.preview.counts.favorites],
                  ['心愿', currentCounts.wishes, pendingImport.preview.counts.wishes],
                  ['生活清单', currentCounts.lists, pendingImport.preview.counts.lists],
                  ['待办', currentCounts.todos, pendingImport.preview.counts.todos],
                  ['日程', currentCounts.events, pendingImport.preview.counts.events],
                  [
                    '每日一问',
                    currentCounts.dailyAnswers,
                    pendingImport.preview.counts.dailyAnswers,
                  ],
                  ['图片', '—', pendingImport.preview.counts.images],
                ] as [string, number | string, number][]
              ).map(([label, current, incoming]) => (
                <tr key={label}>
                  <td>{label}</td>
                  <td>{current}</td>
                  <td>{incoming}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Modal>
      )}
    </div>
  );
}