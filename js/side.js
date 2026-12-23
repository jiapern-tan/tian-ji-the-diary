// 侧栏：去到日记的任何一处。宽屏固定在左边（可以收起来，会记住），手机上从左边滑出。
import { S } from './core.js';
import { QUADS } from './model.js';
import { t, qName, getLang } from './i18n.js';
import { ICON, LOGO } from './icons.js';
import { sfx } from './sfx.js';
import { lsGet, lsSet, todayStr } from './util.js';
import { goQuad } from './dayview.js';
import { syncConfigured } from './store.js';
import { openVoice } from './voice.js';

const side = document.getElementById('side'), scrim = document.getElementById('scrim'), btn = document.getElementById('menu');
const wideMq = matchMedia('(min-width: 1100px)');
const wide = () => wideMq.matches;
let open = false;
let hooks = { today: () => {}, lang: () => {} };
export const setSideHooks = h => { hooks = h; };

const item = (id, icon, label) => `<li><button type="button" data-to="${id}">${icon}<span>${label}</span></button></li>`;
export function paintSide() {
  const cloud = !!globalThis.claude;
  const grp = (h, items) => `<h3>${h}</h3><ul>${items.join('')}</ul>`;
  side.setAttribute('aria-label', t('side_aria'));
  side.innerHTML = `<div class="side-h"><span class="logo-mark">${LOGO}</span><b>${getLang() === 'en' ? 'Tianji' : '田记'}</b><button type="button" class="icon-btn side-x" data-side="close" aria-label="${t('side_close')}">${ICON.x}</button></div>
<div class="side-b">
${grp(t('side_write'), [item('today', ICON.today, t('side_today')), ...QUADS.map((q, i) => item('q' + i, ICON[q], qName(q))), item('voice', ICON.mic, t('side_voice'))])}
${grp(t('tab_review'), [item('sec-streak', ICON.flame, t('side_streak')), item('sec-cal', ICON.cal, t('cal')), item('sec-yinpu', ICON.stamp, t('yinpu')), item('sec-quad', ICON.grid, t('byquad')), item('sec-jar', ICON.jar, t('jar'))])}
${grp(t('side_set'), [...(syncConfigured() ? [item('sec-sync', ICON.sync, t('side_sync'))] : []), ...(cloud ? [] : [item('gkey-row', ICON.sparkle, t('side_listen'))]), item('sec-remind', ICON.bell, t('remind')), item('sec-backup', ICON.download, t('backup')), item('sec-set', ICON.gear, t('side_allset'))])}
</div>
<div class="side-f"><button type="button" class="btn ghost sm" data-side="lang">${getLang() === 'en' ? '中文' : 'English'}</button></div>`;
  layout();
  spy();
}

function layout() {
  const w = wide();
  const shown = w ? lsGet('tianji.side', true) !== false : open;
  document.documentElement.classList.toggle('side-on', w && shown);
  side.classList.toggle('open', shown);
  side.inert = !shown;
  scrim.hidden = w || !shown;
  document.body.style.overflow = !w && shown ? 'hidden' : '';
  btn.innerHTML = ICON.menu;
  btn.setAttribute('aria-expanded', String(shown));
  btn.setAttribute('aria-label', shown ? t('side_close') : t('side_open'));
}
function setOpen(v, focus = true) {
  if (wide()) lsSet('tianji.side', v); else open = v;
  layout();
  if (!focus) return;
  if (v && !wide()) side.querySelector('[data-side=close]').focus({ preventScroll: true });
  if (!v) btn.focus({ preventScroll: true });
}
btn.addEventListener('click', () => { sfx('tap'); setOpen(!side.classList.contains('open')); });
scrim.addEventListener('click', () => setOpen(false));
wideMq.addEventListener('change', () => { open = false; layout(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && open && !wide()) setOpen(false); });

// 换到那一页，等它画好，再滑到那一处
let going = 0;
async function until(sel) {
  const me = ++going;
  for (let i = 0; i < 60; i++) {
    const el = document.querySelector(sel);
    if (el && me === going) return el;
    if (me !== going) return null;
    await new Promise(r => setTimeout(r, 50));
  }
  return null;
}
async function go(id) {
  if (!wide()) setOpen(false, false);
  if (id === 'today') { if (S.view === 'today') { hooks.today(); scrollTo({ top: 0, behavior: 'smooth' }); } else location.hash = 'today'; return; }
  const day = /^q\d$/.test(id) || id === 'voice';
  const page = day ? 'today' : 'review';
  const moved = S.view !== page;
  if (moved) location.hash = page;
  const el = await until(day ? '#quads' : '#' + id);
  if (!el) return;
  if (moved) await new Promise(r => setTimeout(r, 420));   // 等换页动画走完
  if (id === 'voice') { openVoice(); return; }
  if (day) { goQuad(+id[1]); spy(); return; }
  if (!moved) sfx('tap');
  const target = document.getElementById(id);
  if (id === 'sec-streak') scrollTo({ top: 0, behavior: 'smooth' }); else target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (target?.matches('.srow')) { target.classList.remove('ping'); void target.offsetWidth; target.classList.add('ping'); }
}
side.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.side === 'close') setOpen(false);
  else if (b.dataset.side === 'lang') hooks.lang();
  else if (b.dataset.to) go(b.dataset.to);
});

// 现在在哪里，就点亮哪一项
const SPY = ['sec-streak', 'sec-cal', 'sec-yinpu', 'sec-quad', 'sec-jar', 'sec-set'];
export function spy() {
  let cur = '';
  if (S.view === 'review') {
    cur = 'sec-streak';
    let best = -Infinity;
    for (const id of SPY) {
      const el = document.getElementById(id); if (!el) continue;
      const top = el.getBoundingClientRect().top;
      if (top < innerHeight * .35 && top > best + 1) { best = top; cur = id; }
    }
    if (scrollY > 10 && innerHeight + scrollY >= document.documentElement.scrollHeight - 4) cur = 'sec-set';
  } else if (matchMedia('(min-width: 900px)').matches) cur = S.date === todayStr() ? 'today' : '';
  else cur = 'q' + S.quad;
  side.querySelectorAll('[data-to]').forEach(b => { if (b.dataset.to === cur) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
}
let tick = 0;
addEventListener('scroll', () => { if (!tick) tick = requestAnimationFrame(() => { tick = 0; spy(); }); }, { passive: true, capture: true });
