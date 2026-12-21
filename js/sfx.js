// 小音效：全部用 Web Audio 当场合成，不需要音频文件。设置里可以关。
import { lsGet, lsSet } from './util.js';

let ctx = null;
let on = lsGet('tianji.sfx', true);
export const sfxOn = () => on;
export function setSfx(v) { on = !!v; lsSet('tianji.sfx', on); }

function ac() {
  if (!on) return null;
  try {
    ctx = ctx || new (globalThis.AudioContext || globalThis.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  } catch { return null; }
}

function tone(c, { type = 'sine', f0, f1 = f0, t = 0, dur = 0.12, vol = 0.06, attack = 0.005 }) {
  const o = c.createOscillator(), g = c.createGain();
  const s = c.currentTime + t;
  o.type = type;
  o.frequency.setValueAtTime(f0, s);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, s + dur);
  g.gain.setValueAtTime(0.0001, s);
  g.gain.exponentialRampToValueAtTime(vol, s + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
  o.connect(g).connect(c.destination);
  o.start(s); o.stop(s + dur + 0.02);
}

let noiseBuf = null;
function noise(c, { t = 0, dur = 0.12, vol = 0.05, type = 'bandpass', f0 = 2000, f1 = f0, q = 0.8 }) {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  const s = c.currentTime + t;
  src.buffer = noiseBuf;
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, s);
  if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, s + dur);
  g.gain.setValueAtTime(vol, s);
  g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
  src.connect(f).connect(g).connect(c.destination);
  src.start(s); src.stop(s + dur + 0.02);
}

const SOUNDS = {
  tap: c => tone(c, { f0: 900, f1: 700, dur: 0.05, vol: 0.035 }),
  pop: c => { tone(c, { f0: 380, f1: 920, dur: 0.09, vol: 0.07 }); tone(c, { type: 'triangle', f0: 1400, dur: 0.06, t: 0.05, vol: 0.02 }); },
  tear: c => { noise(c, { dur: 0.16, vol: 0.06, f0: 3200, f1: 1200, q: 0.6 }); },
  flip: c => { noise(c, { dur: 0.2, vol: 0.035, type: 'highpass', f0: 600, f1: 4000, q: 0.3 }); },
  stamp: c => {
    tone(c, { f0: 150, f1: 52, dur: 0.24, vol: 0.32, attack: 0.002 });
    noise(c, { dur: 0.07, vol: 0.12, type: 'lowpass', f0: 900, q: 0.5 });
    tone(c, { type: 'triangle', f0: 320, f1: 180, dur: 0.1, vol: 0.05, t: 0.01 });
  },
  chime: c => [1046.5, 1318.5, 1568, 2093].forEach((f, i) => {
    tone(c, { f0: f, dur: 1.3, vol: 0.05, t: i * 0.11, attack: 0.01 });
    tone(c, { type: 'triangle', f0: f * 2, dur: 0.6, vol: 0.012, t: i * 0.11 });
  }),
  micOn: c => { tone(c, { f0: 660, dur: 0.07, vol: 0.05 }); tone(c, { f0: 990, dur: 0.09, vol: 0.05, t: 0.08 }); },
  micOff: c => { tone(c, { f0: 990, dur: 0.07, vol: 0.05 }); tone(c, { f0: 660, dur: 0.09, vol: 0.05, t: 0.08 }); },
  done: c => { tone(c, { f0: 784, dur: 0.14, vol: 0.05 }); tone(c, { f0: 1175, dur: 0.3, vol: 0.05, t: 0.1 }); },
  draw: c => { noise(c, { dur: 0.25, vol: 0.03, f0: 1800, f1: 800 }); tone(c, { f0: 1568, dur: 0.5, vol: 0.03, t: 0.18 }); },
};

export function sfx(name) {
  const c = ac();
  if (!c) return;
  try { SOUNDS[name]?.(c); } catch { /* 没声音也没关系 */ }
}
