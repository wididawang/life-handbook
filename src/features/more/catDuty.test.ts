import { describe, expect, it } from 'vitest';
import type { LifeOs } from '../../core/lifeos';
import type { LifeState } from '../../core/types';
import { catDuties, onDutyTone } from './catDuty';

const DAY = '2026-12-19';

function os(patch: Partial<LifeOs> = {}): LifeOs {
  return { tasks: [], events: [], habits: [], ...patch } as unknown as LifeOs;
}

function state(st: Record<string, string> = {}): LifeState {
  return { days: { [DAY]: { st } } } as unknown as LifeState;
}

describe('onDutyTone', () => {
  it('低电量日灰灰陪坐', () => {
    expect(onDutyTone({ hour: 23, lowPower: true })).toBe('gray');
  });

  it('夜里墨墨守夜', () => {
    expect(onDutyTone({ hour: 23, lowPower: false })).toBe('ink');
    expect(onDutyTone({ hour: 3, lowPower: false })).toBe('ink');
  });

  it('活干完了小花报喜', () => {
    expect(onDutyTone({ hour: 14, lowPower: false, allDone: true })).toBe('calico');
  });

  it('早上橘子打卡，白天年糕看家', () => {
    expect(onDutyTone({ hour: 8, lowPower: false })).toBe('orange');
    expect(onDutyTone({ hour: 15, lowPower: false })).toBe('cream');
  });
});

describe('catDuties', () => {
  it('橘子报今天打勾的个数', () => {
    const d = catDuties({ state: state({ a: 'done', b: 'done' }), os: os(), today: DAY, hour: 10, lowPower: false });
    expect(d.orange).toContain('2 个勾');
  });

  it('年糕看收件箱', () => {
    const tasks = [{ status: 'inbox', title: '一' }, { status: 'inbox', title: '二' }, { status: 'done', title: '三' }] as unknown as LifeOs['tasks'];
    const d = catDuties({ state: state(), os: os({ tasks }), today: DAY, hour: 10, lowPower: false });
    expect(d.cream).toContain('2 件');
  });

  it('小花报今天的要紧事', () => {
    const events = [{ date: DAY, title: '体检' }, { date: '2026-12-20', title: '别的' }] as unknown as LifeOs['events'];
    const d = catDuties({ state: state(), os: os({ events }), today: DAY, hour: 10, lowPower: false });
    expect(d.calico).toContain('体检');
  });

  it('灰灰在低电量日陪坐', () => {
    const d = catDuties({ state: state(), os: os(), today: DAY, hour: 10, lowPower: true });
    expect(d.gray).toContain('陪你');
  });
});