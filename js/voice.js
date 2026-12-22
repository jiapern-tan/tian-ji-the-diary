// 说一说：录音 → 文字 →（自动分好 或 指定放进哪一格哪一行）
// 自动分好的结果先给你看：字可以改、位置可以换、不要的勾掉，确认后才放进去。
import { S, getDay, mutate, toast, modal } from './core.js';
import { t, getLang, qName, mealName, moodName } from './i18n.js';
import { sortWithClaude, sortWithApi, sortWithGemini, sortByKeywords } from './parse.js';
import { recMic, gkey, canRecord } from './listen.js';
import { sfx } from './sfx.js';
import { esc, uid, nowHM, todayStr, lsGet, lsSet } from './util.js';
import { byTime, MEAL_KEYS, MOODS } from './model.js';
import { ICON } from './icons.js';

let onApplied = () => {};
export const setOnApplied = f => { onApplied = f; };

const VLANGS = [['zh', '中文', 'zh', 'zh-CN'], ['en', 'English', 'en', 'en-US'], ['ms', 'Melayu', 'ms', 'ms-MY']];
const vlang = () => lsGet('tianji.vlang', null) || (getLang() === 'en' ? 'en' : 'zh');

// —— 录音来源：Claude 的听写，或者普通网址下浏览器自带的语音识别 ——
function claudeMic(d) {
  let unsubs = [];
  return {
    start(h) {
      if (!unsubs.length) unsubs = [
        d.onFinal(({ text }) => h.final(text)),
        d.onPartial(({ text }) => h.partial(text)),
        d.onState(({ state, reason }) => h.state(state, reason)),
      ];
      const code = VLANGS.find(l => l[0] === vlang())?.[2] || 'zh';
      d.start({ language: code }).catch(e => h.error(e?.code, true));
    },
    stop() { return d.stop().catch(() => {}); },
    active: () => d.active(),
    dispose() { unsubs.forEach(u => u()); unsubs = []; },
  };
}
function webMic() {
  const SR = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
  if (!SR || globalThis.claude) return null;
  let rec = null, on = false;
  return {
    start(h) {
      rec = new SR();
      rec.lang = VLANGS.find(l => l[0] === vlang())?.[3] || 'zh-CN';
      rec.continuous = true; rec.interimResults = true;
      rec.onstart = () => { on = true; h.state('listening'); };
      rec.onresult = e => {
        let interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) h.final(r[0].transcript); else interim += r[0].transcript;
        }
        h.partial(interim);
      };
      rec.onerror = e => { if (e.error !== 'no-speech' && e.error !== 'aborted') h.error(e.error === 'not-allowed' ? 'not_granted' : e.error === 'language-not-supported' ? 'unavailable' : 'upstream_error', true); };
      rec.onend = () => { on = false; h.partial(''); h.state('idle', 'stopped'); };
      h.state('starting');
      try { rec.start(); } catch { h.error('upstream_error'); }
    },
    stop() { rec?.stop(); },
    active: () => on,
    dispose() { try { rec?.abort(); } catch { /* 已经停了 */ } },
  };
}
const getMic = () => (S.micDenied ? null : S.caps.dictation ? claudeMic(S.caps.dictation) : gkey() && canRecord() ? recMic() : webMic());

