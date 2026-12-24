// 食物营养表 + 份量解析。
//
// 只做「常见中式吃法」的粗算：认出「6 个鸡蛋白」「两个酱鸭腿」「半碗米饭」
// 这类写法，按克数折算蛋白、碳水、蔬菜和热量。不是营养数据库，
// 目的是把「有没有吃」变成「吃了多少、还差多少」，断网也能算。

export type Unit =
  | '个'
  | '杯'
  | '碗'
  | '块'
  | '片'
  | '盘'
  | '把'
  | '小把'
  | '根'
  | '张'
  | '盒'
  | '勺'
  | '克'
  | '毫升';

export interface Food {
  name: string;
  /** 正则片段，长的排前面，避免「鸡蛋」把「鸡蛋白」吃掉。 */
  aliases: string[];
  /** 常用单位的克数；缺省用 `def`。 */
  weights: Partial<Record<Unit, number>>;
  def: number;
  /** 每 100 g。 */
  kcal: number;
  p: number;
  carb?: number;
  veg?: number;
  tag?: 'da' | 'so' | 'f' | 'nu';
}

/** 每 100 g：热量、蛋白、碳水（蔬菜另计克数）。 */
export const FOODS: Food[] = [
  {
    name: '鸡蛋白',
    aliases: ['鸡蛋白', '蛋白'],
    weights: { 个: 33, 克: 1 },
    def: 33,
    kcal: 52,
    p: 11,
  },
  {
    name: '鸡蛋',
    aliases: ['鸡蛋', '水煮蛋', '煎蛋', '荷包蛋'],
    weights: { 个: 50, 克: 1 },
    def: 50,
    kcal: 143,
    p: 12.6,
    carb: 0.7,
  },
  {
    name: '鸭腿',
    aliases: ['酱鸭腿', '鸭腿'],
    weights: { 个: 120, 块: 120, 克: 1 },
    def: 120,
    kcal: 240,
    p: 18,
  },
  {
    name: '鸡腿',
    aliases: ['鸡腿', '鸡腿肉'],
    weights: { 个: 100, 块: 150, 克: 1 },
    def: 100,
    kcal: 181,
    p: 16,
  },
  {
    name: '鸡胸',
    aliases: ['鸡胸肉', '鸡胸', '鸡脯'],
    weights: { 块: 150, 片: 40, 克: 1 },
    def: 150,
    kcal: 133,
    p: 31,
  },
  {
    name: '牛肉',
    aliases: ['牛肉', '牛腱', '瘦牛肉'],
    weights: { 块: 120, 片: 40, 克: 1 },
    def: 120,
    kcal: 125,
    p: 20,
  },
  {
    name: '猪肉',
    aliases: ['瘦肉', '肉片', '猪里脊', '里脊'],
    weights: { 块: 100, 片: 40, 克: 1 },
    def: 80,
    kcal: 143,
    p: 20,
  },
  {
    name: '鱼',
    aliases: ['鱼肉', '鱼', '鲈鱼', '带鱼'],
    weights: { 块: 120, 片: 50, 克: 1 },
    def: 120,
    kcal: 104,
    p: 18,
  },
  {
    name: '虾',
    aliases: ['虾仁', '虾'],
    weights: { 个: 12, 块: 60, 克: 1 },
    def: 60,
    kcal: 93,
    p: 18,
  },
  {
    name: '豆腐',
    aliases: ['北豆腐', '嫩豆腐', '老豆腐', '豆腐'],
    weights: { 块: 100, 克: 1 },
    def: 100,
    kcal: 82,
    p: 8,
    tag: 'so',
  },
  {
    name: '牛奶',
    aliases: ['牛奶', '纯牛奶'],
    weights: { 杯: 240, 毫升: 1, 盒: 250, 克: 1 },
    def: 240,
    kcal: 54,
    p: 3.2,
    carb: 3.4,
    tag: 'da',
  },
  {
    name: '酸奶',
    aliases: ['酸奶'],
    weights: { 杯: 150, 盒: 150, 克: 1 },
    def: 150,
    kcal: 72,
    p: 3.3,
    carb: 9,
    tag: 'da',
  },
  {
    name: '豆浆',
    aliases: ['豆浆'],
    weights: { 杯: 250, 毫升: 1, 克: 1 },
    def: 250,
    kcal: 31,
    p: 3,
    carb: 1.2,
    tag: 'so',
  },
  {
    name: '米饭',
    aliases: ['米饭', '白饭'],
    weights: { 碗: 150, 克: 1 },
    def: 150,
    kcal: 116,
    p: 2.6,
    carb: 25.9,
  },
  {
    name: '馒头',
    aliases: ['馒头', '包子'],
    weights: { 个: 100, 克: 1 },
    def: 100,
    kcal: 223,
    p: 7,
    carb: 47,
  },
  {
    name: '红薯',
    aliases: ['红薯', '地瓜'],
    weights: { 个: 200, 块: 100, 克: 1 },
    def: 100,
    kcal: 86,
    p: 1.6,
    carb: 20,
  },
  {
    name: '玉米',
    aliases: ['玉米', '苞米'],
    weights: { 个: 200, 根: 200, 克: 1 },
    def: 100,
    kcal: 96,
    p: 3.5,
    carb: 21,
  },
  {
    name: '燕麦',
    aliases: ['燕麦', '麦片'],
    weights: { 碗: 50, 克: 1 },
    def: 50,
    kcal: 367,
    p: 13,
    carb: 60,
  },
  {
    name: '全麦面包',
    aliases: ['全麦面包', '全麦', '面包'],
    weights: { 片: 35, 个: 100, 克: 1 },
    def: 35,
    kcal: 250,
    p: 10,
    carb: 45,
  },
  {
    name: '面条',
    aliases: ['面条', '挂面'],
    weights: { 碗: 200, 克: 1 },
    def: 200,
    kcal: 137,
    p: 4.5,
    carb: 28,
  },
  {
    name: '青菜',
    aliases: ['油麦菜', '青菜', '菠菜', '生菜', '小白菜', '白菜'],
    weights: { 盘: 200, 克: 1 },
    def: 150,
    kcal: 20,
    p: 1.5,
    carb: 2.5,
    veg: 1,
  },
  {
    name: '西兰花',
    aliases: ['西兰花', '西蓝花'],
    weights: { 盘: 200, 克: 1 },
    def: 150,
    kcal: 36,
    p: 4.1,
    carb: 4.3,
    veg: 1,
  },
  {
    name: '番茄',
    aliases: ['番茄', '西红柿'],
    weights: { 个: 150, 盘: 200, 克: 1 },
    def: 150,
    kcal: 20,
    p: 0.9,
    carb: 3.5,
    veg: 1,
  },
  {
    name: '黄瓜',
    aliases: ['黄瓜'],
    weights: { 根: 150, 盘: 200, 克: 1 },
    def: 150,
    kcal: 16,
    p: 0.8,
    carb: 2.9,
    veg: 1,
  },
  {
    name: '彩椒',
    aliases: ['彩椒', '青椒'],
    weights: { 个: 100, 盘: 200, 克: 1 },
    def: 100,
    kcal: 26,
    p: 1,
    carb: 5,
    veg: 1,
  },
  {
    name: '芹菜',
    aliases: ['芹菜'],
    weights: { 盘: 200, 克: 1 },
    def: 150,
    kcal: 16,
    p: 0.8,
    carb: 3,
    veg: 1,
  },
  {
    name: '西葫芦',
    aliases: ['西葫芦'],
    weights: { 盘: 200, 克: 1 },
    def: 150,
    kcal: 19,
    p: 0.8,
    carb: 3.8,
    veg: 1,
  },
  {
    name: '胡萝卜',
    aliases: ['胡萝卜'],
    weights: { 根: 120, 克: 1 },
    def: 100,
    kcal: 39,
    p: 1,
    carb: 8.8,
    veg: 1,
  },
  {
    name: '蘑菇',
    aliases: ['蘑菇', '香菇', '菌菇'],
    weights: { 盘: 200, 克: 1 },
    def: 100,
    kcal: 26,
    p: 2.7,
    carb: 5,
    veg: 1,
  },
  {
    name: '苹果',
    aliases: ['苹果'],
    weights: { 个: 180, 克: 1 },
    def: 180,
    kcal: 53,
    p: 0.4,
    carb: 13.7,
    tag: 'f',
  },
  {
    name: '香蕉',
    aliases: ['香蕉'],
    weights: { 根: 120, 个: 120, 克: 1 },
    def: 120,
    kcal: 93,
    p: 1.4,
    carb: 22,
    tag: 'f',
  },
  {
    name: '橙子',
    aliases: ['橙子', '橘子'],
    weights: { 个: 150, 克: 1 },
    def: 150,
    kcal: 48,
    p: 0.8,
    carb: 11,
    tag: 'f',
  },
  {
    name: '猕猴桃',
    aliases: ['猕猴桃', '奇异果'],
    weights: { 个: 80, 克: 1 },
    def: 80,
    kcal: 61,
    p: 0.8,
    carb: 14,
    tag: 'f',
  },
  {
    name: '坚果',
    aliases: ['坚果', '核桃', '杏仁', '腰果'],
    weights: { 把: 10, 小把: 10, 克: 1 },
    def: 10,
    kcal: 600,
    p: 20,
    carb: 20,
    tag: 'nu',
  },
  {
    name: '咖啡',
    aliases: ['咖啡', '美式', '拿铁'],
    weights: { 杯: 250, 毫升: 1, 克: 1 },
    def: 250,
    kcal: 2,
    p: 0.1,
  },
  {
    name: '油',
    aliases: ['食用油', '花生油', '橄榄油', '油'],
    weights: { 勺: 10, 克: 1 },
    def: 10,
    kcal: 900,
    p: 0,
  },
];

