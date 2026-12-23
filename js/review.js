// 「回顾」：连续天数、月历、印谱、按格回顾、感恩罐、设置与备份
import { S, getDay, toast, loadPhotos, exportAll, importAll, saveFile, countUp, bounce, reduced } from './core.js';
import { MEAL_KEYS, QUADS, isSealed, hasAny, byTime } from './model.js';
import { esc, todayStr, ymd, addDays, lsSet, pad } from './util.js';
import { t, getLang, qName, mealName, msName, longDate, shortDate, monthLabel, weekHeads, calAria } from './i18n.js';
import { sealSVG } from './seal.js';
import { MILESTONES, nextMilestone, MAX_CARDS } from './streak.js';
import { ICON } from './icons.js';
import { sfx, sfxOn, setSfx } from './sfx.js';
import { checkKey } from './listen.js';
import { syncConfigured, getSupabase, getSyncState, onSyncState } from './store.js';
import { lsGet } from './util.js';

let root = null;
let hooks = { goToDay: () => {}, setLang: () => {} };
export const setReviewHooks = h => { hooks = { ...hooks, ...h }; };

export function renderReview(el, { animate = true } = {}) {
  root = el;
  const st = S.streak;
  const next = nextMilestone(st.best);
  const base = next ? (MILESTONES[MILESTONES.indexOf(next) - 1]?.n || 0) : 0;
  const pct = next ? Math.round(Math.max(0, Math.min(1, (st.streak - base) / (next.n - base))) * 100) : 100;
  const msg = st.todayDone ? t('msg_done') : st.streak > 0 ? t('msg_keep', { n: st.streak + 1 }) : st.total ? t('msg_restart') : t('msg_first');
  const lang = getLang();
  el.innerHTML = `<section class="rv ${animate ? 'enter' : ''}">
<div class="hero" id="sec-streak">
  <div class="hero-n ${st.todayDone ? 'done' : ''}"><span class="lbl">${t('hero_lbl')}</span><b id="hero-num">${animate && !reduced() ? 0 : st.streak}</b><span class="unit">${lang === 'en' ? (st.streak === 1 ? 'day' : 'days') : '日'}</span></div>
  <div class="hero-s">
    <p class="msg">${msg}</p>
    <ul class="stats">
      <li><b>${st.total}</b><span>${t('stat_total')}</span></li>
      <li><b>${st.best}</b><span>${t('stat_best')}</span></li>
      <li><b>${st.cards}</b><span>${t('stat_cards')}</span></li>
    </ul>
    ${next ? `<div class="nextm"><div class="pbar"><i style="width:${animate && !reduced() ? 0 : pct}%" data-w="${pct}"></i></div><p>${st.streak >= base && st.streak < next.n ? t('next_more', { n: next.n - st.streak, name: msName(next.text) }) : t('next_need', { n: next.n, name: msName(next.text) })}</p></div>` : `<p class="nextm">${t('all_done')}</p>`}
  </div>
</div>

<div class="duo">
<section class="blk" id="sec-cal">
  <div class="blk-h"><h2>${t('cal')}</h2><div class="mnav"><button class="icon-btn" type="button" data-act="mprev" aria-label="${t('m_prev')}">${ICON.left}</button><span id="mlabel"></span><button class="icon-btn" type="button" data-act="mnext" aria-label="${t('m_next')}">${ICON.right}</button></div></div>
  <div class="cal-w">${weekHeads().map(w => `<span>${w}</span>`).join('')}</div>
  <div class="cal" id="cal"></div>
  <p class="legend"><span><i class="lg sealed"></i>${t('lg_sealed')}</span><span><i class="lg part"></i>${t('lg_part')}</span><span><i class="lg cover"></i>${t('lg_cover')}</span></p>
  <p class="rule">${t('rule', { max: MAX_CARDS })}</p>
</section>

<section class="blk" id="sec-yinpu">
  <div class="blk-h"><h2>${t('yinpu')}</h2><p class="sub">${t('yinpu_sub')}</p></div>
  <div class="yinpu">${MILESTONES.map((m, i) => {
    const got = st.best >= m.n;
    return `<figure class="yp ${got ? 'got' : ''}" style="--i:${i}">${sealSVG(m.text, m.style)}<figcaption><b>${esc(msName(m.text))}</b><span>${got ? t('yp_got', { n: m.n }) : t('yp_lock', { n: m.n })}</span></figcaption></figure>`;
  }).join('')}</div>
</section>
</div>

<section class="blk" id="sec-quad">
  <div class="blk-h"><h2>${t('byquad')}</h2>
    <div class="seg" role="group" aria-label="${t('range_aria')}">${[['7', t('r7')], ['month', t('rmonth')], ['all', t('rall')]].map(([k, n]) => `<button type="button" data-range="${k}" aria-pressed="${S.rrange === k}">${n}</button>`).join('')}</div>
  </div>
  <div class="rtabs" role="tablist">${QUADS.map(k => `<button type="button" role="tab" data-rtab="${k}" aria-selected="${S.rtab === k}">${qName(k)}</button>`).join('')}<i class="rt-ink" aria-hidden="true"></i></div>
  <div id="rbody" class="rbody"></div>
</section>

<section class="blk jar" id="sec-jar">
  <div class="jar-art" id="jar-art">${ICON.jar}</div>
  <div class="jar-c">
    <h2>${t('jar')}</h2>
    <p class="sub">${t('jar_sub')}</p>
    <div id="jar-out" class="jar-out" aria-live="polite"></div>
    <button class="btn" type="button" data-act="jar">${t('jar_btn')}</button>
  </div>
</section>

<section class="blk set" id="sec-set">
  <h2>${t('settings')}</h2>
  ${syncConfigured() ? acctRow() : ''}
  <div class="srow"><div><b>${t('lang_row')}</b><p>${t('lang_desc')}</p></div>
    <div class="seg" role="group" aria-label="${t('lang_row')}"><button type="button" data-lang="zh" aria-pressed="${lang === 'zh'}">中文</button><button type="button" data-lang="en" aria-pressed="${lang === 'en'}">English</button></div></div>
  <div class="srow"><div><b>${t('sound_row')}</b><p>${t('sound_desc')}</p></div>
    <button type="button" class="switch" role="switch" id="sfx" aria-checked="${sfxOn()}" aria-label="${t('sound_row')}"><i></i></button></div>
  <div class="srow" id="sec-remind"><div><b>${t('remind')}</b><p>${t('remind_desc')}</p></div>
    <select id="remind" aria-label="${t('remind')}">${[0, 19, 20, 21, 22, 23].map(h => `<option value="${h}" ${S.remind === h ? 'selected' : ''}>${h ? pad(h) + ':00' : t('remind_off')}</option>`).join('')}</select></div>
  <div class="srow"><div><b>${t('cal_remind')}</b><p>${t('cal_remind_desc')}</p></div>
    <div class="sbtns"><a class="btn ghost" id="gcal" href="${esc(gcalLink())}" target="_blank" rel="noopener">${ICON.bell}${t('cal_google')}</a><button class="btn ghost" type="button" data-act="ics">${ICON.download}${t('cal_ics')}</button></div></div>
  ${!globalThis.claude ? gRow() + keyRow() : ''}
  <div class="srow" id="sec-backup"><div><b>${t('backup')}</b><p>${t('backup_desc')}</p></div>
    <div class="sbtns"><button class="btn ghost" type="button" data-act="export">${ICON.download}${t('export')}</button><label class="btn ghost">${ICON.upload}${t('import')}<input class="vh" type="file" accept="application/json,.json" id="import"></label></div></div>
  <div class="srow"><div><b>${t('where')}</b><p>${S.store?.kind === 'cloud' ? t('where_cloud') : S.store?.kind === 'sync' ? t('where_sync') : S.store?.kind === 'local' ? (syncConfigured() ? t('where_local_login') : t('where_local')) : t('where_memory')}</p></div></div>
  <p class="ver">${t('ver', { n: st.written })}</p>
</section>
</section>`;
  const sec = el.firstElementChild;
  bind(sec);
  drawCal(animate);
  drawRBody();
  moveInk(false);
  if (animate) {
    countUp(sec.querySelector('#hero-num'), st.streak);
    requestAnimationFrame(() => requestAnimationFrame(() => { const i = sec.querySelector('.pbar i'); if (i) i.style.width = i.dataset.w + '%'; }));
    setTimeout(() => sec.classList.remove('enter'), 1200);
  }
}

