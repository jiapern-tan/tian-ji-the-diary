// 混着听：录下整段声音，交给 Gemini 写成文字。中文、English、Melayu 可以在同一句里混着说。
// 只在不是 Claude 页面的地方用，key 是用户自己的，存在这台设备。
import { S } from './core.js';
import { lsGet } from './util.js';

const API = 'https://generativelanguage.googleapis.com/v1beta/models/';
const MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'];   // 第一个忙或额度用完，换第二个
export const MAX_SEC = 360;
export const gkey = () => (globalThis.claude ? '' : lsGet('tianji.gkey', ''));
export const canRecord = () => !!(navigator.mediaDevices?.getUserMedia && globalThis.MediaRecorder);

async function call(key, parts, { signal, json } = {}) {
  let last = { code: 'upstream_error' };
  for (const m of MODELS) {
    let r;
    try {
      r = await fetch(`${API}${m}:generateContent`, {
        method: 'POST', signal,
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ role: 'user', parts }], ...(json ? { generationConfig: { responseMimeType: 'application/json' } } : {}) }),
      });
    } catch (e) {
      if (e?.name === 'AbortError') throw { code: 'cancelled' };
      throw { code: navigator.onLine === false ? 'offline' : 'upstream_error' };
    }
    if (r.ok) {
      const j = await r.json();
      const c = j.candidates?.[0];
      if (!c || (c.finishReason && !['STOP', 'MAX_TOKENS'].includes(c.finishReason))) { last = { code: 'upstream_error' }; continue; }
      return (c.content?.parts || []).filter(p => p.text && !p.thought).map(p => p.text).join('').trim();
    }
    const body = await r.text().catch(() => '');
    if (r.status === 401 || r.status === 403 || /API_KEY_INVALID|API key not valid/i.test(body)) throw { code: 'bad_key' };
    last = { code: r.status === 429 ? 'rate_limited' : 'upstream_error' };
    console.warn('Gemini', m, r.status, body.slice(0, 200));
  }
  throw last;
}

export const askGemini = (key, text, signal) => call(key, [{ text }], { signal, json: true });

// 存 key 之前先试一下能不能用
export async function checkKey(key) {
  let r;
  try { r = await fetch(API + MODELS[0], { headers: { 'x-goog-api-key': key } }); } catch { return 'unknown'; }
  return r.ok ? 'ok' : [400, 401, 403].includes(r.status) ? 'bad' : 'unknown';
}

// 最近写过的内容，帮它把人名、地名、食物写对
function vocab() {
  const out = [];
  for (const d of Object.values(S.days || {}).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 10)) {
    for (const m of Object.values(d.meals || {})) if (m?.text) out.push(m.text);
    for (const x of d.timeline || []) if (x.text) out.push(x.text);
  }
  return out.join(' / ').slice(0, 1200);
}
const prompt = () => {
  const v = vocab();
  return `Transcribe this voice diary recording.
The speaker is Malaysian and mixes Mandarin Chinese, English and Malay freely, often inside one sentence, with a Malaysian accent.
- Write each word in the language it was spoken: Mandarin in Simplified Chinese characters, English and Malay in Latin letters. Do NOT translate anything.
- Never write an English or Malay word as Chinese characters that merely sound like it. Local food and places keep their usual spelling: nasi lemak, roti canai, teh tarik, Milo, laksa, char kuey teow, mamak, pasar malam, Woodlands, MRT.
- Keep every fact, time and number. Leave out only fillers (嗯, 啊, um, uh), stutters and repeated false starts.
- Add natural punctuation. Do not summarise, answer or comment.
- If a word is unclear, write the most likely one. If there is no speech, reply with exactly [EMPTY].
${v ? `\nEarlier diary entries, ONLY as a spelling guide for names and words the speaker may use. Never copy from this unless it is actually said:\n<<<${v}>>>\n` : ''}
Reply with the transcript only.`;
};

// 浏览器录的格式 → 16kHz 单声道 WAV
async function toWav(blob) {
  const RATE = 16000;
  const buf = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await blob.arrayBuffer());
  const n = buf.length, chs = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i));
  const dv = new DataView(new ArrayBuffer(44 + n * 2));
  const str = (o, s) => [...s].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, RATE, true); dv.setUint32(28, RATE * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); str(36, 'data'); dv.setUint32(40, n * 2, true);
  let peak = 0;
  for (let i = 0; i < n; i++) {
    let v = 0; for (const c of chs) v += c[i]; v /= chs.length;
    if (Math.abs(v) > peak) peak = Math.abs(v);
    dv.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true);
  }
  return { blob: new Blob([dv.buffer], { type: 'audio/wav' }), peak, sec: n / RATE };
}
const b64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });

// 跟另外两种麦克风同一个接口，多了 retry()：没写成功时声音还在，可以再试
export function recMic() {
  let rec = null, stream = null, on = false, starting = false, dead = false, clock = 0, kept = null, h = null, done = null;
  const ac = new AbortController();
  const release = () => { clearInterval(clock); stream?.getTracks().forEach(x => x.stop()); stream = null; };

  async function write() {
    h.state('writing');
    try {
      const wav = await toWav(kept);
      if (wav.sec < 0.4 || wav.peak < 0.004) { kept = null; h.state('idle'); h.error('silent'); return; }
      const out = await call(gkey(), [{ text: prompt() }, { inlineData: { mimeType: 'audio/wav', data: await b64(wav.blob) } }], { signal: ac.signal });
      if (dead) return;
      kept = null;
      h.state('idle');
      if (!out || /^\[?EMPTY\]?$/.test(out)) h.error('silent'); else h.final(out);
    } catch (e) {
      if (dead) return;
      console.warn('听写失败', e);
      h.state('idle');
      h.error(e?.code || 'upstream_error');
    }
  }
  return {
    mixed: true,
    async start(handlers) {
      if (on || starting) return;
      h = handlers; starting = true; h.state('starting');
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
      catch (e) { starting = false; h.state('idle'); h.error(e?.name === 'NotAllowedError' ? 'not_granted' : 'upstream_error'); return; }
      starting = false;
      if (dead) { release(); return; }
      const chunks = [];
      const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(x => MediaRecorder.isTypeSupported(x));
      rec = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 96000 });
      rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      let finish; done = new Promise(r => { finish = r; });
      rec.onstop = async () => {
        on = false; release();
        if (!dead) { kept = new Blob(chunks, { type: rec.mimeType }); await write(); }
        finish();
      };
      rec.start(1000); on = true;
      const t0 = Date.now();
      h.state('listening'); h.tick?.(0);
      clock = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); h.tick?.(s); if (s >= MAX_SEC) this.stop(); }, 500);
    },
    async stop() { if (on && rec?.state !== 'inactive') rec.stop(); await done; },
    async retry(handlers) { h = handlers || h; if (kept) { done = write(); await done; } },
    hasKept: () => !!kept,
    active: () => on,
    dispose() { dead = true; ac.abort(); try { if (rec && rec.state !== 'inactive') rec.stop(); } catch { /* 已经停了 */ } release(); },
  };
}
