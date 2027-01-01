import {predictionEdit,quickEdit} from './quick.mjs';
import {nextTrack,credit} from './mix.mjs';
import {recent} from './recent.mjs';
import { chooseDesign } from './designs.js';
// Picks one puzzle nobody has seen on the channel yet and turns it into a reel plan (story.json).
//   node reels/pick.mjs out/story.json [log.json] [puzzle id]
// Three options are shown. Stockfish checks that the answer forces mate in exactly N and that the two others do not.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Chess } from '../js/chess.js';
import { CLASSICS } from '../js/classics.js';

const at = p => fileURLToPath(new URL('../' + p, import.meta.url));
const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }, VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const cap1 = s => s[0].toUpperCase() + s.slice(1), SIDE = { w: 'White', b: 'Black' }, DEPTH = 16;

// Deterministic choices: the same puzzle always gives the same reel.
export const seeded = str => { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; };

// ---------- the idea behind each mate (only names the puzzle data itself gives) ----------
const IDEAS = [
  ['smotheredMate', 'SMOTHERED MATE', 'The king is boxed in by its own pieces.'],
  ['backRankMate', 'BACK-RANK MATE', 'No air on the back row, no way out.'],
  ['anastasiaMate', 'ANASTASIA\'S MATE', 'Knight and rook trap the king on the edge.'],
  ['arabianMate', 'ARABIAN MATE', 'Rook and knight finish it in the corner.'],
  ['bodenMate', 'BODEN\'S MATE', 'Two bishops cross their diagonals.'],
  ['doubleBishopMate', 'TWO-BISHOP MATE', 'Two diagonals close at once.'],
  ['operaMate', 'OPERA MATE', 'A rook mates, a bishop protects it.'],
  ['morphysMate', 'MORPHY\'S MATE', 'Bishop and rook close the corner.'],
  ['pillsburysMate', 'PILLSBURY\'S MATE', 'Rook and bishop attack the open king.'],
  ['epauletteMate', 'EPAULETTE MATE', 'Its own pieces block both sides.'],
  ['dovetailMate', 'DOVETAIL MATE', 'The queen covers every square but two.'],
  ['swallowstailMate', 'SWALLOW\'S TAIL MATE', 'The king\'s own pieces block the exits.'],
  ['hookMate', 'HOOK MATE', 'Rook, knight and pawn work together.'],
  ['blindSwineMate', 'BLIND SWINE MATE', 'Two rooks on the seventh row.'],
  ['doubleCheck', 'DOUBLE CHECK', 'Two checks at once. The king has to move.'],
  ['discoveredCheck', 'DISCOVERED CHECK', 'One piece moves, another gives check.'],
  ['attraction', 'ATTRACTION', 'Pull the king onto the wrong square.'],
  ['deflection', 'DEFLECTION', 'Drag the defender away, then strike.'],
  ['clearance', 'CLEARANCE', 'Open the line first, then use it.'],
  ['interference', 'INTERFERENCE', 'Cut the line between the defenders.'],
  ['pin', 'THE PIN', 'A pinned piece cannot help its king.'],
  ['quietMove', 'THE QUIET MOVE', 'The threat matters more than a check.'],
  ['sacrifice', 'THE SACRIFICE', 'Material does not matter if it is mate.'],
  ['exposedKing', 'THE OPEN KING', 'No pawns in front, nowhere to hide.'],
];
const FAMOUS = { opera: 2, immortal: 2, evergreen: 4 };          // solver moves shown at the end of each classic game
const HOOKS = [['FIND THE', 'WINNING', 'MOVE'], ['CAN YOU', 'SEE THE', 'MATE?'], ['ONE MOVE', 'ENDS THE', 'GAME'], ['WHAT', 'WOULD YOU', 'PLAY?'], ['ONLY ONE', 'MOVE', 'WINS']];

