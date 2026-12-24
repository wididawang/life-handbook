import { useEffect, useRef, useState } from 'react';
import { readDiag } from '../../core/diag';
import { downloadText } from '../../core/download';
import { newId } from '../../core/ids';
import {
  addAnniversary,
  addQuit,
  pickQuitBest,
  removeAnniversary,
  removeQuit,
  restoreQuit,
  setQuitMethod,
  toggleQuitLog,
} from '../../core/mutations';
import type { LifeStore } from '../../core/store';
import {
  cleanupOrphanPhotos,
  findOrphanPhotos,
  readPhoto,
  removePhotoFile,
  savePhoto,
} from '../../core/photos';
import { commitImport } from '../../core/importTransaction';
import { loadLifeOs, setProfile } from '../../core/lifeos';
import { saveLifeOsPersisted } from '../../core/lifeosPersist';
import { applyPreferences } from '../../core/preferences';
import {
  backupFitsImportLimit,
  backupPhotoIds,
  backupTextBytes,
  exportBackup,
  exportBackupWithPhotos,
  importBackup,
  lastBackupAt,
  markBackupDone,
  MAX_IMPORT_BYTES,
  safeStorage,
  saveState,
  storedBytes,
} from '../../core/storage';
import { STORAGE_KEYS } from '../../core/types';
import { pad2, parseKey, todayKey } from '../../core/time';
import type { Anniversary, LifeState, QuitGroup } from '../../core/types';
import { useTodayKey } from '../../core/useToday';
import { Toast } from '../../ui/Toast';
import { useFlash } from '../../ui/useFlash';
import NotifyPreview from '../../ui/NotifyPreview';
import TimeField from '../plan/TimeField';
import { QG } from '../../data/builtin';
import { APP_BUILD, APP_VERSION } from '../../core/version';
import { checkForUpdate } from '../../core/update';
import { checkAppUpdate, downloadAndInstall } from '../../core/appUpdate';
import { useCardFold } from '../../ui/cardFold';
import { buildFeedbackText, feedbackReady, submitFeedback } from '../../core/feedback';
import { IS_NATIVE, listBackups, readBackup, type BackupEntry } from '../../core/native';
import {
  MAX_REMINDERS,
  planNativeReminders,
  quietRule,
  refreshNativeReminders,
  reminderEnabled,
  reminderSupported,
  setQuietRule,
  setReminderEnabled,
  type QuietRule,
} from '../../core/remind';
import {
  applyTheme,
  readTheme,
  readThemePreset,
  setThemeMode,
  setThemePreset,
  THEME_MODES,
  THEME_PRESETS,
  type ThemeMode,
  type ThemePreset,
} from '../../core/theme';
import ModuleCenter from './ModuleCenter';
import TemplateCenter from './TemplateCenter';
import FinancePanel from './FinancePanel';
import BootSettings from '../../app/BootSettings';
import { useLifeOs } from '../../core/useLifeOs';
import { createLocalOnlySyncPort } from '../../core/syncPort';
import { anniInfo } from './anni';
import { buildMonthDetailCsv, buildMonthSummaryCsv } from './exportCsv';
import { buildNotesMarkdown } from './notesExport';
import { quitStats } from './quit';
import './more.css';

const thisMonth = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
};

/** 本页六张卡，页顶给一条跳到各卡的目录。 */
const SECTIONS = [
  { id: 'sec-profile', label: '个人' },
  { id: 'sec-finance', label: '账本' },
  { id: 'sec-modules', label: '模块' },
  { id: 'sec-templates', label: '模板' },
  { id: 'sec-anni', label: '纪念日' },
  { id: 'sec-habit', label: '戒习惯' },
  { id: 'sec-remind', label: '到点提醒' },
  { id: 'sec-theme', label: '外观' },
  { id: 'sec-boot', label: '启动' },
  { id: 'sec-data', label: '数据' },
  { id: 'sec-feedback', label: '意见' },
];

