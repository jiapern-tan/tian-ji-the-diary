// 「今日」：一天一页，四格
import { S, getDay, mutate, toast, modal, loadPhotos, photoSrc } from './core.js';
import { MEALS, QUADS, QINFO, MOODS, filled, isSealed, filledCount, byTime } from './model.js';
import { esc, uid, nowHM, todayStr, addDays, parseYmd, cnNum, cnDayOfMonth, cnYear, WEEK, compressImage } from './util.js';
import { sealSVG } from './seal.js';
import { DAILY_SEAL } from './streak.js';
import { ICON } from './icons.js';

let root = null;
const desktop = () => matchMedia('(min-width: 900px)').matches;
const GPH = ['一顿好吃的饭', '一个人', '一件小事', '', ''];
const GNUM = '一二三四五';

// —— 四格的内容 ——
const BODY = {
  meals(d) {
    return MEALS.map(([k, name, ph]) => {
      const m = d.meals[k] || {};
      const busy = S.uploading.has(d.date + ':' + k);
      const btn = m.photo ? ''
        : busy ? `<span class="addph busy" role="img" aria-label="照片冲洗中">${ICON.camera}</span>`
        : S.store?.canPhoto ? `<label class="addph" title="加一张照片">${ICON.camera}<span class="vh">给${name}加一张照片</span><input class="vh" type="file" accept="image/*" data-photo-in="${k}"></label>` : '';
      const pol = m.photo ? `<div class="mp"><figure class="pol"><button class="pol-img" type="button" data-act="photo-view" data-slot="${k}" aria-label="看${name}的大图"><img alt="${name}的照片" data-photo="${esc(m.photo.id)}"></button><button class="pol-x" type="button" data-act="photo-del" data-slot="${k}" aria-label="删掉${name}的照片">${ICON.x}</button></figure></div>` : '';
      return `<div class="meal"><label class="mn" for="m-${k}">${name}</label><div class="mc"><textarea id="m-${k}" data-meal="${k}" rows="1" placeholder="${ph}">${esc(m.text)}</textarea>${btn}</div>${pol}</div>`;
    }).join('');
  },
  timeline(d) {
    const items = [...d.timeline].sort(byTime);
    const isToday = d.date === todayStr();
    return `${items.length ? '' : '<p class="empty">这一天是怎么过的？从起床开始记吧。</p>'}
<ol class="tl">${items.map(t => `<li data-id="${esc(t.id)}"><span class="tm"><span class="tmv">${esc(t.time || '--:--')}</span><input type="time" class="tl-time" value="${esc(t.time)}" aria-label="时间"></span><i class="dot"></i><input class="tl-text" value="${esc(t.text)}" aria-label="做了什么" enterkeyhint="done"><button class="icon-btn sm" type="button" data-act="tl-del" aria-label="删掉这一条">${ICON.x}</button></li>`).join('')}</ol>
<form class="tl-add" id="tl-add"><span class="tm"><span class="tmv">${isToday ? nowHM() : '--:--'}</span><input type="time" id="tl-new-time" value="${isToday ? nowHM() : ''}" aria-label="新一条的时间"></span><i class="dot hollow"></i><input id="tl-new-text" placeholder="刚刚做了什么？" autocomplete="off" enterkeyhint="done"><button class="btn sm" type="submit">记下</button></form>`;
  },
  notes(d) {
    return `<form class="note-add" id="note-add"><textarea id="note-new" rows="3" placeholder="想到什么写什么。这里只有你。"></textarea><div class="row"><span class="hint">Ctrl / ⌘ + Enter 也能贴上</span><button class="btn sm" type="submit">贴上</button></div></form>
<ul class="slips">${d.notes.map(n => `<li class="slip" data-id="${esc(n.id)}"><div class="slip-h"><time>${esc(n.time)}</time><button class="icon-btn sm" type="button" data-act="note-del" aria-label="撕掉这张">${ICON.x}</button></div><textarea class="note-text" rows="1" aria-label="碎碎念">${esc(n.text)}</textarea></li>`).join('')}</ul>`;
  },
  gratitude(d) {
    const g = d.gratitude.length ? d.gratitude : ['', '', ''];
    return `<p class="g-lead">今天，我感谢——</p>
<ol class="g-list">${g.map((v, i) => `<li><span>${GNUM[i]}</span><input class="g-item" data-i="${i}" value="${esc(v)}" placeholder="${GPH[i]}" enterkeyhint="next" aria-label="第${GNUM[i]}件感谢的事"></li>`).join('')}</ol>
${g.length < 5 ? `<button class="link" type="button" data-act="g-more">${ICON.plus}再写一件</button>` : ''}
<p class="g-foot">写一件也算。写下来，就会多留意一点。</p>`;
  },
};

