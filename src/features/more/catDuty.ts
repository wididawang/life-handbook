// 猫咪今天的「当班小事」：拿今天真实的数据，说一句它替你做的事，而不是一句空话。
import type { LifeOs } from '../../core/lifeos';
import type { LifeState } from '../../core/types';

export type CatDutyTone = 'orange' | 'ink' | 'cream' | 'calico' | 'gray';
export type CatDuties = Record<CatDutyTone, string>;

export function catDuties({
  state,
  os,
  today,
  hour,
  lowPower,
}: {
  state: LifeState;
  os: LifeOs;
  today: string;
  hour: number;
  lowPower: boolean;
}): CatDuties {
  const st = state.days?.[today]?.st ?? {};
  const done = Object.values(st).filter((v) => v === 'done').length;
  const inbox = os.tasks.filter((t) => t.status === 'inbox').length;
  const eventToday = os.events.find((e) => e.date === today);
  const habitsToday = os.habits.filter((h) => h.log?.[today]).length;
  const night = hour >= 22 || hour < 5;

  return {
    orange: done > 0 ? `今天已经替你记下 ${done} 个勾。` : '今天的勾还没开始打，本子给你摊好了。',
    ink: night ? '夜深了，灯我守着，剩下的事明天再说。' : '今晚我值班，到点了就收工。',
    cream:
      inbox > 0
        ? `收件箱里还有 ${inbox} 件事，我替你看着。`
        : habitsToday > 0
          ? `习惯今天记了 ${habitsToday} 条，都存好了。`
          : '家里都收拾妥了，你专心忙。',
    calico: eventToday ? `今天有件要紧事：${eventToday.title}，别忘了。` : '今天没什么特别的日子，平常也挺好。',
    gray: lowPower ? '今天只留必做，我陪你坐一会儿。' : '我在旁边坐着，你忙你的。',
  };
}

/** 这个点谁在值班：低电量日灰灰陪坐，夜里墨墨守夜，活干完了小花报喜，早上橘子打卡，白天年糕看家。 */
export function onDutyTone({
  hour,
  lowPower,
  allDone = false,
}: {
  hour: number;
  lowPower: boolean;
  allDone?: boolean;
}): CatDutyTone {
  if (lowPower) return 'gray';
  if (hour >= 22 || hour < 5) return 'ink';
  if (allDone) return 'calico';
  if (hour < 10) return 'orange';
  return 'cream';
}