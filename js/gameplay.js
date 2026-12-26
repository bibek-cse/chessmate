// Gameplay section: positions to play against Stockfish in three parts (opening, middlegame, endgame),
// an opponent that adapts to you in each part, and a record of how accurately you play each part.
import { Chess } from './chess.js';
import { get, set } from './store.js';
import { LINES, bookName } from './book.js';
import * as Coach from './coach.js';
import * as P from './puzzles.js';

export const PHASES = {
  opening: { name: 'Opening', icon: 'wp', one: 'an opening', blurb: 'Start from a main line and play on. Known moves are marked as book moves.', lessons: ['opening'] },
  middle: { name: 'Middlegame', icon: 'wn', one: 'a middlegame', blurb: 'Positions from real games at your level. Most hide one critical moment, and nobody tells you when it is.', lessons: ['tactics', 'strategy'] },
  end: { name: 'Endgame', icon: 'wk', one: 'an endgame', blurb: 'Few pieces, exact moves. Bring the point home or hold the draw.', lessons: ['endgame'] },
};
export const KINDS = {
  opening: [['any', 'Coach picks'], ['e4 e5', '1.e4 e5'], ['sicilian', 'Sicilian'], ['e4 other', 'Other vs 1.e4'], ['d4 d5', '1.d4 d5'], ['d4 other', 'Indian & others'], ['flank', 'English & Réti']],
  middle: [['any', 'Coach picks'], ['attack', 'Attack the king'], ['defend', 'Defend'], ['equal', 'Equal fight'], ['convert', 'Win a won game']],
  end: [['any', 'Coach picks'], ['pawnEndgame', 'Pawns'], ['rookEndgame', 'Rooks'], ['bishopEndgame', 'Bishops'], ['knightEndgame', 'Knights'], ['queenEndgame', 'Queens']],
};
// Opening while the pieces are still on the board and the move number is low; endgame once six or fewer pieces (no pawns, no kings) are left.
export function phaseOf(fen) {
  const [b, , , , , mv] = fen.split(' '), n = (b.match(/[nbrq]/gi) || []).length;
  return n <= 6 ? 'end' : (+mv <= 10 && n >= 12) || bookName(fen) ? 'opening' : 'middle';
}

// ---------- how well you play each part ----------
const blank = () => ({ n: 0, acc: null, w: 0, d: 0, l: 0, off: 0 });
export function stats() { const s = get('phases', {}); return Object.fromEntries(Object.keys(PHASES).map(k => [k, { ...blank(), ...s[k] }])); }
export const moveAcc = loss => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
export function recordMoves(notes) { // each judged move counts for the part of the game it was played in
  const s = stats(); for (const n of notes) { if (!n.j || n.j.lossWp == null || n.j.cls === 'forced') continue; const x = s[phaseOf(n.fenBefore)], a = moveAcc(n.j.lossWp); x.n++; x.acc = x.acc == null ? a : x.acc + (a - x.acc) / Math.min(x.n, 60); }
  set('phases', s);
}
export function recordGame(phase, win, draw) { if (!PHASES[phase]) return; const s = stats(), x = s[phase]; x[win ? 'w' : draw ? 'd' : 'l']++; x.off = Math.max(-300, Math.min(700, x.off + (win ? 60 : draw ? 10 : -40))); set('phases', s); }
// Opponent strength: a little above your puzzle rating, then up after wins and down after losses, separately for each part.
export const level = (phase, rating) => Math.max(500, Math.min(3200, Math.round((rating + 50 + stats()[phase].off) / 50) * 50));
// The part to recommend: the middlegame until all three have been measured, then the least accurate one.
export function weakest() {
  const s = stats(), ks = Object.keys(PHASES), few = k => s[k].n < 12;
  if (few('middle')) return { k: 'middle', why: 'Most games are decided here, and I have not seen enough of your middlegames yet.' };
  const un = ks.find(few); if (un) return { k: un, why: `I have not seen enough of your ${PHASES[un].name.toLowerCase()} yet.` };
  const k = ks.sort((a, b) => s[a].acc - s[b].acc)[0]; return { k, why: `Your accuracy is lowest here: ${Math.round(s[k].acc)}%.` };
}

