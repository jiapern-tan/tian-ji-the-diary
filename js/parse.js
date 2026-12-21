// 把一段口述分进四格。
// 有 Claude 时用 Claude（sortWithClaude）；没有时用关键词（sortByKeywords），结果可能不准，界面会提醒检查。
import { MOODS } from './model.js';

// ———— Claude 整理 ————
export async function sortWithClaude(sample, transcript, { date, now, lang, signal }) {
  const prompt = `You turn a spoken diary entry into structured entries for a four-square journal app.
The four squares are: meals (breakfast, lunch, dinner, snack = snacks and drinks), timeline (what the person did, with times), notes (feelings, thoughts, venting, anything else), gratitude (things they are thankful or happy about).

Date of the entry: ${date}. Time now: ${now}. Interface language: ${lang === 'en' ? 'English' : 'Chinese'}.

Rules:
- Write every item in the same language the person spoke (Chinese stays Chinese, English stays English, keep mixed words as said). Short and in their own words; never invent anything they did not say.
- meals: only meals they mentioned; list the food and drink briefly (e.g. "豆浆、两个菜包"). Snacks, coffee, bubble tea, drinks between meals go in "snack".
- timeline: the key things they did, in order, one short line each. "time" is "HH:MM" (24-hour) when they said or clearly implied a time (下午三点 = 15:00, 8 点半 = 08:30, after lunch ≈ 13:00 only if obvious), otherwise "".
- notes: feelings, worries, thoughts, small observations. One item per separate thought.
- gratitude: things they said they are thankful for, glad about, or that made them happy.
- mood: one of ${MOODS.join(' / ')} if their overall mood is clear (晴 = happy/bright, 多云 = mixed, 阴 = low, 雨 = sad, 雷雨 = angry/stressed, 雪 = calm/cold, 雾 = confused/tired, 彩虹 = wonderful after a hard time), otherwise "".
- A sentence can feed more than one square (e.g. "lunch with Mei at 1pm" → lunch and timeline).

Reply with only JSON of this shape:
{"mood":"","meals":{"breakfast":"","lunch":"","dinner":"","snack":""},"timeline":[{"time":"","text":""}],"notes":[""],"gratitude":[""]}

What they said:
"""
${transcript.slice(0, 8000)}
"""`;
  const out = await sample.json(prompt, { modelTier: 'default', signal, cache: false });
  return clean(out);
}

function clean(o) {
  const s = v => (typeof v === 'string' ? v.trim() : '');
  const r = { mood: MOODS.includes(o?.mood) ? o.mood : '', meals: {}, timeline: [], notes: [], gratitude: [] };
  for (const k of ['breakfast', 'lunch', 'dinner', 'snack']) { const v = s(o?.meals?.[k]); if (v) r.meals[k] = v; }
  for (const t of Array.isArray(o?.timeline) ? o.timeline : []) {
    const text = s(t?.text); if (!text) continue;
    const time = /^\d{1,2}:\d{2}$/.test(s(t?.time)) ? s(t.time).padStart(5, '0') : '';
    r.timeline.push({ time, text });
  }
  for (const n of Array.isArray(o?.notes) ? o.notes : []) { const v = s(n); if (v) r.notes.push(v); }
  for (const g of Array.isArray(o?.gratitude) ? o.gratitude : []) { const v = s(g); if (v) r.gratitude.push(v); }
  return r;
}

// ———— 关键词分法（没有 Claude 时） ————
const CN = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
function cnToInt(s) {
  if (/^\d+$/.test(s)) return +s;
  if (s === '十') return 10;
  if (s.startsWith('十')) return 10 + (CN[s[1]] ?? 0);
  if (s.includes('十')) { const [a, b] = s.split('十'); return (CN[a] ?? 1) * 10 + (b ? CN[b] ?? 0 : 0); }
  return CN[s] ?? NaN;
}
const NUM = '[0-9]{1,2}|[零〇一二两三四五六七八九十]{1,3}';
const ZH_TIME = new RegExp(`(凌晨|早上|早晨|上午|中午|下午|傍晚|晚上|夜里|半夜)?\\s*(${NUM})\\s*[点點时](?:\\s*(半|一刻|三刻|(?:${NUM})\\s*分?))?`);
const EN_TIME = /\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.|o'clock)\b|\b(\d{1,2}):(\d{2})\b/i;

function findTime(seg) {
  let m = seg.match(ZH_TIME);
  if (m) {
    let h = cnToInt(m[2]); let min = 0;
    if (m[3] === '半') min = 30; else if (m[3] === '一刻') min = 15; else if (m[3] === '三刻') min = 45;
    else if (m[3]) min = cnToInt(m[3].replace(/\s*分$/, ''));
    if (isNaN(h) || h > 24 || isNaN(min) || min > 59) return null;
    const p = m[1] || '';
    if (/下午|傍晚|晚上|夜里/.test(p) && h < 12) h += 12;
    if (p === '中午' && h < 5) h += 12;
    if (p === '半夜' && h === 12) h = 0;
    return { time: `${String(h % 24).padStart(2, '0')}:${String(min).padStart(2, '0')}`, match: m[0] };
  }
  m = seg.match(EN_TIME);
  if (m) {
    let h, min;
    if (m[4]) { h = +m[4]; min = +m[5]; }
    else { h = +m[1]; min = m[2] ? +m[2] : 0; const ap = (m[3] || '').toLowerCase(); if (ap.startsWith('p') && h < 12) h += 12; if (ap.startsWith('a') && h === 12) h = 0; }
    if (h > 23 || min > 59) return null;
    return { time: `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`, match: m[0] };
  }
  return null;
}

