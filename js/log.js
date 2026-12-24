// Registro su localStorage: sopravvive anche se iOS chiude l'app.
const KEY = 'mm-log';
let rows = [];
try { rows = JSON.parse(localStorage.getItem(KEY)) || []; } catch { rows = []; }
const subs = new Set();
export const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } };
export const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* spazio pieno */ } };
export function log(text) {
  rows.push({ t: Date.now(), h: document.hidden ? 1 : 0, x: text });
  if (rows.length > 400) rows = rows.slice(-400);
  write(KEY, rows);
  subs.forEach((f) => f());
}
export const onLog = (f) => subs.add(f);
export const clearLog = () => { rows = []; write(KEY, rows); subs.forEach((f) => f()); };
export const lines = (n = 400) => rows.slice(-n).map((r) => `${new Date(r.t).toLocaleTimeString('it-IT')} ${r.h ? '[spento]' : '[acceso]'} ${r.x}`);
