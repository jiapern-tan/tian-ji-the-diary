// 数据存在哪：
//  · 在 Claude 页面里打开 → 存在 Claude 账号的云端（手机、电脑同步，只有你看得到）
//  · 普通网址（GitHub Pages）而且登录了 → 本机先存一份，再同步到 Supabase（手机、电脑同步；断网也能写，有网自动补传）
//  · 普通网址没登录 → 只存在这台设备的浏览器里（IndexedDB）
// 都提供一样的接口：subscribe / save / upload / url / deletePhoto
import { isDate, lsGet, lsSet } from './util.js';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const withTimeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);
const SB_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm';

export const syncConfigured = () => !!(SUPABASE_URL && SUPABASE_KEY) && !globalThis.claude;
let sbClient = null;
export async function getSupabase() {
  if (!syncConfigured()) return null;
  if (!sbClient) {
    const { createClient } = await import(SB_CDN);
    sbClient = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  }
  return sbClient;
}

// 同步状态，给界面显示
const syncListeners = new Set();
export const onSyncState = f => syncListeners.add(f);
let syncState = '';
export const getSyncState = () => syncState;
function setSync(s) { if (s !== syncState) { syncState = s; syncListeners.forEach(f => f(s)); } }

export async function openStore() {
  if (globalThis.claude?.use) {
    try { const c = await cloudStore(); if (c) return c; } catch (e) { console.warn('云端不可用', e); }
  }
  let local = null;
  try { local = await localStore(); } catch (e) { console.warn('本地存储不可用', e); }
  if (syncConfigured() && local) {
    try {
      const sb = await withTimeout(getSupabase(), 12000);
      const res = sb && await withTimeout(sb.auth.getSession(), 8000);
      const session = res?.data?.session;
      if (session) return supaStore(sb, session, local);
    } catch (e) { console.warn('同步服务连不上，先用本机', e); }
  }
  return local || memoryStore();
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

// —— 登录后的同步（Supabase） ——
const PENDING = 'tianji.pending';
// 没同步成功的真正原因：没网 / 数据库还没设置（setup.sql 没跑）/ 其他
function whyFailed(e) {
  if (navigator.onLine === false) return 'offline';
  const m = `${e?.code || ''} ${e?.message || e || ''}`;
  if (/PGRST205|42P01|42501|schema cache|does not exist|Bucket not found|row-level security/i.test(m)) return 'setup';
  if (/fetch|network|timeout/i.test(m)) return 'offline';
  return 'error';
}
function supaStore(sb, session, local) {
  const uid = session.user.id;
  const pend = () => new Set(lsGet(PENDING, []));
  const setPend = s => lsSet(PENDING, [...s]);
  const signed = new Map();
  let onDaysCb = null, channel = null, running = null;

  // 本机拍的照片（p_ 开头）先传上云端，再换成云端的路径
  async function toCloud(day) {
    const d = JSON.parse(JSON.stringify(day));
    let changed = false;
    for (const m of Object.values(d.meals || {})) {
      const id = m?.photo?.id;
      if (!id || !id.startsWith('p_')) continue;
      const blob = await local.getBlob(id);
      if (!blob) { m.photo = null; changed = true; continue; }
      const path = `${uid}/${id}.jpg`;
      const { error } = await sb.storage.from('photos').upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: true });
      if (error) throw error;
      m.photo = { id: path };
      changed = true;
    }
    if (changed) d.updatedAt = (d.updatedAt || 0) + 1;
    return { d, changed };
  }
  async function push(day) {
    const { d, changed } = await toCloud(day);
    const { error } = await sb.from('days').upsert({ user_id: uid, date: d.date, data: d, updated_at: new Date(d.updatedAt || Date.now()).toISOString() });
    if (error) throw error;
    if (changed) { await local.save(d); onDaysCb?.({ [d.date]: d }, { fromCache: false }); }
  }
  async function pull() {
    const { data, error } = await sb.from('days').select('date,data').eq('user_id', uid);
    if (error) throw error;
    const out = {};
    for (const r of data || []) if (isDate(r.date) && r.data) out[r.date] = r.data;
    return out;
  }
  // 两边对一遍：本机较新或没传上去的 → 传；云端较新的 → 存到本机
  async function syncAll() {
    setSync('syncing');
    const cloud = await pull();
    const mine = await local.all();
    const p = pend();
    let failed = '';
    for (const [date, ld] of Object.entries(mine)) {
      const cd = cloud[date];
      if (!cd || (ld.updatedAt || 0) > (cd.updatedAt || 0) || p.has(date)) {
        try { await push(ld); p.delete(date); cloud[date] = ld; } catch (e) { console.warn('上传失败', date, e); failed = whyFailed(e); }
      }
    }
    setPend(p);
    for (const [date, cd] of Object.entries(cloud)) {
      const ld = mine[date];
      if (!ld || (cd.updatedAt || 0) > (ld.updatedAt || 0)) await local.save(cd);
    }
    setSync(failed || 'ok');
    return cloud;
  }
  async function run() {
    if (running) return running;
    running = (async () => {
      try { const cloud = await syncAll(); onDaysCb?.(cloud, { fromCache: false }); }
      catch (e) { console.warn('同步失败，先用本机的', e); setSync(whyFailed(e)); onDaysCb?.(await local.all(), { fromCache: false }); }
      finally { running = null; }
    })();
    return running;
  }

  return {
    kind: 'sync', email: session.user.email || '', isOwner: true, canWrite: true, canPhoto: true,
    subscribe(onDays) {
      onDaysCb = onDays;
      local.all().then(d => onDays(d, { fromCache: true }));
      run();
      try {
        channel = sb.channel('days-' + uid)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'days', filter: `user_id=eq.${uid}` }, async payload => {
            const r = payload.new;
            if (!r?.date || !r.data) return;
            const mine = (await local.all())[r.date];
            if (!mine || (r.data.updatedAt || 0) > (mine.updatedAt || 0)) await local.save(r.data);
            onDaysCb?.({ [r.date]: r.data }, { fromCache: false });
          })
          .subscribe();
      } catch (e) { console.warn('实时同步没开', e); }
      addEventListener('online', run);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') run(); });
      return () => { try { channel && sb.removeChannel(channel); } catch { /* 已经关了 */ } };
    },
    async save(day) {
      await local.save(day);
      try {
        await push(day);
        const p = pend(); if (p.delete(day.date)) setPend(p);
        if (syncState !== 'ok') setSync('ok');
      } catch (e) {
        console.warn('先存在本机，有网再传', e);
        const p = pend(); p.add(day.date); setPend(p);
        setSync(whyFailed(e));
      }
    },
    async upload(blob) {
      try {
        const path = `${uid}/c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}.jpg`;
        const { error } = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg' });
        if (error) throw error;
        return { id: path };
      } catch (e) { console.warn('照片先存本机', e); return local.upload(blob); }
    },
    async url(ref) {
      if (!ref?.id) return '';
      if (ref.id.startsWith('p_')) return local.url(ref);
      if (signed.has(ref.id)) return signed.get(ref.id);
      const { data, error } = await sb.storage.from('photos').createSignedUrl(ref.id, 60 * 60 * 24 * 7);
      if (error || !data?.signedUrl) return '';
      signed.set(ref.id, data.signedUrl);
      return data.signedUrl;
    },
    async deletePhoto(ref) {
      if (!ref?.id) return;
      if (ref.id.startsWith('p_')) return local.deletePhoto(ref);
      try { await sb.storage.from('photos').remove([ref.id]); } catch { /* 已经没了 */ }
    },
    syncNow: run,
    async signOut() { await sb.auth.signOut(); },
  };
}

// —— 这台设备的浏览器（IndexedDB） ——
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
  const all = async () => {
    const list = await tx(db, 'days', 'readonly', s => s.getAll());
    const out = {}; for (const d of list || []) if (isDate(d.date)) out[d.date] = d;
    return out;
  };
  return {
    kind: 'local', isOwner: true, canWrite: true,
    canPhoto: true,
    all,
    subscribe(onDays) { all().then(out => onDays(out, { fromCache: false })); return () => {}; },
    async save(day) { await tx(db, 'days', 'readwrite', s => s.put(day)); },
    async upload(blob) {
      const id = 'p_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      await tx(db, 'photos', 'readwrite', s => s.put(blob, id));
      return { id };
    },
    getBlob: id => tx(db, 'photos', 'readonly', s => s.get(id)),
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
