// 内置模板：不要求用户先选角色，按「今天要做什么」直接挑一个开始。
// 所有模板都只填本地数据，不联网、不上传。

export interface LifeTemplate {
  id: string;
  pack: string;
  title: string;
  scene: string;
  minutes: number;
  minimum: string;
  steps: string[];
  taskTitle: string;
  tag: string;
}

export const TEMPLATE_PACKS = [
  { id: 'basic', title: '每日基本盘', who: '所有人', desc: '起床、时间表、睡前收尾。' },
  { id: 'student', title: '学生', who: '中学 / 大学', desc: '上课、作业、复习与考试周。' },
  { id: 'worker', title: '上班族', who: '朝九晚六 / 轮班', desc: '通勤、会议、下班后恢复。' },
  {
    id: 'freelance',
    title: '自由职业',
    who: '接单 / 自媒体 / 远程',
    desc: '客户、交付、报价和边界感。',
  },
  { id: 'family', title: '家庭', who: '带娃 / 照顾家人', desc: '家务、亲子、家庭采购与安排。' },
  { id: 'health', title: '身体与恢复', who: '想规律一点', desc: '睡眠、运动、饮食和精力。' },
  { id: 'mind', title: '情绪与整理', who: '容易乱想的人', desc: '把脑子里的事放下来。' },
];

export const LIFE_TEMPLATES: LifeTemplate[] = [
  {
    id: 'tpl-morning',
    pack: 'basic',
    title: '早晨 10 分钟开机',
    scene: '起床后',
    minutes: 10,
    minimum: '喝一杯水，看一眼今天三件事',
    taskTitle: '早晨开机：水 + 今天三件事',
    tag: '早晨',
    steps: [
      '喝一杯水',
      '写下今天最重要的 3 件事',
      '看一眼日历，确认有没有不能错过的安排',
      '选一件 5 分钟内能开始的小事',
    ],
  },
  {
    id: 'tpl-sleep',
    pack: 'basic',
    title: '睡前收尾',
    scene: '睡前 30 分钟',
    minutes: 15,
    minimum: '关掉屏幕，把明天第一件事写下来',
    taskTitle: '睡前收尾：写明天第一件事',
    tag: '睡前',
    steps: [
      '把明天第一件事写在纸上或收件箱',
      '手机放到伸手够不到的地方',
      '今天没做完的事，改期而不是自责',
      '做 4 轮慢呼吸',
    ],
  },
  {
    id: 'tpl-class',
    pack: 'student',
    title: '上课日时间块',
    scene: '有课的一天',
    minutes: 5,
    minimum: '只排第一节课和作业截止时间',
    taskTitle: '排今天课程与作业截止',
    tag: '学习',
    steps: [
      '把今天的课程时间段填进日历',
      '标出每个作业的截止时间',
      '留出 30 分钟课后整理笔记',
      '晚上只复习一门，不贪多',
    ],
  },
  {
    id: 'tpl-exam',
    pack: 'student',
    title: '考试周复习块',
    scene: '考前一周',
    minutes: 25,
    minimum: '做 5 道题，对答案',
    taskTitle: '复习 25 分钟：做题 + 对答案',
    tag: '复习',
    steps: [
      '先做 25 分钟题，不翻书',
      '对答案，只记错因',
      '把不会的点写成一个问题',
      '休息 5 分钟再开始下一轮',
    ],
  },
  {
    id: 'tpl-commute',
    pack: 'worker',
    title: '上班前 5 分钟',
    scene: '通勤路上',
    minutes: 5,
    minimum: '确认今天一件事和一件不想做的事',
    taskTitle: '上班前：确认今天最重要的一件事',
    tag: '工作',
    steps: [
      '确认今天最重要的一件事',
      '把必须参加的会议标出来',
      '给自己留 15 分钟缓冲',
      '想好下班后怎么收尾',
    ],
  },
  {
    id: 'tpl-meeting',
    pack: 'worker',
    title: '会议前后各 3 分钟',
    scene: '开会前 / 后',
    minutes: 6,
    minimum: '会前写目的，会后写下一步',
    taskTitle: '会议准备：写下这次要解决的问题',
    tag: '会议',
    steps: [
      '会前写：这次要解决什么',
      '会中只记决定和负责人',
      '会后写：下一步是什么',
      '没有下一步的会，标成「只同步」',
    ],
  },
  {
    id: 'tpl-freelance-day',
    pack: 'freelance',
    title: '自由职业一天',
    scene: '没有固定上下班',
    minutes: 10,
    minimum: '先做一件能交付的事',
    taskTitle: '自由职业日：先交付一件小事',
    tag: '交付',
    steps: [
      '选出今天唯一要交付的东西',
      '先做 25 分钟，不开聊天软件',
      '固定一个时间统一回消息',
      '收工前写明天第一件事',
    ],
  },
  {
    id: 'tpl-client',
    pack: 'freelance',
    title: '接新客户前的确认',
    scene: '客户咨询后',
    minutes: 10,
    minimum: '问清楚交付物和时间',
    taskTitle: '客户需求确认：交付物、时间、价格',
    tag: '客户',
    steps: [
      '对方要的最终交付物是什么',
      '什么时候要，中间有没有检查点',
      '谁负责提供素材和确认',
      '报价、修改次数、付款节点写清楚',
    ],
  },
  {
    id: 'tpl-family-morning',
    pack: 'family',
    title: '家庭早晨出门',
    scene: '有孩子 / 要一起出门',
    minutes: 10,
    minimum: '确认钥匙、手机、今天谁接',
    taskTitle: '家庭早晨：确认三件出门必需品',
    tag: '家庭',
    steps: [
      '确认今天谁送、谁接',
      '把要带的东西提前放门口',
      '给自己留 5 分钟，不催不吼',
      '晚上回来只做一件家务',
    ],
  },
  {
    id: 'tpl-family-week',
    pack: 'family',
    title: '周末家庭小会',
    scene: '周日晚上',
    minutes: 15,
    minimum: '只确认下周谁做什么',
    taskTitle: '家庭小会：确认下周安排',
    tag: '家庭',
    steps: [
      '看一遍下周共同日程',
      '把家务分成能完成的小块',
      '每个人说一件想被帮忙的事',
      '留半天完全不安排',
    ],
  },
  {
    id: 'tpl-walk',
    pack: 'health',
    title: '饭后走一走',
    scene: '午饭后 / 晚饭后',
    minutes: 15,
    minimum: '下楼走 5 分钟也算',
    taskTitle: '饭后走路 15 分钟',
    tag: '运动',
    steps: ['穿鞋出门', '走慢一点，能说话就行', '回来喝点水', '在生活状态里记一下运动分钟'],
  },
  {
    id: 'tpl-sleep-reset',
    pack: 'health',
    title: '把作息拉回来一点',
    scene: '最近睡得乱',
    minutes: 5,
    minimum: '今晚比昨天早关灯 10 分钟',
    taskTitle: '今晚提前 10 分钟关灯',
    tag: '睡眠',
    steps: [
      '设一个「准备睡觉」的提醒',
      '提前 10 分钟关大灯',
      '不要求立刻睡着',
      '明天只记实际睡了多久',
    ],
  },
  {
    id: 'tpl-brain-dump',
    pack: 'mind',
    title: '脑子太乱时倒一遍',
    scene: '焦虑 / 事情太多',
    minutes: 10,
    minimum: '写 3 行就行',
    taskTitle: '清空脑子：把担心的事写下来',
    tag: '整理',
    steps: [
      '把脑子里所有事写下来，不分类',
      '圈出今天能做的 1 件',
      '其他事放进收件箱或改期',
      '对自己说：现在只需要做这一件',
    ],
  },
  {
    id: 'tpl-weekly-review',
    pack: 'mind',
    title: '十分钟周回顾',
    scene: '周末 / 周一早上',
    minutes: 10,
    minimum: '写下一件做得不错的事',
    taskTitle: '周回顾：一件做得好 + 一件想调整',
    tag: '复盘',
    steps: [
      '这周哪件事做得不错',
      '哪件事一直在拖，原因是什么',
      '下周只保留 3 件重要事',
      '给下周留一个完全空着的晚上',
    ],
  },
];