export function renderDay(el) {
  root = el;
  const d = getDay(S.date);
  const dt = parseYmd(S.date);
  const today = todayStr();
  const isToday = S.date === today;
  el.innerHTML = `<section class="day">
<div class="dhead">
  <button class="icon-btn" type="button" data-act="prev" aria-label="前一天">${ICON.left}</button>
  <label class="date"><h1>${cnNum(dt.getMonth() + 1)}月${cnDayOfMonth(dt.getDate())}日</h1><p>${cnYear(dt.getFullYear())} · 星期${WEEK[dt.getDay()]}${isToday ? ' · 今天' : ''}</p><input type="date" id="pick-date" value="${S.date}" max="${today}" aria-label="换一天"></label>
  <button class="icon-btn" type="button" data-act="next" aria-label="后一天" ${isToday ? 'disabled' : ''}>${ICON.right}</button>
  <div class="seal-mini" id="seal-mini"></div>
  <div class="moods" role="group" aria-label="心情天气"><span class="ml">心情</span>${MOODS.map(m => `<button type="button" data-mood="${m}" aria-pressed="${d.mood === m}">${m}</button>`).join('')}</div>
</div>
<div class="nudge" id="nudge" hidden></div>
<div class="quads" id="quads">
${QUADS.map((q, i) => `<article class="quad q-${q}" data-q="${q}" data-qi="${i}" aria-label="${QINFO[q].name}"><header class="qh">${ICON[q]}<h2>${QINFO[q].name}</h2><em>${QINFO[q].en}</em></header><div class="qbody">${BODY[q](d)}</div></article>`).join('')}
<i class="vline" aria-hidden="true"></i><i class="hline" aria-hidden="true"></i>
<div class="seal-center"><div id="seal-center"></div></div>
</div>
<nav class="tian" aria-label="四格">
  <button class="icon-btn" type="button" data-act="qprev" aria-label="上一格">${ICON.left}</button>
  <div class="tg">${QUADS.map((q, i) => `<button type="button" data-go="${i}" aria-label="${QINFO[q].name}"></button>`).join('')}</div>
  <div class="tlabel" id="tlabel" aria-live="polite"></div>
  <button class="icon-btn" type="button" data-act="qnext" aria-label="下一格">${ICON.right}</button>
</nav>
</section>`;
  const sec = el.firstElementChild;
  bind(sec);
  afterBody(sec);
  S.chromeSig = null;
  updateChrome();
  const quads = sec.querySelector('#quads');
  if (!desktop() && S.quad) requestAnimationFrame(() => { quads.scrollLeft = S.quad * quads.clientWidth; });
}

function afterBody(scope) {
  scope.querySelectorAll('textarea').forEach(autosize);
  loadPhotos(scope);
}
function autosize(t) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; }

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

// 印章、田字导航、晚间提醒
export function updateChrome() {
  if (!root?.isConnected) return;
  const d = getDay(S.date);
  const sealed = isSealed(d);
  const sig = QUADS.map(q => filled[q](d) ? 1 : 0).join('') + (S.justSealed === S.date ? 'j' : '');
  if (sig !== S.chromeSig) {
    S.chromeSig = sig;
    const anim = S.justSealed === S.date ? 'stamp' : '';
    const left = 4 - filledCount(d);
    const html = sealed
      ? sealSVG(DAILY_SEAL.text, DAILY_SEAL.style, anim)
      : `<div class="prog" title="还差 ${left} 格"><span class="pg">${QUADS.map(q => `<i class="${filled[q](d) ? 'on' : ''}"></i>`).join('')}</span><small>还差 ${left} 格</small></div>`;
    for (const id of ['seal-mini', 'seal-center']) { const s = root.querySelector('#' + id); if (s) s.innerHTML = html; }
    if (anim) S.justSealed = null;
    root.querySelectorAll('.tg button').forEach((b, i) => b.classList.toggle('on', filled[QUADS[i]](d)));
  }
  root.querySelectorAll('.tg button').forEach((b, i) => b.setAttribute('aria-current', String(i === S.quad)));
  const lab = root.querySelector('#tlabel');
  if (lab) lab.innerHTML = `${QINFO[QUADS[S.quad]].name}<em>${QINFO[QUADS[S.quad]].en}</em>`;
  // 晚上还没盖章就提醒一下
  const nudge = root.querySelector('#nudge');
  const st = S.streak;
  const late = new Date().getHours() >= S.remind && S.remind > 0;
  if (S.date === todayStr() && !sealed && late) {
    const miss = QUADS.filter(q => !filled[q](d)).map(q => `「${QINFO[q].name}」`).join('');
    nudge.textContent = st.streak > 0
      ? `夜深了，还差${miss}。盖完章，就是连续 ${st.streak + 1} 日。`
      : `夜深了，还差${miss}。写完四格，盖下今天这一枚。`;
    nudge.hidden = false;
  } else nudge.hidden = true;
}

function goDate(date) {
  if (!date || date > todayStr()) return;
  S.date = date;
  renderDay(root);
}

