// 全局状态、保存队列、提示条、弹窗、备份
import { todayStr, clone, lsGet, blobToDataURL, dataURLToBlob, isDate } from './util.js';
import { emptyDay, normalize } from './model.js';
import { computeStreak } from './streak.js';

export const S = {
  store: null, days: {}, loaded: false, offlineNote: false,
  view: 'today', date: todayStr(), quad: 0,
  streak: computeStreak({}, todayStr()),
  timers: new Map(), inflight: new Set(), dirty: new Set(), uploading: new Set(),
  touched: new Map(), ver: new Map(),
  calMonth: todayStr().slice(0, 7), rtab: 'meals', rrange: '7', jarLast: null,
  remind: lsGet('tianji.remind', 21),
  justSealed: null,
};

const listeners = new Set();
export const onMutate = f => listeners.add(f);

export const getDay = date => S.days[date] || emptyDay(date);
export const isBusy = date => S.timers.has(date) || S.inflight.has(date) || S.dirty.has(date);
export function recompute() { S.streak = computeStreak(S.days, todayStr()); }

// 这一天哪些格子在本机改过（还没存好）——别的设备同时改同一天时按格合并
export const FIELDS = ['mood', 'timeline', 'notes', 'gratitude', 'meals.breakfast', 'meals.lunch', 'meals.dinner', 'meals.snack'];
export const pick = (d, f) => f.startsWith('meals.') ? d.meals?.[f.slice(6)] : d[f];
function put(d, f, v) { if (f.startsWith('meals.')) d.meals[f.slice(6)] = clone(v); else d[f] = clone(v); }

export function mergeRemote(date, remote) {
  const local = S.days[date];
  const touched = S.touched.get(date);
  if (!local || !touched?.size) return remote;
  const out = clone(remote);
  for (const f of touched) put(out, f, pick(local, f));
  out.updatedAt = Math.max(local.updatedAt || 0, remote.updatedAt || 0);
  return out;
}

export function mutate(date, fn) {
  const before = getDay(date);
  const d = clone(before);
  fn(d);
  d.updatedAt = Date.now();
  const t = S.touched.get(date) || new Set();
  for (const f of FIELDS) if (JSON.stringify(pick(before, f)) !== JSON.stringify(pick(d, f))) t.add(f);
  S.touched.set(date, t);
  S.ver.set(date, (S.ver.get(date) || 0) + 1);
  S.days[date] = d;
  scheduleSave(date);
  recompute();
  listeners.forEach(f => f(date, before, d));
  return d;
}

export function scheduleSave(date, ms = 600) {
  clearTimeout(S.timers.get(date));
  S.timers.set(date, setTimeout(() => { S.timers.delete(date); flush(date); }, ms));
}

export async function flush(date) {
  if (S.inflight.has(date)) { S.dirty.add(date); return; }
  const day = S.days[date];
  if (!day) return;
  S.inflight.add(date);
  const ver = S.ver.get(date);
  try {
    await S.store.save(day);
    if (S.ver.get(date) === ver && !S.timers.has(date)) S.touched.delete(date);
  }
  catch (e) {
    console.error('保存失败', e);
    const quota = e?.code === 'quota_exceeded';
    toast(quota ? '空间满了，这一天没存上。可以先删掉一些照片。' : '刚才那一下没存上，网络恢复后再改一个字就会重存。', { ms: 6000 });
  } finally {
    S.inflight.delete(date);
    if (S.dirty.has(date)) { S.dirty.delete(date); flush(date); }
  }
}

export function flushAll() {
  for (const [date, t] of S.timers) { clearTimeout(t); S.timers.delete(date); flush(date); }
}

// —— 照片地址缓存 ——
const srcCache = new Map();
export async function photoSrc(ref) {
  if (!ref?.id) return '';
  if (srcCache.has(ref.id)) return srcCache.get(ref.id);
  const u = await S.store.url(ref);
  if (u) srcCache.set(ref.id, u);
  return u;
}
export function loadPhotos(scope) {
  scope.querySelectorAll('img[data-photo]').forEach(async img => {
    const u = await photoSrc({ id: img.dataset.photo }).catch(() => '');
    if (u) img.src = u; else img.closest('.pol')?.classList.add('lost');
  });
}

// —— 提示条（可带"撤销"） ——
let toastTimer = null, toastExpire = null;
export function toast(msg, { action, onAction, onExpire, ms = 3200 } = {}) {
  const el = document.getElementById('toast');
  if (toastExpire) { const f = toastExpire; toastExpire = null; f(); }
  clearTimeout(toastTimer);
  el.innerHTML = '';
  const span = document.createElement('span'); span.textContent = msg; el.append(span);
  if (action) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = action;
    b.onclick = () => { toastExpire = null; clearTimeout(toastTimer); el.hidden = true; onAction?.(); };
    el.append(b);
  }
  el.hidden = false;
  toastExpire = onExpire || null;
  toastTimer = setTimeout(() => { el.hidden = true; if (toastExpire) { const f = toastExpire; toastExpire = null; f(); } }, ms);
}

// —— 弹窗 ——
export function modal(html, { onClose } = {}) {
  const m = document.getElementById('modal');
  m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  m.hidden = false;
  const close = () => { m.hidden = true; m.innerHTML = ''; document.removeEventListener('keydown', key); onClose?.(); };
  const key = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', key);
  m.onclick = e => { if (e.target === m || e.target.closest('[data-close]')) close(); };
  m.querySelector('button')?.focus();
  return close;
}

// —— 备份：导出（含照片）/ 导入 ——
export async function exportAll() {
  const days = clone(S.days);
  const photos = {};
  for (const d of Object.values(days)) {
    for (const m of Object.values(d.meals || {})) {
      const id = m?.photo?.id;
      if (!id || photos[id]) continue;
      try {
        const src = await photoSrc(m.photo);
        if (src) photos[id] = await blobToDataURL(await (await fetch(src)).blob());
      } catch { /* 这张跳过 */ }
    }
  }
  return JSON.stringify({ app: 'tianji', version: 1, exportedAt: new Date().toISOString(), days, photos });
}

export async function importAll(text) {
  const data = JSON.parse(text);
  if (data?.app !== 'tianji' || typeof data.days !== 'object') throw new Error('这不是田记的备份文件');
  const ids = {};
  let n = 0;
  for (const [date, raw] of Object.entries(data.days)) {
    if (!isDate(date) || !raw) continue;
    const mine = S.days[date];
    if (mine && (mine.updatedAt || 0) >= (raw.updatedAt || 0)) continue;
    const d = normalize({ ...raw, date });
    for (const m of Object.values(d.meals)) {
      if (!m.photo) continue;
      const old = m.photo.id;
      if (!(old in ids)) {
        ids[old] = null;
        const du = data.photos?.[old];
        if (du && S.store.canPhoto) { try { ids[old] = await S.store.upload(dataURLToBlob(du)); } catch { /* 跳过 */ } }
      }
      m.photo = ids[old];
    }
    d.updatedAt = Math.max(d.updatedAt, 1);
    S.days[date] = d;
    await S.store.save(d);
    n++;
  }
  recompute();
  return n;
}

export async function saveFile(filename, text) {
  if (globalThis.claude?.use) {
    const dl = await claude.use('downloads');
    if (dl) {
      try { await dl.save({ filename, data: text }); return true; }
      catch (e) { if (e?.code === 'declined') return false; throw e; }
    }
  }
  try {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return true;
  } catch { return false; }
}
