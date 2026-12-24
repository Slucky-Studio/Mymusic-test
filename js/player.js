import { log, read, write } from './log.js';
import { localUrl } from './store.js';

// Un solo elemento audio, mai ricreato, mai collegato a Web Audio.
export const audio = document.getElementById('audio');
export const settings = { advance: 'normale', controls: 'app', ...read('mm-settings', {}) };
export const state = { queue: [], i: 0, source: 'rete', repeat: true };

const subs = new Set();
export const on = (f) => subs.add(f);
const emit = (type, data = {}) => subs.forEach((f) => f({ type, ...data }));
export const current = () => state.queue[state.i];
const hasNext = () => state.i + 1 < state.queue.length || (state.repeat && state.queue.length > 1);
let lastT = 0;

function srcOf(track) {
  if (track.own || state.source === 'scaricati') return localUrl(track.id);
  return track.url;
}
export function load(queue, { index = 0, source = 'rete', repeat = true } = {}) {
  Object.assign(state, { queue, i: index, source, repeat });
  return start('manuale');
}
function start(reason) {
  const t = current();
  const src = srcOf(t);
  if (!src) { audio.pause(); log(`${t.title}: non è sul telefono`); emit('missing', { track: t }); return Promise.resolve(false); }
  lastT = 0;
  audio.loop = settings.advance === 'anticipato' && hasNext();
  audio.src = src;
  metadata(t);
  log(`Avvio ${t.title} (${reason}, ${src.startsWith('blob:') ? 'copia sul telefono' : 'rete'})`);
  emit('track', { track: t, reason });
  return play();
}
export function play() {
  return audio.play().then(() => true, (e) => {
    if (e.name !== 'AbortError') { log(`Avvio rifiutato: ${e.name}`); emit('refused', { name: e.name }); }
    return false;
  });
}
export const pause = () => audio.pause();
export function next(reason = 'manuale') {
  if (!hasNext()) { log('Fine della coda'); emit('end'); return; }
  state.i = (state.i + 1) % state.queue.length;
  start(reason);
}
export function prev(reason = 'manuale') {
  if (!state.queue.length) return;
  state.i = (state.i - 1 + state.queue.length) % state.queue.length;
  start(reason);
}
export function seek(t) {
  if (!Number.isFinite(audio.duration)) return;
  audio.currentTime = Math.max(0, Math.min(t, audio.duration - 0.5));
  lastT = audio.currentTime;
}
export function setSetting(k, v) {
  settings[k] = v; write('mm-settings', settings); log(`Impostazione ${k}: ${v}`);
  if (k === 'advance' && state.queue.length) audio.loop = v === 'anticipato' && hasNext();
  if (k === 'controls') handlers();
}

/* Schermata di blocco */
const ms = navigator.mediaSession;
function setH(name, fn) { try { ms?.setActionHandler(name, fn); } catch { /* azione non supportata */ } }
function metadata(t) {
  if (!ms || !window.MediaMetadata) return;
  ms.metadata = new MediaMetadata({
    title: t.title, artist: 'MyMusic prova', album: t.note || 'I tuoi file',
    artwork: [{ src: new URL(t.cover || 'img/icon-512.png', location.href).href, sizes: '512x512', type: 'image/png' }],
  });
}
function position() {
  if (!Number.isFinite(audio.duration) || !audio.duration) return;
  try { ms?.setPositionState({ duration: audio.duration, position: Math.min(audio.currentTime, audio.duration), playbackRate: 1 }); } catch { /* ignora */ }
}
function handlers() {
  const app = settings.controls === 'app';
  setH('play', app ? () => { log('Comando: play'); play(); } : null);
  setH('pause', app ? () => { log('Comando: pausa'); pause(); } : null);
  setH('nexttrack', () => { log('Comando: avanti'); next('avanti'); });
  setH('previoustrack', () => { log('Comando: indietro'); prev('indietro'); });
  setH('seekto', (d) => { seek(d.seekTime); });
}
handlers();

/* Eventi */
audio.addEventListener('timeupdate', () => {
  const t = audio.currentTime; const d = audio.duration;
  if (audio.loop && !audio.seeking && d) {
    const wrapped = lastT > d - 2 && t < 2;
    if (wrapped || d - t < 0.35) { next('automatico'); return; }
  }
  lastT = t;
  emit('time');
});
audio.addEventListener('ended', () => next('automatico'));
audio.addEventListener('loadedmetadata', position);
audio.addEventListener('seeked', position);
audio.addEventListener('playing', () => { if (ms) ms.playbackState = 'playing'; position(); log('Suona'); emit('playing'); });
audio.addEventListener('pause', () => {
  if (audio.ended) return;
  if (ms) ms.playbackState = 'paused';
  log('In pausa'); emit('pause');
});
audio.addEventListener('waiting', () => log('In attesa di dati'));
audio.addEventListener('error', () => { log(`Errore audio, codice ${audio.error?.code}`); emit('error'); });
