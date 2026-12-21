// 全局状态、保存队列、提示条、弹窗、动画小工具、备份
import { todayStr, clone, lsGet, blobToDataURL, dataURLToBlob, isDate } from './util.js';
import { emptyDay, normalize } from './model.js';
import { computeStreak } from './streak.js';
import { t } from './i18n.js';

export const S = {
  store: null, days: {}, loaded: false, offlineNote: false, readonly: false,
  view: 'today', date: todayStr(), quad: 0,
  streak: computeStreak({}, todayStr()),
  timers: new Map(), inflight: new Set(), dirty: new Set(), uploading: new Set(),
  touched: new Map(), ver: new Map(),
  calMonth: todayStr().slice(0, 7), rtab: 'meals', rrange: '7', jarLast: null,
  remind: lsGet('tianji.remind', 21),
  justSealed: null,
  caps: { dictation: null, sample: null },
};

export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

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
  const tch = S.touched.get(date) || new Set();
  for (const f of FIELDS) if (JSON.stringify(pick(before, f)) !== JSON.stringify(pick(d, f))) tch.add(f);
  S.touched.set(date, tch);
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
  } catch (e) {
    console.error('保存失败', e);
    if (e?.code === 'invalid_argument' && S.store.kind === 'cloud') { S.readonly = true; dispatchEvent(new CustomEvent('tianji:readonly')); }
    else toast(e?.code === 'quota_exceeded' ? t('save_quota') : t('save_fail'), { ms: 6000 });
  } finally {
    S.inflight.delete(date);
    if (S.dirty.has(date)) { S.dirty.delete(date); flush(date); }
  }
}

export function flushAll() {
  for (const [date, tm] of S.timers) { clearTimeout(tm); S.timers.delete(date); flush(date); }
}

// —— 照片地址缓存；照片载入时像拍立得一样"显影" ——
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
    if (!u) { img.closest('.pol')?.classList.add('lost'); return; }
    const cached = srcCache.has(img.dataset.photo) && img.complete;
    img.addEventListener('load', () => img.classList.add('dev'), { once: true });
    img.src = u;
    if (cached && img.complete) img.classList.add('dev');
  });
}

// —— 动画小工具 ——
// 换页：有 View Transitions 就用，没有就直接换
export function transition(fn, dir = '') {
  const root = document.documentElement;
  if (!document.startViewTransition || reduced()) { fn(); return; }
  root.dataset.dir = dir;
  const vt = document.startViewTransition(() => { fn(); });
  vt.finished.finally(() => { delete root.dataset.dir; });
}
// 元素收起再删
export function animateOut(el, done) {
  if (!el || reduced() || !el.animate) { done(); return; }
  const h = el.offsetHeight;
  el.style.overflow = 'hidden';
  el.animate([
    { opacity: 1, height: h + 'px', transform: 'none' },
    { opacity: 0, height: '0px', marginTop: '0px', marginBottom: '0px', paddingTop: '0px', paddingBottom: '0px', transform: 'translateX(24px) rotate(2deg)' },
  ], { duration: 260, easing: 'cubic-bezier(.4,0,.2,1)' }).finished.then(done, done);
}
// 一下弹跳
export function bounce(el, scale = 1.12) {
  if (!el?.animate || reduced()) return;
  el.animate([{ transform: 'scale(1)' }, { transform: `scale(${scale})` }, { transform: 'scale(.97)' }, { transform: 'scale(1)' }], { duration: 380, easing: 'ease-out' });
}
// 墨色晕开，提示"这里更新了"
export function flash(el) {
  if (!el) return;
  el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
  setTimeout(() => el.classList.remove('flash'), 1400);
}
// 数字滚上去
export function countUp(el, to, ms = 700) {
  if (!el) return;
  if (reduced() || to <= 0) { el.textContent = to; return; }
  const t0 = performance.now();
  const step = now => {
    const p = Math.min(1, (now - t0) / ms), e = 1 - (1 - p) ** 3;
    el.textContent = Math.round(to * e);
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// —— 提示条（可带"撤销"） ——
let toastTimer = null, toastExpire = null;
function hideToast(el) {
  if (el.hidden) return;
  el.classList.add('out');
  setTimeout(() => { el.hidden = true; el.classList.remove('out'); }, reduced() ? 0 : 220);
}
export function toast(msg, { action, onAction, onExpire, ms = 3200 } = {}) {
  const el = document.getElementById('toast');
  if (toastExpire) { const f = toastExpire; toastExpire = null; f(); }
  clearTimeout(toastTimer);
  el.classList.remove('out');
  el.innerHTML = '';
  const span = document.createElement('span'); span.textContent = msg; el.append(span);
  if (action) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = action;
    b.onclick = () => { toastExpire = null; clearTimeout(toastTimer); hideToast(el); onAction?.(); };
    el.append(b);
  }
  el.hidden = false;
  el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  toastExpire = onExpire || null;
  toastTimer = setTimeout(() => { hideToast(el); if (toastExpire) { const f = toastExpire; toastExpire = null; f(); } }, ms);
}

// —— 弹窗（进场、退场都有动画；手机上是从下面滑上来的） ——
let closeCurrent = null;
export function modal(html, { onClose, cls = '' } = {}) {
  closeCurrent?.(true);
  const m = document.getElementById('modal');
  m.className = 'modal ' + cls;
  m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  m.hidden = false;
  let closed = false;
  const close = (instant = false) => {
    if (closed) return; closed = true;
    document.removeEventListener('keydown', key);
    closeCurrent = null;
    const end = () => { if (closeCurrent) return; m.hidden = true; m.innerHTML = ''; m.classList.remove('closing'); };
    if (instant || reduced()) end(); else { m.classList.add('closing'); setTimeout(end, 230); }
    onClose?.();
  };
  const key = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', key);
  m.onclick = e => { if (e.target === m || e.target.closest('[data-close]')) close(); };
  closeCurrent = close;
  setTimeout(() => m.querySelector('[data-autofocus]')?.focus() ?? m.querySelector('button')?.focus({ preventScroll: true }), 30);
  return { el: m.firstElementChild, close };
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
  if (data?.app !== 'tianji' || typeof data.days !== 'object') throw new Error(t('import_bad'));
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

export async function saveFile(filename, text, mime = 'application/json') {
  if (globalThis.claude?.use) {
    const dl = await claude.use('downloads');
    if (dl) {
      try { await dl.save({ filename, data: text }); return true; }
      catch (e) { if (e?.code === 'declined') return false; throw e; }
    }
  }
  try {
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    const a = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return true;
  } catch { return false; }
}
