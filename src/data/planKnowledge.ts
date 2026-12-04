// 健康作息知识包（离线内置版）。
// 作用：AI 规划师每条建议都要能挂到一条有出处的作息原则上，
// 而不是随口给结论。线上会尝试拉取 /plan-kb.json 更新这一包，
// 拉不到就直接用这里的离线版本——所以没网也能完整工作。

export interface KnowledgeEntry {
  id: string;
  topic: string;
  /** 一句可直接执行的原则。 */
  rule: string;
  /** 支撑这条原则的来源名称。 */
  source: string;
  /** 原始来源链接，方便自己复核；没有链接就留空。 */
  url: string;
}

export interface KnowledgePack {
  version: string;
  updatedAt: string;
  entries: KnowledgeEntry[];
}

export const OFFLINE_KB: KnowledgePack = {
  version: '2026.12.01',
  updatedAt: '2026-12-01',
  entries: [
    {
      id: 'sleep-duration',
      topic: '睡眠时长',
      rule: '成年人每晚睡 7–9 小时，长期少于 7 小时会拖垮白天专注力。',
      source: 'National Sleep Foundation',
      url: 'https://www.sleepfoundation.org/how-sleep-works/how-much-sleep-do-we-really-need',
    },
    {
      id: 'sleep-regular',
      topic: '作息规律',
      rule: '固定起床时间比固定入睡时间更重要，周末别比工作日晚起超过 1 小时。',
      source: 'CDC · About Sleep',
      url: 'https://www.cdc.gov/sleep/about_sleep/sleep_hygiene.html',
    },
    {
      id: 'sleep-screen',
      topic: '睡前屏幕',
      rule: '睡前 1 小时放下手机和电脑，光线和内容都会推迟入睡。',
      source: 'CDC · Sleep Hygiene',
      url: 'https://www.cdc.gov/sleep/about_sleep/sleep_hygiene.html',
    },
    {
      id: 'nap-short',
      topic: '午休',
      rule: '午睡控制在 20 分钟以内，超过 30 分钟容易越睡越昏。',
      source: 'Mayo Clinic',
      url: 'https://www.mayoclinic.org/healthy-lifestyle/adult-health/in-depth/napping/art-20048155',
    },
    {
      id: 'sit-break',
      topic: '久坐打断',
      rule: '每坐 60 分钟起来活动 2–3 分钟，比一次补一小时运动更管用。',
      source: 'WHO · Physical activity',
      url: 'https://www.who.int/news-room/fact-sheets/detail/physical-activity',
    },
    {
      id: 'move-week',
      topic: '每周运动量',
      rule: '每周累计 150 分钟中等强度活动（快走、骑车、家务都算），分散到 5 天更好坚持。',
      source: 'WHO · Physical activity',
      url: 'https://www.who.int/news-room/fact-sheets/detail/physical-activity',
    },
    {
      id: 'strength-twice',
      topic: '力量训练',
      rule: '每周至少 2 次力量练习，每次 10 分钟起步也有效。',
      source: 'WHO · Physical activity',
      url: 'https://www.who.int/news-room/fact-sheets/detail/physical-activity',
    },
    {
      id: 'morning-light',
      topic: '晨间光照',
      rule: '起床后 1 小时内接触 10 分钟自然光，有助于把生物钟往前调。',
      source: 'NHLBI · Circadian rhythm',
      url: 'https://www.nhlbi.nih.gov/health/sleep-deprivation/circadian-rhythm',
    },
    {
      id: 'meal-gap',
      topic: '晚餐时间',
      rule: '晚餐离睡觉留出 3 小时，夜里胃还在加班就容易睡不实。',
      source: 'NHLBI · Sleep hygiene',
      url: 'https://www.nhlbi.nih.gov/health/sleep-deprivation/sleep-hygiene',
    },
    {
      id: 'focus-block',
      topic: '专注节奏',
      rule: '把最难的事放进一天里精力最高的 1–2 小时，别排在饭后低谷。',
      source: 'Sleep Foundation · Chronotypes',
      url: 'https://www.sleepfoundation.org/circadian-rhythm/chronotypes',
    },
    {
      id: 'plan-buffer',
      topic: '计划留白',
      rule: '一天别排满，留 10%–15% 的空白吸收意外，否则一次打断会全线崩。',
      source: '本项目排表经验',
      url: '',
    },
    {
      id: 'minimum-line',
      topic: '最低线',
      rule: '给每件必做设一个 2–5 分钟的最低版本，状态差的日子也能保住连续性。',
      source: '本项目排表经验',
      url: '',
    },
    {
      id: 'recovery-day',
      topic: '恢复日',
      rule: '连续高强度 6 天后安排一个低负荷日，恢复本身就是计划的一部分。',
      source: 'ACSM · Recovery',
      url: 'https://www.acsm.org/education-resources/trending-topics-resources',
    },
  ],
};

/** 校验外部拉来的知识包，避免坏数据覆盖离线版。 */
export function normalizePack(value: unknown): KnowledgePack | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<KnowledgePack>;
  if (typeof raw.version !== 'string' || !Array.isArray(raw.entries)) return null;
  const entries: KnowledgeEntry[] = [];
  for (const item of raw.entries) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Partial<KnowledgeEntry>;
    if (
      typeof entry.id === 'string' &&
      typeof entry.topic === 'string' &&
      typeof entry.rule === 'string' &&
      typeof entry.source === 'string'
    ) {
      entries.push({
        id: entry.id,
        topic: entry.topic,
        rule: entry.rule,
        source: entry.source,
        url: typeof entry.url === 'string' ? entry.url : '',
      });
    }
  }
  if (entries.length < 5) return null;
  return {
    version: raw.version,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
    entries,
  };
}
