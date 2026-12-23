const DB_NAME = 'bhakti-player';
const DB_VER = 1;
let dbp = null;

export function db() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta');
      if (!d.objectStoreNames.contains('downloads')) d.createObjectStore('downloads', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

function tx(store, mode) {
  return db().then(d => d.transaction(store, mode).objectStore(store));
}

export async function idbGet(store, key) {
  const s = await tx(store, 'readonly');
  return new Promise((res, rej) => {
    const r = s.get(key);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

export async function idbSet(store, key, val) {
  const s = await tx(store, 'readwrite');
  return new Promise((res, rej) => {
    const r = key === undefined ? s.put(val) : s.put(val, key);
    r.onsuccess = () => res(true);
    r.onerror = () => rej(r.error);
  });
}

export async function idbPut(store, val) {
  const s = await tx(store, 'readwrite');
  return new Promise((res, rej) => {
    const r = s.put(val);
    r.onsuccess = () => res(true);
    r.onerror = () => rej(r.error);
  });
}

export async function idbDel(store, key) {
  const s = await tx(store, 'readwrite');
  return new Promise((res, rej) => {
    const r = s.delete(key);
    r.onsuccess = () => res(true);
    r.onerror = () => rej(r.error);
  });
}

export async function idbAll(store) {
  const s = await tx(store, 'readonly');
  return new Promise((res, rej) => {
    const r = s.getAll();
    r.onsuccess = () => res(r.result || []);
    r.onerror = () => rej(r.error);
  });
}
