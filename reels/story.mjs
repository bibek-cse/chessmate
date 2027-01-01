// Plans one story Short: node reels/story.mjs out/story.json out/log.json [story id]
// A real game in which somebody gave material away and still won. story.js draws it, the workflow adds the soundtrack.
// The picture follows the beats of music/story.m4a, the sound of "He gave away his queen" (see BEAT).
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { Chess } from '../js/chess.js';
import { Fish, seeded } from './pick.mjs';
import { wrongs } from './lesson.mjs';
import { get, valid } from './recent.mjs';

// Frames at 30 per second where the soundtrack hits. After exactly 32 seconds (frame 960) the music sounds like its own beginning again,
// so the video ends there and loops. The big drop at frame 721 is the answer.
export const BEAT = { land: 14, take: 43, hits: [59, 72, 86], won: 98, rewind: 136, card: 160, start: 215, beats: [292, 338, 385], tease: 415, drop: 480, gone: 535, ask: 546, lock: 696, answer: 721, next: [752, 780], why: 804, more: 880, loop: 938, total: 960 };
const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }, VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const SIDE = { w: 'White', b: 'Black' }, other = s => s === 'w' ? 'b' : 'w', up = s => s.toUpperCase();
const read = f => JSON.parse(readFileSync(new URL(f, import.meta.url)));
export const storyId = m => 'story-' + createHash('sha256').update(m).digest('hex').slice(0, 10);
const score = r => r.mate != null ? (r.mate > 0 ? 1e4 - r.mate : -1e4 - r.mate) : r.cp;

// Replays the score once. Every later question is answered from these positions.
export function replay(moves, side) {
  const c = new Chess(), fens = [c.fen()], list = [], points = [0];
  const diff = () => c.board().flat().reduce((n, p) => n + (p ? VAL[p.type] * (p.color === side ? 1 : -1) : 0), 0);
  for (const san of moves.split(' ')) { const m = c.move(san); list.push(m); fens.push(c.fen()); points.push(diff()); }
  return { list, fens, points, mate: c.isCheckmate() };
}
const kingOf = (c, col) => c.board().flat().find(p => p && p.type === 'k' && p.color === col).square;
const lostMen = (fen, side) => { const have = {}, b = fen.split(' ')[0]; for (const t of 'qrbn') have[t] = [t, up(t)].map(x => b.split(x).length - 1); const i = side === 'w' ? 1 : 0, out = [];
  let light = (have.b[1 - i] + have.n[1 - i]) - (have.b[i] + have.n[i]); for (const t of 'qr') for (let k = have[t][i]; k < have[t][1 - i]; k++) out.push(t); for (; light > 0; light--) out.push(have.b[i] < have.b[1 - i] ? 'b' : 'n'); return out; };

// What the winning move does, in words that need no chess knowledge.
function idea(before, m, lure, take, W) {
  const c = new Chess(before); c.move(m.san); const foe = other(m.color), king = kingOf(c, foe), checkers = c.isCheck() ? c.attackers(king, m.color) : [];
  const prev = new Chess(lure.after), guarded = prev.attackers(m.to, foe).includes(take.from) || (m.captured && false);
  const bait = take.piece === 'k' ? `Taking the ${NAME[take.captured]} pulled the king out.` : guarded ? `The ${NAME[take.piece]} had a job. The free ${NAME[take.captured]} pulled it away.` : `The free ${NAME[take.captured]} was the bait.`;
  const kind = take.piece === 'k' ? 'attraction' : guarded ? 'deflection' : 'sacrifice';
  const near = (a, b) => Math.max(Math.abs(a.charCodeAt(0) - b.charCodeAt(0)), Math.abs(a[1] - b[1])) === 1;
  const around = [...'abcdefgh'].flatMap(f => [...'12345678'].map(r => f + r)).filter(q => near(q, king)), walls = around.filter(q => c.get(q)?.color === foe).length;
  const targets = c.board().flat().filter(x => x && x.color === foe && x.type !== 'p' && c.attackers(x.square, m.color).includes(m.to) && (x.type === 'k' || VAL[x.type] > VAL[m.promotion || m.piece] || !c.attackers(x.square, foe).length));
  let t;
  if (c.isCheckmate()) {
    if (m.piece === 'n' && walls === around.length) t = ['smotheredMate', 'SMOTHERED MATE', 'His own pieces block every way out.'];
    else if (checkers.length > 1) t = ['doubleCheck', 'DOUBLE CHECK', 'Two attackers at once. No way to stop both.'];
    else if ('rq'.includes(m.piece) && king[1] === (foe === 'b' ? '8' : '1') && m.to[1] === king[1]) t = ['backRankMate', 'BACK-RANK MATE', 'The king is stuck on the last row.'];
    else t = [kind, 'CHECKMATE', 'The king has nowhere to go.'];
  } else if (checkers.length > 1) t = ['doubleCheck', 'DOUBLE CHECK', 'Two attackers at once. The king must run.'];
  else if (checkers.length && checkers[0] !== m.to) t = ['discoveredCheck', 'DISCOVERED CHECK', 'One piece steps aside. The one behind it attacks.'];
  else if (targets.length > 1) { const [a, b] = targets.map(x => NAME[x.type]); t = ['fork', 'THE FORK', a === b ? `One move attacks two ${a}s.` : `One move attacks the ${a} and the ${b}.`]; }
  else if (m.promotion) t = ['advancedPawn', 'A NEW QUEEN', 'The small pawn made it to the end.'];
  else t = [kind, { attraction: 'THE TRAP', deflection: 'PULLED AWAY', sacrifice: 'THE SACRIFICE' }[kind], c.isCheck() ? 'The king is suddenly under fire.' : 'The attack is worth more than the pieces.'];
  return { tactic: t[0], title: t[1], text: t[2].replace('His own', W.foe + ' own'), bait, mate: c.isCheckmate(), king, targets: targets.slice(0, 2).map(x => x.square), checkers };
}

