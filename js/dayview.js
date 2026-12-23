// 「今日」：一天一页，四格
import { S, getDay, mutate, toast, modal, loadPhotos, photoSrc, transition, animateOut, bounce, flash } from './core.js';
import { QUADS, MEAL_KEYS, MOODS, filled, isSealed, filledCount, byTime } from './model.js';
import { esc, uid, nowHM, todayStr, addDays, compressImage } from './util.js';
import { t, qName, qSub, mealName, mealPh, moodName, dayTitle, daySub, listJoin } from './i18n.js';
import { sealSVG } from './seal.js';
import { DAILY_SEAL } from './streak.js';
import { ICON } from './icons.js';
import { sfx } from './sfx.js';
import { openVoice, setOnApplied } from './voice.js';
import { syncConfigured } from './store.js';
import { lsGet, lsSet } from './util.js';

let root = null;
const desktop = () => matchMedia('(min-width: 900px)').matches;

// —— 四格的内容 ——
const BODY = {
  meals(d) {
    return MEAL_KEYS.map(k => {
      const m = d.meals[k] || {};
      const name = mealName(k);
      const busy = S.uploading.has(d.date + ':' + k);
      const btn = m.photo ? ''
        : busy ? `<span class="addph busy" role="img" aria-label="${t('photo_busy')}">${ICON.camera}</span>`
        : S.store?.canPhoto ? `<label class="addph" title="${t('add_photo', { name })}">${ICON.camera}<span class="vh">${t('add_photo', { name })}</span><input class="vh" type="file" accept="image/*" data-photo-in="${k}"></label>` : '';
      const pol = m.photo ? `<div class="mp"><figure class="pol"><button class="pol-img" type="button" data-act="photo-view" data-slot="${k}" aria-label="${t('view_photo', { name })}"><img alt="${t('photo_alt', { name })}" data-photo="${esc(m.photo.id)}"></button><button class="pol-x" type="button" data-act="photo-del" data-slot="${k}" aria-label="${t('del_photo', { name })}">${ICON.x}</button></figure></div>` : '';
      return `<div class="meal" data-meal-row="${k}"><label class="mn" for="m-${k}">${name}</label><div class="mc"><textarea id="m-${k}" data-meal="${k}" rows="1" placeholder="${mealPh(k)}">${esc(m.text)}</textarea>${btn}</div>${pol}</div>`;
    }).join('');
  },
  timeline(d) {
    const items = [...d.timeline].sort(byTime);
    const isToday = d.date === todayStr();
    return `${items.length ? '' : `<p class="empty">${t('tl_empty')}</p>`}
<ol class="tl">${items.map(x => `<li data-id="${esc(x.id)}"><span class="tm"><span class="tmv">${esc(x.time || '--:--')}</span><input type="time" class="tl-time" value="${esc(x.time)}" aria-label="${t('tl_time')}"></span><i class="dot"></i><textarea class="tl-text" rows="1" aria-label="${t('tl_what')}" enterkeyhint="done">${esc(x.text)}</textarea><button class="icon-btn sm" type="button" data-act="tl-del" aria-label="${t('tl_del')}">${ICON.x}</button></li>`).join('')}</ol>
<form class="tl-add" id="tl-add"><span class="tm"><span class="tmv">${isToday ? nowHM() : '--:--'}</span><input type="time" id="tl-new-time" value="${isToday ? nowHM() : ''}" aria-label="${t('tl_new_time')}"></span><i class="dot hollow"></i><textarea id="tl-new-text" rows="1" placeholder="${t('tl_ph')}" autocomplete="off" enterkeyhint="done"></textarea><button class="btn sm" type="submit">${t('tl_add')}</button></form>`;
  },
  notes(d) {
    return `<form class="note-add" id="note-add"><textarea id="note-new" rows="3" placeholder="${t('notes_ph')}"></textarea><div class="row"><span class="hint">${t('notes_hint')}</span><button class="btn sm" type="submit">${t('notes_add')}</button></div></form>
<ul class="slips">${d.notes.map(n => `<li class="slip" data-id="${esc(n.id)}"><div class="slip-h"><time>${esc(n.time)}</time><button class="icon-btn sm" type="button" data-act="note-del" aria-label="${t('note_del')}">${ICON.x}</button></div><textarea class="note-text" rows="1" aria-label="${t('note_aria')}">${esc(n.text)}</textarea></li>`).join('')}</ul>`;
  },
  gratitude(d) {
    const g = d.gratitude.length ? d.gratitude : ['', '', ''];
    const ph = t('g_ph'), num = t('g_num');
    return `<p class="g-lead">${t('g_lead')}</p>
<ol class="g-list">${g.map((v, i) => `<li><span>${num[i]}</span><textarea class="g-item" rows="1" data-i="${i}" placeholder="${ph[i] || ''}" enterkeyhint="next" aria-label="${t('g_aria', { i })}">${esc(v)}</textarea></li>`).join('')}</ol>
${g.length < 5 ? `<button class="link" type="button" data-act="g-more">${ICON.plus}${t('g_more')}</button>` : ''}
<p class="g-foot">${t('g_foot')}</p>`;
  },
};