let acctEmail = '';
function acctRow() {
  if (S.store?.kind === 'sync') {
    const st = getSyncState();
    return `<div class="srow acct" id="sec-sync"><div><b>${t('acct_in', { email: esc(S.store.email) })}</b><p>${t('acct_in_desc')}</p><p class="sync-st" id="sync-st" data-s="${st}">${st ? t('sync_' + st) : ''}</p></div>
    <div class="sbtns"><button class="btn ghost" type="button" data-act="sync-now">${t('sync_now')}</button><button class="btn ghost" type="button" data-act="acct-out">${t('acct_out')}</button></div></div>`;
  }
  return `<div class="srow acct" id="sec-sync"><div><b>${t('acct')}</b><p>${t('acct_desc')}</p>
    <form class="acct-f" id="acct-f"><input type="email" id="acct-email" autocomplete="email" inputmode="email" placeholder="${t('acct_email_ph')}" value="${esc(acctEmail)}" required><button class="btn" type="submit">${t('acct_send')}</button></form>
    <p class="acct-msg" id="acct-msg" aria-live="polite"></p>
    <form class="acct-f" id="acct-code" hidden><input id="acct-otp" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="${t('acct_code_ph')}"><button class="btn ghost" type="submit">${t('acct_verify')}</button></form>
  </div></div>`;
}
function gRow() {
  const has = !!lsGet('tianji.gkey', '');
  return `<div class="srow" id="gkey-row"><div><b>${t('g_row')}${has ? ` <span class="ok-tag">${t('g_on')}</span>` : ''}</b><p>${t('g_desc')} <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">${t('g_get')}</a></p><p>${t('g_priv')}</p>
    <form class="acct-f" id="gkey-f"><input type="password" id="gkey" autocomplete="off" spellcheck="false" aria-label="${t('gk_ph')}" placeholder="${has ? '••••••••' : t('gk_ph')}"><button class="btn ghost" type="submit">${t('ai_save')}</button>${has ? `<button class="btn ghost" type="button" data-act="gkey-clear">${t('ai_clear')}</button>` : ''}</form></div></div>`;
}
function keyRow() {
  const has = !!lsGet('tianji.akey', '');
  return `<div class="srow"><div><b>${t('ai_row')}${has ? ` <span class="ok-tag">${t('ai_on')}</span>` : ''}</b><p>${t('ai_desc')}</p>
    <form class="acct-f" id="akey-f"><input type="password" id="akey" autocomplete="off" spellcheck="false" placeholder="${has ? '••••••••' : t('ai_ph')}"><button class="btn ghost" type="submit">${t('ai_save')}</button>${has ? `<button class="btn ghost" type="button" data-act="akey-clear">${t('ai_clear')}</button>` : ''}</form></div></div>`;
}
onSyncState(st => { const el = document.getElementById('sync-st'); if (el) { el.dataset.s = st; el.textContent = st ? t('sync_' + st) : ''; } });