// ---------- Stockfish (the copy the app ships) ----------
export class Fish {
  constructor() { this.p = spawn('node', [at('engine/stockfish-19-lite-single.js')], { stdio: ['pipe', 'pipe', 'ignore'] }); this.buf = ''; this.on = () => {}; this.p.stdout.on('data', d => { this.buf += d; let k; while ((k = this.buf.indexOf('\n')) >= 0) { const l = this.buf.slice(0, k).trim(); this.buf = this.buf.slice(k + 1); this.on(l); } }); }
  send(s) { this.p.stdin.write(s + '\n'); }
  wait(tok) { return new Promise(ok => { this.on = l => { if (l === tok) ok(); }; }); }
  async init() { let w = this.wait('uciok'); this.send('uci'); await w; this.send('setoption name Hash value 32'); w = this.wait('readyok'); this.send('isready'); await w; return this; }
  go(fen, move = '', depth = DEPTH) { // → {cp|mate, pv} from the side to move
    return new Promise(ok => { let r = null;
      this.on = l => { const m = l.match(/^info depth \d+ .*score (cp|mate) (-?\d+).* pv (.+)$/);
        if (m && !/ (upper|lower)bound/.test(l)) r = { [m[1]]: +m[2], pv: m[3].split(' ') }; else if (l.startsWith('bestmove')) ok(r); };
      this.send('ucinewgame'); this.send('position fen ' + fen); this.send(`go depth ${depth}` + (move ? ' searchmoves ' + move : '')); });
  }
  quit() { this.send('quit'); this.p.kill(); }
}