export function renderDay(el) {
  root = el;
  const d = getDay(S.date);
  const today = todayStr();
  const isToday = S.date === today;
  el.innerHTML = `<section class="day enter">
${S.readonly ? `<p class="ro-note">${t('readonly')}</p>` : ''}
<div class="dhead">
  <button class="icon-btn" type="button" data-act="prev" aria-label="${t('prev_day')}">${ICON.left}</button>
  <label class="date"><h1>${dayTitle(S.date)}</h1><p>${daySub(S.date, isToday)}</p><input type="date" id="pick-date" value="${S.date}" max="${today}" aria-label="${t('pick_date')}"></label>
  <button class="icon-btn" type="button" data-act="next" aria-label="${t('next_day')}" ${isToday ? 'disabled' : ''}>${ICON.right}</button>
  <div class="seal-mini" id="seal-mini"></div>
  <div class="moods" role="group" aria-label="${t('mood_aria')}"><span class="ml">${t('mood')}</span>${MOODS.map(m => `<button type="button" data-mood="${m}" aria-pressed="${d.mood === m}">${moodName(m)}</button>`).join('')}</div>
  <button class="voice-btn" type="button" data-act="voice" aria-label="${t('voice_aria')}">${ICON.mic}<span>${t('voice_btn')}</span></button>
</div>
${S.store?.kind === 'local' && syncConfigured() && !lsGet('tianji.nosyncbar', false) ? `<div class="sync-bar" id="sync-bar"><span>${t('sync_bar')}</span><button class="link" type="button" data-act="go-sync">${t('sync_bar_go')}</button><button class="icon-btn" type="button" data-act="sync-x" aria-label="${t('sync_bar_x')}">${ICON.x}</button></div>` : ''}
<div class="nudge" id="nudge" hidden></div>
<div class="quads" id="quads">
${QUADS.map((q, i) => `<article class="quad q-${q}" data-q="${q}" data-qi="${i}" style="--i:${i}" aria-label="${qName(q)}"><header class="qh">${ICON[q]}<h2>${qName(q)}</h2><em>${qSub(q)}</em><button class="qmic" type="button" data-act="voice" data-q="${q}" aria-label="${t('qmic', { name: qName(q) })}" title="${t('qmic', { name: qName(q) })}">${ICON.mic}</button></header><div class="qbody">${BODY[q](d)}</div></article>`).join('')}
<i class="vline" aria-hidden="true"></i><i class="hline" aria-hidden="true"></i>
<div class="seal-center"><div id="seal-center"></div></div>
</div>
<nav class="tian" aria-label="${qName('meals')} · ${qName('timeline')} · ${qName('notes')} · ${qName('gratitude')}">
  <button class="icon-btn" type="button" data-act="qprev" aria-label="${t('q_prev')}">${ICON.left}</button>
  <div class="tg">${QUADS.map((q, i) => `<button type="button" data-go="${i}" aria-label="${qName(q)}"></button>`).join('')}</div>
  <div class="tlabel" id="tlabel" aria-live="polite"></div>
  <button class="icon-btn" type="button" data-act="qnext" aria-label="${t('q_next')}">${ICON.right}</button>
  <button class="fab" type="button" data-act="voice" aria-label="${t('voice_aria')}">${ICON.mic}</button>
</nav>
</section>`;
  const sec = el.firstElementChild;
  bind(sec);
  afterBody(sec);
  S.chromeSig = null; S.labelQuad = null;
  updateChrome();
  const quads = sec.querySelector('#quads');
  if (!desktop() && S.quad) quads.scrollLeft = S.quad * quads.clientWidth;
  setTimeout(() => sec.classList.remove('enter'), 900);
}

