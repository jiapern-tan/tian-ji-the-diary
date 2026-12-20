// 一天的数据长什么样，以及"四格都写了吗"

export const QUADS = ['meals', 'timeline', 'notes', 'gratitude'];
export const QINFO = {
  meals: { name: '三餐', en: 'Meals' },
  timeline: { name: '时间轴', en: 'Timeline' },
  notes: { name: '碎碎念', en: 'Murmurs' },
  gratitude: { name: '感恩', en: 'Gratitude' },
};
// [键, 中文, 提示]
export const MEALS = [
  ['breakfast', '早餐', '豆浆、包子，还是又没吃？'],
  ['lunch', '午餐', '中午吃了什么？'],
  ['dinner', '晚餐', '晚上呢？'],
  ['snack', '零食饮料', '奶茶、咖啡、水果都算'],
];
export const MOODS = ['晴', '多云', '阴', '雨', '雷雨', '雪', '雾', '彩虹'];

export function emptyDay(date) {
  return {
    v: 1, date, mood: '',
    meals: Object.fromEntries(MEALS.map(([k]) => [k, { text: '', photo: null }])),
    timeline: [], notes: [], gratitude: ['', '', ''],
    updatedAt: 0,
  };
}

// 旧数据或外部导入的数据，补齐缺的字段
export function normalize(d) {
  const e = emptyDay(d.date);
  const out = { ...e, ...d };
  out.meals = { ...e.meals };
  for (const [k] of MEALS) {
    const m = d.meals?.[k] || {};
    out.meals[k] = { text: String(m.text || ''), photo: m.photo && m.photo.id ? { id: String(m.photo.id) } : null };
  }
  out.timeline = Array.isArray(d.timeline) ? d.timeline.filter(Boolean).map(t => ({ id: String(t.id), time: String(t.time || ''), text: String(t.text || '') })) : [];
  out.notes = Array.isArray(d.notes) ? d.notes.filter(Boolean).map(n => ({ id: String(n.id), time: String(n.time || ''), text: String(n.text || '') })) : [];
  out.gratitude = Array.isArray(d.gratitude) && d.gratitude.length ? d.gratitude.slice(0, 5).map(g => String(g || '')) : ['', '', ''];
  out.mood = MOODS.includes(d.mood) ? d.mood : '';
  out.updatedAt = Number(d.updatedAt) || 0;
  return out;
}

export const filled = {
  meals: d => Object.values(d.meals || {}).some(m => m && (m.text?.trim() || m.photo)),
  timeline: d => (d.timeline || []).some(t => t.text?.trim()),
  notes: d => (d.notes || []).some(n => n.text?.trim()),
  gratitude: d => (d.gratitude || []).some(g => g?.trim()),
};
export const isSealed = d => !!d && QUADS.every(q => filled[q](d));
export const filledCount = d => d ? QUADS.filter(q => filled[q](d)).length : 0;
export const hasAny = d => !!d && (filledCount(d) > 0 || !!d.mood);
export const byTime = (a, b) => (a.time || '99:99').localeCompare(b.time || '99:99');
