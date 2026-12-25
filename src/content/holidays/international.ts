// 国际纪念日（公历固定日期）。这些是联合国/国际组织设立的纪念日，不是法定假日。
// 来源：联合国国际日列表 https://www.un.org/zh/observances/international-days-and-weeks
// 这里只收录公历日期固定的常见纪念日，避免农历/浮动日期带来的推算误差。
export interface InternationalDay {
  month: number;
  day: number;
  name: string;
}

export const INTERNATIONAL_DAYS: InternationalDay[] = [
  { month: 1, day: 24, name: '国际教育日' },
  { month: 2, day: 2, name: '世界湿地日' },
  { month: 3, day: 8, name: '国际妇女节' },
  { month: 3, day: 20, name: '国际幸福日' },
  { month: 3, day: 21, name: '世界森林日' },
  { month: 3, day: 22, name: '世界水日' },
  { month: 4, day: 22, name: '世界地球日' },
  { month: 4, day: 23, name: '世界读书日' },
  { month: 5, day: 1, name: '国际劳动节' },
  { month: 5, day: 31, name: '世界无烟日' },
  { month: 6, day: 5, name: '世界环境日' },
  { month: 6, day: 8, name: '世界海洋日' },
  { month: 6, day: 23, name: '国际奥林匹克日' },
  { month: 8, day: 12, name: '国际青年日' },
  { month: 9, day: 21, name: '国际和平日' },
  { month: 10, day: 10, name: '世界精神卫生日' },
  { month: 10, day: 16, name: '世界粮食日' },
  { month: 11, day: 20, name: '世界儿童日' },
  { month: 12, day: 1, name: '世界艾滋病日' },
  { month: 12, day: 5, name: '国际志愿者日' },
  { month: 12, day: 10, name: '世界人权日' },
];