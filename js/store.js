// 数据存在哪：
//  · 在 Claude 页面里打开 → 存在 Claude 账号的云端（手机、电脑同步，只有你看得到）
//  · 在 GitHub Pages 等普通网址打开 → 存在这台设备的浏览器里（IndexedDB）
// 两种都提供一样的接口：subscribe / save / upload / url / deletePhoto
import { isDate } from './util.js';

const withTimeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);

export async function openStore() {
  if (globalThis.claude?.use) {
    try { const c = await cloudStore(); if (c) return c; } catch (e) { console.warn('云端不可用', e); }
  }
  try { return await localStore(); } catch (e) { console.warn('本地存储不可用', e); }
  return memoryStore();
}

async function cloudStore() {
  const [db, user, assets] = await Promise.all([
    withTimeout(claude.use('db'), 45000),
    withTimeout(claude.use('user'), 45000),
    withTimeout(claude.use('assets'), 45000),
  ]);
  if (!db || !user) return null;
  const uid = await user.id();
  if (!uid) return null;
  let isOwner = false, canWrite = null;
  try { isOwner = !!(await user.isOwner()); } catch { /* 不知道就当不是 */ }
  try { canWrite = await user.can?.('data.write') ?? null; } catch { /* 没说 */ }
  const col = db.collection('data/users/' + uid);
  return {
    kind: 'cloud', isOwner, canWrite,
    canPhoto: !!assets,
    subscribe(onDays, onError) {
      return col.onSnapshot(snap => {
        const out = {};
        for (const d of snap.docs) if (isDate(d.id)) out[d.id] = d.data();
        onDays(out, snap.metadata);
      }, err => onError?.(err));
    },
    async save(day) {
      try { await col.doc(day.date).set(day); }
      catch (e) {
        if (e?.code === 'unavailable') { await new Promise(r => setTimeout(r, 800 + Math.random() * 800)); await col.doc(day.date).set(day); }
        else throw e;
      }
    },
    async upload(blob) { const r = await assets.upload(blob); return { id: r.id }; },
    async url(ref) { return ref?.id ? '/_blob/' + ref.id : ''; },
    async deletePhoto(ref) { try { if (ref?.id) await assets.delete(ref.id); } catch { /* 已经没了 */ } },
    // 只有"今天盖章没、连续几日"，没有日记内容；给主人每晚的提醒用，只有主人读写得到
    saveStatus: isOwner ? async s => { await db.doc('status/streak').set(s); } : null,
  };
}

function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('tianji', 1);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('days')) db.createObjectStore('days', { keyPath: 'date' });
      if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
const tx = (db, store, mode, fn) => new Promise((res, rej) => {
  const t = db.transaction(store, mode); const s = t.objectStore(store);
  let out; const r = fn(s); if (r) r.onsuccess = () => { out = r.result; };
  t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
});

async function localStore() {
  const db = await idb();
  const urls = new Map();
  let notify = null;
  return {
    kind: 'local', isOwner: true, canWrite: true,
    canPhoto: true,
    subscribe(onDays) {
      notify = onDays;
      tx(db, 'days', 'readonly', s => s.getAll()).then(all => {
        const out = {}; for (const d of all || []) if (isDate(d.date)) out[d.date] = d;
        onDays(out, { fromCache: false });
      });
      return () => { notify = null; };
    },
    async save(day) { await tx(db, 'days', 'readwrite', s => s.put(day)); },
    async upload(blob) {
      const id = 'p_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      await tx(db, 'photos', 'readwrite', s => s.put(blob, id));
      return { id };
    },
    async url(ref) {
      if (!ref?.id) return '';
      if (urls.has(ref.id)) return urls.get(ref.id);
      const blob = await tx(db, 'photos', 'readonly', s => s.get(ref.id));
      if (!blob) return '';
      const u = URL.createObjectURL(blob); urls.set(ref.id, u); return u;
    },
    async deletePhoto(ref) { if (ref?.id) await tx(db, 'photos', 'readwrite', s => s.delete(ref.id)); },
  };
}

function memoryStore() {
  const photos = new Map();
  return {
    kind: 'memory', isOwner: true, canWrite: true,
    canPhoto: true,
    subscribe(onDays) { setTimeout(() => onDays({}, { fromCache: false })); return () => {}; },
    async save() {},
    async upload(blob) { const id = 'm_' + Math.random().toString(36).slice(2); photos.set(id, URL.createObjectURL(blob)); return { id }; },
    async url(ref) { return photos.get(ref?.id) || ''; },
    async deletePhoto(ref) { photos.delete(ref?.id); },
  };
}
