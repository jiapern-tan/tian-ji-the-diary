// 说一说：录音 → 文字 → 分进四格（先给你看，勾选后才放进去）
import { S, getDay, mutate, toast, modal } from './core.js';
import { t, getLang, qName, mealName, moodName } from './i18n.js';
import { sortWithClaude, sortByKeywords, countItems } from './parse.js';
import { sfx } from './sfx.js';
import { esc, uid, nowHM, todayStr } from './util.js';
import { byTime, MEAL_KEYS } from './model.js';
import { ICON } from './icons.js';

let onApplied = () => {};
export const setOnApplied = f => { onApplied = f; };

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
      const withLang = !S.micNoLang;
      d.start(withLang ? { language: getLang() === 'en' ? 'en' : 'zh' } : {}).catch(e => h.error(e?.code, withLang));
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
      rec.lang = getLang() === 'en' ? 'en-US' : 'zh-CN';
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
      rec.onerror = e => { if (e.error !== 'no-speech' && e.error !== 'aborted') h.error(e.error === 'not-allowed' ? 'not_granted' : 'upstream_error'); };
      rec.onend = () => { on = false; h.partial(''); h.state('idle', 'stopped'); };
      h.state('starting');
      try { rec.start(); } catch { h.error('upstream_error'); }
    },
    stop() { rec?.stop(); },
    active: () => on,
    dispose() { try { rec?.abort(); } catch { /* 已经停了 */ } },
  };
}
const getMic = () => (S.caps.dictation && !S.micDenied ? claudeMic(S.caps.dictation) : S.micDenied ? null : webMic());