export function refreshReview() {
  if (!root?.isConnected) return;
  if (root.contains(document.activeElement) && document.activeElement.matches('select, input')) return;
  const y = scrollY; renderReview(root, { animate: false }); scrollTo(0, y);
}

// —— 日历提醒（不需要 Claude） ——
function remindStart() {
  const h = S.remind || 21;
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, 0);
  if (d <= now) d.setDate(d.getDate() + 1);
  return d;
}
const icsStamp = d => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
const appLink = () => (globalThis.claude ? '' : location.href.split('#')[0]);
function gcalLink() {
  const s = remindStart(), e = new Date(s.getTime() + 10 * 60000);
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const details = t('cal_details') + (appLink() ? '\n' + appLink() : '');
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE'
    + '&text=' + encodeURIComponent(t('cal_title'))
    + '&details=' + encodeURIComponent(details)
    + '&dates=' + icsStamp(s) + '/' + icsStamp(e)
    + '&recur=' + encodeURIComponent('RRULE:FREQ=DAILY')
    + (tz ? '&ctz=' + encodeURIComponent(tz) : '');
}
function icsText() {
  const s = remindStart();
  const now = new Date();
  const utc = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}00Z`;
  const escI = x => x.replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
  const details = t('cal_details') + (appLink() ? '\n' + appLink() : '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tianji//Four-Square Journal//ZH', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:tianji-reminder-${Date.now()}@tianji`, `DTSTAMP:${utc}`, `DTSTART:${icsStamp(s)}`, 'DURATION:PT10M', 'RRULE:FREQ=DAILY',
    `SUMMARY:${escI(t('cal_title'))}`, `DESCRIPTION:${escI(details)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT0M', `DESCRIPTION:${escI(t('cal_title'))}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}