// The video to point to at the end: a published lesson about the same idea, then a story, then the one that did best so far.
const KNOWN = { smotheredMate: 'SMOTHERED MATE', doubleCheck: 'DOUBLE CHECK', backRankMate: 'BACK-RANK MATE', discoveredCheck: 'DISCOVERED CHECK', fork: 'THE FORK', attraction: 'THE KING TRAP', deflection: 'PULLED AWAY', advancedPawn: 'THE PASSED PAWN', sacrifice: 'THE SACRIFICE' };
export function watchNext(log, tactic, now = Date.now()) {
  const out = log.filter(r => r.video && r.visibility === 'public' && (!r.public_at || Date.parse(r.public_at) <= now)), last = f => out.filter(f).at(-1);
  const r = last(r => r.kind === 'lesson' && r.topic === tactic) || last(r => r.topic === tactic && r.edit === 'story');
  if (r) return { video: r.video, title: r.title, name: KNOWN[tactic], same: r.kind === 'lesson' };
  const w = read('watch.json').find(w => w.topic === tactic) || read('watch.json')[0];
  return { video: w.video, title: w.title, name: w.name, same: false };
}

// One game → the finished plan, or null when the position is not clear enough for a five-second puzzle.
export async function plan(fish, g, log = [], parent = null) {
  const side = g.r, foe = other(side), r = replay(g.m, side), P = g.p, answer = r.list[P], lure = r.list[P - 2], take = r.list[P - 1];
  if (!answer || /[ekq]/.test(answer.flags) || !take.captured) return null;
  const best = await fish.go(r.fens[P], '', 16); if (!best || score(best) < 250) return null;
  const same = answer.from + answer.to + (answer.promotion || '');
  if (best.pv[0] !== same) { const q = await fish.go(r.fens[P], same, 16); if (!q || score(q) < Math.min(score(best) - 40, 900) || (score(best) > 9000 && score(q) < 9000)) return null; }
  const bad = await wrongs(fish, r.fens[P], answer, best); if (!bad) return null;
  const id = storyId(g.m), rnd = seeded(id), pick = a => a[Math.floor(rnd() * a.length)], at = Math.floor(rnd() * 3);
  const say = m => m.captured ? 'Take the ' + NAME[m.captured] : /[+#]/.test(m.san) ? NAME[m.piece][0].toUpperCase() + NAME[m.piece].slice(1) + ' check' : NAME[m.piece][0].toUpperCase() + NAME[m.piece].slice(1) + ' to ' + m.to;
  const three = bad.map(w => w.m); three.splice(at, 0, answer);
  // Two cards must never read the same: add who moves, then where.
  const cap1 = m => NAME[m.piece][0].toUpperCase() + NAME[m.piece].slice(1), ways = [say, m => m.captured ? `${cap1(m)} takes ${NAME[m.captured]}` : say(m), m => `${cap1(m)} ${m.captured ? 'takes' : 'to'} ${m.to}`, m => `${cap1(m)} ${m.from} to ${m.to}`];
  const words = ways.map(f => three.map(f)).find(w => new Set(w).size === 3) || three.map(ways[3]), options = three.map((m, i) => [m.san.replace('#', '+'), words[i], m.from, m.to, m.piece]);

  const winner = side === 'w' ? g.w : g.b, loser = side === 'w' ? g.b : g.w, known = g.she !== undefined, he = known ? (g.she ? 'She' : 'He') : winner[1], his = known ? (g.she ? 'her' : 'his') : take.captured === 'q' ? 'the' : 'a', foeOwn = known ? (g.lshe ? 'Her' : 'His') : 'The king’s';
  const W = { foe: foeOwn }, gave = NAME[take.captured], deficit = -r.points[P], men = lostMen(r.fens[P], side); if (deficit < 3) return null;
  const key = idea(r.fens[P], answer, lure, take, W), put = lure.to === take.to, B = BEAT;

  // ---------- the moves and when each one lands ----------
  const forward = [], text = [];
  // How much a capture really changed once the reply has been played. An equal trade is not a loss.
  // A recapture is measured from before the exchange began.
  const swing = i => r.points[Math.min(i + 2, P)] - r.points[i && r.list[i - 1].captured && r.list[i - 1].to === r.list[i].to ? i - 1 : i];
  const worth = i => { const m = r.list[i], d = swing(i); return (m.captured ? (Math.abs(d) >= 2 && (d > 0) === (m.color === side) ? VAL[m.captured] * (d < 0 ? 2 : 1.4) : i && r.list[i - 1].captured ? 0 : .8) : 0) + (/\+/.test(m.san) ? 1.2 : 0) + (/O-O/.test(m.san) ? .9 : 0) + i / r.list.length * .6; };
  const main = [...Array(Math.max(0, P - 4)).keys()].filter(i => i >= 4).sort((x, y) => worth(y) - worth(x)).slice(0, B.beats.length).sort((x, y) => x - y);
  const slots = B.beats.slice(-main.length); let done = 0, from = B.start;
  const run = (to, land, dur = 12) => { const n = to - done; for (let k = 0; k < n; k++) forward.push({ i: done + k, land: Math.round(from + (land - dur - from) * (k + 1) / (n + .0001)), fast: 1 }); done = to; };
  const line = (a, z, lines, sub = '', o = {}) => text.push({ a, z, lines, sub, ...o });
  const cap = x => x[0].toUpperCase() + x.slice(1), last = winner[1], lost = loser[1];
  const first = main.length ? slots[0] : B.tease;
  line(B.start, first - 18, [[`${up(last)} PLAYS ${up(SIDE[side])}`, 'ivory']], g.ev ? `${g.ev}, ${g.y}` : `A real game against ${lost}`);
  main.forEach((i, k) => {
    const m = r.list[i], land = slots[k], stop = k + 1 < main.length ? slots[k + 1] - 18 : B.tease - 4; run(i, land); forward.push({ i, land, key: 1 }); done = i + 1; from = land + 20;
    const mine = m.color === side, who = mine ? last : lost, no = Math.floor(i / 2) + 1;
    const real = m.captured && m.captured !== 'p' && Math.abs(swing(i)) >= 2 && (swing(i) > 0) === mine;
    if (real && !mine) line(land - 14, stop, [[`${up(NAME[m.captured])}.`, 'ivory'], ['GONE.', 'red']], `Move ${no}. ${who} takes it.`);
    else if (real) line(land - 14, stop, [[`${up(last)} WINS`, 'ivory'], [`A ${up(NAME[m.captured])}.`, 'gold']], `Move ${no}`);
    else if (m.captured && m.captured !== 'p') line(land - 14, stop, [['THEY TRADE', 'ivory'], ['PIECES.', 'ivory']], `Move ${no}. Still no winner in sight.`);
    else if (m.captured) line(land - 14, stop, [['A PAWN FALLS.', 'ivory']], `Move ${no}. ${who} takes it.`);
    else if (/\+/.test(m.san)) line(land - 14, stop, [['CHECK.', mine ? 'gold' : 'red']], `Move ${no}. ${who} attacks the king.`);
    else if (/O-O/.test(m.san)) line(land - 14, stop, [['THE KING HIDES', 'ivory']], `Move ${no}. ${who} castles.`);
    else line(land - 14, stop, [[`MOVE ${no}`, 'ivory']], `${who} moves the ${NAME[m.piece]}.`);
  });
  run(P - 2, B.tease + 34, 2); const before = -r.points[P - 2];
  line(B.tease, B.drop - 14, [[`THEN ${up(he)} DID THIS…`, 'ivory']], before >= 2 ? `Already ${before} points behind.` : '');
  forward.push({ i: P - 2, land: B.drop, key: 2 }, { i: P - 1, land: B.gone, key: 3 });
  line(B.drop - 14, B.gone - 8, [[`${up(his)} ${up(gave)}!`, 'gold']], put ? `${he} puts it where it can be taken.` : `${he} lets it go.`);
  forward.push({ i: P, land: B.answer, key: 4 });
  const follow = r.list.slice(P + 1, P + 3).filter(m => !/[ekq]/.test(m.flags)), F = follow.length === 2 ? follow : [];
  F.forEach((m, k) => forward.push({ i: P + 1 + k, land: B.next[k], key: 5 + k }));
  const shown = [answer, ...F], ends = F.length && /#/.test(F[1].san);
  line(B.answer - 2, ends ? B.next[1] - 6 : B.why - 8, [[`ANSWER ${'ABC'[at]}`, 'ivory'], [key.mate ? 'CHECKMATE!' : up(label(answer)), 'gold']], key.text);
  if (ends) line(B.next[1] - 4, B.why - 8, [['CHECKMATE!', 'gold']], `${last} gave away the ${gave} and won.`);
  function label(m) { return m.promotion ? 'a new queen!' : m.captured ? `takes the ${NAME[m.captured]}!` : /\+/.test(m.san) ? `${NAME[m.piece]} check!` : `the ${NAME[m.piece]}!`; }

  const where = `${g.pl}, ${g.y}`, next = parent || watchNext(log, key.tactic), full = x => x.join(' ');
  const T = [`${he} gave away ${his} ${gave}… and won 🤯 ${last} vs ${lost}`, `${lost} took the free ${gave}. Big mistake 💀`, `Why did ${last} give away ${his} ${gave}? 😳`, `This free ${gave} was a trap 💀 ${where}`, `Would you take this ${gave}? ${lost} did 😬`, `${deficit} points behind… and ${last} still won 🤯`, `${he} lost ${his} ${gave} on purpose. Then this happened 😳 ${known ? last + ', ' : ''}${g.y}`];
  // Old databases sometimes play a resigned game on to mate, so do not claim there that the loser really took the piece.
  const mated = r.mate, sure = T.filter(x => !mated || !/Big mistake|did 😬/.test(x));
  const had = new Set(log.map(x => x.title)), k0 = Math.floor(rnd() * sure.length), fit = [...sure.slice(k0), ...sure.slice(0, k0)].map(x => x + ' #shorts').filter(x => x.length <= 95);
  const title = fit.find(x => !had.has(x)) || `${last} vs ${lost}, ${where}: the ${gave} was a trap 💀 #shorts`;
  return { id, kind: 'short', edit: 'story', topic: key.tactic, look: 'app', pieceSet: 'cburnett', music: 'story', fps: 30, seed: 1, n: 1, side, line: [], t: { total: B.total }, beat: B,
    game: { white: full(g.w), black: full(g.b), event: g.ev, place: g.pl, year: g.y }, record: g, winner: last, loser: lost, he, his, gave, deficit, men, P, fens: r.fens.slice(0, P + 1 + shown.length), moves: r.list.slice(0, P + shown.length).map(m => ({ from: m.from, to: m.to, san: m.san, p: m.piece, c: m.color, x: m.captured || '', flag: m.flags })), points: r.points.slice(0, P + 1 + shown.length).map(x => -x),
    forward, text, hook: [`${up(he)} GAVE AWAY`, `${up(his)} ${up(gave)}.`], ask: `WHAT DID ${up(last)} PLAY?`, options, at, solution: shown.map(m => m.san).join(' '), key, next, mate: key.mate || ends,
    yt: { title, tags: ['chess', 'chess story', 'chess shorts', last, lost, `${gave} sacrifice`, 'chess history', 'chess puzzle', 'brilliant move chess', 'ChessMate AI'].filter((x, i, a) => a.indexOf(x) === i),
      description: [`${where}. ${full(winner)} is playing ${full(loser)}${g.ev && !g.ev.startsWith(g.pl) ? ` at the ${g.ev}` : ''}. ${he} gave away ${his} ${gave} and fell ${deficit} points behind. Anyone else would be worried. ${last} had seen something.`, '', `You have 5 seconds: A, B or C? Comment your answer before the reveal!`, '',
        parent ? `Full game analysis, move by move: ${next.title}` : next.same ? `Learn this idea step by step: ${next.title}` : `Watch next: ${next.title}`, `https://youtu.be/${next.video}`, '', 'Play free at your level in ChessMate AI: https://bibek-cse.github.io/chessmate/', 'Subscribe to ChessMate AI for a new chess story every day.', '',
        `Answer (pause before you read): ${'ABC'[at]}, ${shown.map(m => m.san).join(' ')}. ${key.bait} ${key.text}`, `${full(g.w)} vs ${full(g.b)}, ${g.ev && !g.ev.startsWith(g.pl) ? g.ev + ', ' : ''}${where}. ${side === 'w' ? '1-0' : '0-1'}. Checked with Stockfish.${mated ? ' The final moves are shown as the database gives them. In some old games the loser resigned first.' : ''}`, '', '#chess #chessstory #shorts', '', 'Puzzle reference: ' + id].join('\n') } };
}

// Yesterday's news: a finished game from a current Lichess broadcast in which the winner gave material away.
export function gift(pgn, tour) {
  tour = tour.replace(/\s*[|•].*$/, '').trim(); const c = new Chess(); c.loadPgn(pgn); const h = c.getHeaders(), side = { '1-0': 'w', '0-1': 'b' }[h.Result];
  if (!side || h.FEN || (h.Variant && h.Variant !== 'Standard') || ![h.White, h.Black, tour].every(valid) || !/^\d{4}\.\d\d\.\d\d$/.test(h.Date || '')) return null;
  const m = c.history().join(' '), { list, points } = replay(m, side), name = s => { const [a, b = ''] = s.replace(/\s*\([^)]*\)/g, '').split(',').map(x => x.trim()); return b ? [b.split(' ')[0], a] : [a.split(' ').slice(0, -1).join(' '), a.split(' ').at(-1)]; };
  const w = name(h.White), b = name(h.Black); if ([w, b].some(x => !x[0] || !x[1] || x.join(' ').length > 22)) return null;
  let best = null;
  for (let P = side === 'w' ? 14 : 15; P < list.length; P += 2) {
    const take = list[P - 1], won = points[P - 2] - points[P]; if (!'nbrq'.includes(take.captured || '-') || won < 2 || points[P] > -3) continue;
    const mates = P === list.length - 1 && c.isCheckmate(), held = points[Math.min(P + 1, points.length - 1)] <= -3 && points[Math.min(P + 3, points.length - 1)] <= -2;
    if (!mates && !held) continue;
    const s = VAL[take.captured] - points[P] * .5 - (list.length - P) * .3; if (!best || s > best[0]) best = [s, P];
  }
  return best && { w, b, r: side, ev: tour.replace(/[\s,-]*\d{4}$/, '').slice(0, 40), pl: tour.replace(/\s*[|•:,(-].*$|\s*\d{4}.*$/, '').slice(0, 24).trim(), y: +h.Date.slice(0, 4), m, p: best[1], fresh: 1 };
}
export async function fresh(fish, log, used) {
  const rounds = (JSON.parse(await get('top')).past?.currentPageResults || []).filter(t => /^[a-zA-Z0-9]{8}$/.test(t.round?.id)).slice(0, 5); let tries = 0;
  for (const t of rounds) {
    await new Promise(r => setTimeout(r, 1100));
    for (const pgn of (await get('round/' + t.round.id + '.pgn?moves=true&clocks=false&comments=false&variations=false')).split(/\r?\n\s*(?=\[Event ")/).slice(0, 200)) {
      let g = null; try { g = gift(pgn, t.tour.name); } catch { /* unfinished score */ }
      if (!g || used.has(storyId(g.m))) continue;
      const s = await plan(fish, g, log); if (s) return s; if (++tries > 12) return null;
    }
  }
  return null;
}

export async function make(log, wanted = '') {
  const used = new Set(log.map(r => r.id)), fish = await new Fish().init();
  try {
    const lib = read('stories.json').map(g => ({ ...g, id: storyId(g.m) })), seen = log.filter(r => r.edit === 'story').length;
    // Strongest stories first, with a little shuffling so that names and years keep changing.
    // Every third story comes from a tournament that has just been played.
    if (wanted === 'fresh' || !wanted && seen % 3 === 2) try { const s = await fresh(fish, log, used); if (s) return s; } catch (e) { console.log('No fresh game today:', e.message); }
    if (wanted === 'fresh') throw Error('No story in the latest tournament games');
    const rnd = seeded('story' + seen), rest = lib.filter(g => wanted ? g.id === wanted : !used.has(g.id)).slice(0, 14).map((g, i) => [i + rnd() * 9, g]).sort((a, b) => a[0] - b[0]);
    for (const [, g] of rest) { const s = await plan(fish, g, log); if (s) return s; }
    throw Error('No unused story is left. Add games to reels/stories.json');
  } finally { fish.quit(); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = await make(JSON.parse(readFileSync(process.argv[3], 'utf8')), process.argv[4]);
  writeFileSync(process.argv[2], JSON.stringify(s, null, 1)); console.log(s.yt.title, '|', s.game.white, 'vs', s.game.black, s.game.place, s.game.year, '|', s.topic, '|', s.id);
}