// —— 放到哪里：每一格的"行" ——
const clip = (s, n = 14) => { const x = String(s || '').replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n) + '…' : x; };
function rowsFor(q, d) {
  if (q === 'meals') return MEAL_KEYS.map(k => ({ id: k, label: mealName(k) }));
  if (q === 'timeline') return [{ id: 'new', label: t('v_new_tl') }, ...[...d.timeline].sort(byTime).filter(x => x.text.trim()).map(x => ({ id: x.id, label: `${x.time || '—'} ${clip(x.text)}` }))];
  if (q === 'notes') return [{ id: 'new', label: t('v_new_note') }, ...d.notes.filter(x => x.text.trim()).map(x => ({ id: x.id, label: clip(x.text) }))];
  if (q === 'gratitude') { const g = d.gratitude.length ? d.gratitude : ['', '', '']; return g.map((v, i) => ({ id: String(i), label: v.trim() ? `${t('g_num')[i]} · ${clip(v, 10)}` : t('v_line', { i }) })); }
  return [];
}
const defaultRow = (q, d) => {
  if (q === 'meals') { const h = new Date().getHours(); return h < 11 ? 'breakfast' : h < 15 ? 'lunch' : h < 17 ? 'snack' : 'dinner'; }
  if (q === 'gratitude') { const i = d.gratitude.findIndex(v => !v.trim()); return String(i >= 0 ? i : Math.min(d.gratitude.length, 4)); }
  return 'new';
};
const joiner = (a, b) => (/[\u3400-\u9fff]/.test(a + b) ? '，' : ', ');