function afterBody(scope) {
  scope.querySelectorAll('textarea').forEach(autosize);
  loadPhotos(scope);
}
function autosize(x) { x.style.height = 'auto'; x.style.height = x.scrollHeight + 2 + 'px'; }

export function rerender(q) {
  if (!root) return;
  const body = root.querySelector(`[data-q="${q}"] .qbody`);
  if (!body) return;
  body.innerHTML = BODY[q](getDay(S.date));
  afterBody(body);
}

// 别的设备改了这一天：没在编辑的格子才刷新
export function patchDay() {
  if (!root?.isConnected) return;
  const d = getDay(S.date);
  for (const q of QUADS) {
    const art = root.querySelector(`[data-q="${q}"]`);
    if (art && !art.contains(document.activeElement)) rerender(q);
  }
  root.querySelectorAll('[data-mood]').forEach(b => b.setAttribute('aria-pressed', String(d.mood === b.dataset.mood)));
  updateChrome();
}

// 说一说放进去之后：刷新并让变了的格子亮一下
setOnApplied(changed => {
  if (!root?.isConnected) return;
  for (const q of QUADS) if (changed.includes(q)) { rerender(q); flash(root.querySelector(`[data-q="${q}"]`)); }
  if (changed.includes('mood')) {
    const d = getDay(S.date);
    root.querySelectorAll('[data-mood]').forEach(b => { b.setAttribute('aria-pressed', String(d.mood === b.dataset.mood)); if (d.mood === b.dataset.mood) bounce(b); });
  }
  root.querySelectorAll('.tg button').forEach((b, i) => { if (changed.includes(QUADS[i])) bounce(b, 1.3); });
  updateChrome();
});

// 印章、田字导航、晚间提醒
export function updateChrome() {
  if (!root?.isConnected) return;
  const d = getDay(S.date);
  const sealed = isSealed(d);
  const just = S.justSealed === S.date;
  const sig = QUADS.map(q => filled[q](d) ? 1 : 0).join('') + (just ? 'j' : '');
  if (sig !== S.chromeSig) {
    S.chromeSig = sig;
    const left = 4 - filledCount(d);
    const html = sealed
      ? `${sealSVG(DAILY_SEAL.text, DAILY_SEAL.style, just ? 'stamp' : '')}${just ? '<i class="ripple"></i><i class="ripple r2"></i>' : ''}`
      : `<div class="prog" title="${t('prog', { n: left })}"><span class="pg">${QUADS.map(q => `<i class="${filled[q](d) ? 'on' : ''}"></i>`).join('')}</span><small>${t('prog', { n: left })}</small></div>`;
    for (const id of ['seal-mini', 'seal-center']) { const s = root.querySelector('#' + id); if (s) s.innerHTML = html; }
    if (just) {
      S.justSealed = null;
      const qs = root.querySelector('#quads');
      qs.classList.remove('thump'); void qs.offsetWidth; qs.classList.add('thump');
    }
    root.querySelectorAll('.tg button').forEach((b, i) => b.classList.toggle('on', filled[QUADS[i]](d)));
  }
  root.querySelectorAll('.tg button').forEach((b, i) => b.setAttribute('aria-current', String(i === S.quad)));
  const lab = root.querySelector('#tlabel');
  if (lab && S.labelQuad !== S.quad) {
    S.labelQuad = S.quad;
    lab.innerHTML = `<span>${qName(QUADS[S.quad])}<em>${qSub(QUADS[S.quad])}</em></span>`;
  }
  // 晚上还没盖章就提醒一下
  const nudge = root.querySelector('#nudge');
  const st = S.streak;
  const late = S.remind > 0 && new Date().getHours() >= S.remind;
  if (S.date === todayStr() && !sealed && late) {
    const miss = listJoin(QUADS.filter(q => !filled[q](d)).map(q => `「${qName(q)}」`));
    nudge.textContent = st.streak > 0 ? t('nudge_streak', { miss, n: st.streak + 1 }) : t('nudge_new', { miss });
    nudge.hidden = false;
  } else nudge.hidden = true;
}

function goDate(date) {
  if (!date || date > todayStr() || date === S.date) return;
  const dir = date < S.date ? 'prev' : 'next';
  sfx('flip');
  transition(() => { S.date = date; renderDay(root); }, dir);
}