const UNITS: Unit[] = [
  '个',
  '杯',
  '碗',
  '块',
  '片',
  '盘',
  '把',
  '小把',
  '根',
  '张',
  '盒',
  '勺',
  '克',
  '毫升',
];

const CN_NUM: Record<string, number> = {
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
  十: 10,
};

function qtyOf(token: string): number {
  if (token === '半') return 0.5;
  if (token.includes('/')) {
    const [a, b] = token.split('/').map(Number);
    return b > 0 ? a / b : 0;
  }
  if (CN_NUM[token] !== undefined) return CN_NUM[token];
  const n = parseFloat(token);
  return Number.isFinite(n) ? n : 0;
}

export interface ParseResult {
  p: number;
  carb: number;
  veg: number;
  kcal: number;
  da: number;
  so: number;
  f: number;
  nu: number;
  /** 认出来的食物（给「已识别」提示用）。 */
  hits: { name: string; grams: number }[];
}

/** 每个食物一条正则，长的别名优先；同一段文字不重复计数。 */
const MATCHERS = FOODS.map((food) => ({
  food,
  re: new RegExp([...food.aliases].sort((a, b) => b.length - a.length).join('|'), 'g'),
})).sort((a, b) => {
  const longA = Math.max(...a.food.aliases.map((x) => x.length));
  const longB = Math.max(...b.food.aliases.map((x) => x.length));
  return longB - longA;
});

