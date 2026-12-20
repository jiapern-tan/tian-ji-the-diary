// 田记 · 入口：连接存储、路由、连续打卡与印章庆祝
import { S, onMutate, recompute, flushAll, toast, modal, isBusy, scheduleSave, mergeRemote } from './core.js';
import { normalize, isSealed } from './model.js';
import { todayStr, clone, lsGet, lsSet } from './util.js';
import { openStore } from './store.js';
import { renderDay, patchDay, updateChrome } from './dayview.js';
import { renderReview, refreshReview, setGoToDay } from './review.js';
import { sealSVG } from './seal.js';
import { earnedMilestones } from './streak.js';
import { LOGO } from './icons.js';

const view = document.getElementById('view');
document.querySelector('.logo-mark').innerHTML = LOGO;

// —— 顶栏的连续天数（像多邻国的小火苗，这里是一枚小印） ——
function updateBar() {
  const el = document.getElementById('streak');
  const st = S.streak;
  if (!S.loaded) { el.hidden = true; return; }
  el.hidden = false;
  el.classList.toggle('done', st.todayDone);
  el.innerHTML = `<span class="sd" aria-hidden="true"></span><b>${st.streak}</b><span class="u">日</span>`;
  el.setAttribute('aria-label', `连续 ${st.streak} 日，${st.todayDone ? '今天已盖章' : '今天还没盖章'}。打开回顾`);
}

function render() {
  document.querySelectorAll('.tabs a').forEach(a => a.setAttribute('aria-current', a.dataset.v === S.view ? 'page' : 'false'));
  if (!S.loaded) {
    view.innerHTML = `<div class="boot"><div class="boot-seal">${LOGO}</div><p>${S.offlineNote ? '云端暂时没有回应，正在重试…' : '正在翻开日记本…'}</p></div>`;
    return;
  }
  if (S.view === 'review') renderReview(view); else renderDay(view);
  updateBar();
  scrollTo(0, 0);
}

function route() {
  S.view = location.hash === '#review' ? 'review' : 'today';
  if (S.view === 'today' && S.date !== todayStr() && !S.keepDate) S.date = todayStr();
  S.keepDate = false;
  render();
}

setGoToDay(date => {
  S.date = date; S.keepDate = true;
  if (location.hash === '#today') route(); else location.hash = 'today';
});
document.getElementById('streak').addEventListener('click', () => { location.hash = 'review'; });
// 已经在「今日」但翻到了别的日子：点「今日」或标志就回到今天
for (const a of document.querySelectorAll('.tabs a[data-v=today], .logo')) {
  a.addEventListener('click', e => {
    if (S.loaded && S.view === 'today') { e.preventDefault(); if (S.date !== todayStr()) { S.date = todayStr(); render(); } }
  });
}
// 导入备份之后，重算连续天数和里程碑
addEventListener('tianji:bulk', () => {
  for (const [date, d] of Object.entries(S.days)) sealedNow[date] = isSealed(d);
  updateBar();
  checkMilestones();
  pushStatus();
});

// —— 给每晚提醒用的小状态 ——
let statusSig = '';
async function pushStatus() {
  if (!S.loaded || !S.store?.saveStatus) return;
  const st = S.streak, t = todayStr();
  const sig = [t, st.todayDone, st.streak, st.cards].join('|');
  if (sig === statusSig) return;
  statusSig = sig;
  try {
    await S.store.saveStatus({ date: t, todayDone: st.todayDone, streak: st.streak, best: st.best, cards: st.cards, updatedAt: Date.now() });
  } catch (e) { statusSig = ''; console.warn('提醒状态没存上', e); }
}

// —— 盖章、里程碑 ——
const sealedNow = {};
let seenMs = lsGet('tianji.ms', null);

function celebrate(m) {
  modal(`<div class="cele">${sealSVG(m.text, m.style, 'stamp')}<h3>连续 ${m.n} 日</h3><p>收下一枚新印：「${m.text}」</p><button class="btn" type="button" data-close>收下</button></div>`);
}
function checkMilestones() {
  const earned = earnedMilestones(S.streak.best).map(m => m.n);
  if (seenMs == null) { seenMs = earned; lsSet('tianji.ms', seenMs); return; }
  const fresh = earnedMilestones(S.streak.best).filter(m => !seenMs.includes(m.n));
  if (fresh.length) {
    seenMs = [...new Set([...seenMs, ...earned])]; lsSet('tianji.ms', seenMs);
    setTimeout(() => celebrate(fresh[fresh.length - 1]), 900);
  }
}

onMutate((date, before, after) => {
  const was = isSealed(before), now = isSealed(after);
  if (!was && now) {
    S.justSealed = date;
    if (date === todayStr()) toast(`盖章了 · 连续 ${S.streak.streak} 日`);
    else toast('补上了，这一天也盖了章');
  }
  sealedNow[date] = now;
  updateChrome();
  updateBar();
  checkMilestones();
  pushStatus();
});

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
  // 页面更新前没存的内容，补存回去
  for (const [date, day] of Object.entries(S.restorePending || {})) {
    if (!day || !day.date) continue;
    if (!S.days[date] || (day.updatedAt || 0) > (S.days[date].updatedAt || 0)) { S.days[date] = normalize(day); scheduleSave(date, 50); }
  }
  S.restorePending = null;
  recompute();
  for (const [date, d] of Object.entries(S.days)) sealedNow[date] = isSealed(d);
  checkMilestones();
  render();
  pushStatus();
  if (S.store.kind === 'memory') toast('这里存不了东西，写的内容刷新后会消失。', { ms: 8000 });
}

async function boot(data = {}) {
  if (data.date && data.date <= todayStr()) { S.date = data.date; S.keepDate = true; }
  if (Number.isInteger(data.quad)) S.quad = data.quad;
  S.restorePending = data.pending || null;
  route();
  S.store = await openStore();
  document.documentElement.dataset.store = S.store.kind;
  S.loadTimer = setTimeout(() => {
    if (S.loaded) return;
    S.offlineNote = true;
    render();
    // 15 秒还没确认，就先用手上有的内容打开
    S.loadTimer = setTimeout(() => finishLoad(), 5000);
  }, 10000);
  S.store.subscribe(onDays, err => {
    console.error('同步中断', err);
    if (!S.loaded) finishLoad();
    toast('和云端的连接断了，刷新页面可以重连。', { ms: 8000 });
  });
}

// 页面更新/关掉前，把没存的存掉
addEventListener('pagehide', flushAll);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushAll(); });
addEventListener('hashchange', route);
// 过了午夜，"今天"换一天
setInterval(() => {
  const t = todayStr();
  if (S.loaded && S.lastToday && S.lastToday !== t) { recompute(); if (S.view === 'today' && S.date === S.lastToday) { S.date = t; render(); } else updateBar(); pushStatus(); }
  S.lastToday = t;
}, 60000);

// Claude 页面更新时保住状态
const hot = globalThis.claude?.hot;
hot?.snapshot?.(() => {
  const pending = {};
  for (const d of [...S.timers.keys(), ...S.inflight, ...S.dirty]) if (S.days[d]) pending[d] = S.days[d];
  return { date: S.date, quad: S.quad, pending };
});
if (hot?.ready) hot.ready(boot); else boot(hot?.data ?? {});

// 普通网址下注册离线缓存（Claude 页面里不需要）
if (!globalThis.claude && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
