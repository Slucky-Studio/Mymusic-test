import { BUILTIN } from './tracks.js';
import * as store from './store.js';
import * as player from './player.js';
import { TESTS, results, startTest, stopTest, verdict, activeTest, onTests, checkDays } from './tests.js';
import { log, lines, onLog, clearLog, write } from './log.js';
import { draw, resetRibbon } from './ribbon.js';

const $ = (id) => document.getElementById(id);
const { audio } = player;
const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const mmss = (s) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');
const mb = (b) => `${(b / 1e6).toFixed(1).replace('.', ',')} MB`;
let tt;
function toast(text) { $('toast').textContent = text; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), 4000); }
function el(tag, props = {}, ...kids) { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; }

/* Player */
const PLAY = 'M7 4.5v15l12.5-7.5z'; const PAUSE = 'M6.500 5h4v14h-4zM13.500 5h4v14h-4z';
let dragging = false;
function paint() {
  const t = player.current();
  if (t) { $('title').textContent = t.title; $('sub').textContent = t.note || 'Dal tuo telefono'; const c = t.cover || 'img/icon-192.png'; if ($('cover').getAttribute('src') !== c) $('cover').src = c; }
  $('playicon').setAttribute('d', audio.paused ? PLAY : PAUSE);
  $('play').setAttribute('aria-label', audio.paused ? 'Play' : 'Pausa');
  $('pos').textContent = mmss(audio.currentTime); $('dur').textContent = mmss(audio.duration);
  if (!dragging) $('seek').value = audio.duration ? (audio.currentTime / audio.duration) * 1000 : 0;
}
player.on((e) => {
  if (!document.hidden) paint();
  if (e.type === 'error') toast('Brano non disponibile. Controlla la connessione e riprova.');
  if (e.type === 'missing') toast('Questo brano non è sul telefono. Scaricalo prima.');
  if (e.type === 'refused') toast('iOS ha bloccato l’avvio. Tocca play.');
});
audio.addEventListener('loadedmetadata', paint);
$('play').onclick = () => {
  if (!audio.paused) player.pause();
  else if (player.current()) player.play();
  else playList(BUILTIN, 0);
};
$('next').onclick = () => (player.current() ? player.next() : playList(BUILTIN, 0));
$('prev').onclick = () => (player.current() ? player.prev() : playList(BUILTIN, 0));
$('seek').oninput = () => { dragging = true; };
$('seek').onchange = () => { player.seek(($('seek').value / 1000) * audio.duration); dragging = false; };