function drawCal(animate) {
  const [y, m] = S.calMonth.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const n = new Date(y, m, 0).getDate();
  const off = (first.getDay() + 6) % 7;
  const today = todayStr();
  root.querySelector('#mlabel').textContent = monthLabel(y, m);
  root.querySelector('[data-act="mnext"]').disabled = S.calMonth >= today.slice(0, 7);
  let html = '<span class="c pad"></span>'.repeat(off);
  for (let i = 1; i <= n; i++) {
    const date = ymd(new Date(y, m - 1, i));
    const d = S.days[date];
    const cls = date > today ? 'future' : isSealed(d) ? 'sealed' : S.streak.covered.has(date) ? 'cover' : hasAny(d) ? 'part' : '';
    const state = cls === 'sealed' ? t('lg_sealed') : cls === 'part' ? t('lg_part') : cls === 'cover' ? t('lg_cover') : '';
    html += `<button type="button" class="c ${cls} ${date === today ? 'today' : ''}" style="--i:${i + off}" data-date="${date}" ${date > today ? 'disabled' : ''} aria-label="${calAria(date, state)}"><span class="n">${i}</span></button>`;
  }
  const cal = root.querySelector('#cal');
  cal.classList.toggle('anim', !!animate);
  cal.innerHTML = html;
}

function rangeDates() {
  const today = todayStr();
  let dates;
  if (S.rrange === '7') dates = Array.from({ length: 7 }, (_, i) => addDays(today, -i));
  else if (S.rrange === 'month') { const p = today.slice(0, 7); dates = Object.keys(S.days).filter(k => k.startsWith(p)); }
  else dates = Object.keys(S.days);
  return dates.filter(k => k <= today && S.days[k]).sort().reverse();
}

function drawRBody() {
  const box = root.querySelector('#rbody');
  const dates = rangeDates();
  const empty = x => `<p class="empty">${x}</p>`;
  const head = date => `<h3><button type="button" data-date="${date}">${longDate(date)}</button></h3>`;
  let html = '';
  if (S.rtab === 'meals') {
    const photos = [], lines = [];
    for (const date of dates) {
      const d = getDay(date);
      const row = [];
      for (const k of MEAL_KEYS) {
        const m = d.meals[k];
        if (m?.photo) photos.push(`<button type="button" class="pol rp" style="--i:${photos.length}" data-date="${date}"><img alt="${shortDate(date)} ${mealName(k)}" data-photo="${esc(m.photo.id)}"><span>${shortDate(date)} · ${mealName(k)}</span></button>`);
        if (m?.text?.trim()) row.push(`<li><b>${mealName(k)}</b>${esc(m.text)}</li>`);
      }
      if (row.length) lines.push(`<div class="rday">${head(date)}<ul class="rlist">${row.join('')}</ul></div>`);
    }
    html = (photos.length ? `<div class="wall">${photos.join('')}</div>` : '') + (lines.join('') || (photos.length ? '' : empty(t('r_meals_empty'))));
  } else if (S.rtab === 'timeline') {
    html = dates.map(date => {
      const items = [...getDay(date).timeline].filter(x => x.text.trim()).sort(byTime);
      return items.length ? `<div class="rday">${head(date)}<ol class="rtl">${items.map(x => `<li><time>${esc(x.time || '—')}</time><span>${esc(x.text)}</span></li>`).join('')}</ol></div>` : '';
    }).join('') || empty(t('r_tl_empty'));
  } else if (S.rtab === 'notes') {
    html = dates.map(date => {
      const items = getDay(date).notes.filter(n => n.text.trim());
      return items.length ? `<div class="rday">${head(date)}<div class="rslips">${items.map(n => `<p class="slip ro"><time>${esc(n.time)}</time>${esc(n.text)}</p>`).join('')}</div></div>` : '';
    }).join('') || empty(t('r_notes_empty'));
  } else {
    let count = 0;
    const blocks = dates.map(date => {
      const items = getDay(date).gratitude.filter(g => g.trim());
      count += items.length;
      return items.length ? `<div class="rday">${head(date)}<ul class="rg">${items.map(g => `<li>${esc(g)}</li>`).join('')}</ul></div>` : '';
    }).join('');
    html = count ? `<p class="rsum">${t('r_g_sum', { n: count })}</p>${blocks}` : empty(t('r_g_empty'));
  }
  box.innerHTML = html;
  box.classList.remove('swap'); void box.offsetWidth; box.classList.add('swap');
  loadPhotos(box);
}

