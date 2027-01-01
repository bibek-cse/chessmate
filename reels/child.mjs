// Plans one Short that belongs to a longer video: node reels/child.mjs out/story.json out/log.json [video id]
// Game analysis → its story Short first, then other key moments of the same game. Lesson → new practice positions on the same tactic or opening.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { Chess } from '../js/chess.js';
import { Fish, seeded, dress } from './pick.mjs';
import { predictionEdit } from './quick.mjs';
import { study, shows, tell, pool, trapRow, TOPICS } from './lesson.mjs';
import { plan, storyId, replay } from './story.mjs';
import { parents, card, link } from './next.mjs';
import { nextTrack, retime } from './mix.mjs';

const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }, SIDE = { w: 'White', b: 'Black' }, other = s => s === 'w' ? 'b' : 'w', cap1 = s => s[0].toUpperCase() + s.slice(1);
const ply = (m, more = {}) => ({ from: m.from, to: m.to, cap: !!m.captured, piece: m.piece, san: m.san, ...more });
const label = m => m.captured ? 'Take the ' + NAME[m.captured] : /[+#]/.test(m.san) ? cap1(NAME[m.piece]) + ' check' : `${cap1(NAME[m.piece])} to ${m.to}`;
const clamp = r => r.mate != null ? (r.mate > 0 ? 1e4 : -1e4) : r.cp;
const title = s => cap1(s.toLowerCase()).replace(/\b(legal|stafford|mortimer|noah|budapest|englund|siberian|french|elephant|caro-kann|damiano|king|dragon|shilling)\b/g, cap1);

// A checked position from lesson.mjs study() → the plan that quick-scene.js draws.
function quiz(s, next, o) {
  const rnd = seeded(s.id), pick = a => a[Math.floor(rnd() * a.length)], S = SIDE[s.side], foe = other(s.side);
  s.pos = [new Chess(s.fen)]; for (const { m } of s.line) { const n = new Chess(s.pos.at(-1).fen()); n.move(m.san); s.pos.push(n); }
  const king = c => c.board().flat().find(p => p && p.type === 'k' && p.color === foe).square, notes = s.line.map((_, i) => tell(s, i, a => a[0]));
  const options = s.options.map((q, i) => ply(q.m, { l: 'ABC'[i], label: label(q.m), ...(q.answer ? { answer: true } : { first: q.m.captured ? `Takes the ${NAME[q.m.captured]}...` : 'It looks natural...', why: q.d, ref: ply(q.a) }) }));
  options.forEach(x => { x.san = x.san.replace('#', '+'); });
  const words = f => options.map((x, i) => f(s.options[i].m)); if (new Set(options.map(x => x.label)).size < 3) { const w = words(m => `${cap1(NAME[m.piece])} ${m.captured ? 'takes' : 'to'} ${m.to}`); options.forEach((x, i) => { x.label = w[i]; }); }
  const t = { slam: 830, reply: 900 }; t.mate = 900 + 40 * (s.line.length - 2); t.recap = t.mate + 68; t.end = t.mate + 176; t.total = t.mate + 276; t.more = t.end + 8;
  const line = s.line.map(({ m }, i) => ply(m, { solver: i % 2 === 0, land: i ? 900 + 40 * (i - 1) : 830, note: notes[i].d }));
  const answer = 'ABC'[s.at], solution = line.map(m => m.san).join(' '), idea = o.idea || { title: notes[0].t.startsWith(S.toUpperCase() + ' PLAYS') ? notes[0].d.replace(/\.$/, '').toUpperCase() : notes[0].t, text: notes[0].d };
  const out = { id: s.id, kind: 'short', topic: o.topic, fen: s.fen, side: s.side, sideName: S, rating: s.rating, themes: s.themes, sac: !!notes[0].sac, game: o.game || null, replay: !!o.game, context: o.context, ask: o.ask, card: o.card, options, answer, line, kings: s.pos.map(king), solution, idea, t, seed: Math.floor(rnd() * 1e9), next, trap: !!o.card };
  const titles = o.titles(out, pick).map(x => x + ' #shorts').filter(x => x.length <= 98);
  out.yt = { titles, start: Math.floor(rnd() * titles.length), tags: ['chess', 'chess shorts', 'chess puzzle', 'guess the move', ...o.tags, 'learn chess', 'ChessMate AI'].filter((x, i, a) => a.indexOf(x) === i),
    description: [...o.intro(out), '', 'You have 5 seconds: A, B or C? Comment your answer before the reveal!', '', link(next), '', 'Play free at your level in ChessMate AI: https://bibek-cse.github.io/chessmate/', 'Subscribe to ChessMate AI for more.', '', `Answer (pause before you read): ${answer}, ${solution}. ${idea.text}`, o.source, '', `#chess ${o.hash} #shorts`, '', 'Puzzle reference: ' + s.id].join('\n') };
  return predictionEdit(out);
}
const finish = (s, log) => { dress(s, log.filter(r => r.kind !== 'lesson')); const had = new Set(log.map(r => r.title)), T = [...s.yt.titles.slice(s.yt.start), ...s.yt.titles.slice(0, s.yt.start)]; s.yt.title = T.find(t => !had.has(t)) || `${T[0].replace(' #shorts', '')} No. ${had.size + 1} #shorts`.slice(0, 98); return s; };

// Other moments of the same game where one move was clearly best and was really played.
async function moment(fish, g, next, log) {
  const hash = createHash('sha256').update(g.m).digest('hex').slice(0, 10), used = new Set(log.map(r => r.id)), r = replay(g.m, g.r), c = [], full = x => x.join(' ').trim(), where = `${g.pl}, ${g.y}`;
  const taken = log.filter(x => x.id.startsWith(`moment-${hash}-`)).map(x => +x.id.split('-')[2]);
  for (let i = 12; i + 3 <= r.list.length; i++) { const m = r.list[i]; if (Math.abs(i - g.p) < 3 || taken.some(t => Math.abs(t - i) < 4) || /[ekq]/.test(m.flags) || m.promotion || m.piece === 'k' || r.list[i - 1].captured && r.list[i - 1].to === m.to) continue; c.push([(m.san.includes('+') ? 1 : 0) + (m.captured ? .6 : .4) + (r.list[i].color === g.r ? .8 : 0) + Math.abs(i - g.p) * -.01, i]); }
  for (const [, i] of c.sort((a, b) => b[0] - a[0])) {
    const id = `moment-${hash}-${i}`, m = r.list[i]; if (used.has(id)) continue;
    const q = await fish.go(r.fens[i], '', 13); if (!q || clamp(q) < 200 || q.pv[0] !== m.lan) continue;
    let s = null; for (const n of [5, 3]) if (!s && i + n <= r.list.length) s = await study(fish, { id, pre: r.fens[i - 1], moves: r.list.slice(i - 1, i + n).map(x => x.lan), rating: 0, themes: [] });
    if (!s) continue;
    const me = m.color === 'w' ? g.w : g.b, you = m.color === 'w' ? g.b : g.w, last = me[1], no = (i >> 1) + 1;
    return finish(quiz(s, next, { topic: 'game', game: { white: full(g.w), black: full(g.b), player: last, event: where }, context: where, ask: `What did ${last} play?`,
      titles: (x, pick) => [`Can you think like ${last}? 5 seconds 👀 ${where}`, `${last} found this move against ${you[1]} 🤯 Would you?`, `Move ${no}. ${last} to play. What would you do? 😳`, `One move changed this game 😱 ${last} vs ${you[1]}, ${g.y}`, `${you[1]} did not see this coming 💀 ${where}`],
      intro: () => [`${where}. ${full(me)} is playing ${full(you)}. It is move ${no}, and there is one move that stands out.`], tags: [g.w[1], g.b[1], 'chess history', 'famous chess games'], hash: '#chesshistory #guessthemove', source: `${full(g.w)} vs ${full(g.b)}, ${where}. Checked with Stockfish.` }), log);
  }
  return null;
}

// New positions on the same tactic or opening. The puzzle set has hundreds for most of them.
async function practice(fish, topic, next, log) {
  const M = TOPICS[topic]; if (!M) return null;
  const used = new Set(log.flatMap(r => r.kind === 'lesson' ? r.id.split('-').slice(1).filter(x => !x.startsWith('trap')) : [r.id])), rnd = seeded('practice' + topic + log.length);
  const traps = M.open ? M.open.traps.filter(t => !used.has(t.id) && t.line.split(' ').length >= t.at + 3).map(trapRow) : [];
  const rows = pool().filter(r => r.themes.includes(M.open ? 'opening' : topic) && !used.has(r.id)).map(r => [rnd() - (r.rating > 1900 ? .4 : 0), r]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
  for (const p of [...traps, ...rows.slice(0, 60)]) {
    if (p.trap) p.moves = p.moves.slice(0, 1 + Math.min(7, p.moves.length - 1 - (p.moves.length % 2)));
    const s = await study(fish, p); if (!s || s.line.length < 3 || (!M.open && !shows(topic, s))) continue;
    const t = p.trap, N = M.name, S = SIDE[s.side], an = /^[aeiou]/i.test(N) ? 'an' : 'a', plain = /mate$|check$/.test(N);
    return finish(quiz(s, next, { topic, context: t ? 'OPENING TRAP' : M.open ? 'OPENING PUZZLE' : N, ask: t ? 'What is the punishment?' : s.mate ? 'Find the winning move' : `Find the best move`, card: t ? [N, 'THE TRAP', title(t.name)].map(x => x.toUpperCase()) : undefined, idea: t || !M.open ? { title: t ? t.name : M.big, text: t ? M.tipd : M.d } : undefined,
      titles: x => t ? [`${title(t.name)}: would you fall for it? 💀`, `One careless move in the ${N} 😳`, `This looks safe. It is a trap 💀 ${N}`, `Play this opening? Then you must know this trap 🤯`]
        : M.open ? [`The game just started, and one side is already lost 💀`, `Punish this opening mistake in 5 seconds 👀`, `${S} made one careless opening move. Find the win 😳`.replace(S, SIDE[other(s.side)])]
        : [`Can you spot the ${N} in 5 seconds? 👀`, ...(s.mate ? [`One move, and the game is over 💀 ${cap1(N)}`] : [`One move changes everything 💥 ${cap1(N)}`]), `Would you miss this ${N}? 🤔`, `${S} to move. Do you see the ${N}? 😳`, ...(x.sac ? [`Why give up the ${NAME[s.line[0].m.piece]} here? 🤯`] : []), ...(s.rating ? [`Can you solve this ${s.rating}-rated ${N}? 🔥`] : [])],
      intro: () => [t ? `${t.oops || 'One careless move.'} That is the mistake. Can you punish it?` : M.open ? `The opening is not even finished, and ${SIDE[other(s.side)]} has already made a mistake. Can you punish it?` : `${S} to move. Somewhere in this position there is ${plain || /^(removing|dangerous)/.test(N) ? 'a chance for' : ''} ${an} ${N}. ${M.d}`.replace(/\s+/g, ' ')],
      tags: [N, M.open ? 'chess opening' : 'chess tactics', ...(t ? ['chess trap', title(t.name)] : [])], hash: M.open ? '#chessopening #chesstrap' : '#chesstactics #chesspuzzle', source: s.rating ? `Puzzle rated ${s.rating}, from the open Lichess puzzle database (CC0). Checked with Stockfish.` : `${s.better ? `The best defence was ${s.better.m.san}. ` : ''}Checked with Stockfish.` }), log);
  }
  return null;
}

export async function child(fish, r, log) {
  const next = card(r);
  if (r.edit !== 'analysis') return practice(fish, r.topic, next, log);
  if (!log.some(x => x.id === storyId(r.record.m))) { const s = await plan(fish, r.record, log, next), t = s && nextTrack(log, 'story'); if (s) return t ? retime(s, t) : s; }
  return moment(fish, r.record, next, log);
}
export async function make(log, wanted = '') {
  const list = parents(log).filter(r => !wanted || r.video === wanted), fish = await new Fish().init();
  try { for (const r of list) { const s = await child(fish, r, log); if (s) return s; console.log('Nothing new left for', r.title); } } finally { fish.quit(); }
  throw Error('No video can take another Short yet');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = await make(JSON.parse(readFileSync(process.argv[3], 'utf8')), process.argv[4]);
  writeFileSync(process.argv[2], JSON.stringify(s, null, 1)); console.log(s.yt.title, '|', s.edit, '|', s.topic, '|', s.id, '| for:', s.next.title);
}
