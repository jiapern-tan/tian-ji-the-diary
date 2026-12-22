// 把一段口述分进四格。
// 优先用 Claude：在 Claude 里打开时用 sample；其他地方如果在设置里填了自己的 API key 就直接调 Anthropic API。
// 都没有时用关键词分法（sortByKeywords），比较粗，界面会提醒检查。
import { MOODS } from './model.js';
import { askGemini } from './listen.js';

function buildPrompt(transcript, { date, now, lang }) {
  return `You turn a spoken diary entry into structured entries for a four-square journal app.
Squares: meals (breakfast, lunch, dinner, snack = snacks and drinks), timeline (what the person did, with times), notes (feelings, thoughts, venting, small observations), gratitude (things they are thankful or happy about). Also the day's weather.

Entry date: ${date}. Time now: ${now}. App language: ${lang === 'en' ? 'English' : 'Chinese'}.

About the text:
- It comes from speech recognition. Speakers are often Malaysian or Singaporean and mix Mandarin, English and Malay in one sentence.
- Recognition errors are common, especially local food and place names heard as Chinese homophones (e.g. 拿西安 / 那西拉麻 = nasi lemak, 罗帝 = roti, 美禄 = Milo, 拉沙 = laksa, 6.40 = 6:40). Fix a word only when the intended one is clear from context; otherwise keep it as heard.
- Drop filler words and false starts (啊, 啦, 哇, 那个, 就是, 然后, 嗯, lah, okay, like).

Rules:
- Each item short, in the person's own words and in the language they used for that part. Never invent anything.
- meals: food and drink only, briefly ("豆浆、两个菜包"). Use time-of-day context: food eaten in the morning is breakfast even if they never said "breakfast". Snacks, coffee, teh tarik, bubble tea between meals go in "snack".
- timeline: the main things they did, one line per activity, in time order. Merge tiny steps of one activity ("起床、刷牙洗脸"). "time" is "HH:MM" 24-hour when said or clearly implied (早上七点 = 07:00, 下午三点 = 15:00, 6.40 = 06:40), else "". Do not repeat meals here unless eating was a notable event with someone or somewhere.
- notes: feelings and thoughts, one item per separate thought.
- gratitude: what they said they are thankful for, glad about, or happy about.
- weather: one of ${MOODS.join(' / ')} only if they mentioned the weather (下雨 = 雨, 好热 = 热, 雾霾 / haze = 霾, panas = 热, hujan = 雨), else "".
- One sentence can feed two squares (e.g. "lunch with Mei at 1pm" → lunch and timeline).

Reply with only JSON of this shape:
{"weather":"","meals":{"breakfast":"","lunch":"","dinner":"","snack":""},"timeline":[{"time":"","text":""}],"notes":[""],"gratitude":[""]}

What they said:
"""
${transcript.slice(0, 8000)}
"""`;
}

export async function sortWithClaude(sample, transcript, ctx) {
  const out = await sample.json(buildPrompt(transcript, ctx), { modelTier: 'default', signal: ctx.signal, cache: false });
  return clean(out);
}

// 自己的 API key（只在不是 Claude 页面的地方用，比如 GitHub Pages）
export async function sortWithApi(key, transcript, ctx) {
  let r;
  try {
    r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', signal: ctx.signal,
      headers: {
        'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({ model: 'claude-sonnet-5-5', max_tokens: 2000, messages: [{ role: 'user', content: buildPrompt(transcript, ctx) }] }),
    });
  } catch (e) {
    if (e?.name === 'AbortError') throw { code: 'cancelled' };
    throw { code: 'upstream_error' };
  }
  if (!r.ok) throw { code: r.status === 401 || r.status === 403 ? 'bad_key' : r.status === 429 || r.status === 529 ? 'rate_limited' : 'upstream_error' };
  const j = await r.json();
  const text = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
  return clean(parseLoose(text));
}

// 自己的 Gemini key：听写和整理用同一个
export async function sortWithGemini(key, transcript, ctx) {
  return clean(parseLoose(await askGemini(key, buildPrompt(transcript, ctx), ctx.signal)));
}

function parseLoose(text) {
  try { return JSON.parse(text); } catch { /* 往下找 */ }
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(text.slice(a, b + 1)); } catch { /* 放弃 */ } }
  throw { code: 'invalid_json' };
}