export function openVoice(preset = {}) {
  const date = S.date;
  let mic = getMic();
  let abort = null;
  let text = '';
  const day0 = getDay(date);
  let target = { q: preset.q || 'auto', row: preset.row || (preset.q ? defaultRow(preset.q, day0) : '') };
  let tlTime = date === todayStr() ? nowHM() : '';

  const { el, close } = modal(`<div class="voice">
  <h3>${t('v_title')}</h3>
  <p class="vs">${t('v_sub')}</p>
  <div id="v-stage"></div>
</div>`, { cls: 'sheet-voice', onClose: () => { mic?.stop(); mic?.dispose(); abort?.abort(); } });
  const stage = el.querySelector('#v-stage');

  // —— 第一步：选语言、选放哪里、说 ——
  function talk() {
    const d = getDay(date);
    const rows = target.q === 'auto' ? [] : rowsFor(target.q, d);
    const direct = target.q !== 'auto';
    stage.innerHTML = `<div class="v-talk">
  <div class="v-opts">
    ${mic?.mixed ? `<div class="v-opt"><span class="v-ol">${t('v_lang')}</span><span class="v-mixed">${ICON.sparkle}${t('v_mixed')}</span></div>` : `<div class="v-opt"><span class="v-ol">${t('v_lang')}</span><div class="chips" role="group" aria-label="${t('v_lang')}">${VLANGS.map(([k, n]) => `<button type="button" class="chip" data-vlang="${k}" aria-pressed="${vlang() === k}">${n}</button>`).join('')}</div></div>${globalThis.claude ? '' : `<p class="v-onelang">${t('v_onelang')} <button type="button" class="link" data-act="go-gkey">${t('v_onelang_go')}</button></p>`}`}
    <div class="v-opt"><span class="v-ol">${t('v_target')}</span><div class="chips" role="group" aria-label="${t('v_target')}">
      <button type="button" class="chip" data-tq="auto" aria-pressed="${target.q === 'auto'}">${ICON.sparkle}${t('v_auto')}</button>
      ${['meals', 'timeline', 'notes', 'gratitude'].map(q => `<button type="button" class="chip" data-tq="${q}" aria-pressed="${target.q === q}">${qName(q)}</button>`).join('')}
    </div></div>
    ${rows.length ? `<div class="v-opt v-rows"><span class="v-ol"></span><div class="chips" role="group">${rows.map(r => `<button type="button" class="chip sub" data-trow="${esc(r.id)}" aria-pressed="${target.row === r.id}">${esc(r.label)}</button>`).join('')}
      ${target.q === 'timeline' && target.row === 'new' ? `<span class="tm chip-time"><span class="tmv">${tlTime || '--:--'}</span><input type="time" id="v-time" value="${tlTime}" aria-label="${t('tl_new_time')}"></span>` : ''}</div></div>` : ''}
  </div>
  ${mic ? `<button class="mic" type="button" data-act="mic" aria-label="${t('v_start')}"><span class="ring"></span><span class="ring r2"></span>${ICON.mic}</button>
  <p class="v-state" aria-live="polite">${t('v_idle')}</p>
  <div class="eq" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>`
    : `<p class="v-kb">${ICON.mic}<span>${t('v_kb_hint')}</span></p>`}
  <button class="btn ghost sm" type="button" data-act="retry" ${mic?.hasKept?.() ? '' : 'hidden'}>${t('v_retry')}</button>
  <div class="v-text"><textarea id="v-text" rows="4" placeholder="${t('v_ph')}" ${mic ? '' : 'data-autofocus'}>${esc(text)}</textarea><p class="v-partial" aria-live="polite"></p></div>
  <div class="v-btns"><button class="btn ghost" type="button" data-close>${t('v_cancel')}</button><button class="btn" type="button" data-act="go">${direct ? t('v_put') : ICON.sparkle + t('v_sort')}</button></div>
</div>`;
    const ta = stage.querySelector('#v-text');
    const part = stage.querySelector('.v-partial');
    const btn = stage.querySelector('[data-act="mic"]');
    const stateEl = stage.querySelector('.v-state');
    const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, 320) + 'px'; };
    grow();
    ta.addEventListener('input', () => { text = ta.value; grow(); });
    const h = {
      final(s) { ta.value = ta.value ? ta.value + (mic?.mixed ? '\n' : '') + s : s.trimStart(); text = ta.value; grow(); ta.scrollTop = ta.scrollHeight; },
      partial(s) { part.textContent = s; },
      tick(s) { if (stateEl?.isConnected) stateEl.textContent = `${t('v_listening')} ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; },
      state(st, reason) {
        if (!btn?.isConnected) return;
        const busy = st === 'writing';
        btn.disabled = busy; stage.querySelector('[data-act="go"]').disabled = busy;
        stage.querySelectorAll('.v-opts button').forEach(x => { x.disabled = busy || (mic?.mixed && st === 'listening'); });
        stage.querySelector('[data-act="retry"]').hidden = !(st === 'idle' && mic?.hasKept?.());
        if (busy) { btn.classList.remove('on'); btn.classList.add('starting'); stage.querySelector('.eq')?.classList.remove('on'); stateEl.textContent = t('v_writing'); sfx('micOff'); return; }
        const on = st === 'listening' || st === 'starting';
        btn.classList.toggle('on', st === 'listening');
        btn.classList.toggle('starting', st === 'starting');
        btn.setAttribute('aria-label', on ? t('v_stop') : t('v_start'));
        stage.querySelector('.eq')?.classList.toggle('on', st === 'listening');
        stateEl.textContent = st === 'listening' ? t('v_listening') : st === 'starting' ? t('v_starting') : st === 'finishing' ? '…' : t('v_idle');
        if (st === 'idle' && (reason === 'stopped' || reason === 'viewer_stopped')) sfx('micOff');
        if (st === 'idle' && reason && !['stopped', 'viewer_stopped', 'hidden'].includes(reason)) h.error(reason);
      },
      error(code, withLang) {
        if (!code || code === 'stopped' || code === 'dismissed') return;
        if (code === h.lastCode && Date.now() - h.lastAt < 1500) return;   // 同一个错误，状态和 start() 会各报一次
        h.lastCode = code; h.lastAt = Date.now();
        if (code === 'not_granted') { S.micDenied = true; toast(t('v_mic_denied'), { ms: 5000 }); mic?.dispose(); mic = null; talk(); return; }
        if (code === 'unavailable') { toast(withLang ? t('v_lang_unavail') : t('v_mic_fail'), { ms: 5000 }); return; }
        if (code === 'cancelled') return;
        if (mic?.mixed) { toast(t(code === 'silent' ? 'v_silent' : code === 'bad_key' ? 'g_bad' : code === 'rate_limited' ? 'v_g_limit' : 'v_g_fail'), { ms: 6000 }); return; }
        toast(code === 'rate_limited' ? t('v_mic_busy') : t('v_mic_fail'));
      },
    };
    btn?.addEventListener('click', () => {
      if (mic.active()) { mic.stop(); return; }
      sfx('micOn');
      mic.start(h);   // 必须直接在点击里开始，不能先 await
    });
    stage.querySelector('[data-act="retry"]').addEventListener('click', () => mic?.retry?.(h));
    stage.querySelector('.v-opts').addEventListener('click', async e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.act === 'go-gkey') { close(); location.hash = 'review'; setTimeout(() => document.querySelector('#gkey-row')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 600); return; }
      if (b.dataset.vlang) {
        lsSet('tianji.vlang', b.dataset.vlang); sfx('tap');
        stage.querySelectorAll('[data-vlang]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        if (mic?.active()) { await mic.stop(); }
        return;
      }
      if (b.dataset.tq) {
        sfx('tap');
        target = { q: b.dataset.tq, row: b.dataset.tq === 'auto' ? '' : (target.q === b.dataset.tq ? target.row : defaultRow(b.dataset.tq, getDay(date))) };
        text = ta.value; talk(); return;
      }
      if (b.dataset.trow != null) { sfx('tap'); target.row = b.dataset.trow; text = ta.value; talk(); }
    });
    stage.querySelector('#v-time')?.addEventListener('input', e => { tlTime = e.target.value; e.target.previousElementSibling.textContent = tlTime || '--:--'; });
    stage.querySelector('#v-time')?.addEventListener('click', e => { try { e.target.showPicker(); } catch { /* 不让弹也没关系 */ } });
    stage.querySelector('[data-act="go"]').addEventListener('click', async () => {
      const was = mic?.active();
      if (was) await mic.stop();
      if (!ta.isConnected || (was && mic?.hasKept?.())) return;   // 关掉了，或者这段还没写成文字
      const raw = ta.value.trim();
      text = raw;
      if (!raw) { toast(t('v_empty')); ta.focus(); return; }
      if (direct) putDirect(raw); else sortIt(raw);
    });
  }

  // —— 指定位置：直接放进去 ——
  function putDirect(raw) {
    const q = target.q, row = target.row;
    const stamp = date === todayStr() ? nowHM() : '';
    let where = qName(q);
    mutate(date, d => {
      if (q === 'meals') {
        const m = d.meals[row]; m.text = m.text.trim() ? m.text.trim() + joiner(m.text, raw) + raw : raw; where = mealName(row);
      } else if (q === 'timeline') {
        if (row === 'new') d.timeline.push({ id: uid(), time: tlTime, text: raw });
        else { const it = d.timeline.find(x => x.id === row); if (it) it.text = it.text.trim() ? it.text.trim() + joiner(it.text, raw) + raw : raw; else d.timeline.push({ id: uid(), time: tlTime, text: raw }); }
        d.timeline.sort(byTime);
      } else if (q === 'notes') {
        if (row === 'new') d.notes.unshift({ id: uid(), time: stamp, text: raw });
        else { const it = d.notes.find(x => x.id === row); if (it) it.text = it.text.trim() ? it.text.trim() + '\n' + raw : raw; else d.notes.unshift({ id: uid(), time: stamp, text: raw }); }
      } else if (q === 'gratitude') {
        const i = Math.max(0, Math.min(4, +row || 0));
        while (d.gratitude.length <= i) d.gratitude.push('');
        d.gratitude[i] = d.gratitude[i].trim() ? d.gratitude[i].trim() + joiner(d.gratitude[i], raw) + raw : raw;
        where = `${qName(q)} · ${t('v_line', { i })}`;
      }
    });
    close();
    sfx('done');
    toast(t('v_put_done', { where }));
    onApplied([q]);
  }

  // —— 自动分好 ——
  async function sortIt(raw) {
    stage.innerHTML = `<div class="v-sorting" aria-live="polite"><div class="sk"><i></i><i></i><i></i><i></i></div><p>${ICON.sparkle}${t('v_sorting')}</p><button class="btn ghost sm" type="button" data-act="stop">${t('v_stop_sort')}</button></div>`;
    abort = new AbortController();
    stage.querySelector('[data-act="stop"]').onclick = () => abort.abort();
    const ctx = { date, now: nowHM(), lang: getLang(), signal: abort.signal };
    const key = !globalThis.claude && lsGet('tianji.akey', '');
    let res, note = '';
    try {
      if (S.caps.sample) res = await sortWithClaude(S.caps.sample, raw, ctx);
      else if (key) res = await sortWithApi(key, raw, ctx);
      else if (gkey()) res = await sortWithGemini(gkey(), raw, ctx);
      else { await new Promise(r => setTimeout(r, 450)); res = sortByKeywords(raw); note = t('v_simple'); }
    } catch (e) {
      if (e?.code === 'cancelled' || abort.signal.aborted) { talk(); return; }
      console.warn('整理失败', e);
      if (e?.code === 'not_granted' || e?.code === 'sampling_disabled') { S.caps.sample = null; note = t('v_ai_denied'); }
      else if (e?.code === 'bad_key') note = t('ai_bad_key');
      else note = e?.code === 'rate_limited' ? t('v_ai_limit') : t('v_ai_fail');
      res = sortByKeywords(raw);
    }
    if (!el.isConnected) return;
    results(res, note);
  }

  // —— 结果：可以改字、改时间、改放的位置 ——
  const DESTS = () => [...MEAL_KEYS.map(k => ['meal:' + k, `${qName('meals')} · ${mealName(k)}`]), ['timeline', qName('timeline')], ['notes', qName('notes')], ['gratitude', qName('gratitude')]];
  function results(res, note) {
    const items = [];
    for (const k of MEAL_KEYS) if (res.meals[k]) items.push({ dest: 'meal:' + k, text: res.meals[k] });
    res.timeline.forEach(x => items.push({ dest: 'timeline', time: x.time, text: x.text }));
    res.notes.forEach(x => items.push({ dest: 'notes', text: x }));
    res.gratitude.forEach(x => items.push({ dest: 'gratitude', text: x }));
    if (!items.length && !res.mood) {
      stage.innerHTML = `<div class="v-empty"><p>${t('v_nothing')}</p><div class="v-btns"><button class="btn" type="button" data-act="back">${t('v_back')}</button></div></div>`;
      stage.querySelector('[data-act="back"]').onclick = talk;
      return;
    }
    const opts = sel => DESTS().map(([v, n]) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${esc(n)}</option>`).join('');
    stage.innerHTML = `<div class="v-res">
  ${note ? `<p class="v-note">${esc(note)}</p>` : ''}
  <p class="v-rh">${t('v_res_hint')}</p>
  ${res.mood ? `<div class="vr weather" style="--i:0"><label class="vchk"><input type="checkbox" checked data-k="mood"><span class="ck" aria-hidden="true"></span><span class="vh">${t('v_mood')}</span></label><span class="vlab">${t('v_mood')}</span><select class="vsel" id="v-weather" aria-label="${t('v_mood')}">${MOODS.map(m => `<option value="${m}" ${m === res.mood ? 'selected' : ''}>${moodName(m)}</option>`).join('')}</select></div>` : ''}
  ${items.map((x, i) => `<div class="vr ${x.dest === 'timeline' ? 'is-tl' : ''}" style="--i:${i + 1}" data-i="${i}">
    <label class="vchk"><input type="checkbox" checked><span class="ck" aria-hidden="true"></span><span class="vh">${esc(x.text)}</span></label>
    <select class="vdest" aria-label="${t('v_dest')}">${opts(x.dest)}</select>
    <span class="tm vtime"><span class="tmv">${esc(x.time || '--:--')}</span><input type="time" value="${esc(x.time || '')}" aria-label="${t('tl_time')}"></span>
    <textarea class="vtext" rows="1" aria-label="${t('v_dest')}">${esc(x.text)}</textarea>
  </div>`).join('')}
  <label class="vi raw"><input type="checkbox" data-k="raw"><span class="ck" aria-hidden="true"></span><span class="vt">${t('v_keep_raw')}</span></label>
  <div class="v-btns"><button class="btn ghost" type="button" data-act="back">${t('v_back')}</button><button class="btn" type="button" data-act="apply"></button></div>
</div>`;
    const grow = ta => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 2 + 'px'; };
    stage.querySelectorAll('.vtext').forEach(grow);
    const applyBtn = stage.querySelector('[data-act="apply"]');
    const refresh = () => {
      const c = [...stage.querySelectorAll('.vr input[type=checkbox]')].filter(x => x.checked).length;
      applyBtn.textContent = t('v_apply', { n: c });
      applyBtn.disabled = !c && !stage.querySelector('[data-k="raw"]').checked;
      stage.querySelectorAll('.vr[data-i]').forEach(r => r.classList.toggle('off', !r.querySelector('input[type=checkbox]').checked));
    };
    refresh();
    stage.addEventListener('input', e => {
      if (e.target.matches('.vtext')) grow(e.target);
      if (e.target.matches('.vtime input')) e.target.previousElementSibling.textContent = e.target.value || '--:--';
    });
    stage.addEventListener('change', e => {
      if (e.target.matches('.vdest')) { e.target.closest('.vr').classList.toggle('is-tl', e.target.value === 'timeline'); sfx('tap'); }
      if (e.target.matches('input[type=checkbox]')) { sfx('tap'); refresh(); }
    });
    stage.addEventListener('click', e => { if (e.target.matches('.vtime input')) { try { e.target.showPicker(); } catch { /* 不让弹 */ } } });
    stage.querySelector('[data-act="back"]').onclick = talk;
    applyBtn.onclick = () => {
      const picked = [...stage.querySelectorAll('.vr[data-i]')].filter(r => r.querySelector('input[type=checkbox]').checked).map(r => ({
        dest: r.querySelector('.vdest').value, time: r.querySelector('.vtime input').value, text: r.querySelector('.vtext').value.trim(),
      })).filter(x => x.text);
      const weather = stage.querySelector('[data-k="mood"]')?.checked ? stage.querySelector('#v-weather').value : '';
      const raw = stage.querySelector('[data-k="raw"]').checked;
      const changed = apply(date, picked, weather, raw ? text : '');
      close();
      sfx('done');
      toast(t('v_done', { n: picked.length + (weather ? 1 : 0) + (raw ? 1 : 0) }));
      onApplied(changed);
    };
  }

  talk();
}

