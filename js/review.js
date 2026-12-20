// 「回顾」：连续天数、月历、印谱、按格回顾、感恩罐、设置与备份
import { S, getDay, toast, loadPhotos, exportAll, importAll, saveFile } from './core.js';
import { MEALS, QINFO, isSealed, hasAny, byTime } from './model.js';
import { esc, todayStr, parseYmd, ymd, addDays, shortDate, longDate, lsSet, pad } from './util.js';
import { sealSVG } from './seal.js';
import { MILESTONES, nextMilestone, MAX_CARDS } from './streak.js';
import { ICON } from './icons.js';

let root = null;
let goToDay = () => {};
export const setGoToDay = f => { goToDay = f; };

export function renderReview(el) {
  root = el;
  const st = S.streak;
  const next = nextMilestone(st.best);
  const base = next ? (MILESTONES[MILESTONES.indexOf(next) - 1]?.n || 0) : 0;
  const pct = next ? Math.round(Math.max(0, Math.min(1, (st.streak - base) / (next.n - base))) * 100) : 100;
  const msg = st.todayDone ? '今天的章已经盖好了，明天见。'
    : st.streak > 0 ? `今天还没盖章。写完四格，就是连续 ${st.streak + 1} 日。`
    : st.total ? '断了也没关系，今天重新开始。' : '写满今天的四格，盖下第一枚章。';
  el.innerHTML = `<section class="rv">
<div class="hero">
  <div class="hero-n ${st.todayDone ? 'done' : ''}"><span class="lbl">连续</span><b>${st.streak}</b><span class="unit">日</span></div>
  <div class="hero-s">
    <p class="msg">${msg}</p>
    <ul class="stats">
      <li><b>${st.total}</b><span>篇盖了章</span></li>
      <li><b>${st.best}</b><span>日最长连续</span></li>
      <li><b>${st.cards}</b><span>张留白卡</span></li>
    </ul>
    ${next ? `<div class="nextm"><div class="pbar"><i style="width:${pct}%"></i></div><p>${st.streak >= base && st.streak < next.n ? `再连续 ${next.n - st.streak} 日` : `连续 ${next.n} 日`}，收下「${next.text}」</p></div>` : '<p class="nextm">印谱已经集齐了。</p>'}
  </div>
</div>

<div class="duo">
<section class="blk">
  <div class="blk-h"><h2>月历</h2><div class="mnav"><button class="icon-btn" type="button" data-act="mprev" aria-label="上个月">${ICON.left}</button><span id="mlabel"></span><button class="icon-btn" type="button" data-act="mnext" aria-label="下个月">${ICON.right}</button></div></div>
  <div class="cal-w">${'一二三四五六日'.split('').map(w => `<span>${w}</span>`).join('')}</div>
  <div class="cal" id="cal"></div>
  <p class="legend"><span><i class="lg sealed"></i>盖了章</span><span><i class="lg part"></i>写了一些</span><span><i class="lg cover"></i>用了留白卡</span></p>
  <p class="rule">每连续 7 日得一张留白卡，最多存 ${MAX_CARDS} 张。漏写一天会自动用掉一张，连续不会断。</p>
</section>

<section class="blk">
  <div class="blk-h"><h2>印谱</h2><p class="sub">连续写下去，就会收到这些印。</p></div>
  <div class="yinpu">${MILESTONES.map(m => {
    const got = st.best >= m.n;
    return `<figure class="yp ${got ? 'got' : ''}">${sealSVG(m.text, m.style)}<figcaption><b>${m.text}</b><span>${got ? `连续 ${m.n} 日 · 已收下` : `连续 ${m.n} 日解锁`}</span></figcaption></figure>`;
  }).join('')}</div>
</section>
</div>

<section class="blk">
  <div class="blk-h"><h2>按格回顾</h2>
    <div class="seg" role="group" aria-label="时间范围">${[['7', '近 7 天'], ['month', '本月'], ['all', '全部']].map(([k, n]) => `<button type="button" data-range="${k}" aria-pressed="${S.rrange === k}">${n}</button>`).join('')}</div>
  </div>
  <div class="rtabs" role="tablist">${Object.entries(QINFO).map(([k, v]) => `<button type="button" role="tab" data-rtab="${k}" aria-selected="${S.rtab === k}">${v.name}</button>`).join('')}</div>
  <div id="rbody" class="rbody"></div>
</section>

<section class="blk jar">
  <div class="jar-art">${ICON.jar}</div>
  <div class="jar-c">
    <h2>感恩罐</h2>
    <p class="sub">从以前写过的感恩里，随手抽一张。</p>
    <div id="jar-out" class="jar-out" aria-live="polite"></div>
    <button class="btn" type="button" data-act="jar">抽一张</button>
  </div>
</section>

<section class="blk set">
  <h2>设置与备份</h2>
  <div class="srow"><div><b>晚间提醒</b><p>到了这个时间还没盖章，打开田记时会提醒你还差哪几格。</p></div>
    <select id="remind" aria-label="晚间提醒时间">${[0, 19, 20, 21, 22, 23].map(h => `<option value="${h}" ${S.remind === h ? 'selected' : ''}>${h ? pad(h) + ':00' : '不提醒'}</option>`).join('')}</select></div>
  <div class="srow"><div><b>备份</b><p>导出一个 JSON 文件，照片也在里面。换设备或换网址时导入就能接着写。</p></div>
    <div class="sbtns"><button class="btn ghost" type="button" data-act="export">${ICON.download}导出</button><label class="btn ghost">${ICON.upload}导入<input class="vh" type="file" accept="application/json,.json" id="import"></label></div></div>
  <div class="srow"><div><b>日记存在哪里</b><p>${S.store?.kind === 'cloud' ? '存在你的 Claude 账号里。手机和电脑打开同一个链接，看到的是同一本，别人看不到。'
    : S.store?.kind === 'local' ? '存在这台设备的浏览器里。换设备前记得先导出备份。'
    : '这个环境没有存储空间，刷新后会消失，请先导出。'}</p></div></div>
  <p class="ver">田记 · 四象限日记 v1 · 共写了 ${st.written} 天</p>
</section>
</section>`;
  bind(el.firstElementChild);
  drawCal();
  drawRBody();
}