// 分页标签下面那条红线跟着滑
function moveInk(anim = true) {
  const tabs = root.querySelector('.rtabs');
  const on = tabs?.querySelector('[aria-selected="true"]');
  const ink = tabs?.querySelector('.rt-ink');
  if (!on || !ink) return;
  ink.style.transition = anim ? '' : 'none';
  ink.style.width = Math.max(0, on.offsetWidth - 32) + 'px';
  ink.style.transform = `translateX(${on.offsetLeft + 16}px)`;
}

function drawJar() {
  const all = [];
  for (const [date, d] of Object.entries(S.days)) for (const g of d.gratitude || []) if (g?.trim()) all.push({ date, g });
  const out = root.querySelector('#jar-out');
  const art = root.querySelector('#jar-art');
  art.classList.remove('shake'); void art.offsetWidth; art.classList.add('shake');
  if (!all.length) { out.innerHTML = `<p class="empty">${t('jar_empty')}</p>`; return; }
  let p;
  do { p = all[Math.floor(Math.random() * all.length)]; } while (all.length > 1 && p.g + p.date === S.jarLast);
  S.jarLast = p.g + p.date;
  sfx('draw');
  out.innerHTML = `<p class="jslip"><span>${esc(p.g)}</span><button type="button" data-date="${p.date}">${longDate(p.date)}</button></p>`;
}

