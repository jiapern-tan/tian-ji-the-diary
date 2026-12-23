// 田记 · 入口：连接存储、路由、语言、连续打卡与印章庆祝
import { S, onMutate, recompute, flushAll, toast, modal, isBusy, scheduleSave, mergeRemote, transition, bounce } from './core.js';
import { normalize, isSealed } from './model.js';
import { todayStr, clone, lsGet, lsSet } from './util.js';
import { openStore } from './store.js';
import { renderDay, patchDay, updateChrome } from './dayview.js';
import { renderReview, refreshReview, setReviewHooks } from './review.js';
import { sealSVG } from './seal.js';
import { earnedMilestones } from './streak.js';
import { LOGO } from './icons.js';
import { reduced } from './core.js';
import { t, getLang, setLang, applyDocLang, msName } from './i18n.js';
import { sfx, sfxOn, setSfx } from './sfx.js';
import { ICON } from './icons.js';
import { paintSide, spy, setSideHooks } from './side.js';

const view = document.getElementById('view');
document.querySelector('.logo-mark').innerHTML = LOGO;

// —— 顶栏：文字、语言切换、连续天数（像多邻国的小火苗，这里是一枚小印） ——
function paintBar() {
  applyDocLang();
  document.querySelector('.tabs a[data-v=today]').textContent = t('tab_today');
  document.querySelector('.tabs a[data-v=review]').textContent = t('tab_review');
  const lb = document.getElementById('lang');
  lb.textContent = t('lang_btn');
  lb.setAttribute('aria-label', t('lang_aria'));
  paintSnd();
  paintSide();
  document.querySelectorAll('.tabs a').forEach(a => a.setAttribute('aria-current', a.dataset.v === S.view ? 'page' : 'false'));
}
// 一键开关音效
function paintSnd() {
  const b = document.getElementById('snd');
  const on = sfxOn();
  b.innerHTML = on ? ICON.sound : ICON.mute;
  b.setAttribute('aria-pressed', String(on));
  b.setAttribute('aria-label', on ? t('sound_on') : t('sound_off'));
  b.title = on ? t('sound_on') : t('sound_off');
  b.classList.toggle('off', !on);
}
document.getElementById('snd').addEventListener('click', e => {
  setSfx(!sfxOn());
  paintSnd();
  bounce(e.currentTarget);
  if (sfxOn()) sfx('pop');
  toast(sfxOn() ? t('sound_on_t') : t('sound_off_t'), { ms: 1600 });
  const sw = document.getElementById('sfx'); if (sw) sw.setAttribute('aria-checked', String(sfxOn()));
});
addEventListener('tianji:sfx', paintSnd);

// —— 开场：田记的印在中间，几行字，然后一起往上飘走 ——
const splash = document.getElementById('splash');
const splashT0 = performance.now();
let splashDone = false;
function hideSplash() {
  if (!splash || splashDone) return;
  splashDone = true;
  if (reduced()) { splash.remove(); return; }
  splash.classList.add('leave');
  setTimeout(() => splash.remove(), 1300);
}
function splashWhenReady() { setTimeout(hideSplash, Math.max(0, 2700 - (performance.now() - splashT0))); }
splash?.addEventListener('click', hideSplash);
addEventListener('keydown', hideSplash, { once: true });
setTimeout(hideSplash, 8000);

let lastStreak = null;
function updateBar() {
  const el = document.getElementById('streak');
  const st = S.streak;
  if (!S.loaded) { el.hidden = true; return; }
  el.hidden = false;
  el.classList.toggle('done', st.todayDone);
  el.innerHTML = `<span class="sd" aria-hidden="true"></span><b>${st.streak}</b><span class="u">${t('unit_day')}</span>`;
  el.setAttribute('aria-label', t('streak_aria', { n: st.streak, done: st.todayDone }));
  if (lastStreak != null && st.streak > lastStreak) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  lastStreak = st.streak;
}

function render({ animate = true } = {}) {
  paintBar();
  if (!S.loaded) {
    view.innerHTML = `<div class="boot"><div class="boot-seal">${LOGO}</div><p>${S.offlineNote ? t('boot_retry') : t('boot')}</p></div>`;
    return;
  }
  if (S.view === 'review') renderReview(view, { animate }); else renderDay(view);
  updateBar();
  spy();
}