export function refreshReview() {
  if (!root?.isConnected) return;
  if (root.contains(document.activeElement) && document.activeElement.matches('select, input')) return;
  const y = scrollY; renderReview(root); scrollTo(0, y);
}

function drawCal() {
  const [y, m] = S.calMonth.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const n = new Date(y, m, 0).getDate();
  const off = (first.getDay() + 6) % 7;
  const today = todayStr();
  root.querySelector('#mlabel').textContent = `${y} 年 ${m} 月`;
  root.querySelector('[data-act="mnext"]').disabled = S.calMonth >= today.slice(0, 7);
  let html = '<span class="c pad"></span>'.repeat(off);
  for (let i = 1; i <= n; i++) {
    const date = ymd(new Date(y, m - 1, i));
    const d = S.days[date];
    const cls = date > today ? 'future' : isSealed(d) ? 'sealed' : S.streak.covered.has(date) ? 'cover' : hasAny(d) ? 'part' : '';
    const label = `${m}月${i}日${cls === 'sealed' ? '，盖了章' : cls === 'part' ? '，写了一些' : cls === 'cover' ? '，用了留白卡' : ''}`;
    html += `<button type="button" class="c ${cls} ${date === today ? 'today' : ''}" data-date="${date}" ${date > today ? 'disabled' : ''} aria-label="${label}"><span class="n">${i}</span></button>`;
  }
  root.querySelector('#cal').innerHTML = html;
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
  const empty = t => `<p class="empty">${t}</p>`;
  let html = '';
  if (S.rtab === 'meals') {
    const photos = [], lines = [];
    for (const date of dates) {
      const d = getDay(date);
      const row = [];
      for (const [k, name] of MEALS) {
        const m = d.meals[k];
        if (m?.photo) photos.push(`<button type="button" class="pol rp" data-date="${date}"><img alt="${shortDate(date)}${name}" data-photo="${esc(m.photo.id)}"><span>${shortDate(date)} · ${name}</span></button>`);
        if (m?.text?.trim()) row.push(`<li><b>${name}</b>${esc(m.text)}</li>`);
      }
      if (row.length) lines.push(`<div class="rday"><h3><button type="button" data-date="${date}">${longDate(date)}</button></h3><ul class="rlist">${row.join('')}</ul></div>`);
    }
    html = (photos.length ? `<div class="wall">${photos.join('')}</div>` : '') + (lines.join('') || (photos.length ? '' : empty('这段时间还没记三餐。')));
  } else if (S.rtab === 'timeline') {
    html = dates.map(date => {
      const items = [...getDay(date).timeline].filter(t => t.text.trim()).sort(byTime);
      return items.length ? `<div class="rday"><h3><button type="button" data-date="${date}">${longDate(date)}</button></h3><ol class="rtl">${items.map(t => `<li><time>${esc(t.time || '—')}</time><span>${esc(t.text)}</span></li>`).join('')}</ol></div>` : '';
    }).join('') || empty('这段时间还没有时间轴。');
  } else if (S.rtab === 'notes') {
    html = dates.map(date => {
      const items = getDay(date).notes.filter(n => n.text.trim());
      return items.length ? `<div class="rday"><h3><button type="button" data-date="${date}">${longDate(date)}</button></h3><div class="rslips">${items.map(n => `<p class="slip ro"><time>${esc(n.time)}</time>${esc(n.text)}</p>`).join('')}</div></div>` : '';
    }).join('') || empty('这段时间没有碎碎念。');
  } else {
    let count = 0;
    const blocks = dates.map(date => {
      const items = getDay(date).gratitude.filter(g => g.trim());
      count += items.length;
      return items.length ? `<div class="rday"><h3><button type="button" data-date="${date}">${longDate(date)}</button></h3><ul class="rg">${items.map(g => `<li>${esc(g)}</li>`).join('')}</ul></div>` : '';
    }).join('');
    html = count ? `<p class="rsum">这段时间，你感谢了 <b>${count}</b> 件事。</p>${blocks}` : empty('这段时间还没写感恩。');
  }
  box.innerHTML = html;
  loadPhotos(box);
}

