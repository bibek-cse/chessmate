// The daily Short for uploading by hand: one puzzle, its answer and an invitation to the channel, cut to the beat of Memory Reboot.
//   node reels/edit.mjs out/story.json [used.json] [puzzle id]
// The film itself is silent. The song is added in the YouTube app, so edit_beat.py only reads the song to time the picture.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Fish, plan, pool, seeded } from './pick.mjs';

export const BAR = 428 / 180;                  // seconds: one bar of the slowed song
export const HIT = BAR / 2;                    // after the drop a strong hit falls every half bar
const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }, up = s => s.toUpperCase();
export const THEMES = ['indigo', 'violet', 'forest', 'steel'];

/** One bar of hook, two bars to think while the bass is silent, the drop, one move on every hit, and two bars for the channel. */
export function beats(s) {
  const drop = 3 * BAR, lands = s.line.map((_, i) => drop + i * HIT), mate = lands.at(-1), promo = Math.ceil((mate + 1.9 * HIT - drop) / BAR - .01) * BAR + drop, total = promo + 2 * BAR;
  return { ask: BAR, drop, lands, mate, promo, end: total };
}

export function captions(s) {
  return s.line.map((m, i) => {
    const took = i ? null : s.took, last = i === s.line.length - 1, solver = i % 2 === 0;
    if (last) return { big: 'CHECKMATE', small: m.san, badge: '#', tone: 'mate' };
    if (!solver) return { big: m.legal === 1 ? 'ONLY MOVE' : m.cap ? `${up(s.otherName)} TAKES` : 'THE KING RUNS'.replace('KING RUNS', m.piece === 'k' ? 'KING RUNS' : 'DEFENCE'), small: m.san, badge: '', tone: 'reply' };
    if (i === 0 && s.sac) return { big: `${up(NAME[m.piece])} SACRIFICE`, small: m.san, badge: '!!', tone: 'move' };
    const check = /\+/.test(m.san);
    return { big: took && !check ? `TAKES THE ${up(NAME[took])}` : check ? (m.cap ? 'TAKES. CHECK.' : 'CHECK') : 'A QUIET MOVE', small: m.san, badge: i === 0 ? '!!' : '!', tone: 'move' };
  });
}

export function words(s) {
  const pc = NAME[s.line[0].piece], side = s.sideName, titles = [
    ...(s.sac ? [`Would you give up your ${pc} here? 🤯♟️ #shorts`, `This ${pc} sacrifice ends the game 😳♟️ #shorts`] : [`This king has ${s.n} moves to live 😳♟️ #shorts`]),
    `Can you find mate in ${s.n} before the drop? 🔥♟️ #shorts`, `${side} to move. Mate in ${s.n}. Do you see it? 👀♟️ #shorts`];
  const description = [`${side} to move and mate in ${s.n}. Did you see it before the drop? Tell me in the comments.`, '', `Answer: ${s.solution}`, `The idea: ${s.idea.title.toLowerCase()}. ${s.idea.text}`, '',
    '🔔 A new puzzle every day: https://www.youtube.com/@ChessMateAI?sub_confirmation=1', '♟️ Play free in ChessMate AI: https://bibek-cse.github.io/chessmate/', '',
    `Puzzle rated ${s.rating}, from the open Lichess database (CC0). Chess pieces by Colin M.L. Burnett, CC BY-SA 3.0.`, '', '#chess #chesspuzzle #checkmate #chessedit #shorts'].join('\n');
  return { title: titles[s.seed % titles.length], description };
}

export function dress(s, n = 0) {
  const time = beats(s), cut = f => Math.round(f * 60);
  Object.assign(s, { edit: 'beat', fps: 60, bar: BAR, hit: HIT, time, theme: THEMES[n % THEMES.length], captions: captions(s), music: 'shorts-app', loops: true, yt: words(s) });
  s.t = { total: cut(time.end) }; return s;
}

const good = p => p.moves.length >= 3 && p.moves.length <= 7 && p.rating >= 1000 && p.rating <= 2600 && p.themes.includes('sacrifice');
export async function make(used = [], wanted = '') {
  const fish = await new Fish().init(), { list } = pool(), rnd = seeded('edit' + used.length + (used.at(-1) || ''));
  try {
    const rows = wanted ? list.filter(p => p.id === wanted) : list.filter(p => good(p) && !used.includes(p.id)).map(p => [rnd() + (p.moves.length === 5 ? .35 : 0), p]).sort((a, b) => b[0] - a[0]).slice(0, 80).map(x => x[1]);
    for (const p of rows) {
      const s = await plan(fish, p); if (!s || !wanted && !s.sac) continue;
      const row = s.fen.split(' ')[0].split('/')[8 - s.line[0].to[1]].replace(/\d/g, d => '.'.repeat(d)), on = row['abcdefgh'.indexOf(s.line[0].to[0])];
      s.took = on === '.' ? null : on.toLowerCase();
      // the prediction bar before the answer: what the engine thinks after one glance (depth 1), as a chance to win
      const look = await fish.go(s.fen, '', 1); s.first = Math.min(.95, Math.max(.05, look?.cp === undefined ? .5 : 1 / (1 + Math.exp(-.00368208 * look.cp))));
      return dress(s, used.length);
    }
  } finally { fish.quit(); }
  throw Error('No unused puzzle is left for the daily edit');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , OUT, USED, ID = ''] = process.argv, used = USED && existsSync(USED) ? JSON.parse(readFileSync(USED, 'utf8')) : [];
  const s = await make(used, ID); mkdirSync(dirname(OUT), { recursive: true }); writeFileSync(OUT, JSON.stringify(s)); console.log(s.yt.title, '|', s.id, '|', s.solution, '|', s.time.end.toFixed(1), 's');
}