export default function MorePage({ store }: { store: LifeStore }) {
  const { state, update, replaceState } = store;
  const { os, update: updateLife } = useLifeOs();
  const [financeOpen, setFinanceOpen] = useState(false);
  const [profileName, setProfileName] = useState(os.profile?.name ?? '');
  const [profileMotto, setProfileMotto] = useState(os.profile?.motto ?? '');
  const [profileFocus, setProfileFocus] = useState(os.profile?.focus ?? '');
  const [profileSaved, setProfileSaved] = useState(false);

  useEffect(() => {
    setProfileName(os.profile?.name ?? '');
    setProfileMotto(os.profile?.motto ?? '');
    setProfileFocus(os.profile?.focus ?? '');
  }, [os.profile?.name, os.profile?.motto, os.profile?.focus]);
  // 卡多页长，全部先收起，想用哪张点开哪张
  const { folded, toggle, openOnClick } = useCardFold([
    'anni',
    'habit',
    'remind',
    'theme',
    'data',
    'feedback',
  ]);
  const todayKeyValue = useTodayKey();
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(todayKey);
  const [repeat, setRepeat] = useState(true);
  const [quitName, setQuitName] = useState('');
  const [month, setMonth] = useState(thisMonth);
  const [remember, setRemember] = useState(reminderEnabled);
  const [quiet, setQuiet] = useState<QuietRule>(quietRule);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [themeMode, setThemeModeState] = useState<ThemeMode>(readTheme);
  const [preset, setPreset] = useState<ThemePreset>(readThemePreset);
  const [bootSettingsOpen, setBootSettingsOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const [idea, setIdea] = useState('');
  const [sending, setSending] = useState(false);
  const { items: notices, say } = useFlash(5000);
  const fileRef = useRef<HTMLInputElement>(null);
  /** 导入前的数据快照：万一选错文件，还能一键退回去。 */
  const undoRef = useRef<LifeState | null>(null);
  const undoOsRef = useRef<ReturnType<typeof loadLifeOs> | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  /** 本机自动备份列表；null 表示还没展开查过。 */
  const [autoBackups, setAutoBackups] = useState<BackupEntry[] | null>(null);
  const [busyBackup, setBusyBackup] = useState(false);
  /** 含照片备份要一张张读图，慢，单独锁自己的按钮。 */
  const [busyPhotos, setBusyPhotos] = useState(false);

  const backupAt = lastBackupAt();
  const backupDays = backupAt ? Math.floor((Date.now() - backupAt) / 86_400_000) : -1;
  const backupText = backupAt
    ? `${new Date(backupAt).getMonth() + 1}月${new Date(backupAt).getDate()}日${
        backupDays === 0 ? '（今天）' : `（${backupDays} 天前）`
      }`
    : '还没备份过';
  const usedKB = Math.max(1, Math.round(storedBytes() / 1024));
  const hasData =
    Object.keys(state.days).length > 0 ||
    Object.keys(state.notes).length > 0 ||
    state.tasks.length > 0;

  const addAnni = (): void => {
    const name = title.trim();
    if (!name || !date) {
      say('名字和日期都填一下');
      return;
    }
    const anni: Anniversary = { id: newId('a'), title: name, date, repeat, note: '' };
    update((s) => addAnniversary(s, anni));
    setTitle('');
    say('纪念日已保存');
  };

  const addHabit = (): void => {
    const name = quitName.trim();
    if (!name) {
      say('先写下来要停的习惯');
      return;
    }
    update((s) => addQuit(s, name));
    setQuitName('');
    say('已加入，今天开始算');
  };

  const backup = (): void => {
    downloadText(`生活手帐备份-${todayKeyValue}.json`, exportBackup(state), 'application/json');
    markBackupDone();
    say('备份已下载');
  };

  /** 带照片的备份：图多的时候会慢一点，转圈期间按钮锁住。 */
  const backupFull = async (): Promise<void> => {
    if (busyPhotos) return;
    setBusyPhotos(true);
    try {
      const count = backupPhotoIds(state).length;
      const text = await exportBackupWithPhotos(state);
      if (!backupFitsImportLimit(text)) {
        const mb = (backupTextBytes(text) / 1048576).toFixed(1);
        say(
          `含照片备份约 ${mb} MB，超过导入上限 64 MB，这次没有下载；可以先下载普通备份，或清理部分旧照片后再试。`,
        );
        return;
      }
      downloadText(`生活手帐备份-${todayKeyValue}-含照片.json`, text, 'application/json');
      markBackupDone();
      say(count ? `备份已下载，含 ${count} 张照片` : '备份已下载，这次还没有照片');
    } catch {
      say('照片打包失败，先下载普通备份更稳');
    } finally {
      setBusyPhotos(false);
    }
  };

  const undoImport = (): void => {
    const snapshot = undoRef.current;
    if (!snapshot) return;
    const osSnapshot = undoOsRef.current;
    replaceState(snapshot);
    if (osSnapshot) saveLifeOsPersisted(osSnapshot);
    undoRef.current = null;
    undoOsRef.current = null;
    setCanUndo(false);
    say('已退回导入前的数据');
  };

  const restore = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    const reset = (): void => {
      if (fileRef.current) fileRef.current.value = '';
    };
    if (file.size > MAX_IMPORT_BYTES) {
      say('文件超过 64 MB，可能不是备份，先确认。');
      reset();
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      say('这个文件读不出来，换个文件试试');
      reset();
      return;
    }
    const result = importBackup(text);
    if (!result.ok) {
      say(`导入失败：${result.error}`);
      reset();
      return;
    }
    const o = result.overview;
    const warn = result.warnings.length ? `\n\n修正/跳过：${result.warnings.join(' ')}` : '';
    const summary = `打卡 ${o.days} 天 · 记录 ${o.notes} 条 · 任务 ${o.tasks} 条 · 饮食 ${o.diet} 天 · 纪念日 ${o.anni} 个 · 账目 ${result.lifeOs?.finance.transactions.length ?? 0} 笔 · 照片 ${o.photos} 张（备份含图 ${o.photosIncluded} 张）`;
    if (!window.confirm(`这份备份里有：\n${summary}${warn}\n\n导入会覆盖当前数据，继续？`)) {
      reset();
      return;
    }
    const osBefore = loadLifeOs();
    const commit = await commitImport(result, {
      beforeState: state,
      saveState: (nextState) => saveState(nextState),
      readPersistedState: () => safeStorage()?.getItem(STORAGE_KEYS.life) ?? null,
      readPhoto,
      savePhoto,
      removePhotoFile,
      saveLifeOs: (nextOs) => saveLifeOsPersisted(nextOs),
      readLifeOs: loadLifeOs,
      applyPreferences: (prefs) => applyPreferences(prefs),
    });
    if (!commit.ok) {
      say(`导入失败：${commit.error}`);
      reset();
      return;
    }
    undoRef.current = state;
    undoOsRef.current = osBefore;
    setCanUndo(true);
    replaceState(result.state);
    applyTheme();
    setThemeModeState(readTheme());
    setPreset(readThemePreset());
    setRemember(reminderEnabled());
    setQuiet(quietRule());
    if (IS_NATIVE && reminderEnabled()) void refreshNativeReminders(result.state);
    // 照片已由导入事务写入并校验；这里只核对备份里引用到的照片是否都能读出来。
    const photoCount = Object.keys(result.photos).length;
    let photoFailed = 0;
    const missing = new Set<string>();
    for (const id of backupPhotoIds(result.state)) {
      if (!(await readPhoto(id))) {
        missing.add(id);
        if (id in result.photos) photoFailed += 1;
      }
    }
    const base = result.warnings.length
      ? `已恢复，修正了 ${result.warnings.length} 处`
      : photoCount
        ? `已恢复，连 ${photoCount} 张照片一起回来了`
        : '已恢复';
    const photoNote = photoFailed ? `；有 ${photoFailed} 张照片没写进去` : '';
    say(
      missing.size
        ? `${base}${photoNote}；有 ${missing.size} 张照片这台设备上没有，可用带照片的备份再导一次`
        : `${base}${photoNote}，点「撤回导入」能退回。`,
    );
    reset();
  };

  /** 找没有记录引用的照片；只列出来，用户确认后才删。 */
  const scanOrphans = async (): Promise<void> => {
    if (busyPhotos) return;
    setBusyPhotos(true);
    try {
      const refs = backupPhotoIds(state);
      const orphans = await findOrphanPhotos(refs);
      if (!orphans.length) {
        say('没有多余的照片');
        return;
      }
      if (!window.confirm(`找到 ${orphans.length} 张没有记录引用的照片，删掉它们？`)) return;
      const removed = await cleanupOrphanPhotos(refs, orphans);
      say(`清掉了 ${removed} 张多余照片`);
    } catch {
      say('检查照片时出错了');
    } finally {
      setBusyPhotos(false);
    }
  };

  const exportCsv = (kind: 'summary' | 'detail'): void => {
    const [y, m] = month.split('-').map(Number);
    if (!y || !m) {
      say('先选一个月份');
      return;
    }
    const day = new Date(y, m - 1, 1);
    const data =
      kind === 'summary' ? buildMonthSummaryCsv(state, day) : buildMonthDetailCsv(state, day);
    downloadText(data.fileName, data.csv, 'text/csv', true);
    say(`${data.label}已导出`);
  };

  const exportNotes = (): void => {
    const data = buildNotesMarkdown(state);
    downloadText(data.fileName, data.text, 'text/markdown');
    say('记录已导出');
  };

  /** 本机每天自动留的那几份：不出现在界面上，只有这里能看见。 */
  const showAutoBackups = async (): Promise<void> => {
    if (!IS_NATIVE) {
      say('自动备份只存在于 App 里');
      return;
    }
    if (autoBackups) {
      setAutoBackups(null);
      return;
    }
    setBusyBackup(true);
    const list = await listBackups();
    setBusyBackup(false);
    setAutoBackups(list);
    say(list.length ? `找到 ${list.length} 份自动备份` : '还没有自动备份，改点东西再回来看看');
  };

  const restoreAuto = async (entry: BackupEntry): Promise<void> => {
    const label = `${entry.day.slice(4, 6)}月${entry.day.slice(6, 8)}日`;
    if (!window.confirm(`用 ${label} 的自动备份覆盖现在的数据？`)) return;
    setBusyBackup(true);
    const text = await readBackup(entry.name);
    setBusyBackup(false);
    if (!text) {
      say('这份备份读不出来');
      return;
    }
    const result = importBackup(text);
    if (!result.ok) {
      say(`恢复失败：${result.error}`);
      return;
    }
    const osBefore = loadLifeOs();
    const commit = await commitImport(result, {
      beforeState: state,
      saveState: (nextState) => saveState(nextState),
      readPersistedState: () => safeStorage()?.getItem(STORAGE_KEYS.life) ?? null,
      readPhoto,
      savePhoto,
      removePhotoFile,
      saveLifeOs: (nextOs) => saveLifeOsPersisted(nextOs),
      readLifeOs: loadLifeOs,
      applyPreferences: (prefs) => applyPreferences(prefs),
    });
    if (!commit.ok) {
      say(`恢复失败：${commit.error}`);
      return;
    }
    undoRef.current = state;
    undoOsRef.current = osBefore;
    setCanUndo(true);
    replaceState(result.state);
    applyTheme();
    setThemeModeState(readTheme());
    setPreset(readThemePreset());
    setRemember(reminderEnabled());
    setQuiet(quietRule());
    if (IS_NATIVE && reminderEnabled()) void refreshNativeReminders(result.state);
    setAutoBackups(null);
    say(`已恢复到 ${label}，点「撤回导入」可以退回去`);
  };

  const exportDiagLog = async (): Promise<void> => {
    const text = await readDiag();
    downloadText(`生活手帐诊断-${todayKeyValue}.txt`, text, 'text/plain');
    say('诊断记录已导出');
  };

  const checkUpdate = async (): Promise<void> => {
    // App 里没有「刷新页面」这回事，只能是下载整包再装一次。
    if (IS_NATIVE) {
      setChecking(true);
      const info = await checkAppUpdate();
      setChecking(false);
      if (!info) {
        say('已经是最新的了');
        return;
      }
      const go = window.confirm(
        `发现新版本 ${info.version}（当前 ${APP_VERSION}）\n\n${
          info.notes ? `${info.notes}\n\n` : ''
        }现在更新？只换程序，记录不动。`,
      );
      if (!go) return;
      say('正在下载新版本，大约 4 MB…');
      const result = await downloadAndInstall(info);
      say(
        result.status === 'installed'
          ? '已打开安装界面，点「安装」就完成了'
          : result.status === 'pending'
            ? '已下完，回到页面会打开安装界面。'
            : result.status === 'blocked'
              ? '系统没允许安装，去设置里打开「允许安装未知应用」。'
              : `下载没成功（${result.message ?? '未知原因'}），旧版本照常能用`,
      );
      return;
    }

    setChecking(true);
    const result = await checkForUpdate();
    setChecking(false);
    say(
      result === 'fresh'
        ? '有新版本，点上方的「刷新」。'
        : result === 'current'
          ? '已经是最新的了'
          : '没连上网，更新没查成，晚点再试',
    );
  };

  const sendIdea = async (): Promise<void> => {
    const text = idea.trim();
    if (!text) {
      say('先写两句想改的地方');
      return;
    }
    setSending(true);
    const result = await submitFeedback(text);
    setSending(false);
    if (result === 'sent') {
      setIdea('');
      say('想法已经发出去了，谢谢');
      return;
    }
    // 发不出去也不能让写好的内容丢了，退回复制。
    try {
      await navigator.clipboard.writeText(buildFeedbackText(text));
      say(
        result === 'offline'
          ? '没发出去，内容已复制，粘给作者。'
          : '还没配接收地址，内容已复制，粘给作者。',
      );
    } catch {
      say('没发出去，内容还在输入框里。');
    }
  };

  /** 静音规则改了就立刻重排系统闹钟，不然要等下一轮定时器才生效。 */
  const changeQuiet = (patch: Partial<QuietRule>): void => {
    const next = setQuietRule(patch);
    setQuiet(next);
    void refreshNativeReminders(state);
  };

  const toggleRemind = async (on: boolean): Promise<void> => {
    if (on && !reminderSupported()) {
      say('这台浏览器不支持通知');
      return;
    }
    const ok = await setReminderEnabled(on);
    if (!ok) {
      setRemember(reminderEnabled());
      say(IS_NATIVE ? '没有通知权限，去系统设置里允许。' : '没有通知权限，去浏览器设置里允许。');
      return;
    }
    setRemember(on);
    // App 里立刻排一次系统闹钟，不用等下一轮的定时器
    if (on && IS_NATIVE) void refreshNativeReminders(state);
    // 刚打开就把「通知长什么样 / 权限够不够」摊开给用户看
    if (on) setNoticeOpen(true);
    say(on ? (IS_NATIVE ? '已开启，退出应用也会响。' : '开着应用时会到点提醒') : '已关掉到点提醒');
  };

  const pickTheme = (mode: ThemeMode): void => {
    setThemeMode(mode);
    setThemeModeState(mode);
    const label = THEME_MODES.find((item) => item.id === mode)?.label ?? '';
    say(mode === 'auto' ? '外观已改为跟随系统' : `外观已换成${label}`);
  };

  const pickPreset = (next: ThemePreset): void => {
    setThemePreset(next);
    setPreset(next);
    const label = THEME_PRESETS.find((item) => item.id === next)?.label ?? '';
    say(`配色已换成${label}`);
  };

  const jumpTo = (id: string): void => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const saveProfile = (): void => {
    updateLife((prev) => setProfile(prev, { name: profileName, motto: profileMotto, focus: profileFocus }));
    setProfileSaved(true);
    say('个人资料已保存');
    window.setTimeout(() => setProfileSaved(false), 2500);
  };

  if (financeOpen) {
    return <FinancePanel onClose={() => setFinanceOpen(false)} />;
  }

  return (
    <>
      <div className="section-head">
        <div>
          <h2>生活与设置</h2>
          <p className="hint">模块、重要日子、提醒和数据，都收在这里；按需开启，不用的不占地方。</p>
        </div>
      </div>

      <nav className="jump-bar" aria-label="跳到本页分区">
        {SECTIONS.map((item) => (
          <button key={item.id} type="button" className="chip" onClick={() => jumpTo(item.id)}>
            {item.label}
          </button>
        ))}
      </nav>

      <h2 className="more-group-title">生活模块</h2>
      <section className="card" id="sec-profile" aria-label="个人中心">
        <div className="section-head">
          <div>
            <h3>个人中心</h3>
            <p className="hint">只存在本机，不联网、不上传；名字和一句话随时能改。</p>
          </div>
        </div>
        <div className="os-row">
          <label className="os-field">
            <span>怎么称呼你</span>
            <input
              value={profileName}
              maxLength={30}
              placeholder="例如：小林"
              onChange={(e) => setProfileName(e.target.value)}
            />
          </label>
          <label className="os-field">
            <span>最近想专注的一件事</span>
            <input
              value={profileFocus}
              maxLength={80}
              placeholder="例如：把睡眠稳住"
              onChange={(e) => setProfileFocus(e.target.value)}
            />
          </label>
        </div>
        <label className="os-field">
          <span>写给自己的一句话</span>
          <input
            value={profileMotto}
            maxLength={80}
            placeholder="例如：慢慢来，比较快"
            onChange={(e) => setProfileMotto(e.target.value)}
          />
        </label>
        <div className="os-actions">
          <button type="button" className="btn btn-primary" onClick={saveProfile}>
            保存资料
          </button>
          {profileSaved && (
            <span className="os-pill ok" role="status">
              已保存
            </span>
          )}
        </div>
        <p className="hint">
          数据版本 v2 · {createLocalOnlySyncPort().status().message}
        </p>
      </section>

      <section className="card" id="sec-finance" aria-label="财务账本">
        <div className="section-head">
          <div>
            <h3>财务账本</h3>
            <p className="hint">
              记录收入、支出，管理分类与预算，按月/年看统计。历史「消费小记」原样保留在生活日志里。
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => setFinanceOpen(true)}>
            打开财务账本
          </button>
        </div>
        <p className="hint">
          本月已记 {os.finance.transactions.filter((t) => t.date.startsWith(thisMonth() + '-')).length}{' '}
          笔 · 共 {os.finance.transactions.length} 笔历史账目
        </p>
      </section>

      <ModuleCenter />

      <section
        className={`card${folded.anni ? ' is-folded' : ''}`}
        id="sec-anni"
        onClick={openOnClick('anni')}
      >
        <button
          type="button"
          className={`card-fold${folded.anni ? ' is-folded' : ''}`}
          aria-expanded={!folded.anni}
          aria-label="展开或收起"
          onClick={(event) => {
            event.stopPropagation();
            toggle('anni');
          }}
        >
          ⌄
        </button>
        <div className="section-head">
          <h3>纪念日</h3>
        </div>

        {state.anni.length === 0 && <p className="empty">还没有纪念日，加一个试试。</p>}

        <div className="anni-list">
          {state.anni.map((a) => {
            const info = anniInfo(a);
            return (
              <div key={a.id} className="anni-item">
                <span className="anni-days">{info.value}</span>
                <div className="anni-body">
                  <b>{a.title}</b>
                  <span className="hint">
                    {a.date} · {info.note}
                    {a.note ? ` · ${a.note}` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost"
                  aria-label={`删除纪念日 ${a.title}`}
                  onClick={() => {
                    update((s) => removeAnniversary(s, a.id));
                    say('纪念日已删', {
                      label: '撤销',
                      run: () => update((s) => addAnniversary(s, a)),
                    });
                  }}
                >
                  删
                </button>
              </div>
            );
          })}
        </div>

        <div className="form-row">
          <input
            type="text"
            placeholder="比如：结婚纪念日"
            maxLength={20}
            aria-label="纪念日名称"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <input
            type="date"
            aria-label="纪念日日期"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          <label className="check">
            <input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} />
            每年
          </label>
          <button type="button" className="btn btn-primary" onClick={addAnni}>
            添加
          </button>
        </div>
      </section>

      <section
        className={`card${folded.habit ? ' is-folded' : ''}`}
        id="sec-habit"
        onClick={openOnClick('habit')}
      >
        <button
          type="button"
          className={`card-fold${folded.habit ? ' is-folded' : ''}`}
          aria-expanded={!folded.habit}
          aria-label="展开或收起"
          onClick={(event) => {
            event.stopPropagation();
            toggle('habit');
          }}
        >
          ⌄
        </button>
        <div className="section-head">
          <h3>戒习惯</h3>
        </div>

        {state.quit.length === 0 && <p className="empty">还没有要停的习惯，先加一个试试。</p>}

        {state.quit.map((q) => {
          // 用今天这个 key 算，跨过零点后「今天守住了」不会还停在昨天。
          const stats = quitStats(q, parseKey(todayKeyValue));
          return (
            <div key={q.id} className="quit-card">
              <div className="quit-head">
                <b>{q.name}</b>
                <span className="hint">
                  {stats.total ? `守了 ${stats.total} 天 · 连续 ${stats.streak}` : '还没开始'}
                </span>
                <button
                  type="button"
                  className={`btn btn-sm${stats.todayKept ? ' btn-on' : ''}`}
                  onClick={() => update((s) => toggleQuitLog(s, q.id, todayKeyValue))}
                >
                  {stats.todayKept ? '今天守住了 ✓' : '今天守住了'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  aria-label={`删除习惯 ${q.name}`}
                  onClick={() => {
                    update((s) => removeQuit(s, q.id));
                    say('习惯已删，记的天数也能撤销回来', {
                      label: '撤销',
                      run: () => update((s) => restoreQuit(s, q)),
                    });
                  }}
                >
                  删
                </button>
              </div>

              {QG.map((group) => (
                <div key={group.key} className="quit-group">
                  <span className="quit-label">{group.label}</span>
                  {[0, 1].map((i) => {
                    const index = i as 0 | 1;
                    const value = q[group.key][index];
                    const picked = !!q.best && q.best.g === group.key && q.best.i === index;
                    return (
                      <div key={index} className="quit-method">
                        <input
                          type="text"
                          placeholder={`办法 ${index + 1}`}
                          maxLength={30}
                          aria-label={`${q.name} ${group.label} 办法 ${index + 1}`}
                          value={value}
                          onChange={(e) =>
                            update((s) =>
                              setQuitMethod(s, q.id, group.key as QuitGroup, index, e.target.value),
                            )
                          }
                        />
                        <button
                          type="button"
                          className={`btn btn-sm${picked ? ' btn-on' : ''}`}
                          onClick={() =>
                            update((s) => pickQuitBest(s, q.id, group.key as QuitGroup, index))
                          }
                        >
                          {picked ? '已选' : '选'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))}

              {q.best && (
                <p className="quit-best">方案：{q[q.best.g][q.best.i] || '（还没写内容）'}</p>
              )}
            </div>
          );
        })}

        <div className="form-row">
          <input
            type="text"
            placeholder="比如：睡前刷手机"
            maxLength={20}
            aria-label="要停的习惯"
            value={quitName}
            onChange={(e) => setQuitName(e.target.value)}
          />
          <button type="button" className="btn btn-primary" onClick={addHabit}>
            加入
          </button>
        </div>
      </section>

      <h2 className="more-group-title">工具与提醒</h2>
      <TemplateCenter />

      <section
        className={`card${folded.remind ? ' is-folded' : ''}`}
        id="sec-remind"
        onClick={openOnClick('remind')}
      >
        <button
          type="button"
          className={`card-fold${folded.remind ? ' is-folded' : ''}`}
          aria-expanded={!folded.remind}
          aria-label="展开或收起"
          onClick={(event) => {
            event.stopPropagation();
            toggle('remind');
          }}
        >
          ⌄
        </button>
        <div className="section-head">
          <h3>到点提醒</h3>
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => void toggleRemind(e.target.checked)}
          />
          到点提醒我
        </label>
        {IS_NATIVE && (
          <div className="remind-tools">
            <button type="button" className="btn btn-sm" onClick={() => setNoticeOpen(true)}>
              预览通知 / 检查能不能响
            </button>
            <p className="hint">看通知、精确闹钟和已排条数；不放心就测一次。</p>
          </div>
        )}
        <p className="hint">
          {IS_NATIVE
            ? '到点由系统闹钟响，锁屏、免打扰也照响。个别机型省电策略会推迟几分钟，把本应用加进「后台不限制」最稳。'
            : '只在应用开着时生效：到点 5 分钟内没勾才弹；关掉页面就不响。'}
        </p>
        {IS_NATIVE &&
          remember &&
          (() => {
            const plan = planNativeReminders(state);
            return plan.omitted > 0 ? (
              <p className="hint" role="status">
                未来 7 天共有 {plan.total} 条提醒，系统最多只排 {MAX_REMINDERS} 条，后面的{' '}
                {plan.omitted} 条不会响。想都收到，可以在计划里少开几个提醒。
              </p>
            ) : null;
          })()}

        <div className="quiet-box">
          <p className="hint">这些时候不响</p>
          <div className="quiet-chips">
            <label className="check">
              <input
                type="checkbox"
                checked={quiet.sat}
                onChange={(e) => changeQuiet({ sat: e.target.checked })}
              />
              周六
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={quiet.sun}
                onChange={(e) => changeQuiet({ sun: e.target.checked })}
              />
              周日
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={quiet.night}
                onChange={(e) => changeQuiet({ night: e.target.checked })}
              />
              夜间
            </label>
          </div>
          {quiet.night && (
            <div className="quiet-time">
              <label className="field">
                <span>从</span>
                <TimeField
                  value={quiet.from}
                  title="静音开始"
                  onChange={(v) => changeQuiet({ from: v })}
                />
              </label>
              <label className="field">
                <span>到</span>
                <TimeField
                  value={quiet.to}
                  title="静音结束"
                  onChange={(v) => changeQuiet({ to: v })}
                />
              </label>
            </div>
          )}
          <p className="hint">静音只挡没单独开闹钟的块。</p>
        </div>
      </section>

      <h2 className="more-group-title">设置与数据</h2>
      <section
        className={`card${folded.theme ? ' is-folded' : ''}`}
        id="sec-theme"
        onClick={openOnClick('theme')}
      >
        <button
          type="button"
          className={`card-fold${folded.theme ? ' is-folded' : ''}`}
          aria-expanded={!folded.theme}
          aria-label="展开或收起"
          onClick={(event) => {
            event.stopPropagation();
            toggle('theme');
          }}
        >
          ⌄
        </button>
        <div className="section-head">
          <h3>外观</h3>
          <p className="hint">跟随系统，或手动选浅色、深色。</p>
        </div>
        <div className="segmented" role="group" aria-label="外观主题">
          {THEME_MODES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={themeMode === item.id ? 'on' : ''}
              aria-pressed={themeMode === item.id}
              onClick={() => pickTheme(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <p className="hint module-note">
          配色预设（星云固定在深色，晨雾固定在浅色；极光跟随上面的选择）
        </p>
        <div className="theme-presets" role="group" aria-label="配色预设">
          {THEME_PRESETS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`theme-preset${preset === item.id ? ' on' : ''}`}
              aria-pressed={preset === item.id}
              onClick={() => pickPreset(item.id)}
            >
              <span className={`theme-swatch swatch-${item.id}`} aria-hidden="true" />
              <span>
                <b>{item.label}</b>
                <span className="hint">{item.desc}</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="card" id="sec-boot">
        <div className="section-head">
          <h3>启动动画</h3>
          <p className="hint">换图、改标题字幕；背景图会自动生成线稿。</p>
        </div>
        <button type="button" className="btn" onClick={() => setBootSettingsOpen(true)}>
          设置启动动画
        </button>
      </section>

      <section
        className={`card${folded.data ? ' is-folded' : ''}`}
        id="sec-data"
        onClick={openOnClick('data')}
      >
        <button
          type="button"
          className={`card-fold${folded.data ? ' is-folded' : ''}`}
          aria-expanded={!folded.data}
          aria-label="展开或收起"
          onClick={(event) => {
            event.stopPropagation();
            toggle('data');
          }}
        >
          ⌄
        </button>
        <div className="section-head">
          <h3>数据</h3>
          <p className="hint">数据只在这台设备，换机前先备份。</p>
        </div>

        <div className="data-actions">
          <button type="button" className="btn btn-primary" onClick={backup}>
            下载备份
          </button>
          <button
            type="button"
            className="btn"
            disabled={busyPhotos}
            onClick={() => void backupFull()}
          >
            {busyPhotos ? '正在打包…' : '下载备份（含照片）'}
          </button>
          <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
            导入备份
          </button>
          <button
            type="button"
            className="btn"
            disabled={busyPhotos}
            onClick={() => void scanOrphans()}
          >
            {busyPhotos ? '正在检查…' : '清理无引用照片'}
          </button>
          {canUndo && (
            <button type="button" className="btn" onClick={undoImport}>
              撤回导入
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="file-input"
            onChange={(e) => void restore(e.target.files?.[0])}
          />
        </div>

        <div className="data-actions">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            aria-label="导出月份"
          />
          <button type="button" className="btn" onClick={() => exportCsv('summary')}>
            导出月汇总 CSV
          </button>
          <button type="button" className="btn" onClick={() => exportCsv('detail')}>
            导出月明细 CSV
          </button>
        </div>

        <div className="data-actions">
          <button type="button" className="btn" onClick={exportNotes}>
            导出全部记录 Markdown
          </button>
          <button type="button" className="btn" onClick={() => void exportDiagLog()}>
            导出诊断记录
          </button>
        </div>

        {IS_NATIVE && (
          <div className="data-actions">
            <button
              type="button"
              className="btn"
              disabled={busyBackup}
              onClick={() => void showAutoBackups()}
            >
              {autoBackups ? '收起自动备份' : busyBackup ? '正在读…' : '本机自动备份'}
            </button>
            <span className="hint">每天自动存一份文字数据（不含照片），留最近 7 份</span>
          </div>
        )}

        {autoBackups && (
          <ul className="list auto-backups">
            {autoBackups.length === 0 && (
              <li className="item">
                <div className="item-body">
                  <div className="note-text">还没有自动备份，改点东西再回来看看</div>
                </div>
              </li>
            )}
            {autoBackups.map((entry) => (
              <li key={entry.name} className="item">
                <div className="item-body">
                  <div className="note-text">
                    {Number(entry.day.slice(4, 6))} 月 {Number(entry.day.slice(6, 8))} 日
                  </div>
                </div>
                <div className="item-actions">
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={busyBackup}
                    onClick={() => void restoreAuto(entry)}
                  >
                    恢复
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <p className="hint">
          本机数据约 {usedKB} KB
          {backupAt ? ` · 上次备份：${backupText}` : ''}
        </p>
        {backupDays >= 30 ? (
          <p className="hint hint-warn">已经 {backupDays} 天没备份了，换机前先下载。</p>
        ) : backupAt ? null : (
          hasData && <p className="hint hint-warn">还没备份过，换机前先下载。</p>
        )}
        <p className="hint">CSV 可以直接用 Excel、WPS 打开。</p>
      </section>

      <section
        className={`card${folded.feedback ? ' is-folded' : ''}`}
        id="sec-feedback"
        onClick={openOnClick('feedback')}
      >
        <button
          type="button"
          className={`card-fold${folded.feedback ? ' is-folded' : ''}`}
          aria-expanded={!folded.feedback}
          aria-label="展开或收起"
          onClick={(event) => {
            event.stopPropagation();
            toggle('feedback');
          }}
        >
          ⌄
        </button>
        <div className="section-head">
          <h3>提个意见</h3>
          <p className="hint">哪里不顺手、想加什么，写在这里。</p>
        </div>
        <textarea
          className="idea-box"
          rows={4}
          maxLength={800}
          placeholder="比如：三餐提醒轻一点；某个按钮总点不到…"
          aria-label="想改进的地方"
          value={idea}
          onChange={(e) => setIdea(e.target.value)}
        />
        <div className="form-row">
          <button
            type="button"
            className="btn btn-primary"
            disabled={sending}
            onClick={() => void sendIdea()}
          >
            {sending ? '发送中…' : '提交想法'}
          </button>
          <span className="hint">
            {feedbackReady()
              ? `还能写 ${800 - idea.length} 字，提交后作者会收到`
              : '还没配接收地址，提交后会复制下来。'}
          </span>
        </div>
      </section>

      <footer className="foot">
        <span>
          生活手帐 v{APP_VERSION} · {APP_BUILD}
        </span>
        <button
          type="button"
          className="foot-backup"
          disabled={checking}
          onClick={() => void checkUpdate()}
        >
          {checking ? '检查中…' : '检查更新'}
        </button>
        <span>{Object.keys(state.days).length} 天记录</span>
      </footer>

      <Toast items={notices} />
      {noticeOpen && <NotifyPreview onClose={() => setNoticeOpen(false)} />}
      {bootSettingsOpen && <BootSettings onClose={() => setBootSettingsOpen(false)} />}
    </>
  );
}