function clean(o) {
  const s = v => (typeof v === 'string' ? v.trim() : '');
  const w = s(o?.weather) || s(o?.mood);
  const r = { mood: MOODS.includes(w) ? w : '', meals: {}, timeline: [], notes: [], gratitude: [] };
  for (const k of ['breakfast', 'lunch', 'dinner', 'snack']) { const v = s(o?.meals?.[k]); if (v) r.meals[k] = v; }
  for (const x of Array.isArray(o?.timeline) ? o.timeline : []) {
    const text = s(x?.text); if (!text) continue;
    const tm = s(x?.time).replace('.', ':');
    r.timeline.push({ time: /^\d{1,2}:\d{2}$/.test(tm) ? tm.padStart(5, '0') : '', text });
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
const EN_TIME = /\b(?:at\s+|pukul\s+|jam\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.|o'clock|pagi|petang|malam)\b|(?<![\d.$])(?<!rm\s?)(\d{1,2})[:.](\d{2})(?!\d)(?!\s*(块|元|ringgit|sen|%))/i;
const PERIOD = [['am', /早上|早晨|上午|早餐|morning|pagi/i], ['noon', /中午|午餐|noon|tengah ?hari/i], ['pm', /下午|afternoon|petang/i], ['night', /晚上|傍晚|夜里|晚餐|evening|tonight|night|malam/i]];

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
    else {
      h = +m[1]; min = m[2] ? +m[2] : 0;
      const ap = (m[3] || '').toLowerCase();
      const pm = ap === 'petang' || ap === 'malam' || ap === 'pm' || ap === 'p.m.';
      if (pm && h < 12) h += 12;
      if ((ap === 'am' || ap === 'a.m.' || ap === 'pagi') && h === 12) h = 0;
    }
    if (h > 23 || min > 59) return null;
    return { time: `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`, match: m[0] };
  }
  return null;
}

const MEAL_RX = [
  ['breakfast', /早餐|早饭|早点|breakfast|sarapan/i],
  ['lunch', /午餐|午饭|lunch|makan tengah ?hari/i],
  ['dinner', /晚餐|晚饭|宵夜|dinner|supper|makan malam/i],
  ['snack', /零食|下午茶|奶茶|咖啡|饮料|果汁|点心|snack|coffee|bubble tea|teh tarik|\bmilo\b|\bkopi\b/i],
];
const EAT_RX = /(?<![好难])吃(?!不)|喝|\bate\b|\bhad\b|\beat\b|makan|minum/i;
const EAT_SPLIT = /(?:吃了|吃好了|吃完了?|吃的是|(?<![好难])吃(?!不)|喝了|喝|\bi had\b|\bi ate\b|\bate\b|\bhad\b|\bmakan\b|\bminum\b)\s*(?:了|个|一个)?\s*/i;
const QTY_RX = /^(早上|中午|晚上|下午|pagi|malam)?\s*[一两几]\s*[个碗盘份杯块条]/;
const GRAT_RX = /感谢|感恩|谢谢|庆幸|幸好|好幸福|很幸福|开心的是|grateful|thankful|thanks to|so glad|lucky|terima kasih|bersyukur|syukur/i;
const FEEL_RX = /累|困|开心|高兴|难过|伤心|烦|压力|焦虑|无聊|想念|担心|生气|紧张|舒服|爽|郁闷|tired|happy|sad|stress|anxious|bored|miss|worried|angry|calm|penat|bosan|seronok|sedih/i;
const ACT_RX = /起床|起来|穿衣|换衣|出发|搭|坐|刷牙|洗脸|洗澡|冲凉|上班|下班|上课|下课|开会|会议|出门|回家|回到|去了|走路|坐车|搭车|巴士|地铁|开车|跑步|健身|运动|睡觉|睡了|写|做了|买了|看了|打了|煮|收拾|打扫|工作|学习|读|练|wake|woke|went|go to|work|meeting|gym|run|drive|bus|train|\bmrt\b|class|cook|clean|study|read|bangun|pergi|kerja|balik|mandi|tidur|masak/i;
const WEATHER = [['雷雨', /打雷|雷雨|thunder|storm|ribut/i], ['雨', /下雨|下大雨|雨很大|淋雨|rain|hujan/i], ['热', /好热|很热|热死|\bhot\b|panas/i], ['霾', /雾霾|烟霾|haze|jerebu/i], ['晴', /晴天|太阳很大|sunny|cerah/i], ['阴', /阴天|cloudy|mendung/i]];
const LEAD = /^(然后|接着|后来|之后|再来|就是|就|那个|那边|哇|啊|嗯|呃|又|还有|然後|okay|ok|so|and then|then|and|lepas tu|pastu|lepas itu)[，,\s]*/i;
const TAIL = /[，,、。.!！?？\s]*(啊|啦|咯|哦|呢|吧|lah|leh|meh)?[，,、。.!！?？\s]*$/i;
const tidy = s => { let x = s.trim(); for (let i = 0; i < 4; i++) x = x.replace(LEAD, ''); return x.replace(TAIL, '').replace(/^[，,、\s]+/, '').trim(); };
const MEAL_PREFIX = /^(我)?\s*(今天)?\s*(的)?\s*(早餐|早饭|早点|午餐|午饭|晚餐|晚饭|宵夜|早上|中午|晚上|下午|for breakfast|for lunch|for dinner|breakfast|lunch|dinner|supper|sarapan|makan tengah ?hari|makan malam)?\s*(我)?\s*(吃了|喝了|吃好了|吃完|吃的是|是|吃|喝|i had|i ate|had|ate|was|were|makan|minum)?\s*(个|了)?\s*[：:，,。\s]*/i;

export function sortByKeywords(text) {
  const r = { mood: '', meals: {}, timeline: [], notes: [], gratitude: [] };
  for (const [w, rx] of WEATHER) if (rx.test(text)) { r.mood = w; break; }
  const clauses = text
    .replace(/(然后|接着|后来|之后|and then|after that|lepas tu|pastu)/gi, '，$1')
    .split(/[。！？!?；;\n，,]+|(?<=[a-z])\.\s+/i)
    .map(tidy).filter(s => s.length > 1);
  let period = '', lastTl = null, noteBuf = [];
  const flush = () => { if (noteBuf.length) { r.notes.push(noteBuf.join('，')); noteBuf = []; } };
  const addMeal = (k, food) => { r.meals[k] = r.meals[k] ? `${r.meals[k]}、${food}` : food; };
  for (const cl of clauses) {
    for (const [p, rx] of PERIOD) if (rx.test(cl)) period = p;
    const tm = findTime(cl);
    if (tm) { const h = +tm.time.slice(0, 2); period = h < 11 ? 'am' : h < 14 ? 'noon' : h < 18 ? 'pm' : 'night'; }
    if (GRAT_RX.test(cl)) {
      flush();
      r.gratitude.push(tidy(cl.replace(/^(我)?(很|好|真)?(感谢|感恩|谢谢|庆幸)/, '').replace(/^i('m| am)?\s*(so\s*|really\s*)?(grateful|thankful)\s*(for|that)?\s*/i, '').replace(/^(terima kasih|bersyukur)\s*(kepada|sebab|kerana)?\s*/i, '')) || cl);
      continue;
    }
    const byPeriod = { am: 'breakfast', noon: 'lunch', pm: 'snack', night: 'dinner' }[period];
    let meal = MEAL_RX.find(([, rx]) => rx.test(cl))?.[0];
    if (!meal && EAT_RX.test(cl) && byPeriod) meal = byPeriod;
    if (!meal && byPeriod && QTY_RX.test(cl) && !ACT_RX.test(cl) && !FEEL_RX.test(cl)) meal = byPeriod;
    if (meal) {
      flush();
      const body = cl.replace(tm?.match || '', '');
      const em = body.match(EAT_SPLIT);
      const food = (em && tidy(body.slice(em.index + em[0].length))) || tidy(body.replace(MEAL_PREFIX, '').replace(/^(早上|中午|晚上|下午|pagi|malam)\s*/i, '')) || cl;
      addMeal(meal, food);
      const before = em ? tidy(body.slice(0, em.index)) : '';
      if (tm) { lastTl = { time: tm.time, text: tidy(body) }; r.timeline.push(lastTl); }
      else if (before && ACT_RX.test(before)) {
        if (lastTl && lastTl.text.length < 40) lastTl.text = lastTl.text ? `${lastTl.text}，${before}` : before;
        else { lastTl = { time: '', text: before }; r.timeline.push(lastTl); }
      }
      continue;
    }
    if (tm) {
      flush();
      lastTl = { time: tm.time, text: tidy(cl.replace(tm.match, '').replace(/^的/, '')) || cl };
      r.timeline.push(lastTl);
      continue;
    }
    if (ACT_RX.test(cl) && !FEEL_RX.test(cl)) {
      flush();
      // 跟在上一条时间轴后面的小动作，并进那一条，不要切得太碎
      if (lastTl && lastTl.text.length < 40) lastTl.text = lastTl.text ? `${lastTl.text}，${cl}` : cl;
      else { lastTl = { time: '', text: cl }; r.timeline.push(lastTl); }
      continue;
    }
    lastTl = null;
    noteBuf.push(cl);
  }
  flush();
  r.timeline = r.timeline.filter(x => x.text);
  r.timeline.sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  return r;
}

export const countItems = r => (r.mood ? 1 : 0) + Object.keys(r.meals).length + r.timeline.length + r.notes.length + r.gratitude.length;
