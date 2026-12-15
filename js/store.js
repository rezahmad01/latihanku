// IndexedDB: the whole state is one record.
// shortcut: rewrites the full state on every save; fine for years of personal data (<1 MB), split into stores if it grows past a few MB.
let dbp;
const open = () => dbp ||= new Promise((res, rej) => {
  const r = indexedDB.open('latihanku', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
const tx = (mode, fn) => open().then(db => new Promise((res, rej) => {
  const t = db.transaction('kv', mode), req = fn(t.objectStore('kv'));
  t.oncomplete = () => res(req.result);
  t.onerror = t.onabort = () => rej(t.error || req.error);
}));
export const load = () => tx('readonly', s => s.get('state'));
export const save = state => tx('readwrite', s => s.put(state, 'state'));