function apply(date, picked, weather, raw) {
  const changed = new Set();
  const stamp = date === todayStr() ? nowHM() : '';
  mutate(date, d => {
    if (weather) { d.mood = weather; changed.add('mood'); }
    const notes = [];
    for (const x of picked) {
      if (x.dest.startsWith('meal:')) {
        const m = d.meals[x.dest.slice(5)];
        m.text = m.text.trim() ? m.text.trim() + joiner(m.text, x.text) + x.text : x.text;
        changed.add('meals');
      } else if (x.dest === 'timeline') { d.timeline.push({ id: uid(), time: x.time, text: x.text }); changed.add('timeline'); }
      else if (x.dest === 'notes') notes.push(x.text);
      else if (x.dest === 'gratitude') {
        const empty = d.gratitude.findIndex(v => !v.trim());
        if (empty >= 0) d.gratitude[empty] = x.text;
        else if (d.gratitude.length < 5) d.gratitude.push(x.text);
        else d.gratitude[4] = d.gratitude[4] + joiner(d.gratitude[4], x.text) + x.text;
        changed.add('gratitude');
      }
    }
    d.timeline.sort(byTime);
    if (raw) notes.push(raw);
    for (const n of notes.reverse()) { d.notes.unshift({ id: uid(), time: stamp, text: n }); changed.add('notes'); }
  });
  return [...changed];
}
