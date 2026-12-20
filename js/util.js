// 小工具：日期、中文数字、转义、图片压缩

export const pad = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayStr = () => ymd(new Date());
export const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
export const nowHM = () => { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
export const isDate = s => /^\d{4}-\d\d-\d\d$/.test(s);

const CN = '〇一二三四五六七八九';
export function cnNum(n) {
  if (n < 10) return CN[n];
  if (n === 10) return '十';
  if (n < 20) return '十' + CN[n - 10];
  const t = Math.floor(n / 10), o = n % 10;
  return CN[t] + '十' + (o ? CN[o] : '');
}
export function cnDayOfMonth(d) {
  if (d < 10) return CN[d];
  if (d === 10) return '十';
  if (d < 20) return '十' + CN[d - 10];
  if (d === 20) return '二十';
  if (d < 30) return '廿' + CN[d - 20];
  if (d === 30) return '三十';
  return '卅' + CN[d - 30];
}
export const cnYear = y => String(y).split('').map(c => CN[+c]).join('');
export const WEEK = '日一二三四五六';
export const shortDate = s => { const d = parseYmd(s); return `${d.getMonth() + 1}月${d.getDate()}日`; };
export const longDate = s => { const d = parseYmd(s); return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 · 星期${WEEK[d.getDay()]}`; };

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ESC[c]);

export const uid = () => (globalThis.crypto?.randomUUID?.() || (Date.now().toString(36) + Math.random().toString(36).slice(2, 10)));
export const clone = o => JSON.parse(JSON.stringify(o));

export function lsGet(k, fallback) {
  try { const v = localStorage.getItem(k); return v == null ? fallback : JSON.parse(v); } catch { return fallback; }
}
export function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 没有本地存储也没关系 */ } }

// 把照片缩到长边 1280px，存成 JPEG，省空间
export async function compressImage(file, max = 1280, q = 0.82) {
  let src;
  try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch {
    src = await new Promise((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file);
    });
  }
  const w = src.width, h = src.height, s = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * s); c.height = Math.round(h * s);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', q));
  if (!blob) throw new Error('照片处理失败');
  return blob;
}

export const blobToDataURL = b => new Promise((res, rej) => {
  const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b);
});
export function dataURLToBlob(u) {
  const [h, b] = u.split(',');
  const mime = (h.match(/:(.*?);/) || [])[1] || 'image/jpeg';
  const bin = atob(b); const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}