const plain = m => !m.promotion && !/[ekq]/.test(m.flags);          // the board animation handles moves and captures
const ply = (m, more = {}) => ({ from: m.from, to: m.to, cap: !!m.captured, piece: m.piece, san: m.san, ...more });
const label = m => m.captured ? 'Take the ' + NAME[m.captured] : /[+#]/.test(m.san) ? cap1(NAME[m.piece]) + ' check' : `${cap1(NAME[m.piece])} to ${m.to}`;

const dir = m => { const x = m.to.charCodeAt(0) - m.from.charCodeAt(0), y = m.to[1] - m.from[1]; return Math.round(Math.atan2(y, x) * 8 / Math.PI); };
const overlap = (a, b) => a.from === b.from && dir(a) === dir(b) || a.to === b.to && a.piece === b.piece;   // arrows that would hide each other

// ---------- two tempting moves that fail ----------
async function decoys(fish, fen, answer, trap) {
  const c = new Chess(fen), side = c.turn(), other = SIDE[side === 'w' ? 'b' : 'w'];
  const tempt = m => (m.from + m.to === trap ? 6 : 0) + (m.san.includes('+') ? 3 : 0) + (m.captured ? 1 + VAL[m.captured] / 3 : 0) + (m.piece === answer.piece ? .5 : 0) + (m.piece === 'q' ? .5 : 0) - (m.piece === 'k' ? 3 : 0);
  const list = c.moves({ verbose: true }).filter(m => plain(m) && !(m.from === answer.from && m.to === answer.to) && m.san !== answer.san).sort((a, b) => tempt(b) - tempt(a)).slice(0, 14), out = [];
  for (const m of list) {
    if (tempt(m) < 1 && out.length + list.length > 4 && list.indexOf(m) > 7) break;
    if (overlap(m, answer) || out.some(o => overlap(o, m) || o.from === m.from)) continue;            // three different ideas
    const r = await fish.go(fen, m.from + m.to); if (!r || r.mate > 0 || r.cp > 450 || !r.pv[1]) continue;   // still winning easily: not a fair wrong answer
    const n = new Chess(fen); n.move(m.from + m.to); if (n.isGameOver()) continue;
    const a = n.move(r.pv[1]); if (!plain(a)) continue;
    const why = r.mate < 0 ? (a.san.includes('#') ? `...but ${a.san} is checkmate for ${other}.` : `...but ${a.san}, and ${other} is the one who mates.`)
      : a.captured && a.to === m.to && m.captured && VAL[m.captured] >= VAL[m.piece] ? `...but ${a.san}. Just a trade, no mate.`
      : a.captured && a.to === m.to ? `...but ${a.san}. The ${NAME[m.piece]} is gone.`
      : a.captured ? `...but ${a.san} takes the ${NAME[a.captured]}.`
      : r.cp <= -100 ? `...but ${a.san}, and ${other} is better.` : r.cp < 100 ? `...but ${a.san} holds.` : `...but ${a.san}. No mate here.`;
    out.push(ply(m, { label: label(m), first: m.captured ? `Takes the ${NAME[m.captured]}${m.san.includes('+') ? ' with check' : ''}...` : m.san.includes('+') ? 'Check. Looks dangerous...' : 'It looks natural...', why, eval: r.mate ? '#' + r.mate : r.cp / 100, ref: ply(a) }));
    if (out.length === 2) return out;
  }
  return null;
}

// ---------- one puzzle → one plan, or null if it does not make a good reel ----------
export async function plan(fish, p) {
  const c = new Chess(p.fen), side = c.turn(), S = SIDE[side], O = SIDE[side === 'w' ? 'b' : 'w'], n = (p.moves.length + 1) / 2, rnd = seeded(p.id);
  const line = [], king = t => c.board().flat().find(x => x && x.type === 'k' && x.color !== t).square;
  const kings = [king(side)];
  for (let i = 0; i < p.moves.length; i++) {
    const legal = c.moves().length, m = c.move(p.moves[i]); if (!plain(m)) return null;
    const chk = /[+#]/.test(m.san), what = m.captured ? `${cap1(NAME[m.piece])} takes ${NAME[m.captured]}` : cap1(NAME[m.piece]);
    line.push(ply(m, { solver: i % 2 === 0, legal, note: i % 2 ? (legal === 1 ? 'Forced. No other legal move.' : m.captured ? `${O} takes.` : legal <= 3 ? `Only ${legal} legal moves.` : `${O} tries to hold on.`) : what + (chk ? '. Check.' : '. No check, just a threat.') }));
    kings.push(king(side));
  }
  if (!c.isCheckmate()) return null;
  const best = await fish.go(p.fen, '', 18); if (!best || best.mate !== n) return null;                       // the engine agrees: mate in exactly n
  if (best.pv[0] !== p.moves[0]) { const same = await fish.go(p.fen, p.moves[0], 18); if (!same || same.mate !== n) return null; }
  const two = await decoys(fish, p.fen, line[0], p.trap); if (!two) return null;
  const reply = line[1], sac = reply.cap && reply.to === line[0].to && VAL[line[0].piece] > VAL[new Chess(p.fen).get(line[0].to)?.type || 'k'] && VAL[line[0].piece] > 1;
  line[0].note = sac ? `${S} gives up the ${NAME[line[0].piece]}.` : p.depth === 13 ? 'Stockfish misses it at depth 12.' : p.depth >= 6 ? `Stockfish needs depth ${p.depth} to find it.` : /\+/.test(line[0].san) ? line[0].note : 'A quiet move. No check at all.';
  const k = Math.floor(rnd() * 3), options = [...two]; options.splice(k, 0, ply(new Chess(p.fen).move(p.moves[0]), { answer: true, label: '' })); options[k].label = label(new Chess(p.fen).move(p.moves[0]));
  const letters = 'ABC'; options.forEach((o, i) => { o.l = letters[i]; });
  const idea = IDEAS.find(([t]) => p.themes.includes(t)) || ['', `MATE IN ${n}`, 'Check the forcing moves first.'];
  const checker = c.attackers(kings.at(-1), side)[0], num = +p.fen.split(' ')[5] || 1;
  let text = side === 'b' ? '1... ' : ''; line.forEach((m, i) => { const k = i + (side === 'b' ? 1 : 0); text += (k % 2 === 0 ? `${k / 2 + 1}. ` : '') + m.san + ' '; });
  // ---------- frames (30 a second): fixed until the first move, then one move every 40 frames, mate on the bar ----------
  const t = { slam: 830, reply: 900 }; t.mate = 900 + 80 * (n - 1); t.recap = t.mate + 68; t.end = t.mate + 176; t.total = t.mate + 276;
  line.forEach((m, i) => { m.land = i === 0 ? t.slam : i === p.moves.length - 1 ? t.mate : t.reply + 40 * (i - 1); });
  const story = { id: p.id, fen: p.fen, side, sideName: S, otherName: O, n, rating: p.rating || 0, themes: p.themes, game: p.game || null, sac, options, answer: letters[k], line, kings, checker, idea: { title: idea[1], text: idea[2] },
    hook: p.game ? HOOKS[0] : HOOKS[Math.floor(rnd() * HOOKS.length)], sub: p.game ? `${p.game.place}, ${p.game.year}. ${S} to move.` : `${S} to move. Mate in ${n}.`, solution: text.trim(), t, seed: Math.floor(rnd() * 1e9), num };
  story.yt = words(story, rnd); return story;
}

// ---------- title and description ----------
export function words(s, rnd = seeded(s.id)) {
  const pc = NAME[s.line[0].piece], T = s.game ? [`${s.game.title}: can you find the finish?`, `${s.game.place} ${s.game.year}: would you see this mate in ${s.n}?`]
    : [...(s.sac ? [`Would you give up your ${pc} here?`, `This ${pc} sacrifice forces checkmate`] : []), `Mate in ${s.n}: A, B or C?`, `${s.sideName} to move: mate in ${s.n}. Can you see it?`, `Only one move forces checkmate. A, B or C?`, `Can you find the mate in ${s.n}?`, `Two of these moves fail. Which one wins?`, `5 seconds to find mate in ${s.n}`, `${s.sideName} has one winning move. Do you see it?`, `Stop scrolling: find the checkmate`, `${s.idea.title[0] + s.idea.title.slice(1).toLowerCase()}: can you spot it?`, `A, B or C? Only one is checkmate in ${s.n}`,
      ...(s.rating >= 1500 ? [`A ${s.rating}-rated chess puzzle. Can you solve it?`] : [])];
  const titles = T.map(x => (s.game ? x : `${x}`) + ' ♟️ #shorts').filter(x => x.length <= 100);
  const src = s.game ? `Game: ${s.game.white} vs ${s.game.black}, ${s.game.place} ${s.game.year}.` : `Puzzle rated ${s.rating}, from the open Lichess puzzle database.`;
  const tags = ['chess', 'chess puzzle', 'checkmate', `mate in ${s.n}`, 'chess tactics', 'learn chess', 'ChessMate AI', ...(s.sac ? [`${pc} sacrifice`] : []), s.idea.title.toLowerCase()];
  return { titles, start: Math.floor(rnd() * titles.length), tags, description: [`${s.sideName} to move and mate in ${s.n}. Comment A, B or C before the timer ends!`, '', APP, 'Subscribe to ChessMate AI for daily tactics.', '', `Answer: ${s.answer} (pause before you read on)`, `Solution: ${s.solution}`, `The idea: ${s.idea.title.toLowerCase()}. ${s.idea.text}`, '', src, 'Checked with Stockfish. Made by ChessMate AI, a free chess trainer that picks puzzles for your level.', '', '#chess #chesspuzzle #checkmate #chesstactics #shorts', '', `Puzzle reference: ${s.id}`].join('\n') };
}

// Keep the board rotation independent of the channel's preferred soundtrack.
const {music:preferredMusic, board:preferredBoard, edit} = JSON.parse(readFileSync(at('reels/config.json'), 'utf8'));
export const LIB = JSON.parse(readFileSync(at('reels/music/tracks.json'), 'utf8'));
const STYLES = [['slowed', 5], ['phonk', 2.5], ['epic', 1.5], ['piano', 1.5]];
const weighted = (list, r) => { let x = r * list.reduce((a, b) => a + b[1], 0); return list.find(b => (x -= b[1]) <= 0)[0]; };
export function dress(s, log = [], preference = preferredMusic, board = preferredBoard) {
  const r = seeded(s.id + log.length), last = k => log.slice(-k).map(x => x.music), tracks = LIB.tracks.filter(t => !last(LIB.tracks.length - 4).includes(t.title));
  const styles = STYLES.filter(([k]) => k === 'slowed' ? last(1)[0] !== k : !last(3).includes(k));
  const other = preference === 'memory-reboot' && s.edit === 'predict' ? nextTrack(log, 'predict') : null;
  if (preference === 'shorts-app') {
    s.music = 'shorts-app';
  } else if (other) {
    credit(predictionEdit(s, other.bar), other);
  } else if (preference === 'memory-reboot' && existsSync(at('reels/music/memory-reboot.ogg'))) {
    s.music = preference;
    s.yt.description = s.yt.description.replace('\n\n#chess', '\n\nMusic: Memory Reboot (Ultra slowed & reverb) — edit by 1ofDkindz.\n\n#chess');
  } else s.music = r() < .55 ? weighted(styles, r()) : tracks[Math.floor(r() * tracks.length)].title;
  if (board === 'app' && ['predict','quick'].includes(s.edit)) {
    s.look = 'app';
    s.pieceSet = 'cburnett';
    s.yt.description = s.yt.description.replace('\n\n#chess', '\n\nChess pieces by Colin M.L. Burnett (cburnett), CC BY-SA 3.0 https://creativecommons.org/licenses/by-sa/3.0/\n\n#chess');
  } else Object.assign(s, chooseDesign(log, r));
  if (LIB.tracks.some(t => t.title === s.music)) s.yt.description = s.yt.description.replace('\n\n#chess', `\n\nMusic: "${s.music}" by ${LIB.artist}, slowed and edited. ${LIB.licence} ${LIB.link}\n\n#chess`);
  return s;
}

// ---------- the pool ----------
export function pool() {
  const list = [...JSON.parse(readFileSync(at('data/pack.json'), 'utf8')), ...JSON.parse(readFileSync(at('reels/puzzles.json'), 'utf8'))].filter(r => { const t = r[4].split(' '), k = r[2].split(' ').length / 2; return t.includes('mate') && k >= 2 && k <= 5 && r[3] >= 600 && !t.includes('promotion') && !t.includes('enPassant') && !t.includes('castling'); })
    .map(r => { const c = new Chess(r[1]), m = r[2].split(' '); c.move(m[0]); return { id: r[0], fen: c.fen(), moves: m.slice(1), rating: r[3], themes: r[4].split(' '), depth: r[5], trap: r[6] }; });
  const games = CLASSICS.filter(g => FAMOUS[g.id]).map(g => { const c = new Chess(); c.loadPgn(g.pgn); const h = c.history({ verbose: true }), k = FAMOUS[g.id] * 2 - 1; return { id: 'game-' + g.id, fen: h[h.length - k].before, moves: h.slice(-k).map(m => m.lan), themes: ['sacrifice'], depth: 0, trap: '', game: { title: g.title, white: g.white, black: g.black, place: g.event.replace(/ \(.*/, ''), year: g.year } }; });
  return { list, games };
}
const wow = p => (p.themes.includes('sacrifice') ? 3 : 0) + (p.trap ? 2 : 0) + Math.min(p.depth, 8) / 4 + (p.moves.length > 3 ? 1.5 : 0) + (IDEAS.slice(0, 16).some(([t]) => p.themes.includes(t)) ? 1.5 : 0);

const APP = 'Play free at your level in ChessMate AI: https://bibek-cse.github.io/chessmate/';
export const featured = JSON.parse(readFileSync(at('reels/featured.json'), 'utf8'));

// A game recall challenge is distinct from an engine puzzle. Alternatives are
// possible lines, never presented as moves played in the actual game.
export function replay(game) {
  const c = new Chess(), moves = game.moves.split(' '), tail = moves.splice(-3);
  for (const san of moves) c.move(san, {strict:true});
  const fen = c.fen(), side = c.turn(), sideName = SIDE[side], num = +fen.split(' ')[5];
  const rnd = seeded(game.id), kings = [], line = [];
  const king = () => c.board().flat().find(p => p?.type === 'k' && p.color !== side).square;
  kings.push(king());
  const move = (board,san) => {
    const m = board.move(san,{strict:true});
    if (!plain(m)) throw Error('Unsupported animation: '+san);
    return m;
  };
  const options = game.options.map(([a,b,first,why]) => {
    const q = new Chess(fen), m = move(q,a);
    return ply(m,{first,why,label:label(m),ref:ply(move(q,b))});
  });
  for (const [i,san] of tail.entries()) {
    const m = move(c,san);
    line.push(ply(m,{solver:i!==1,land:[830,900,980][i],note:game.notes[i]}));
    kings.push(king());
    if (!i) options.splice(Math.floor(rnd()*3),0,ply(m,{answer:true,label:label(m)}));
  }
  if (new Set(options.map(o=>o.san)).size!==3) throw Error('Expected three distinct moves');
  options.forEach((o,i)=>o.l='ABC'[i]);
  const answer = options.find(o=>o.answer).l;
  const solution = side==='w' ? num+'. '+tail[0]+' '+tail[1]+' '+(num+1)+'. '+tail[2]
                              : num+'... '+tail[0]+' '+(num+1)+'. '+tail[1]+' '+tail[2];
  const description = [game.white+' vs '+game.black+' | '+game.event,
    'Which move did '+game.player+' play? Pick A, B or C before the reveal.', '', APP,
    'Subscribe to ChessMate AI for the next position.', '', 'Answer: '+answer+' • '+solution,
    game.idea.text, game.result, 'The other choices show hypothetical lines.', 'Game score: '+game.source,
    '', '#chess #GuessTheMove #ChessMateAI #shorts', '', 'Puzzle reference: '+game.id].join('\n');
  return {id:game.id,replay:true,game,fen,side,sideName,num,line,kings,options,answer,solution,
    idea:game.idea,hook:game.hook,sub:game.event+' • '+sideName+' to move',seed:Math.floor(rnd()*1e9),
    t:{slam:830,reply:900,mate:980,recap:1048,end:1156,total:1256},
    yt:{titles:[game.title.slice(0,91)+' #Shorts'],start:0,description,tags:['chess','guess the move',game.white,game.black,game.event,'ChessMate AI','chess shorts']}};
}

export async function broadcast(fish, used) {
  const game=await recent(used);
  if(!game) return;
  const first=new Chess(game.fen).move(game.moves.split(' ').at(-3));
  const options=await decoys(fish,game.fen,first);
  if(!options) return;
  game.options=options.map(o=>[o.san,o.ref.san,'What if '+o.san+' instead?', 'One possible reply is '+o.ref.san+'.']);
  return replay(game);
}

export async function choose(used, wanted = '') {
  const feature = featured.find(g => wanted ? g.id === wanted : !used.includes(g.id));
  if (feature && (wanted || !featured.some(g=>used.includes(g.id)) || !featured.some(g=>g.id===used.at(-1)))) return replay(feature);
  const { list, games } = pool(), seen = new Set(used), fish = await new Fish().init(), rnd = seeded('pick' + used.length + (used.at(-1) || ''));
  try {
    if (!wanted && !feature && used.length % 3 === 0) {
      try { const story = await broadcast(fish,used); if (story) return story; }
      catch(e) { console.warn('Broadcast unavailable, using a puzzle:',e.message); }
    }
    if (wanted) { const p = [...list, ...games].find(x => x.id === wanted); if (!p) throw Error('No such puzzle: ' + wanted); const s = await plan(fish, p); if (!s) throw Error(wanted + ' does not make a good reel (no two fair wrong answers, or not a forced mate)'); return s; }
    const g = games.filter(x => !seen.has(x.id)), fresh = list.filter(x => !seen.has(x.id)).map(p => [wow(p) + rnd() * 5, p]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
    const order = used.length % 25 === 24 ? [...g, ...fresh] : [...fresh, ...g];
    for (const p of order.slice(0, 60)) { const s = await plan(fish, p); if (s) return s; console.log('skipped', p.id); }
    throw Error('No fresh puzzle left');
  } finally { fish.quit(); }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , OUT = 'out/story.json', LOG = '', ID = ''] = process.argv, all = LOG && existsSync(LOG) ? JSON.parse(readFileSync(LOG, 'utf8')) : [], log = all.filter(r => r.kind !== 'lesson');
  const s = await choose(log.map(x => x.id), ID), last = new Set(log.slice(-40).map(x => x.title));
  if(edit==='predict') predictionEdit(s);
  else if(edit==='quick' && ((preferredMusic==='memory-reboot' && existsSync(at('reels/music/memory-reboot.ogg'))) || process.env.SHORTS_APP==='true')) quickEdit(s);
  dress(s, log, process.env.SHORTS_APP === 'true' ? 'shorts-app' : preferredMusic);
  s.yt.title = [...s.yt.titles.slice(s.yt.start), ...s.yt.titles.slice(0, s.yt.start)].find(t => !last.has(t)) || s.yt.titles[s.yt.start];
  // Every Short names a longer video at the end, when there is one.
  if (s.edit === 'predict') { const { parents, card, link } = await import('./next.mjs'), r = parents(all)[0]; if (r) { s.next = { ...card(r), label: 'WATCH NEXT' }; s.yt.description = s.yt.description.replace('\n\n#chess', () => '\n\n' + link(s.next) + '\n\n#chess'); } }
  mkdirSync(dirname(OUT), { recursive: true }); writeFileSync(OUT, JSON.stringify(s, null, 1));
  if (s.replay) console.log(s.id, s.yt.title, s.solution); else console.log(`${s.id}: ${s.sideName} mates in ${s.n}, rated ${s.rating || 'classic'}. ${s.solution}`); s.options.forEach(o => console.log(` ${o.l} ${o.san} (${o.label})${o.answer ? '  <- answer' : '  ' + o.why + (o.eval == null ? '' : '  (' + o.eval + ')')}`)); console.log(` ${s.yt.title}\n music: ${s.music}, board: ${s.look}`);
}