function bind(sec) {
  sec.addEventListener('click', async e => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.date) { sfx('flip'); hooks.goToDay(b.dataset.date); return; }
    if (b.dataset.range) { sfx('tap'); S.rrange = b.dataset.range; sec.querySelectorAll('[data-range]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); drawRBody(); return; }
    if (b.dataset.rtab) { sfx('tap'); S.rtab = b.dataset.rtab; sec.querySelectorAll('[data-rtab]').forEach(x => x.setAttribute('aria-selected', String(x === b))); moveInk(); drawRBody(); return; }
    if (b.dataset.lang) { if (b.dataset.lang !== getLang()) { sfx('flip'); hooks.setLang(b.dataset.lang); } return; }
    if (b.id === 'sfx') { setSfx(!sfxOn()); b.setAttribute('aria-checked', String(sfxOn())); sfx('pop'); dispatchEvent(new CustomEvent('tianji:sfx')); return; }
    switch (b.dataset.act) {
      case 'mprev': case 'mnext': {
        sfx('flip');
        const [y, m] = S.calMonth.split('-').map(Number);
        const d = new Date(y, m - 1 + (b.dataset.act === 'mnext' ? 1 : -1), 1);
        S.calMonth = ymd(d).slice(0, 7); drawCal(true); break;
      }
      case 'jar': bounce(b, 1.06); drawJar(); break;
      case 'sync-now': sfx('tap'); S.store?.syncNow?.(); break;
      case 'acct-out': {
        try { await S.store.signOut(); } catch { /* 已经退出 */ }
        toast(t('acct_out_t')); setTimeout(() => location.reload(), 700); break;
      }
      case 'gkey-clear': localStorage.removeItem('tianji.gkey'); toast(t('ai_cleared')); refreshReview(); break;
      case 'akey-clear': localStorage.removeItem('tianji.akey'); toast(t('ai_cleared')); refreshReview(); break;
      case 'ics': {
        try { const ok = await saveFile('tianji-reminder.ics', icsText(), 'text/calendar'); toast(ok ? '✓ .ics' : t('export_no')); }
        catch (err) { toast(err?.code === 'host_unavailable' ? t('export_host') : t('export_fail')); }
        break;
      }
      case 'export': {
        b.disabled = true; const old = b.innerHTML; b.textContent = t('exporting');
        try {
          const json = await exportAll();
          const ok = await saveFile(`tianji-backup-${todayStr()}.json`, json);
          toast(ok ? t('export_ok') : t('export_no'));
        } catch (err) {
          console.error(err);
          toast(err?.code === 'host_unavailable' ? t('export_host') : err?.code === 'rate_limited' ? t('export_rate') : t('export_fail'), { ms: 6000 });
        } finally { b.disabled = false; b.innerHTML = old; }
        break;
      }
    }
  });
  sec.addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target;
    if (f.id === 'gkey-f') {
      const v = f.querySelector('#gkey').value.trim();
      if (!v) return;
      const b = f.querySelector('[type=submit]'); b.disabled = true;
      const ok = await checkKey(v);
      b.disabled = false;
      if (ok === 'bad') { toast(t('g_bad'), { ms: 6000 }); return; }
      lsSet('tianji.gkey', v); sfx('done'); toast(t(ok === 'ok' ? 'g_saved' : 'g_saved_unknown'), { ms: 5000 }); refreshReview();
      return;
    }
    if (f.id === 'akey-f') {
      const v = f.querySelector('#akey').value.trim();
      if (!v) return;
      lsSet('tianji.akey', v); sfx('done'); toast(t('ai_saved')); refreshReview();
      return;
    }
    const sb = await getSupabase().catch(() => null);
    const msg = sec.querySelector('#acct-msg');
    if (!sb) { msg.textContent = t('acct_err'); return; }
    if (f.id === 'acct-f') {
      const email = f.querySelector('#acct-email').value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.textContent = t('acct_bad_email'); return; }
      acctEmail = email;
      const btn = f.querySelector('button'); btn.disabled = true; btn.textContent = t('acct_sending');
      const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: true } });
      btn.disabled = false; btn.textContent = t('acct_send');
      if (error) { console.warn(error); msg.textContent = t('acct_err'); return; }
      sfx('pop');
      msg.textContent = t('acct_sent', { email });
      sec.querySelector('#acct-code').hidden = false;
    } else if (f.id === 'acct-code') {
      const token = f.querySelector('#acct-otp').value.trim();
      if (!token || !acctEmail) return;
      const { error } = await sb.auth.verifyOtp({ email: acctEmail, token, type: 'email' });
      if (error) { msg.textContent = t('acct_bad_code'); return; }
      sfx('done'); location.reload();
    }
  });
  sec.addEventListener('change', async e => {
    const x = e.target;
    if (x.id === 'remind') {
      S.remind = +x.value; lsSet('tianji.remind', S.remind);
      sec.querySelector('#gcal').href = gcalLink();
      toast(S.remind ? t('remind_set', { h: pad(S.remind) + ':00' }) : t('remind_off_t'));
    } else if (x.id === 'import' && x.files?.[0]) {
      try { const n = await importAll(await x.files[0].text()); toast(n ? t('import_ok', { n }) : t('import_none')); refreshReview(); dispatchEvent(new CustomEvent('tianji:bulk')); }
      catch (err) { console.error(err); toast(err?.message || t('import_fail')); }
      x.value = '';
    }
  });
}
addEventListener('resize', () => { if (root?.isConnected) moveInk(false); }, { passive: true });