function drawJar() {
  const all = [];
  for (const [date, d] of Object.entries(S.days)) for (const g of d.gratitude || []) if (g?.trim()) all.push({ date, g });
  const out = root.querySelector('#jar-out');
  if (!all.length) { out.innerHTML = '<p class="empty">罐子还是空的。先去写一件感恩吧。</p>'; return; }
  let pick;
  do { pick = all[Math.floor(Math.random() * all.length)]; } while (all.length > 1 && pick.g + pick.date === S.jarLast);
  S.jarLast = pick.g + pick.date;
  out.innerHTML = `<p class="jslip"><span>${esc(pick.g)}</span><button type="button" data-date="${pick.date}">${longDate(pick.date)}</button></p>`;
}

function bind(sec) {
  sec.addEventListener('click', async e => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.date) { goToDay(b.dataset.date); return; }
    if (b.dataset.range) { S.rrange = b.dataset.range; sec.querySelectorAll('[data-range]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); drawRBody(); return; }
    if (b.dataset.rtab) { S.rtab = b.dataset.rtab; sec.querySelectorAll('[data-rtab]').forEach(x => x.setAttribute('aria-selected', String(x === b))); drawRBody(); return; }
    switch (b.dataset.act) {
      case 'mprev': case 'mnext': {
        const [y, m] = S.calMonth.split('-').map(Number);
        const d = new Date(y, m - 1 + (b.dataset.act === 'mnext' ? 1 : -1), 1);
        S.calMonth = ymd(d).slice(0, 7); drawCal(); break;
      }
      case 'jar': drawJar(); break;
      case 'export': {
        b.disabled = true; const old = b.innerHTML; b.textContent = '打包中…';
        try {
          const json = await exportAll();
          const ok = await saveFile(`田记备份-${todayStr()}.json`, json);
          toast(ok ? '备份好了' : '没有保存');
        } catch (err) {
          console.error(err);
          toast(err?.code === 'host_unavailable' ? '这个 app 里存不了文件，用浏览器或电脑打开再导出。' : err?.code === 'rate_limited' ? '稍等一下再点。' : '导出没成功，再试一次？', { ms: 6000 });
        }
        finally { b.disabled = false; b.innerHTML = old; }
        break;
      }
    }
  });
  sec.addEventListener('change', async e => {
    const t = e.target;
    if (t.id === 'remind') { S.remind = +t.value; lsSet('tianji.remind', S.remind); toast(S.remind ? `每晚 ${pad(S.remind)}:00 之后提醒` : '晚间提醒关了'); }
    else if (t.id === 'import' && t.files?.[0]) {
      try { const n = await importAll(await t.files[0].text()); toast(n ? `导入了 ${n} 天` : '没有需要更新的日子'); refreshReview(); dispatchEvent(new CustomEvent('tianji:bulk')); }
      catch (err) { console.error(err); toast(err?.message || '导入没成功'); }
      t.value = '';
    }
  });
}
