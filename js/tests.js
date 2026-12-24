import { SHORT, LONG } from './tracks.js';
import { audio, state, load, on } from './player.js';
import { log, read, write } from './log.js';
import { has } from './store.js';

const five = { queue: SHORT, repeat: true };
const long = { queue: [LONG], repeat: false };
export const TESTS = [
  { n: 1, must: true, title: 'Dieci minuti a schermo spento', how: 'Avvia, blocca subito con il tasto laterale e aspetta 10 minuti.', ...long },
  { n: 2, must: true, title: 'Cinque brani di fila', how: 'Avvia, blocca e non toccare nulla per 4 minuti. Ogni brano inizia con un rintocco in più.', queue: SHORT, repeat: false },
  { n: 3, must: true, title: 'Cinque brani in modalità aereo', how: 'Scarica i brani, attiva la modalità aereo, avvia e blocca per 4 minuti.', queue: SHORT, repeat: false, local: true },
  { n: 4, must: true, title: 'Avanti e indietro', how: 'Avvia, blocca, poi premi avanti e indietro dalla schermata di blocco. Ascolta 2 secondi dopo ogni tocco.', ...five },
  { n: 5, must: true, title: 'Pausa breve', how: 'Avvia, blocca, metti in pausa dalla schermata di blocco, aspetta 10 secondi e premi play.', ...long },
  { n: 6, title: 'Pausa lunga', how: 'Come la 5, ma aspetta 5 minuti prima di premere play.', ...long },
  { n: 7, title: 'Telefonata', how: 'Avvia, blocca e fatti chiamare. Chiudi la chiamata e ascolta se la musica riprende.', ...five },
  { n: 8, title: 'Cuffie Bluetooth', how: 'Avvia, blocca e usa i comandi delle cuffie: pausa, play, avanti.', ...five },
  { n: 9, must: true, title: 'Otto giorni senza aprire l’app', how: 'Scarica i brani, chiudi l’app e riaprila dopo 8 giorni.', wait: true },
];

export const results = read('mm-results', {});
let active = null;
let last = null;
let st = {};
const subs = new Set();
export const onTests = (f) => subs.add(f);
const changed = () => { write('mm-results', results); subs.forEach((f) => f()); };
export const activeTest = () => active;

export function verdict(n, v) {
  const r = (results[n] ||= {});
  r.verdict = r.verdict === v ? null : v;
  if (r.verdict) log(`Prova ${n}: ${v}`);
  changed();
}
function note(n, detail, ok = false) {
  const r = (results[n] ||= {});
  if (r.ok && !ok) return;
  if (ok && !r.ok) log(`Prova ${n}: ${detail}`);
  r.ok = ok; r.detail = detail; changed();
}
export function startTest(n) {
  const t = TESTS.find((x) => x.n === n);
  if (t.local && !SHORT.every((s) => has(s.id))) return 'Scarica prima i brani.';
  if (t.local && navigator.onLine) return 'Attiva prima la modalità aereo.';
  if (!t.local && !navigator.onLine) return 'Serve la rete: togli la modalità aereo.';
  active = n; last = null; st = { run: 0, adv: 0, next: false, prev: false, pend: null, paused: 0 };
  results[n] = {};
  log(`—— Prova ${n}: ${t.title}`);
  changed();
  load(t.queue, { source: t.local ? 'scaricati' : 'rete', repeat: t.repeat });
  return null;
}
export const stopTest = () => { active = null; changed(); };

function sample() {
  const now = { w: Date.now(), m: audio.currentTime, h: document.hidden, id: state.queue[state.i]?.id };
  if (last && last.id === now.id && last.h) {
    const dm = now.m - last.m; const dw = (now.w - last.w) / 1000;
    // Conta solo se il brano è avanzato quanto l'orologio.
    if (dm > 0 && Math.abs(dm - dw) < 1.5) {
      st.run += dm;
      if (active === 1) note(1, st.run >= 600 ? 'rilevati 10 minuti a schermo spento' : `${Math.floor(st.run / 60)} min ${Math.floor(st.run % 60)} s a schermo spento`, st.run >= 600);
      confirm(now);
    } else if (active === 1 && dw > 2 && dm < dw - 1.5) st.run = 0;
  }
  last = now;
}
function confirm(now) {
  if (!st.pend || now.m < 1 || st.pend.id !== now.id) return;
  const { reason } = st.pend; st.pend = null;
  if (reason === 'automatico' && (active === 2 || active === 3)) {
    st.adv += 1;
    note(active, `${st.adv} passaggi su 4 a schermo spento`, st.adv >= 4);
  }
  if (active === 4 && (reason === 'avanti' || reason === 'indietro')) {
    st[reason === 'avanti' ? 'next' : 'prev'] = true;
    note(4, `avanti ${st.next ? 'sì' : 'no'}, indietro ${st.prev ? 'sì' : 'no'}`, st.next && st.prev);
  }
  if (reason === 'ripresa' && (active === 5 || active === 6)) {
    const need = active === 5 ? 8 : 290;
    note(active, `ripreso dopo ${st.wait} s di pausa a schermo spento`, st.wait >= need);
  }
}
on((e) => {
  if (!active) return;
  if (e.type === 'time') sample();
  if (e.type === 'track') {
    last = null; if (e.reason !== 'manuale') st.run = 0;
    st.paused = 0;
    st.pend = document.hidden ? { reason: e.reason, id: e.track.id } : null;
  }
  if (e.type === 'pause') { sample(); st.paused = document.hidden ? Date.now() : 0; last = null; }
  if (e.type === 'playing' && st.paused) {
    st.wait = Math.round((Date.now() - st.paused) / 1000); st.paused = 0;
    if (document.hidden) st.pend = { reason: 'ripresa', id: state.queue[state.i].id };
    else if (active === 5 || active === 6) note(active, 'ripreso solo dopo aver riaperto l’app');
  }
});
document.addEventListener('visibilitychange', () => {
  log(document.hidden ? 'Schermo spento o app in secondo piano' : 'App di nuovo visibile');
  if (active && !audio.paused) sample();
});

/* Prova 9 */
export function checkDays() {
  const ids = read('mm-saved', []); const lastOpen = read('mm-open', 0);
  const days = lastOpen ? (Date.now() - lastOpen) / 864e5 : 0;
  if (ids.length) {
    const lost = ids.filter((id) => !has(id)).length;
    if (lost) { log(`Mancano ${lost} brani scaricati`); results[9] = { detail: `mancano ${lost} brani dopo ${Math.floor(days)} giorni` }; changed(); }
    else if (days >= 8) note(9, `brani presenti dopo ${Math.floor(days)} giorni`, true);
  }
  write('mm-open', Date.now());
}