const AMOUNT =
  /(\d{1,3}(?:\.\d+)?|\d+\/\d+|半|[一二两三四五六七八九十])\s*(个|杯|碗|块|片|盘|小把|把|根|张|盒|勺|克|毫升|g|ml)?$/;

/** 把一段吃法文字解析成营养估算。 */
export function parseText(input: string): ParseResult {
  const text = ` ${String(input || '')
    .replace(/（/g, '(')
    .replace(/）/g, ')')} `;
  const used = new Uint8Array(text.length);
  const result: ParseResult = {
    p: 0,
    carb: 0,
    veg: 0,
    kcal: 0,
    da: 0,
    so: 0,
    f: 0,
    nu: 0,
    hits: [],
  };

  for (const { food, re } of MATCHERS) {
    re.lastIndex = 0;
    let match: RegExpExecArray | null = re.exec(text);
    while (match) {
      const start = match.index;
      const end = start + match[0].length;
      if (used.slice(start, end).some((v) => v === 1)) {
        match = re.exec(text);
        continue;
      }
      const prefix = text.slice(Math.max(0, start - 10), start);
      // 「2 鸡蛋」「250ml 牛奶」这种带空格的写法，去掉尾巴上的空格再认份量。
      const amount = AMOUNT.exec(prefix.trimEnd());
      let grams = food.def;
      if (amount) {
        const unitRaw = (amount[2] ?? '') as Unit | 'g' | 'ml' | '';
        const unit: Unit | null =
          unitRaw === 'g'
            ? '克'
            : unitRaw === 'ml'
              ? '毫升'
              : UNITS.includes(unitRaw as Unit)
                ? (unitRaw as Unit)
                : null;
        const qty = qtyOf(amount[1]);
        const unitWeight = unit ? food.weights[unit] : undefined;
        grams = qty * (unitWeight ?? food.weights.个 ?? food.def);
      }
      for (let i = start; i < end; i++) used[i] = 1;

      const k = grams / 100;
      result.p += food.p * k;
      result.carb += (food.carb ?? 0) * k;
      result.kcal += food.kcal * k;
      if (food.veg) result.veg += grams;
      if (food.tag) result[food.tag] += 1;
      result.hits.push({ name: food.name, grams: Math.round(grams) });
      match = re.exec(text);
    }
  }

  result.p = Math.round(result.p * 10) / 10;
  result.carb = Math.round(result.carb * 10) / 10;
  result.veg = Math.round(result.veg);
  result.kcal = Math.round(result.kcal);
  return result;
}