export function openVoice() {
  const date = S.date;
  let mic = getMic();
  let abort = null;
  const { el, close } = modal(`<div class="voice">
  <h3>${t('v_title')}</h3>
  <p class="vs">${t('v_sub')}</p>
  <div id="v-stage"></div>
</div>`, { cls: 'sheet-voice', onClose: () => { mic?.stop(); mic?.dispose(); abort?.abort(); } });
  const stage = el.querySelector('#v-stage');
  let text = '';

  // —— 第一步：说 ——
  function talk() {
    stage.innerHTML = `<div class="v-talk">
  ${mic ? `<button class="mic" type="button" data-act="mic" aria-label="${t('v_start')}"><span class="ring"></span><span class="ring r2"></span>${ICON.mic}</button>
  <p class="v-state" aria-live="polite">${t('v_idle')}</p>
  <div class="eq" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>`
    : `<p class="v-kb">${ICON.mic}<span>${t('v_kb_hint')}</span></p>`}
  <div class="v-text"><textarea id="v-text" rows="4" placeholder="${t('v_ph')}" ${mic ? '' : 'data-autofocus'}>${esc(text)}</textarea><p class="v-partial" aria-live="polite"></p></div>
  <div class="v-btns"><button class="btn ghost" type="button" data-close>${t('v_cancel')}</button><button class="btn" type="button" data-act="sort">${ICON.sparkle}${t('v_sort')}</button></div>
</div>`;
    const ta = stage.querySelector('#v-text');
    const part = stage.querySelector('.v-partial');
    const btn = stage.querySelector('[data-act="mic"]');
    const stateEl = stage.querySelector('.v-state');
    const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, 320) + 'px'; };
    grow();
    ta.addEventListener('input', () => { text = ta.value; grow(); });
    const h = {
      final(s) { ta.value = ta.value ? ta.value + s : s.trimStart(); text = ta.value; grow(); ta.scrollTop = ta.scrollHeight; },
      partial(s) { part.textContent = s; },
      state(st, reason) {
        if (!btn) return;
        const on = st === 'listening' || st === 'starting';
        btn.classList.toggle('on', st === 'listening');
        btn.classList.toggle('starting', st === 'starting');
        btn.setAttribute('aria-label', on ? t('v_stop') : t('v_start'));
        stage.querySelector('.eq')?.classList.toggle('on', st === 'listening');
        stateEl.textContent = st === 'listening' ? t('v_listening') : st === 'starting' ? t('v_starting') : st === 'finishing' ? '…' : t('v_idle');
        if (st === 'idle' && (reason === 'stopped' || reason === 'viewer_stopped')) sfx('micOff');
        if (st === 'idle' && reason && reason !== 'stopped' && reason !== 'viewer_stopped' && reason !== 'hidden') h.error(reason);
      },
      error(code, withLang) {
        if (!code || code === 'stopped' || code === 'dismissed') return;
        if (code === h.lastCode && Date.now() - h.lastAt < 1500) return;   // 同一个错误，状态和 start() 会各报一次
        h.lastCode = code; h.lastAt = Date.now();
        if (code === 'not_granted') { S.micDenied = true; toast(t('v_mic_denied'), { ms: 5000 }); mic?.dispose(); mic = null; talk(); return; }
        if (code === 'unavailable') {
          if (withLang) { S.micNoLang = true; toast(t('v_mic_fail')); return; }
          S.micDenied = true; mic?.dispose(); mic = null; talk(); return;
        }
        toast(code === 'rate_limited' ? t('v_mic_busy') : t('v_mic_fail'));
      },
    };
    btn?.addEventListener('click', () => {
      if (mic.active()) { mic.stop(); return; }
      sfx('micOn');
      mic.start(h);   // 必须直接在点击里开始，不能先 await
    });
    stage.querySelector('[data-act="sort"]').addEventListener('click', () => sortIt(ta.value.trim()));
  }

  // —— 第二步：整理 ——
  async function sortIt(raw) {
    if (!raw) { toast(t('v_empty')); stage.querySelector('#v-text')?.focus(); return; }
    text = raw;
    if (mic?.active()) await mic.stop();
    text = stage.querySelector('#v-text')?.value.trim() || raw;
    stage.innerHTML = `<div class="v-sorting" aria-live="polite"><div class="sk"><i></i><i></i><i></i><i></i></div><p>${ICON.sparkle}${t('v_sorting')}</p><button class="btn ghost sm" type="button" data-act="stop">${t('v_stop_sort')}</button></div>`;
    let res, note = '';
    if (S.caps.sample) {
      abort = new AbortController();
      stage.querySelector('[data-act="stop"]').onclick = () => abort.abort();
      try {
        res = await sortWithClaude(S.caps.sample, text, { date, now: nowHM(), lang: getLang(), signal: abort.signal });
      } catch (e) {
        if (e?.code === 'cancelled') { talk(); return; }
        console.warn('Claude 整理失败', e);
        if (e?.code === 'not_granted' || e?.code === 'sampling_disabled') { S.caps.sample = null; note = t('v_ai_denied'); }
        else note = e?.code === 'rate_limited' ? t('v_ai_limit') : t('v_ai_fail');
        res = sortByKeywords(text);
      }
    } else {
      await new Promise(r => setTimeout(r, 450));
      res = sortByKeywords(text);
      note = t('v_simple');
    }
    if (!el.isConnected) return;
    results(res, note);
  }

  // —— 第三步：勾选，放进去 ——
  function results(res, note) {
    const items = [];
    if (res.mood) items.push({ k: 'mood', group: 'mood', label: '', text: moodName(res.mood) });
    for (const m of MEAL_KEYS) if (res.meals[m]) items.push({ k: 'meal:' + m, group: 'meals', label: mealName(m), text: res.meals[m] });
    res.timeline.forEach((x, i) => items.push({ k: 'tl:' + i, group: 'timeline', label: x.time || '—', text: x.text }));
    res.notes.forEach((x, i) => items.push({ k: 'note:' + i, group: 'notes', text: x }));
    res.gratitude.forEach((x, i) => items.push({ k: 'g:' + i, group: 'gratitude', text: x }));
    if (!items.length) {
      stage.innerHTML = `<div class="v-empty"><p>${t('v_nothing')}</p><div class="v-btns"><button class="btn" type="button" data-act="back">${t('v_back')}</button></div></div>`;
      stage.querySelector('[data-act="back"]').onclick = talk;
      return;
    }
    const groups = ['mood', 'meals', 'timeline', 'notes', 'gratitude'];
    let n = 0;
    stage.innerHTML = `<div class="v-res">
  ${note ? `<p class="v-note">${esc(note)}</p>` : ''}
  <p class="v-rh">${t('v_result')}</p>
  ${groups.map(g => {
    const its = items.filter(x => x.group === g);
    if (!its.length) return '';
    return `<section class="vg"><h4>${g === 'mood' ? t('v_mood') : qName(g)}</h4>${its.map(x => `<label class="vi" style="--i:${n++}"><input type="checkbox" checked data-k="${x.k}"><span class="ck" aria-hidden="true"></span>${x.label ? `<span class="vk">${esc(x.label)}</span>` : ''}<span class="vt">${esc(x.text)}</span></label>`).join('')}</section>`;
  }).join('')}
  <label class="vi raw"><input type="checkbox" data-k="raw"><span class="ck" aria-hidden="true"></span><span class="vt">${t('v_keep_raw')}</span></label>
  <div class="v-btns"><button class="btn ghost" type="button" data-act="back">${t('v_back')}</button><button class="btn" type="button" data-act="apply"></button></div>
</div>`;
    const applyBtn = stage.querySelector('[data-act="apply"]');
    const refresh = () => {
      const c = stage.querySelectorAll('.vi:not(.raw) input:checked').length;
      applyBtn.textContent = t('v_apply', { n: c });
      applyBtn.disabled = !c && !stage.querySelector('[data-k="raw"]').checked;
    };
    refresh();
    stage.addEventListener('change', () => { sfx('tap'); refresh(); });
    stage.querySelector('[data-act="back"]').onclick = talk;
    applyBtn.onclick = () => {
      const on = new Set([...stage.querySelectorAll('input:checked')].map(i => i.dataset.k));
      const changed = apply(date, res, on, text);
      close();
      sfx('done');
      const count = [...on].filter(k => k !== 'raw').length;
      toast(t('v_done', { n: count + (on.has('raw') ? 1 : 0) }));
      onApplied(changed);
    };
  }

  talk();
}