const MEAL_RX = [
  ['breakfast', /早餐|早饭|早点|早上吃|早上喝|breakfast/i],
  ['lunch', /午餐|午饭|中午吃|中午喝|lunch/i],
  ['dinner', /晚餐|晚饭|晚上吃|宵夜|dinner|supper/i],
  ['snack', /零食|下午茶|奶茶|咖啡|饮料|果汁|点心|喝了|snack|coffee|bubble tea|\bdrank\b|\bdrink\b/i],
];
const GRAT_RX = /感谢|感恩|谢谢|庆幸|幸好|好幸福|很幸福|开心的是|grateful|thankful|thanks to|so glad|lucky/i;
const EAT_RX = /吃了|吃的|喝了|\bate\b|\bhad\b/i;
const MEAL_PREFIX = /^(我|今天|今天的|然后|还有|and|then|i|for)?\s*(今天)?\s*(的)?\s*(早餐|早饭|早点|午餐|午饭|晚餐|晚饭|宵夜|早上|中午|晚上|下午|breakfast|lunch|dinner|supper|for breakfast|for lunch|for dinner)?\s*(我)?\s*(吃了|喝了|吃的是|是|吃|喝|had|ate|i had|i ate|was|were)?\s*[：:，,。\s]*/i;

const FEEL_RX = /累|困|开心|高兴|难过|伤心|烦|压力|焦虑|无聊|想念|担心|生气|紧张|舒服|tired|happy|sad|stress|anxious|bored|miss|worried|angry|calm/i;
const tidy = s => s.replace(/^[，,、\s]+|[，,、。.\s]+$/g, '');

function classify(cl) {
  if (GRAT_RX.test(cl)) return { k: 'g' };
  const tm = findTime(cl);
  let meal = MEAL_RX.find(([, rx]) => rx.test(cl))?.[0];
  if (!meal && EAT_RX.test(cl)) {
    if (/早上|早晨|morning/i.test(cl)) meal = 'breakfast';
    else if (/中午|noon/i.test(cl)) meal = 'lunch';
    else if (/晚上|evening|night/i.test(cl)) meal = 'dinner';
    else if (/下午|afternoon/i.test(cl)) meal = 'snack';
    else if (tm) { const h = +tm.time.slice(0, 2); meal = h < 11 ? 'breakfast' : h < 15 ? 'lunch' : h < 17 ? 'snack' : 'dinner'; }
  }
  if (meal) return { k: 'm', meal, tm };
  if (tm) return { k: 't', tm };
  return { k: 'n' };
}

export function sortByKeywords(text) {
  const r = { mood: '', meals: {}, timeline: [], notes: [], gratitude: [] };
  const sents = text
    .replace(/(然后|接着|后来|之后|再来|and then|after that|later)/gi, '。$1')
    .split(/[。！？!?；;\n]+|(?<=[a-z])\.\s+/i)
    .map(s => s.replace(/^(然后|接着|后来|之后|再来|and then|after that|later)[，,\s]*/i, '').trim())
    .filter(s => s.length > 1);
  for (const sent of sents) {
    let prev = null, noteBuf = [];
    const flushNotes = () => { if (noteBuf.length) { r.notes.push(noteBuf.join('，')); noteBuf = []; } };
    for (const raw of sent.split(/[，,]/)) {
      const cl = tidy(raw);
      if (!cl) continue;
      const c = classify(cl);
      if (c.k === 'n' && prev?.k === 'm' && cl.length <= 10 && !FEEL_RX.test(cl)) {
        r.meals[prev.meal] += '，' + cl; continue;
      }
      if (c.k === 'n') { noteBuf.push(cl); prev = c; continue; }
      flushNotes();
      if (c.k === 'g') r.gratitude.push(tidy(cl.replace(/^(我)?(很|好|真)?(感谢|感恩|谢谢|庆幸)/, '').replace(/^i('m| am)?\s*(so\s*|really\s*)?(grateful|thankful)\s*(for|that)?\s*/i, '')) || cl);
      else if (c.k === 'm') {
        const food = tidy(cl.replace(c.tm?.match || '', '').replace(MEAL_PREFIX, '')) || cl;
        r.meals[c.meal] = r.meals[c.meal] ? `${r.meals[c.meal]}、${food}` : food;
        if (c.tm) r.timeline.push({ time: c.tm.time, text: tidy(cl.replace(c.tm.match, '')) });
      } else if (c.k === 't') r.timeline.push({ time: c.tm.time, text: tidy(cl.replace(c.tm.match, '').replace(/^的/, '')) || cl });
      prev = c;
    }
    flushNotes();
  }
  r.timeline.sort((a, b) => a.time.localeCompare(b.time));
  return r;
}

export const countItems = r => (r.mood ? 1 : 0) + Object.keys(r.meals).length + r.timeline.length + r.notes.length + r.gratitude.length;
