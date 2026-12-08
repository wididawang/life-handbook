// 健康/减脂知识包（离线内置版）。
// 饮食建议里的每条「为什么」都从这里取，线上 /health-kb.json 有新版就换掉。
// 打开 App 会自动拉一次，拉不到就用这份。

import type { KnowledgePack } from './planKnowledge';

export const OFFLINE_HEALTH_KB: KnowledgePack = {
  version: '2026.12.07',
  updatedAt: '2026-12-07',
  entries: [
    {
      id: 'calorie-gap',
      topic: '热量缺口',
      rule: '想减脂，每天比消耗少 300–500 kcal 就够，每周掉 0.4–0.8 kg；缺口再大容易掉肌肉、也难坚持。',
      source: '中国居民膳食指南（2022）· 平衡膳食',
      url: 'http://dg.cnsoc.org/',
    },
    {
      id: 'protein-target',
      topic: '蛋白质',
      rule: '减脂期蛋白按目标体重每公斤 1.6 g 吃，能保住肌肉；60 kg 的人一天约 96 g。',
      source: 'ISSN · Protein and exercise',
      url: 'https://jissn.biomedcentral.com/articles/10.1186/s12970-017-0177-8',
    },
    {
      id: 'veg-amount',
      topic: '蔬菜量',
      rule: '一天蔬菜 300–500 g，深色蔬菜占一半；一盘炒青菜大约 200 g。',
      source: '中国居民膳食指南（2022）',
      url: 'http://dg.cnsoc.org/',
    },
    {
      id: 'carb-quality',
      topic: '主食',
      rule: '主食别断，换成一半粗粮（红薯、玉米、燕麦）更抗饿；减脂期碳水占总热量 40%–50%。',
      source: '中国居民膳食指南（2022）',
      url: 'http://dg.cnsoc.org/',
    },
    {
      id: 'strength-keep',
      topic: '力量训练',
      rule: '减脂期每周 2–3 次力量训练，哪怕每次 20 分钟，也比只做有氧更保肌肉。',
      source: 'WHO · Physical activity',
      url: 'https://www.who.int/news-room/fact-sheets/detail/physical-activity',
    },
    {
      id: 'weigh-rhythm',
      topic: '称重频率',
      rule: '每周固定 2–3 次、早起空腹称，看一周平均；一天内的波动多半是水和食物。',
      source: 'NIH · Weight control',
      url: 'https://www.nhlbi.nih.gov/health/educational/lose_wt/',
    },
    {
      id: 'dinner-time',
      topic: '晚餐时间',
      rule: '晚餐离睡觉留 3 小时，夜里胃还在加班就容易睡不实，第二天也更想吃甜的。',
      source: 'NHLBI · Sleep hygiene',
      url: 'https://www.nhlbi.nih.gov/health/sleep-deprivation/sleep-hygiene',
    },
    {
      id: 'liquid-calorie',
      topic: '喝的',
      rule: '含糖饮料和奶茶是最好减的一刀：一杯全糖奶茶约 300–500 kcal，抵得上一顿正餐。',
      source: '中国居民膳食指南（2022）',
      url: 'http://dg.cnsoc.org/',
    },
    {
      id: 'sleep-appetite',
      topic: '睡眠与食欲',
      rule: '连续几天睡不到 6 小时，饥饿素会升高，第二天更容易多吃；减脂期先把觉睡够。',
      source: 'Sleep Foundation · Sleep and appetite',
      url: 'https://www.sleepfoundation.org/physical-health/sleep-and-appetite',
    },
  ],
};
