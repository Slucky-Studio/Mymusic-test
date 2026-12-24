export const SHORT = [1, 2, 3, 4, 5].map((n) => ({
  id: `prova-${n}`, title: `Prova ${n}`, note: n === 1 ? '1 rintocco all’inizio' : `${n} rintocchi all’inizio`,
  url: `audio/prova-${n}.mp3`, cover: `img/cover-${n}.png`,
}));
export const LONG = { id: 'lunga', title: 'Prova lunga', note: '11 minuti, 2 rintocchi ogni minuto', url: 'audio/lunga.mp3', cover: 'img/cover-6.png' };
export const BUILTIN = [...SHORT, LONG];