export function goQuad(i, smooth = true) {
  i = Math.max(0, Math.min(3, i));
  if (i !== S.quad) sfx('tap');
  S.quad = i;
  const quads = root.querySelector('#quads');
  if (desktop()) quads.querySelector(`[data-qi="${i}"]`)?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
  else quads.scrollTo({ left: i * quads.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
  updateChrome();
}

function removeWithUndo(date, listKey, li, label) {
  const id = li.dataset.id;
  sfx('tear');
  animateOut(li, () => {
    let removed = null, idx = -1;
    mutate(date, d => { idx = d[listKey].findIndex(x => x.id === id); if (idx >= 0) removed = d[listKey].splice(idx, 1)[0]; });
    rerender(listKey);
    if (!removed) return;
    toast(label, {
      action: t('undo'), onAction: () => {
        mutate(date, d => { d[listKey].splice(Math.min(idx, d[listKey].length), 0, removed); if (listKey === 'timeline') d.timeline.sort(byTime); });
        if (S.date === date) { rerender(listKey); root.querySelector(`[data-id="${CSS.escape(id)}"]`)?.classList.add('new'); sfx('pop'); }
      },
    });
  });
}

async function handlePhoto(input) {
  const k = input.dataset.photoIn;
  const file = input.files?.[0];
  if (!file) return;
  const date = S.date;
  const key = date + ':' + k;
  S.uploading.add(key);
  rerender('meals');
  try {
    const blob = await compressImage(file);
    const ref = await S.store.upload(blob);
    mutate(date, d => { d.meals[k].photo = ref; });
    sfx('pop');
  } catch (e) {
    console.error(e);
    toast(t('photo_fail'));
  } finally {
    S.uploading.delete(key);
    if (S.date === date && root?.isConnected) {
      rerender('meals');
      root.querySelector(`[data-meal-row="${k}"] .pol`)?.classList.add('new');
    }
  }
}

function bind(sec) {
  sec.addEventListener('input', e => {
    const x = e.target, date = S.date;
    if (x.matches('[data-meal]')) { mutate(date, d => { d.meals[x.dataset.meal].text = x.value; }); autosize(x); }
    else if (x.matches('.tl-text')) { const id = x.closest('li').dataset.id; mutate(date, d => { const it = d.timeline.find(y => y.id === id); if (it) it.text = x.value; }); autosize(x); }
    else if (x.matches('.note-text')) { const id = x.closest('li').dataset.id; mutate(date, d => { const it = d.notes.find(y => y.id === id); if (it) it.text = x.value; }); autosize(x); }
    else if (x.matches('.g-item')) { const i = +x.dataset.i; mutate(date, d => { while (d.gratitude.length <= i) d.gratitude.push(''); d.gratitude[i] = x.value; }); autosize(x); }
    else if (x.id === 'note-new' || x.id === 'tl-new-text') autosize(x);
    if (x.type === 'time') x.previousElementSibling.textContent = x.value || '--:--';
  });

  sec.addEventListener('change', e => {
    const x = e.target;
    if (x.matches('[data-photo-in]')) handlePhoto(x);
    else if (x.matches('.tl-time')) {
      const id = x.closest('li').dataset.id;
      mutate(S.date, d => { const it = d.timeline.find(y => y.id === id); if (it) it.time = x.value; d.timeline.sort(byTime); });
      rerender('timeline');
    } else if (x.id === 'pick-date') goDate(x.value);
  });

  sec.addEventListener('click', async e => {
    if (e.target.matches?.('input[type=time]')) { try { e.target.showPicker(); } catch { /* 有的环境不让弹 */ } return; }
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const date = S.date;
    if (b.dataset.mood) {
      const m = b.dataset.mood;
      const d = mutate(date, x => { x.mood = x.mood === m ? '' : m; });
      sec.querySelectorAll('[data-mood]').forEach(x => x.setAttribute('aria-pressed', String(d.mood === x.dataset.mood)));
      bounce(b); sfx('tap');
      return;
    }
    if (b.dataset.go != null) { goQuad(+b.dataset.go); return; }
    switch (b.dataset.act) {
      case 'prev': goDate(addDays(date, -1)); break;
      case 'next': goDate(addDays(date, 1)); break;
      case 'qprev': goQuad(S.quad - 1); break;
      case 'qnext': goQuad(S.quad + 1); break;
      case 'go-sync': sfx('tap'); location.hash = 'review'; setTimeout(() => document.querySelector('.acct')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 500); break;
      case 'sync-x': lsSet('tianji.nosyncbar', true); animateOut(b.closest('.sync-bar'), () => b.closest('.sync-bar')?.remove()); break;
      case 'voice': sfx('tap'); openVoice(b.dataset.q ? { q: b.dataset.q } : {}); break;
      case 'tl-del': removeWithUndo(date, 'timeline', b.closest('li'), t('tl_deleted')); break;
      case 'note-del': removeWithUndo(date, 'notes', b.closest('li'), t('note_deleted')); break;
      case 'g-more': {
        mutate(date, d => { if (d.gratitude.length < 5) d.gratitude.push(''); });
        rerender('gratitude');
        const items = sec.querySelectorAll('.g-list li');
        const last = items[items.length - 1];
        last?.classList.add('new'); last?.querySelector('input')?.focus();
        sfx('pop');
        break;
      }
      case 'photo-view': {
        const ref = getDay(date).meals[b.dataset.slot]?.photo;
        const src = await photoSrc(ref);
        if (src) modal(`<figure class="lb" data-close><img src="${esc(src)}" alt="${t('photo_alt', { name: mealName(b.dataset.slot) })}"><figcaption>${mealName(b.dataset.slot)} · ${t('photo_close')}</figcaption></figure>`, { cls: 'lightbox' });
        break;
      }
      case 'photo-del': {
        const k = b.dataset.slot;
        const old = getDay(date).meals[k].photo;
        sfx('tear');
        animateOut(b.closest('.mp'), () => {
          mutate(date, d => { d.meals[k].photo = null; });
          rerender('meals');
          toast(t('photo_deleted'), {
            action: t('undo'),
            onAction: () => { mutate(date, d => { d.meals[k].photo = old; }); if (S.date === date) { rerender('meals'); root.querySelector(`[data-meal-row="${k}"] .pol`)?.classList.add('new'); } },
            onExpire: () => S.store.deletePhoto(old),
            ms: 5000,
          });
        });
        break;
      }
    }
  });

  sec.addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target, date = S.date;
    if (f.id === 'tl-add') {
      const text = f.querySelector('#tl-new-text').value.trim();
      const time = f.querySelector('#tl-new-time').value;
      if (!text) { f.querySelector('#tl-new-text').focus(); return; }
      const id = uid();
      mutate(date, d => { d.timeline.push({ id, time, text }); d.timeline.sort(byTime); });
      rerender('timeline');
      sec.querySelector(`.tl li[data-id="${CSS.escape(id)}"]`)?.classList.add('new');
      sec.querySelector('#tl-new-text')?.focus({ preventScroll: true });
      sfx('pop');
    } else if (f.id === 'note-add') {
      const ta = f.querySelector('#note-new');
      const text = ta.value.trim();
      if (!text) { ta.focus(); return; }
      mutate(date, d => { d.notes.unshift({ id: uid(), time: date === todayStr() ? nowHM() : '', text }); });
      rerender('notes');
      sec.querySelector('.slips .slip')?.classList.add('new');
      sfx('pop');
    }
  });

  sec.addEventListener('keydown', e => {
    const x = e.target;
    if (x.id === 'note-new' && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); x.form.requestSubmit(); }
    else if (x.matches('.g-item') && e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      const items = [...sec.querySelectorAll('.g-item')]; const next = items[items.indexOf(x) + 1];
      next ? next.focus() : x.blur();
    } else if (x.matches('.tl-text') && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); x.blur(); }
    else if (x.id === 'tl-new-text' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); x.form.requestSubmit(); }
  });

  const quads = sec.querySelector('#quads');
  quads.addEventListener('scroll', () => {
    if (desktop()) return;
    const i = Math.round(quads.scrollLeft / Math.max(1, quads.clientWidth));
    if (i !== S.quad) { S.quad = i; updateChrome(); }
  }, { passive: true });
}

// 方向键翻格（手机布局、没在打字时）
addEventListener('keydown', e => {
  if (S.view !== 'today' || !root?.isConnected || desktop() || !document.getElementById('modal').hidden) return;
  if (e.target.closest?.('input, textarea, select')) return;
  if (e.key === 'ArrowRight') goQuad(S.quad + 1);
  else if (e.key === 'ArrowLeft') goQuad(S.quad - 1);
});