function apply(date, res, on, raw) {
  const changed = new Set();
  const stamp = date === todayStr() ? nowHM() : '';
  mutate(date, d => {
    if (on.has('mood') && res.mood) { d.mood = res.mood; changed.add('mood'); }
    for (const m of MEAL_KEYS) {
      if (!on.has('meal:' + m) || !res.meals[m]) continue;
      const cur = d.meals[m].text.trim();
      d.meals[m].text = cur ? `${cur}；${res.meals[m]}` : res.meals[m];
      changed.add('meals');
    }
    res.timeline.forEach((x, i) => { if (on.has('tl:' + i)) { d.timeline.push({ id: uid(), time: x.time, text: x.text }); changed.add('timeline'); } });
    d.timeline.sort(byTime);
    const notes = res.notes.filter((_, i) => on.has('note:' + i));
    if (on.has('raw')) notes.push(raw);
    for (const x of notes.reverse()) { d.notes.unshift({ id: uid(), time: stamp, text: x }); changed.add('notes'); }
    const gs = res.gratitude.filter((_, i) => on.has('g:' + i));
    for (const g of gs) {
      const empty = d.gratitude.findIndex(v => !v.trim());
      if (empty >= 0) d.gratitude[empty] = g;
      else if (d.gratitude.length < 5) d.gratitude.push(g);
      else d.gratitude[4] = `${d.gratitude[4]}；${g}`;
      changed.add('gratitude');
    }
  });
  return [...changed];
}

export const voiceSupported = () => true;   // 就算不能录音，也能打字或用键盘麦克风，再让它分
export { countItems };
