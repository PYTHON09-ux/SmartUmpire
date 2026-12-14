// Minimal IndexedDB key-value wrapper. Stores: grounds, matches (used from Milestone 5+).
const NAME = 'umpire-ai', STORES = ['grounds', 'matches', 'models', 'incidents', 'clips'];
let dbp;
function open() {
  return dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open(NAME, 3);
    r.onupgradeneeded = () => STORES.forEach(s => { if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }); });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
const tx = async (store, mode, fn) => {
  const db = await open();
  return new Promise((res, rej) => { const t = db.transaction(store, mode); const q = fn(t.objectStore(store)); t.oncomplete = () => res(q.result); t.onerror = () => rej(t.error); });
};
export const dbAll = s => tx(s, 'readonly', o => o.getAll());
export const dbPut = (s, v) => tx(s, 'readwrite', o => o.put(v));
export const dbDelete = (s, id) => tx(s, 'readwrite', o => o.delete(id));
export const dbGet = (s, id) => tx(s, 'readonly', o => o.get(id));
