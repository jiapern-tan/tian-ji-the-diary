// 连续打卡：盖章的日子连起来算一串。每连续 7 日得一张"留白卡"（最多 2 张），
// 漏写一天会自动用掉一张，连续不断。全部从日记本身算出来，不另外存状态。
import { addDays } from './util.js';
import { isSealed, hasAny } from './model.js';

export const DAILY_SEAL = { text: '今日已记', style: 'baiwen' };

export const MILESTONES = [
  { n: 3, text: '始于足下', style: 'zhuwen' },
  { n: 7, text: '七日之恒', style: 'baiwen' },
  { n: 14, text: '半月有成', style: 'round' },
  { n: 21, text: '习以为常', style: 'zhuwen' },
  { n: 30, text: '一月如约', style: 'baiwen' },
  { n: 60, text: '两月不辍', style: 'round' },
  { n: 100, text: '百日之功', style: 'baiwen' },
  { n: 200, text: '二百日记', style: 'zhuwen' },
  { n: 365, text: '岁岁年年', style: 'round' },
];
export const MAX_CARDS = 2;

export function computeStreak(days, today) {
  const dates = Object.keys(days).filter(k => k <= today).sort();
  const sealed = new Set(dates.filter(k => isSealed(days[k])));
  const total = sealed.size;
  const written = dates.filter(k => hasAny(days[k])).length;
  let streak = 0, best = 0, cards = 0;
  const covered = new Set();
  const hit = () => {
    streak++;
    if (streak > best) best = streak;
    if (streak % 7 === 0 && cards < MAX_CARDS) cards++;
  };
  if (total) {
    const first = [...sealed][0];
    for (let cur = first; cur < today; cur = addDays(cur, 1)) {
      if (sealed.has(cur)) hit();
      else if (streak > 0 && cards > 0) { cards--; covered.add(cur); }
      else streak = 0;
    }
    if (sealed.has(today)) hit();
  }
  return { streak, best, cards, covered, total, written, todayDone: sealed.has(today) };
}

export const earnedMilestones = best => MILESTONES.filter(m => best >= m.n);
export const nextMilestone = best => MILESTONES.find(m => m.n > best) || null;