export interface NoteTemplate {
  id: string;
  title: string;
  tag: string;
  scaffold: string;
}

export const NOTE_TEMPLATES: NoteTemplate[] = [
  {
    id: 'nt-daily',
    title: '流水',
    tag: '生活',
    scaffold: '发生了什么：\n\n我的感受：\n\n想记住的一点：',
  },
  {
    id: 'nt-idea',
    title: '灵感',
    tag: '灵感',
    scaffold: '想法：\n\n它为什么重要：\n\n下一步可以做什么：',
  },
  {
    id: 'nt-meeting',
    title: '会议',
    tag: '工作',
    scaffold: '主题：\n\n结论：\n\n下一步 / 负责人：',
  },
  {
    id: 'nt-study',
    title: '学习',
    tag: '学习',
    scaffold: '今天学到：\n\n还没弄懂：\n\n怎么用上：',
  },
  {
    id: 'nt-book',
    title: '读书',
    tag: '阅读',
    scaffold: '书名 / 章节：\n\n划线的一句：\n\n我的想法：',
  },
  {
    id: 'nt-thanks',
    title: '感谢',
    tag: '心情',
    scaffold: '今天想感谢的 3 件小事：\n1. \n2. \n3. ',
  },
  {
    id: 'nt-trip',
    title: '出门',
    tag: '生活',
    scaffold: '去了哪：\n\n吃了什么：\n\n下次还想做的事：',
  },
];

export function templatesByPack(pack: string): LifeTemplate[] {
  return pack === 'all' ? LIFE_TEMPLATES : LIFE_TEMPLATES.filter((t) => t.pack === pack);
}

export function packTitle(pack: string): string {
  return TEMPLATE_PACKS.find((p) => p.id === pack)?.title ?? pack;
}
