// Brani scaricati, in IndexedDB. Gli indirizzi locali si preparano all'avvio:
// a schermo spento non c'è tempo per letture asincrone.
const urls = new Map();
const meta = new Map();
let dbp;
const db = () => (dbp ||= new Promise((ok, ko) => {
  const r = indexedDB.open('mymusic-prova', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('files', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result);
  r.onerror = () => { dbp = null; ko(r.error); };
}));
async function run(mode, fn) {
  const d = await db();
  return new Promise((ok, ko) => {
    const tx = d.transaction('files', mode);
    const req = fn(tx.objectStore('files'));
    tx.oncomplete = () => ok(req.result);
    tx.onerror = tx.onabort = () => ko(tx.error || new Error('Archivio non disponibile'));
  });
}
function register(rec) {
  if (urls.has(rec.id)) URL.revokeObjectURL(urls.get(rec.id));
  urls.set(rec.id, URL.createObjectURL(rec.blob));
  meta.set(rec.id, { id: rec.id, title: rec.title, own: rec.own, size: rec.blob.size, date: rec.date });
}
export async function open() { (await run('readonly', (s) => s.getAll())).forEach(register); }
export async function save(id, title, blob, own = false) {
  const rec = { id, title, blob, own, date: Date.now() };
  await run('readwrite', (s) => s.put(rec));
  // Rilegge dall'archivio: così si suona la copia salvata davvero.
  register(await run('readonly', (s) => s.get(id)));
}
export async function remove(id) {
  await run('readwrite', (s) => s.delete(id));
  if (urls.has(id)) URL.revokeObjectURL(urls.get(id));
  urls.delete(id); meta.delete(id);
}
export const localUrl = (id) => urls.get(id);
export const has = (id) => urls.has(id);
export const all = () => [...meta.values()];
export async function persist() { try { return (await navigator.storage?.persist?.()) || false; } catch { return false; } }
export async function persisted() { try { return (await navigator.storage?.persisted?.()) || false; } catch { return false; } }