function goQuad(i, smooth = true) {
  i = Math.max(0, Math.min(3, i));
  S.quad = i;
  const quads = root.querySelector('#quads');
  if (desktop()) {
    quads.querySelector(`[data-qi="${i}"]`)?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
  } else {
    quads.scrollTo({ left: i * quads.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
  }
  updateChrome();
}

function removeWithUndo(date, listKey, id, label) {
  let removed = null, idx = -1;
  mutate(date, d => { idx = d[listKey].findIndex(x => x.id === id); if (idx >= 0) removed = d[listKey].splice(idx, 1)[0]; });
  rerender(listKey);
  if (!removed) return;
  toast(label, {
    action: '撤销', onAction: () => {
      mutate(date, d => { d[listKey].splice(Math.min(idx, d[listKey].length), 0, removed); });
      if (S.date === date) rerender(listKey);
    },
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
  } catch (e) {
    console.error(e);
    toast('照片没存上，再试一次？');
  } finally {
    S.uploading.delete(key);
    if (S.date === date && root?.isConnected) rerender('meals');
  }
}

function bind(sec) {
  sec.addEventListener('input', e => {
    const t = e.target, date = S.date;
    if (t.matches('[data-meal]')) { mutate(date, d => { d.meals[t.dataset.meal].text = t.value; }); autosize(t); }
    else if (t.matches('.tl-text')) { const id = t.closest('li').dataset.id; mutate(date, d => { const it = d.timeline.find(x => x.id === id); if (it) it.text = t.value; }); }
    else if (t.matches('.note-text')) { const id = t.closest('li').dataset.id; mutate(date, d => { const it = d.notes.find(x => x.id === id); if (it) it.text = t.value; }); autosize(t); }
    else if (t.matches('.g-item')) { const i = +t.dataset.i; mutate(date, d => { while (d.gratitude.length <= i) d.gratitude.push(''); d.gratitude[i] = t.value; }); }
    else if (t.id === 'note-new') autosize(t);
    if (t.type === 'time') t.previousElementSibling.textContent = t.value || '--:--';
  });

  sec.addEventListener('change', e => {
    const t = e.target;
    if (t.matches('[data-photo-in]')) handlePhoto(t);
    else if (t.matches('.tl-time')) {
      const id = t.closest('li').dataset.id;
      mutate(S.date, d => { const it = d.timeline.find(x => x.id === id); if (it) it.time = t.value; d.timeline.sort(byTime); });
      rerender('timeline');
    } else if (t.id === 'pick-date') goDate(t.value);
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
      return;
    }
    if (b.dataset.go != null) { goQuad(+b.dataset.go); return; }
    switch (b.dataset.act) {
      case 'prev': goDate(addDays(date, -1)); break;
      case 'next': goDate(addDays(date, 1)); break;
      case 'qprev': goQuad(S.quad - 1); break;
      case 'qnext': goQuad(S.quad + 1); break;
      case 'tl-del': removeWithUndo(date, 'timeline', b.closest('li').dataset.id, '删掉了一条时间轴'); break;
      case 'note-del': removeWithUndo(date, 'notes', b.closest('li').dataset.id, '撕掉了一张碎碎念'); break;
      case 'g-more': {
        mutate(date, d => { if (d.gratitude.length < 5) d.gratitude.push(''); });
        rerender('gratitude');
        const items = sec.querySelectorAll('.g-item'); items[items.length - 1]?.focus();
        break;
      }
      case 'photo-view': {
        const ref = getDay(date).meals[b.dataset.slot]?.photo;
        const src = await photoSrc(ref);
        if (src) modal(`<figure class="lb" data-close><img src="${esc(src)}" alt="照片"><figcaption>${MEALS.find(m => m[0] === b.dataset.slot)[1]} · 点一下关上</figcaption></figure>`);
        break;
      }
      case 'photo-del': {
        const k = b.dataset.slot;
        const old = getDay(date).meals[k].photo;
        mutate(date, d => { d.meals[k].photo = null; });
        rerender('meals');
        toast('照片删掉了', {
          action: '撤销',
          onAction: () => { mutate(date, d => { d.meals[k].photo = old; }); if (S.date === date) rerender('meals'); },
          onExpire: () => S.store.deletePhoto(old),
          ms: 5000,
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
      mutate(date, d => { d.timeline.push({ id: uid(), time, text }); d.timeline.sort(byTime); });
      rerender('timeline');
      sec.querySelector('#tl-new-text')?.focus({ preventScroll: true });
    } else if (f.id === 'note-add') {
      const ta = f.querySelector('#note-new');
      const text = ta.value.trim();
      if (!text) { ta.focus(); return; }
      mutate(date, d => { d.notes.unshift({ id: uid(), time: date === todayStr() ? nowHM() : '', text }); });
      rerender('notes');
    }
  });

  sec.addEventListener('keydown', e => {
    const t = e.target;
    if (t.id === 'note-new' && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); t.form.requestSubmit(); }
    else if (t.matches('.g-item') && e.key === 'Enter') {
      e.preventDefault();
      const items = [...sec.querySelectorAll('.g-item')]; const next = items[items.indexOf(t) + 1];
      next ? next.focus() : t.blur();
    } else if (t.matches('.tl-text') && e.key === 'Enter') { e.preventDefault(); t.blur(); }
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
  if (S.view !== 'today' || !root?.isConnected || desktop()) return;
  if (e.target.closest?.('input, textarea, select')) return;
  if (e.key === 'ArrowRight') goQuad(S.quad + 1);
  else if (e.key === 'ArrowLeft') goQuad(S.quad - 1);
});