// ---------- positions ----------
const pickOne = a => a[Math.floor(Math.random() * a.length)];
const OPEN = { 'e4 e5': m => /^e4 e5/.test(m), sicilian: m => /^e4 c5/.test(m), 'e4 other': m => /^e4 (?!e5|c5)/.test(m), 'd4 d5': m => /^d4 d5/.test(m), 'd4 other': m => /^d4 (?!d5)/.test(m), flank: m => /^(c4|Nf3)/.test(m) };
export function openingAt(i, me) {
  const [name, line] = LINES[i], mv = line.split(' '), c = new Chess(), n = Math.max(4, Math.floor(mv.length / 2)); mv.slice(0, n).forEach(m => c.move(m));
  return { fen: c.fen(), me: me || pickOne(['w', 'b']), label: name, goal: 'Finish development, get your king safe, then make a plan.', phase: 'opening', key: name };
}
const TEST = {
  attack: p => Coach.skillsOf(p).some(k => k === 'king' || k === 'mate'), defend: p => p.themes.includes('defensiveMove') || p.themes.includes('equality'),
  convert: p => p.themes.includes('crushing'),
};
// {fen, me, label, goal, phase, key}. Middlegames and endgames come from rated Lichess positions near your rating.
export function position(phase, kind, rating, s = Coach.state(), me) {
  const used = get('played', []);
  if (phase === 'opening') {
    const ok = LINES.map((l, i) => i).filter(i => !OPEN[kind] || OPEN[kind](LINES[i][1])), fresh = ok.filter(i => !used.includes(LINES[i][0]));
    return openingAt(pickOne(fresh.length ? fresh : ok), me);
  }
  if (kind === 'equal') { // a main line played to its end: a balanced early middlegame
    const all = LINES.filter(l => l[1].split(' ').length >= 11), fresh = all.filter(l => !used.includes('mid ' + l[0])), [name, line] = pickOne(fresh.length ? fresh : all), b = new Chess(); line.split(' ').forEach(m => b.move(m));
    return { fen: b.fen(), me: me || pickOne(['w', 'b']), phase, key: 'mid ' + name, label: `${name}, after the opening`, goal: 'The position is about equal. Make a plan and outplay the engine.' };
  }
  const theme = phase === 'end' ? 'endgame' : 'middlegame', weak = Coach.needs(s).slice(0, 4).map(x => x.k);
  let c = Coach.pool(s).filter(p => p.themes.includes(theme) && !/mateIn1|mateIn2/.test(p.themes.join(' ')) && !used.includes(p.id) && (kind === 'any' || (TEST[kind] ? TEST[kind](p) : p.themes.includes(kind))));
  c = c.map(p => ({ p, c: Math.abs(p.rating - rating) / 100 - (kind === 'any' && Coach.skillsOf(p).some(k => weak.includes(k)) ? 1 : 0) + Math.random() })).sort((a, b) => a.c - b.c).slice(0, 300).map(x => x.p);
  const after = kind === 'convert'; // start after the combination instead of before it
  for (const p of c) {
    const b = new Chess(p.fen), my = b.turn() === 'w' ? 'b' : 'w'; (after ? p.moves : p.moves.slice(0, 1)).forEach(m => b.move(m));
    if (b.isGameOver() || b.moves().length < 2 || phaseOf(b.fen()) !== phase) continue;
    return { fen: b.fen(), me: my, phase, key: p.id, label: `a ${p.rating}-rated ${theme}`,
      goal: after ? 'You are winning. Bring it home.' : kind === 'defend' || Coach.skillsOf(p).includes('def') ? 'You are under pressure. Find the moves that hold.' : 'There is a strong idea here now. Find it, then keep the advantage.' };
  }
  return null;
}
export function markPlayed(key) { if (!key) return; set('played', get('played', []).filter(k => k !== key).concat(key).slice(-300)); if (/^li_/.test(key)) { const s = P.seen(); s[key] = Date.now(); set('seen', s); } }
