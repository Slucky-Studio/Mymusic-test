// Il nastro: ogni secondo di musica lascia un segno. Alto e ambrato a schermo
// spento, basso e bianco a schermo acceso. Dove la musica si ferma, resta il vuoto.
import { audio, on, state } from './player.js';
import { read, write } from './log.js';
let segs = read('mm-ribbon', []);
let last = null; let saved = 0;
const kind = () => (document.hidden ? 1 : 0);
export const resetRibbon = () => { segs = []; last = null; write('mm-ribbon', segs); draw(); };
function tick() {
  const now = Date.now(); const m = audio.currentTime; const id = state.i;
  if (last && last.id === id) {
    const dm = m - last.m; const dw = (now - last.w) / 1000;
    if (dm > 0 && Math.abs(dm - dw) < 1.5) {
      const s = segs[segs.length - 1];
      if (s && s.k === last.k && s.id === id && last.w - s.b < 600) s.b = now;
      else segs.push({ a: last.w, b: now, k: last.k, id });
      if (segs.length > 300) segs = segs.slice(-300);
    }
  }
  last = { w: now, m, id, k: kind() };
  if (now - saved > 3000) { saved = now; write('mm-ribbon', segs); }
  if (!document.hidden) draw();
}
on((e) => { if (e.type === 'time') tick(); if (e.type === 'pause' || e.type === 'track') last = null; });
document.addEventListener('visibilitychange', () => { if (!audio.paused) tick(); if (!document.hidden) draw(); write('mm-ribbon', segs); });

const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export function draw() {
  const cv = document.getElementById('ribbon'); const css = getComputedStyle(document.documentElement);
  const w = cv.clientWidth; const h = cv.clientHeight; const r = window.devicePixelRatio || 1;
  if (!w) return;
  if (cv.width !== Math.round(w * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
  const g = cv.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h);
  g.fillStyle = css.getPropertyValue('--hair-low'); g.fillRect(0, h / 2 - 0.5, w, 1);
  const off = segs.filter((s) => s.k).reduce((t, s) => t + (s.b - s.a) / 1000, 0);
  document.getElementById('offtime').textContent = mmss(off);
  if (!segs.length) return;
  const a = segs[0].a; const span = Math.max(60000, segs[segs.length - 1].b - a);
  const step = 5; const n = Math.floor(w / step);
  for (let i = 0; i < n; i += 1) {
    const t0 = a + (i / n) * span; const t1 = a + ((i + 1) / n) * span;
    let best = null; let cover = 0;
    segs.forEach((s) => { const c = Math.min(t1, s.b) - Math.max(t0, s.a); if (c > cover) { cover = c; best = s; } });
    if (!best || cover < (t1 - t0) * 0.3) continue;
    const wave = 0.72 + 0.28 * Math.sin(i * 1.7) * Math.cos(i * 0.6);
    const bh = (best.k ? h * 0.92 : h * 0.4) * wave;
    g.fillStyle = css.getPropertyValue(best.k ? '--accent' : '--text-dim');
    g.beginPath(); g.roundRect(i * step, (h - bh) / 2, 3, bh, 1.5); g.fill();
  }
}