function route() {
  const next = location.hash === '#review' ? 'review' : 'today';
  const changed = next !== S.view;
  S.view = next;
  if (S.view === 'today' && S.date !== todayStr() && !S.keepDate) S.date = todayStr();
  S.keepDate = false;
  if (changed && S.loaded) { sfx('flip'); transition(() => { render(); scrollTo(0, 0); }, next === 'review' ? 'next' : 'prev'); }
  else { render(); scrollTo(0, 0); }
}

setReviewHooks({
  goToDay: date => {
    S.date = date; S.keepDate = true;
    if (location.hash === '#today') transition(() => { render(); scrollTo(0, 0); }, 'prev');
    else location.hash = 'today';
  },
  setLang: switchLang,
});
function switchLang(l) {
  setLang(l);
  transition(() => { const y = scrollY; render({ animate: false }); scrollTo(0, y); });
}
document.getElementById('lang').addEventListener('click', e => { sfx('flip'); bounce(e.currentTarget); switchLang(getLang() === 'zh' ? 'en' : 'zh'); });
setSideHooks({
  today: () => { if (S.loaded && S.date !== todayStr()) { sfx('flip'); transition(() => { S.date = todayStr(); render(); }, 'next'); } },
  lang: () => { sfx('flip'); switchLang(getLang() === 'zh' ? 'en' : 'zh'); },
});
document.getElementById('streak').addEventListener('click', () => { location.hash = 'review'; });
// 已经在「今日」但翻到了别的日子：点「今日」或标志就回到今天
for (const a of document.querySelectorAll('.tabs a[data-v=today], .logo')) {
  a.addEventListener('click', e => {
    if (S.loaded && S.view === 'today') {
      e.preventDefault();
      if (S.date !== todayStr()) { sfx('flip'); transition(() => { S.date = todayStr(); render(); }, 'next'); }
    }
  });
}

// —— 给主人每晚提醒用的小状态（只有数字，没有日记内容） ——
let statusSig = '';
async function pushStatus() {
  if (!S.loaded || !S.store?.saveStatus) return;
  const st = S.streak, td = todayStr();
  const sig = [td, st.todayDone, st.streak, st.cards].join('|');
  if (sig === statusSig) return;
  statusSig = sig;
  try {
    await S.store.saveStatus({ date: td, todayDone: st.todayDone, streak: st.streak, best: st.best, cards: st.cards, updatedAt: Date.now() });
  } catch (e) { statusSig = ''; console.warn('提醒状态没存上', e); }
}

// —— 盖章、里程碑 ——
const sealedNow = {};
let seenMs = lsGet('tianji.ms', null);

function celebrate(m) {
  sfx('chime');
  modal(`<div class="cele"><div class="rays" aria-hidden="true"></div>${sealSVG(m.text, m.style, 'stamp')}<h3>${t('cele_h', { n: m.n })}</h3><p>${t('cele_p', { name: msName(m.text) })}</p><button class="btn" type="button" data-close>${t('cele_btn')}</button></div>`, { cls: 'celebrate' });
  setTimeout(() => sfx('stamp'), 260);
}
function checkMilestones() {
  const earned = earnedMilestones(S.streak.best).map(m => m.n);
  if (seenMs == null) { seenMs = earned; lsSet('tianji.ms', seenMs); return; }
  const fresh = earnedMilestones(S.streak.best).filter(m => !seenMs.includes(m.n));
  if (fresh.length) {
    seenMs = [...new Set([...seenMs, ...earned])]; lsSet('tianji.ms', seenMs);
    setTimeout(() => celebrate(fresh[fresh.length - 1]), 1100);
  }
}

onMutate((date, before, after) => {
  const was = isSealed(before), now = isSealed(after);
  if (!was && now) {
    S.justSealed = date;
    sfx('stamp');
    if (date === todayStr()) toast(t('sealed_toast', { n: S.streak.streak }));
    else toast(t('sealed_past'));
  }
  sealedNow[date] = now;
  updateChrome();
  updateBar();
  checkMilestones();
  pushStatus();
});