/* Brani */
const own = () => store.all().filter((m) => m.own).map((m) => ({ id: m.id, title: m.title, own: true }));
function playList(list, index) {
  stopTest(); resetRibbon();
  player.load(list, { index, source: list.every((t) => store.has(t.id)) ? 'scaricati' : 'rete' });
}
async function songs() {
  const box = $('songs'); box.replaceChildren();
  const list = [...BUILTIN, ...own()];
  list.forEach((t, i) => {
    const m = store.all().find((x) => x.id === t.id);
    const go = el('button', { className: 'go' }, el('b', { textContent: t.title }), el('small', { textContent: m ? `Sul telefono, ${mb(m.size)}` : 'In rete' }));
    go.onclick = () => (t.own ? playList(own(), i - BUILTIN.length) : playList(BUILTIN, i));
    const row = el('div', { className: 'item' }, go);
    if (m) {
      const del = el('button', { className: 'pill', textContent: 'Elimina' }); del.setAttribute('aria-label', `Elimina ${t.title} dal telefono`);
      del.onclick = async () => {
        if (player.current()?.id === t.id && audio.src.startsWith('blob:')) { toast('Questo brano sta suonando. Cambia brano prima di eliminarlo.'); return; }
        try { await store.remove(t.id); saved(); log(`Eliminato ${t.title}`); } catch { toast('Eliminazione non riuscita. Riprova.'); }
        songs();
      };
      row.append(del);
    }
    box.append(row);
  });
  const all = store.all();
  $('dlinfo').textContent = all.length
    ? `${all.length === 1 ? '1 brano' : `${all.length} brani`}, ${mb(all.reduce((s, m) => s + m.size, 0))}. ${await store.persisted() ? 'Protetti dalla cancellazione automatica.' : 'Senza protezione dalla cancellazione automatica.'}`
    : 'Nessun brano scaricato.';
  $('download').disabled = BUILTIN.every((t) => store.has(t.id));
  $('download').textContent = $('download').disabled ? 'Brani scaricati' : 'Scarica i brani';
}
const saved = () => write('mm-saved', store.all().map((m) => m.id));
$('download').onclick = async () => {
  const b = $('download'); b.disabled = true;
  log(`Archiviazione protetta: ${await store.persist() ? 'sì' : 'no'}`);
  try {
    const todo = BUILTIN.filter((t) => !store.has(t.id));
    for (let i = 0; i < todo.length; i += 1) {
      b.textContent = `Scarico ${i + 1} di ${todo.length}`;
      const r = await fetch(todo[i].url, { cache: 'no-store' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      await store.save(todo[i].id, todo[i].title, new Blob([await r.arrayBuffer()], { type: 'audio/mpeg' }));
      saved();
    }
    log('Brani scaricati'); toast('Brani scaricati.');
  } catch (e) { log(`Download fermato: ${e.message}`); toast('Download interrotto. Controlla rete e spazio, poi riprova.'); }
  songs();
};
$('files').onchange = async (e) => {
  const list = [...e.target.files]; e.target.value = '';
  await store.persist();
  let ok = 0;
  for (const f of list) {
    try {
      await store.save(`tuo-${f.name}-${f.size}`, f.name.replace(/\.[^.]+$/, ''), new Blob([await f.arrayBuffer()], { type: f.type || 'audio/mpeg' }), true); ok += 1;
    } catch (err) { log(`${f.name} non salvato: ${err.message}`); }
  }
  saved(); songs(); toast(ok === list.length ? 'File aggiunti.' : `Aggiunti ${ok} file su ${list.length}. Controlla lo spazio libero.`);
};

/* Prove */
function tests() {
  const box = $('tests'); box.replaceChildren();
  TESTS.forEach((t) => {
    const r = results[t.n] || {};
    const card = el('article', { className: `panel test${activeTest() === t.n ? ' active' : ''}` });
    const body = el('div', { className: 'body' }, el('p', { className: 'dim', textContent: t.how }));
    if (r.detail) body.append(el('p', { className: 'found', textContent: `Rilevato: ${r.detail.replace(/^rilevati /, '')}` }));
    const row = el('div', { className: 'row' });
    if (!t.wait) row.append(el('button', { className: 'pill', textContent: activeTest() === t.n ? 'Ricomincia' : 'Avvia', onclick: () => { const err = startTest(t.n); if (err) toast(err); else resetRibbon(); } }));
    ['riuscita', 'fallita'].forEach((v) => {
      const b = el('button', { className: 'pill', textContent: v === 'riuscita' ? 'Riuscita' : 'Fallita', onclick: () => verdict(t.n, v) });
      b.setAttribute('aria-pressed', r.verdict === v); b.setAttribute('aria-label', `Prova ${t.n} ${v}`); row.append(b);
    });
    body.append(row);
    const head = el('div', {}, el('h3', { textContent: t.title }), el('span', { className: 'label', textContent: t.must ? 'Indispensabile' : 'Utile da sapere' }));
    card.append(el('span', { className: 'num', textContent: t.n }), head, body); box.append(card);
  });
}
onTests(() => { if (!document.hidden) tests(); });

async function report() {
  const { settings } = player;
  return [`MyMusic, prova audio del ${new Date().toLocaleString('it-IT')}`,
    `Dispositivo: ${navigator.userAgent}`, `Schermata Home: ${standalone ? 'sì' : 'no'}`,
    `Passaggio: ${settings.advance}. Comandi: ${settings.controls}. Protezione: ${await store.persisted() ? 'sì' : 'no'}. Brani: ${store.all().length}`, '',
    ...TESTS.map((t) => { const r = results[t.n] || {}; return `${t.n}. ${t.title}: ${r.verdict || 'da fare'}${r.detail ? ` (${r.detail})` : ''}`; }),
    '', 'Registro:', ...lines(150)].join('\n');
}
let ready = '';
async function refresh() { ready = await report(); $('log').textContent = lines(120).reverse().join('\n') || 'Ancora vuoto.'; }
$('copy').onclick = async () => {
  // Il testo è già pronto: iOS permette la copia solo subito dopo il tocco.
  try { await navigator.clipboard.writeText(ready); toast('Risultati copiati. Incollali nella chat.'); }
  catch { $('report').value = ready; $('report').hidden = false; $('report').select(); toast('Copia il testo dal riquadro.'); }
};
let rt; const soon = () => { if (document.hidden) return; clearTimeout(rt); rt = setTimeout(refresh, 100); };
onLog(soon); onTests(soon);
$('clear').onclick = () => { clearLog(); };

/* Impostazioni di prova */
function sets() {
  document.querySelectorAll('[data-set]').forEach((g) => g.querySelectorAll('button').forEach((b) => {
    b.setAttribute('aria-pressed', player.settings[g.dataset.set] === b.dataset.v);
    b.onclick = () => { player.setSetting(g.dataset.set, b.dataset.v); sets(); soon(); };
  }));
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { paint(); tests(); soon(); } });
window.addEventListener('resize', draw);

/* Avvio */
$('install').hidden = standalone;
log(`App aperta ${standalone ? 'dalla schermata Home' : 'nel browser'}`);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((e) => log(`Interfaccia offline non attiva: ${e.message}`));
sets(); tests(); draw();
try { await store.open(); checkDays(); } catch (e) { log(`Archivio non disponibile: ${e.message}`); toast('Archivio del telefono non disponibile.'); }
await songs(); refresh();