addEventListener('tianji:bulk', () => {
  for (const [date, d] of Object.entries(S.days)) sealedNow[date] = isSealed(d);
  updateBar();
  checkMilestones();
  pushStatus();
});
addEventListener('tianji:readonly', () => { toast(t('readonly'), { ms: 8000 }); if (S.view === 'today') render({ animate: false }); });

// —— 云端 / 本地来的数据 ——
function onDays(remote, meta) {
  let curChanged = false;
  for (const [date, doc] of Object.entries(remote)) {
    if (!doc) continue;
    const mine = S.days[date];
    const incoming = normalize(clone({ ...doc, date }));
    let next = null;
    if (isBusy(date) || S.touched.get(date)?.size) {
      // 本机正在改这一天：别的格子用远端的，自己改的格子留本机的
      const merged = normalize(mergeRemote(date, incoming));
      const strip = d => JSON.stringify({ ...d, updatedAt: 0 });
      if (!mine || strip(merged) !== strip(mine)) { next = merged; scheduleSave(date); }
    } else if (!mine || (doc.updatedAt || 0) > (mine.updatedAt || 0)) next = incoming;
    if (next) { S.days[date] = next; if (date === S.date) curChanged = true; }
  }
  recompute();
  if (!S.loaded) {
    if (meta?.fromCache) return;
    finishLoad();
    return;
  }
  if (S.view === 'today' && curChanged) patchDay();
  else if (S.view === 'review') refreshReview();
  updateBar();
  checkMilestones();
  pushStatus();
}

function finishLoad() {
  if (S.loaded) return;
  S.loaded = true;
  clearTimeout(S.loadTimer);
  for (const [date, day] of Object.entries(S.restorePending || {})) {
    if (!day || !day.date) continue;
    if (!S.days[date] || (day.updatedAt || 0) > (S.days[date].updatedAt || 0)) { S.days[date] = normalize(day); scheduleSave(date, 50); }
  }
  S.restorePending = null;
  recompute();
  for (const [date, d] of Object.entries(S.days)) sealedNow[date] = isSealed(d);
  checkMilestones();
  transition(() => render());
  splashWhenReady();
  pushStatus();
  if (S.store.kind === 'memory') toast(t('memory_warn'), { ms: 8000 });
}

async function boot(data = {}) {
  if (data.date && data.date <= todayStr()) { S.date = data.date; S.keepDate = true; }
  if (Number.isInteger(data.quad)) S.quad = data.quad;
  S.restorePending = data.pending || null;
  route();
  // 说一说要用的：Claude 的听写和整理（没有就用后备方案）
  if (globalThis.claude?.use) {
    claude.use('dictation').then(d => { S.caps.dictation = d; }).catch(() => {});
    claude.use('sample').then(s => { S.caps.sample = s; }).catch(() => {});
  }
  S.store = await openStore();
  document.documentElement.dataset.store = S.store.kind;
  if (S.store.canWrite === false) S.readonly = true;
  S.loadTimer = setTimeout(() => {
    if (S.loaded) return;
    S.offlineNote = true;
    render();
    S.loadTimer = setTimeout(() => finishLoad(), 5000);
  }, 10000);
  S.store.subscribe(onDays, err => {
    console.error('同步中断', err);
    if (!S.loaded) finishLoad();
    toast(t('sync_broken'), { ms: 8000 });
  });
}

addEventListener('pagehide', flushAll);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushAll(); });
addEventListener('hashchange', route);
// 过了午夜，"今天"换一天
setInterval(() => {
  const td = todayStr();
  if (S.loaded && S.lastToday && S.lastToday !== td) { recompute(); if (S.view === 'today' && S.date === S.lastToday) { S.date = td; render(); } else updateBar(); pushStatus(); }
  S.lastToday = td;
}, 60000);

// Claude 页面更新时保住状态
const hot = globalThis.claude?.hot;
hot?.snapshot?.(() => {
  const pending = {};
  for (const d of [...S.timers.keys(), ...S.inflight, ...S.dirty]) if (S.days[d]) pending[d] = S.days[d];
  return { date: S.date, quad: S.quad, pending };
});
paintBar();
if (hot?.ready) hot.ready(boot); else boot(hot?.data ?? {});

// 普通网址下注册离线缓存（Claude 页面里不需要）
if (!globalThis.claude && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
