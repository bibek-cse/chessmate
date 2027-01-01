// Plans one 16:9 lesson: node reels/lesson.mjs out/story.json out/log.json [tactic]
// A 10-second guess, both wrong answers played out, the solution, the tactic explained, and a second position as a test.
// Every line is checked with chess.js and Stockfish. lesson_audio.py adds the narration and the timing, lesson.js draws it.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Chess } from '../js/chess.js';
import { Fish, seeded } from './pick.mjs';
import { MOTIFS, CHAPTERS } from './motifs.mjs';
import { OPENINGS } from './openings.mjs';

export const TOPICS = { ...MOTIFS, ...OPENINGS };

const read = f => JSON.parse(readFileSync(new URL(f, import.meta.url)));
const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }, VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const SIDE = { w: 'White', b: 'Black' }, other = s => s === 'w' ? 'b' : 'w', cap1 = s => s[0].toUpperCase() + s.slice(1);
// Already taught by hand in the first smothered-mate lesson, or shown in a Short.
const TAKEN = ['7Q5gL', 'IIwmw', 'XE66S'];

// ---------- words ----------
const sq = s => s[0] === 'a' ? 'A' + s[1] : s;                       // "A3", so the voice reads the letter and not the word "a"
const spoken = m => m.promotion ? `pawn ${m.captured ? 'takes ' + sq(m.to) : 'to ' + sq(m.to)}, and it becomes a ${NAME[m.promotion]}`
  : m.captured ? `${NAME[m.piece]} takes the ${NAME[m.captured]} on ${sq(m.to)}` : `${NAME[m.piece]} to ${sq(m.to)}`;
const ending = san => san.endsWith('#') ? ', checkmate' : san.endsWith('+') ? ', check' : '';
const label = m => m.captured ? 'Take the ' + NAME[m.captured] : /[+#]/.test(m.san) ? cap1(NAME[m.piece]) + ' check' : `${cap1(NAME[m.piece])} to ${m.to}`;
const plain = m => !/[ekq]/.test(m.flags);                            // castling and en passant are not animated
const king = (c, side) => c.board().flat().find(p => p && p.type === 'k' && p.color === side).square;
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);

// ---------- positions ----------
// An opening trap as a puzzle row: the position before the mistake, the mistake, then the punishment.
export const trapRow = t => { const c = new Chess(), s = t.line.split(' '); s.slice(0, t.at - 1).forEach(m => c.move(m)); const pre = c.fen(); return { id: t.id, pre, moves: s.slice(t.at - 1).map(m => c.move(m).lan), rating: 0, themes: ['opening'], trap: t, least: 120 }; };
export function pool() {
  const seen = new Set(), rows = [];
  for (const r of [...read('../data/pack.json'), ...read('puzzles.json')]) {
    const n = r[2].split(' ').length;
    if (seen.has(r[0]) || n < 4 || n > 8 || r[3] < 1000 || r[3] > 2300 || /enPassant|castling|underPromotion/.test(r[4])) continue;
    seen.add(r[0]); rows.push({ id: r[0], pre: r[1], moves: r[2].split(' '), rating: r[3], themes: r[4].split(' ') });
  }
  return rows;
}
const dir = m => Math.round(Math.atan2(m.to[1] - m.from[1], m.to.charCodeAt(0) - m.from.charCodeAt(0)) * 8 / Math.PI);
const overlap = (a, b) => a.from === b.from && dir(a) === dir(b) || a.to === b.to && a.piece === b.piece;
const score = r => r.mate != null ? (r.mate > 0 ? 1e4 - r.mate : -1e4 - r.mate) : r.cp;

// Two tempting moves that do not win, each with the reply that shows why.
export async function wrongs(fish, fen, answer, best) {
  const c = new Chess(fen), me = c.turn(), limit = Math.min(150, score(best) - 250), out = [];
  const tempt = m => (/\+/.test(m.san) ? 3 : 0) + (m.captured ? 1 + VAL[m.captured] / 3 : 0) + (m.piece === answer.piece ? .5 : 0) + (m.piece === 'q' ? .5 : 0) - (m.piece === 'k' ? 3 : 0) - (m.piece === 'p' ? 1 : 0);
  const moves = c.moves({ verbose: true }).filter(m => plain(m) && !m.promotion && m.san !== answer.san && !overlap(m, answer)).sort((a, b) => tempt(b) - tempt(a)).slice(0, 14);
  for (const m of moves) {
    if (out.some(o => overlap(o.m, m))) continue;
    const r = await fish.go(fen, m.from + m.to, 15); if (!r || score(r) > limit || !r.pv[1]) continue;
    const n = new Chess(fen); n.move(m.from + m.to); if (n.isGameOver()) continue;
    const a = n.move(r.pv[1]); if (!plain(a) || a.promotion) continue;
    const O = SIDE[other(me)], S = SIDE[me], back = a.captured && a.to === m.to, loses = back && VAL[m.piece] > (m.captured ? VAL[m.captured] : 0);
    const [why, d] = n.isCheckmate() ? [`and ${O} gives checkmate first.`, `...but ${a.san} is checkmate.`]
      : r.mate < 0 ? [`and now ${O} is the one who mates.`, `...but after ${a.san}, ${O} mates.`]
      : loses ? [`and the ${NAME[m.piece]} is gone.`, `...but ${a.san}. The ${NAME[m.piece]} is gone.`]
      : back ? ['and it is just a trade.', `...but ${a.san}. Just a trade.`]
      : a.captured ? [`and that ${NAME[a.captured]} is gone.`, `...but ${a.san} takes the ${NAME[a.captured]}.`]
      : score(r) <= -100 ? [`and suddenly ${O} is better.`, `...but after ${a.san}, ${O} is better.`]
      : score(r) < 100 ? [`and the chance is gone.`, `...but ${a.san} holds.`] : [`and ${S} has only a small edge.`, `...but ${a.san}. Only a small edge.`];
    out.push({ m, a, why, d });
    if (out.length === 2) return out;
  }
  return null;
}

// One puzzle → everything the lesson needs to show it, or null when it does not teach well.
export async function study(fish, p) {
  const c = new Chess(p.pre); c.move(p.moves[0]);
  const fen = c.fen(), side = c.turn(), line = [];
  for (const u of p.moves.slice(1)) {
    const legal = c.moves().length, checked = c.isCheck(), m = c.move(u); if (!plain(m)) return null;
    const foe = other(m.color), checkers = c.isCheck() ? c.attackers(c.board().flat().find(x => x && x.type === 'k' && x.color === foe).square, m.color) : [];
    const targets = c.board().flat().filter(x => x && x.color === foe && x.type !== 'p' && c.attackers(x.square, m.color).includes(m.to)
      && (x.type === 'k' || VAL[x.type] > VAL[m.promotion || m.piece] || !c.attackers(x.square, foe).length)).map(x => ({ sq: x.square, type: x.type }));
    line.push({ m, legal, checked, checkers, targets, mate: c.isCheckmate(), safe: !c.attackers(m.to, foe).length });
  }
  const least = p.least || 200, best = await fish.go(fen, '', 17); if (!best || score(best) < least) return null;
  if (best.pv[0] !== p.moves[1]) { const r = await fish.go(fen, p.moves[1], 17); if (!r || score(r) < score(best) - 40) return null; }
  const end = line.at(-1).mate ? null : await fish.go(c.fen(), '', 15);
  if (end && -score(end) < least) return null;
  const two = await wrongs(fish, fen, line[0].m, best); if (!two) return null;
  const rnd = seeded('lesson' + p.id), at = Math.floor(rnd() * 3), options = two.map(w => ({ ...w })); options.splice(at, 0, { m: line[0].m, answer: true });
  // Did the other side have a much better reply than the one in the line?
  let better = null; if (line.length > 1) { const x = new Chess(fen); x.move(line[0].m.san); const b = await fish.go(x.fen(), '', 15), q = await fish.go(x.fen(), line[1].m.lan, 15); if (b && q && score(b) - score(q) >= 200) { const m = x.move(b.pv[0]); better = { m, still: -score(b) }; } }
  return { id: p.id, rating: p.rating, themes: p.themes, better, forced: best.mate > 0 && best.mate <= (line.length + 1) / 2 && line.at(-1).mate, trap: p.trap, fen, side, line, options, at, mate: line.at(-1).mate, rnd };
}

// ---------- narration for one move of the solution ----------
export function tell(s, i, pick) {
  const { m, legal, checked, checkers, targets, mate, safe } = s.line[i], S = SIDE[m.color], next = s.line[i + 1]?.m, prev = s.line[i - 1]?.m, solver = i % 2 === 0;
  const end = ending(m.san), marks = [];
  if (!solver) {
    const back = m.captured && m.to === prev.to, how = m.piece === 'k' && m.captured ? 'the king takes' : back ? `the ${NAME[m.piece]} takes back` : spoken(m);
    const only = legal === 1;
    return { k: 'THE REPLY', t: back ? `THE ${NAME[m.piece].toUpperCase()} TAKES` : `${S.toUpperCase()} PLAYS ${m.san}`, d: only ? 'The only legal move.' : legal <= 3 ? `${S} has only ${legal} legal moves.` : back ? `${S} takes back.` : end ? `${S} gives a check.` : m.captured ? `${S} takes the ${NAME[m.captured]}.` : `${S} tries to hold on.`,
      say: only ? `${S} has only one legal move: ${how}${end}.` : `${S} ${pick(['answers', 'replies'])}: ${how}${end}.`, marks };
  }
  const sac = next && next.captured && next.to === m.to && VAL[m.piece] > (m.captured ? VAL[m.captured] : 0) && VAL[m.piece] > 1;
  let t, d, more = '';
  if (mate) { t = 'CHECKMATE!'; d = 'The king has no way out.'; more = 'The king has no way out.'; }
  else if (checkers.length > 1) { t = 'DOUBLE CHECK!'; d = 'Two pieces give check. The king must move.'; more = 'Two pieces give check at once, so the king has to move.'; checkers.forEach(q => marks.push(['a', q, king(s.pos[i + 1], other(m.color)), 'red'])); }
  else if (sac) { t = `${NAME[m.piece].toUpperCase()} SACRIFICE!`; d = `${S} offers the ${NAME[m.piece]} on purpose.`; more = `${S} offers the ${NAME[m.piece]} on purpose.`; }
  else if (targets.length > 1) { const w = targets.slice(0, 2).map(x => 'the ' + NAME[x.type]), same = w[0] === w[1]; t = 'TWO TARGETS'; d = same ? `It attacks two ${NAME[targets[0].type]}s at once.` : `It attacks ${list(w)}.`; more = same ? `Now the ${NAME[m.promotion || m.piece]} attacks two ${NAME[targets[0].type]}s at the same time.` : `Now the ${NAME[m.promotion || m.piece]} attacks ${list(w)} at the same time.`; targets.slice(0, 2).forEach(x => marks.push(['a', m.to, x.sq, 'gold'])); }
  else if (m.promotion) { t = `A NEW ${NAME[m.promotion].toUpperCase()}!`; d = 'The pawn made it to the end.'; more = 'The pawn made it all the way.'; }
  else if (m.captured && safe && VAL[m.captured] >= 3) { t = `${S.toUpperCase()} WINS THE ${NAME[m.captured].toUpperCase()}`; if (prev && prev.to === m.to) t = `${S.toUpperCase()} TAKES BACK`; d = 'And nothing can take back.'; more = 'And nothing can take back.'; }
  else if (checked) { t = 'OUT OF CHECK'; d = `${S} answers the check.`; more = `And ${S} is out of check.`; }
  else if (!m.captured && !end) { t = 'A QUIET MOVE'; d = 'No check and no capture.'; more = 'No check and no capture. Just a strong idea.'; }
  else { t = `${S.toUpperCase()} PLAYS ${m.san}`; d = end ? `The ${NAME[m.piece]} gives check.` : `The ${NAME[m.piece]} takes on ${m.to}.`; if (checkers.length && checkers[0] !== m.to) d = 'The piece behind it gives check.'; }
  return { k: 'THE SOLUTION', t, d, say: `${cap1(spoken(m))}${end}${mate || sac ? '!' : '.'} ${more}`.trim(), marks, sac };
}

const A = (q, col) => ['a', q.from, q.to, col];
// The last second and a half: back to the first picture, with words that lead into the first sentence. A replay then runs on without a seam.
export const again = (out, say, words) => ({ loop: 1, fen: out[0].fen, flip: out[0].flip, ev: '', cp: out[0].cp == null ? undefined : 0, say, p: { hook: words, lead: 1 }, marks: [], clean: 1, wide: 1 });
// One question: ten seconds to choose, the wrong answers played out, then the solution. Also used by analysis.mjs, which passes its own words in o.
export function ask(out, s, test, pick, o = {}) {
    s.pos = [new Chess(s.fen)]; for (const { m } of s.line) { const n = new Chess(s.pos.at(-1).fen()); n.move(m.san); s.pos.push(n); }
    const S = SIDE[s.side], plainly = s.options.map(o => label(o.m)), cards = s.options.map((o, i) => [o.m.san.replace('#', '+'), new Set(plainly).size === 3 ? plainly[i] : `${cap1(NAME[o.m.piece])} ${o.m.captured ? 'takes' : 'to'} ${o.m.to}`]), flip = s.side === 'b' ? 1 : 0, sub = S.toUpperCase() + ' TO MOVE', arrows = s.options.map(o => ({ from: o.m.from, to: o.m.to, piece: o.m.piece, cap: !!o.m.captured }));
    const board = new Chess(s.fen), men = col => board.board().flat().filter(p => p && p.color === col && !'pk'.includes(p.type)).map(p => p.type).sort((x, y) => VAL[y] - VAL[x]).join('');
    const sum = t => [...t].reduce((n, x) => n + VAL[x], 0) + 0, mine = men(s.side), his = men(other(s.side)), gap = sum(his) - sum(mine);
    const goal = s.forced ? 'FIND THE MOVE THAT FORCES MATE' : 'FIND THE WINNING MOVE', P = (n, o = {}) => ({ k: test ? 'YOUR TEST' : 'FIND THE MOVE', t: goal, s: sub, cards, show: n, ...o });
    const mat = Math.max(mine.length, his.length) <= 4 && gap >= 3 ? [['WHITE', men('w'), 'w'], ['BLACK', men('b'), 'b']] : undefined;
    const fact = board.isCheck() ? `The ${S.toLowerCase()} king is in check.` : gap >= 3 ? `${S} is behind in material.` : s.mate ? `Take a good look at the ${SIDE[other(s.side)].toLowerCase()} king.` : 'Look at every check and every capture.';
    const hook = pick([['One move wins this game. Can you find it in ten seconds?', ['ONE MOVE', 'WINS THIS', 'GAME.']], ['Only one move works here. You get ten seconds to find it.', ['ONLY ONE', 'MOVE WORKS', 'HERE.']]]);
    const first = test ? { ch: 'Your test', card: ['YOUR TEST', 'SAME TACTIC', 'NEW POSITION', `${S.toUpperCase()} TO MOVE`], sfx: 'whoosh', lead: .15, say: pick([`Now it's your test. Same tactic, new position, and you play ${S}.`, `Time to test yourself. The tactic is the same, the position is new. You play ${S}.`]) }
      : { ch: 'The challenge', card: ['CHESS LESSON', ...pick([['FIND THE', '10 SECONDS', 'WINNING MOVE'], ['CAN YOU', 'IN 10 SECONDS', 'SEE THE MOVE?'], ['WHAT WOULD', '10 SECONDS TO DECIDE', 'YOU PLAY?']])], say: pick(['One move wins this game. Can you find it in ten seconds?', 'Here is a position with one winning idea. You get ten seconds to find it.', 'What would you play here? You have ten seconds to find the winning move.']) };
    const K = test ? 'YOUR TEST' : o.k || 'CHESS LESSON';
    // The very first seconds: no title card, straight into the position, with the king in danger.
    if (!test && !o.first) out.push({ ch: 'The challenge', fen: s.fen, flip, ev: '', say: hook[0], p: { hook: hook[1] }, marks: [['s', king(board, other(s.side)), 'red']], z: 1.5, after: .2, thumb: 1, sfx: 'big' });
    else out.push({ ...(o.first || first), ...(o.keep ? {} : { fen: s.fen, flip, ev: '' }), p: { k: K, t: goal, s: sub }, marks: [], wide: 1, after: .3, thumb: test ? 0 : 1 });
    out.push({ say: `It's ${S} to move. ${fact}`, p: { k: K, t: gap >= 3 && !board.isCheck() ? `${S.toUpperCase()} IS BEHIND` : sub, s: gap >= 3 && !board.isCheck() ? sub : undefined, mat, d: mat ? undefined : fact }, marks: s.mate || board.isCheck() ? [['s', king(board, board.isCheck() ? s.side : other(s.side)), 'cyan']] : [], wide: 1 });
    s.options.forEach((o, i) => out.push({ say: `${['Is it A:', 'B:', 'Or C:'][i]} ${spoken(o.m)}${ending(o.m.san.replace('#', '+'))}?`, p: P(i + 1), marks: [], pick: arrows, show: i + 1, wide: 1 }));
    out.push({ say: test ? 'Ten seconds. Go!' : pick(['You have ten seconds. Pause the video if you want longer.', 'Ten seconds on the clock. Pause if you need more time.']), p: P(3), marks: [], pick: arrows, show: 3, wide: 1 });
    out.push({ count: 10, p: P(3, { count: 1 }), marks: [], pick: arrows, show: 3, wide: 1 });
    const wrong = s.options.map((o, i) => [o, i]).filter(([o]) => !o.answer), miss = [], L = 'ABC';
    if (!test) {
      out.push({ ch: `Why ${wrong.map(([, i]) => L[i]).join(' and ')} fail`, say: pick(['Time\'s up. Write your letter in the comments, and let\'s test all three.', 'Time\'s up. Did you choose? Let\'s check every answer.']), p: { k: 'TIME IS UP', t: 'COMMENT YOUR LETTER', s: 'A, B OR C?', cards, show: 3 }, wide: 1, after: .2 });
      wrong.forEach(([o, i], n) => {
        const base = { k: 'WHAT IF?', t: `OPTION ${L[i]}  •  ${o.m.san}`, cards, show: 3, focus: i };
        out.push({ ...(n ? { fen: s.fen, flip, ev: '' } : {}), say: `${L[i]}. ${cap1(spoken(o.m))}${ending(o.m.san)}.`, p: { ...base, d: o.m.captured ? `Takes the ${NAME[o.m.captured]}...` : 'It looks natural...', miss: [...miss] }, marks: [A(o.m, 'red')], wide: 1, lead: n ? .25 : 0 });
        out.push({ mv: o.m.from + o.m.to, san: o.m.san, tn: 'red', bd: '?', say: pick(['It looks tempting.', 'Many players would try this.', 'A natural idea.']), p: { ...base, d: o.m.captured ? `Takes the ${NAME[o.m.captured]}...` : 'It looks natural...', miss: [...miss] }, marks: [] });
        miss.push(i);
        out.push({ mv: o.a.from + o.a.to, san: o.a.san, tn: 'red', say: `But ${SIDE[o.a.color]} plays ${spoken(o.a)}${ending(o.a.san)}, ${o.why}`, p: { ...base, d: o.d, miss: [...miss] }, marks: [], after: .4, ...(o.a.san.endsWith('#') ? { ev: s.side === 'w' ? '#b' : '#' } : {}) });
      });
    }
    const first0 = s.line[0].m;
    out.push({ ...(test ? { ch: 'Test solution' } : {}), fen: s.fen, flip, ev: '', hero: first0.piece, sfx: 'rise', say: pick([`The answer is ${L[s.at]}.`, `So the right answer is ${L[s.at]}.`]), p: { k: 'THE ANSWER', t: `DID YOU PICK ${L[s.at]}?`, s: label(first0).toUpperCase(), cards, show: 3, hit: s.at, miss: wrong.map(([, i]) => i) }, marks: [], wide: 1, after: .75 });
    const sans = s.line.map(x => x.m.san);
    s.line.forEach(({ m, mate }, i) => {
      if (!test && i === 2) { const q = { k: 'YOUR TURN AGAIN', t: 'WHAT WOULD YOU PLAY NOW?', s: sub }; out.push({ say: pick([`Your turn again. What would ${S} play now? Five seconds.`, 'Stop here for a moment. What is the next move? You have five seconds.']), p: q, marks: [], clean: 1, wide: 1 }, { count: 5, p: { ...q, count: 1 }, marks: [], clean: 1, wide: 1 }); }
      const w = tell(s, i, pick), head = i === 0 ? `ANSWER ${L[s.at]}  •  ${m.san}` : w.t;
      out.push({ ...(i === 0 && !test ? { ch: 'The solution, move by move' } : {}), mv: m.from + m.to + (m.promotion || ''), say: w.say, ev: mate ? (s.side === 'w' ? '#' : '#b') : '', ...(i % 2 ? {} : { bd: w.sac ? '!!' : '!', flash: mate ? 2 : i === 0 || w.sac ? 1 : undefined, sfx: mate ? 'mate' : w.sac ? 'big' : i === 0 ? 'win' : undefined }),
        p: { k: test ? 'TEST SOLUTION' : w.k, t: head, d: w.d, line: sans, n: i + 1, black: flip }, marks: w.marks, after: mate ? .9 : .25 });
    });
    if (!s.mate) out.push({ say: s.trap ? `And ${S} is clearly better.` : pick([`And ${S} is winning.`, `After this, ${S} has a winning position.`]), p: { k: test ? 'TEST SOLUTION' : 'THE SOLUTION', t: `${S.toUpperCase()} IS ${s.trap ? 'MUCH BETTER' : 'WINNING'}`, d: 'Checked with Stockfish.', line: sans, n: sans.length, black: flip }, marks: [], wide: 1, after: .4 });
    if (s.better && !o.real) { const r = s.better, W = SIDE[r.m.color]; out.push({ say: `To be fair, ${W} did not have to play it that way. ${cap1(spoken(r.m))} was the better defence${r.still >= 100 ? `, but ${S} is still better` : ''}.`, p: { k: 'GOOD TO KNOW', t: `BETTER WAS ${r.m.san}`, d: r.still >= 100 ? `${S} is still better.` : 'Then the game goes on.' }, marks: [], wide: 1, after: .3 }); }
}

// An opening lesson first plays the opening and says why each move is there, then walks into the trap.
function walk(out, M, s, test) {
  const t = s.trap, line = t.line.split(' ').slice(0, t.at), c = new Chess(), flip = s.side === 'b' ? 1 : 0, start = c.fen(), Name = M.name.toUpperCase();
  if (!test) {
    const f = M.open.side === 'b' ? 1 : 0, q = new Chess(); line.slice(0, -1).forEach(m => q.move(m)); const pre = q.fen(), slip = q.move(line.at(-1));
    out.push({ ch: 'Would you play this?', fen: pre, flip, ev: '', mv: slip.lan, san: slip.san, tn: 'red', bd: '?', flash: 1, sfx: 'big', say: 'This looks like a normal move.', p: { hook: ['A NORMAL', 'MOVE?'] }, marks: [], after: .1 });
    out.push({ say: 'It is a terrible mistake. And it happens all the time.'.replace(' And it happens all the time.', ' Do you see why?'), p: { hook: ['NO. IT IS', 'A TERRIBLE', 'MISTAKE.'] }, marks: [['s', slip.to, 'red']], sfx: 'big', after: .2 });
    out.push({ ch: 'The opening', fen: start, flip: f, ev: '', card: ['OPENING LESSON', ...(Name.length > 17 ? ['LEARN THE IDEAS', 'AND THE TRAPS', Name] : [Name, 'THE IDEA, THE TRAP, AND YOUR TEST', 'WATCH CLOSELY'])], say: `This is the ${M.name}. Here is the idea, and the traps you should know.`.replace('the Gambits', 'the gambits').replace('This is the gambits', 'These are the gambits').replace('the King’s', 'the King’s'), p: { k: 'OPENING LESSON', t: Name }, marks: [], wide: 1, after: .3 });
    M.open.moves.forEach(([san, say, d], i) => { const m = c.move(san); out.push({ mv: m.from + m.to, san, say: `${cap1(spoken(m))}. ${say}`, p: { k: 'THE OPENING', t: `${Math.floor(i / 2) + 1}${i % 2 ? '...' : '.'} ${san}`, d, line: M.open.moves.map(x => x[0]), n: i + 1 }, marks: [], after: .15 }); });
    out.push({ ch: 'The idea', say: M.say, p: { k: 'THE KEY IDEA', t: M.big, d: M.d }, marks: [], clean: 1, wide: 1, after: .4 });
  }
  const g = new Chess();
  out.push({ ch: test ? 'Your test' : 'The trap', fen: start, flip, ev: '', card: test ? ['YOUR TEST', 'ANOTHER TRAP', 'NEW POSITION', `${SIDE[s.side].toUpperCase()} TO MOVE`] : ['NOW THE TRAP', 'ONE CARELESS MOVE', 'CAN DECIDE THE GAME', t.name], sfx: 'whoosh', lead: .15, say: test ? 'Now it\'s your test. Watch the moves first.' : 'Now the trap. Watch the moves first.', p: { k: test ? 'YOUR TEST' : 'THE TRAP', t: test ? 'WATCH THE MOVES' : t.name }, marks: [], wide: 1, after: .2 });
  line.forEach((san, i) => { const m = g.move(san), last = i === line.length - 1, base = { mv: m.lan, san: m.san, p: { k: test ? 'YOUR TEST' : 'THE TRAP', t: last ? `${SIDE[m.color].toUpperCase()} PLAYS ${san}` : test ? 'WATCH THE MOVES' : t.name, line: line.slice(Math.max(0, (i >> 1) * 2 - 6)), from: Math.max(0, (i >> 1) - 3) + 1, n: i + 1 - Math.max(0, (i >> 1) * 2 - 6) }, marks: [] };
    out.push(last ? { ...base, tn: 'red', bd: '?', say: `${cap1(spoken(m))}${ending(san)}. ${t.oops}`, after: .3 } : { ...base, wait: .8, wide: 1 }); });
  return { keep: 1, k: 'THE TRAP', first: { ...(test ? {} : { ch: 'The challenge' }), say: test ? `You play ${SIDE[s.side]}. Find the best move.` : `And that is the mistake. One move punishes it. Can you find it in ten seconds?` } };
}

// ---------- the whole lesson as a list of spoken lines with what the picture does ----------
function cues(a, b, motif, pick) {
  const M = TOPICS[motif], out = [];
  ask(out, a, false, pick, M.open ? walk(out, M, a, false) : {});
  if (!M.open) out.push({ ch: 'The tactic', say: M.say, p: { k: 'THE KEY IDEA', t: M.big, d: M.d }, marks: [], clean: 1, wide: 1, after: .3 });
  const signs = M.signs.map(x => x[0]), SP = n => ({ k: 'IN YOUR OWN GAMES', t: M.open ? 'THREE THINGS' : 'THREE SIGNS', list: signs, n });
  out.push({ ch: 'How to spot it', fen: a.fen, flip: a.side === 'b' ? 1 : 0, ev: '', card: ['IN YOUR OWN GAMES', 'LOOK FOR', M.name.toUpperCase(), M.open ? 'THREE THINGS' : 'THREE SIGNS'], sfx: 'whoosh', lead: .1, after: .2, say: M.open ? 'So what should you remember when you play this opening? Three things.' : pick(['How do you spot it in your own games? Look for three signs.', 'So when should you look for it? There are three signs.']), p: SP(0), marks: [], wide: 1 });
  M.signs.forEach((x, i) => out.push({ say: `${['One', 'Two', 'Three'][i]}. ${x[1]}`, p: SP(i + 1), marks: i === 2 ? [A(a.line[0].m, 'cyan')] : [], wide: 1, after: .15 }));
  out.push({ say: M.tip, p: { k: 'REMEMBER', t: 'ONE MORE TIP', d: M.tipd }, marks: [], wide: 1, after: .3 });
  ask(out, b, true, pick, M.open ? walk(out, M, b, true) : {});
  out.push({ ch: 'Remember this', say: (M.open ? 'Keep these three things in mind, and these traps will work for you, not against you.' : `So that was the ${M.name}. Keep the three signs in mind.`).replace(/the (Anastasia)/, '$1'), p: { k: 'REMEMBER', t: M.big, list: signs, n: 3, stag: 1 }, marks: [], clean: 1, wide: 1, after: 2.2 });
  out.push({ say: 'Did you find both answers? Tell me your score in the comments: zero, one, or two out of two.', p: { k: 'YOUR SCORE', t: '0, 1 OR 2 OUT OF 2?', s: 'WRITE IT IN THE COMMENTS' }, marks: [], clean: 1, wide: 1, after: .2 });
  out.push({ end: 1, say: 'You can practise positions like this for free in Chess Mate A.I. The link is in the description. Subscribe, and I\'ll see you in the next lesson.', p: { end: 1 }, after: 1.8 });
  out.push(again(out, 'So remember.', ['SO', 'REMEMBER…']));
  return out;
}

// Plays the finished plan back on a real board. A lesson with an illegal move never gets filmed.
export function replay(events) {
  let c; for (const e of events) { if (e.fen) c = new Chess(e.fen); if (e.mv) { const m = c.move({ from: e.mv.slice(0, 2), to: e.mv.slice(2, 4), promotion: e.mv[4] }); if (e.san && e.san !== m.san) throw Error('wrong name for ' + m.san); if (!!e.ev !== c.isCheckmate()) throw Error('wrong mate at ' + m.san); } }
}

export async function make(log, wanted = '') {
  // The next chapter in turn. When it has nothing new left, the one after it.
  const turn = log.filter(r => r.kind === 'lesson' && r.edit !== 'analysis').length, start = wanted ? CHAPTERS.findIndex(c => c[0] === wanted || c[1].includes(wanted)) : turn % CHAPTERS.length;
  if (start < 0) throw Error('No such tactic or chapter: ' + wanted);
  const topic = CHAPTERS[start][0] === wanted ? '' : wanted;
  for (let i = 0; i < (wanted ? 1 : CHAPTERS.length); i++) { const s = await one(log, CHAPTERS[(start + i) % CHAPTERS.length], topic); if (s) return s; }
  throw Error('No unused lesson available');
}
// The position really has to show the tactic it is used for.
export const shows = (motif, s) => { const mine = s.line.filter((_, i) => i % 2 === 0), m = s.line[0].m;
  if (motif === 'fork') return !s.mate && mine.slice(0, 2).some(x => x.targets.length > 1);
  if (motif === 'quietMove') return !s.line[0].checked && !m.captured && !m.san.includes('+');
  if (motif === 'doubleCheck') return mine.some(x => x.checkers.length > 1);
  if (motif === 'discoveredCheck') return mine.some(x => x.checkers.some(q => q !== x.m.to));
  if (motif === 'smotheredMate') return s.mate && s.line.at(-1).m.piece === 'n';
  return s.mate || !['pin', 'skewer', 'discoveredAttack', 'trappedPiece', 'capturingDefender'].includes(motif) || !s.line[0].checked; };
async function one(log, [chapter, motifs], wanted) {
  const past = log.filter(r => r.kind === 'lesson' && r.edit !== 'analysis'), used = new Set([...TAKEN, ...log.flatMap(r => r.id.startsWith('trap') ? [] : [r.id, ...r.id.split('-').slice(1)])]), rnd = seeded('lesson' + past.length + (past.at(-1)?.id || ''));
  const count = t => past.filter(r => r.topic === t).length + rnd() * .9, order = wanted ? [wanted] : motifs.map(t => [count(t), t]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
  const rows = pool(), fish = await new Fish().init();
  try {
    for (const motif of order) {
      const open = TOPICS[motif].open, fits = open ? open.traps.filter(t => !used.has(t.id)).map(trapRow) : rows.filter(r => r.themes.includes(motif) && !used.has(r.id) && (chapter === 'mates' ? r.themes.includes('mate') : true) && (chapter === 'endgame' ? r.themes.includes('endgame') : true))
        .map(r => [rnd() + (r.rating <= 1900 ? .25 : 0) + (r.moves.length === 6 ? .15 : 0), r]).sort((x, y) => y[0] - x[0]).map(x => x[1]), good = [];
      for (const p of fits.slice(0, 60)) { const s = await study(fish, p); if (s && (open || shows(motif, s))) good.push(s); if (good.length === 2) break; }
      if (good.length < 2) { console.log('not enough good positions for', motif); continue; }
      if (!open) good.sort((x, y) => x.rating - y.rating); const [a, b] = good, M = TOPICS[motif], pick = l => l[Math.floor(rnd() * l.length)];
      const events = cues(a, b, motif, pick); replay(events);
      const S = SIDE[a.side], Name = open ? M.name : M.name.replace(/(^|[ -])(\w)/g, (_, x, y) => x + y.toUpperCase()), had = new Set(log.map(r => r.title));
      const titles = open ? [`${Name}: The Trap You Must Know | Chess Opening Lesson`, `Learn the ${Name}: Ideas, Traps and a 10-Second Test`, `1 Careless Move Loses | ${Name} Explained`, `${Name} for Everyone: The Idea and 2 Traps`].map(t => t.replace('the Gambits', 'Gambits')) : [`Can You Find the Winning Move in 10 Seconds? | ${Name} Explained`, `${S} to Move: A, B or C? | Chess Lesson: ${Name}`, `Only 1 of These 3 Moves Wins | Learn the ${Name}`.replace('the Anastasia', 'Anastasia'), `10 Seconds to Find It | ${Name} Chess Lesson`, `Would You See This Move? | ${Name} Lesson`, ...(open ? [] : [`${Name}: Can You Solve a ${a.rating}-Rated Puzzle?`])].filter(t => t.length <= 100);
      const from = Math.floor(rnd() * titles.length), title = [...titles.slice(from), ...titles.slice(0, from)].find(t => !had.has(t)) || `${Name} Chess Lesson No. ${past.length + 1}`;
      const id = `lesson-${a.id}-${b.id}`, ans = s => `${'ABC'[s.at]}, ${s.line.map(x => x.m.san).join(' ')}`;
      return { id, kind: 'lesson', edit: 'lesson', topic: motif, category: chapter, look: 'app', pieceSet: 'cburnett', music: '', fps: 30, events, t: { total: 0 }, thumb: pick([['ONLY', '1 MOVE', 'WINS'], ['CAN YOU', 'SEE IT?', 'A, B OR C?'], ['FIND THE', 'WIN', S.toUpperCase() + ' TO MOVE']]),
        yt: { title, tags: ['chess', 'chess lesson', M.name, `${M.name} chess`, 'chess tactics', 'chess puzzle', 'guess the move', chapter === 'endgame' ? 'chess endgame' : open ? 'chess opening' : chapter === 'mates' ? 'checkmate patterns' : 'chess strategy', 'learn chess', 'ChessMate AI'],
          description: [open ? `The ${M.name} explained: the idea behind the first moves, and two traps. ${M.d} You have 10 seconds for each question.`.replace('The Gambits', 'Gambits') : `${S} to move. You have 10 seconds: A, B or C? Then learn the tactic behind it: ${M.name}. ${M.d}`, '', 'Comment your score: 0, 1 or 2 out of 2!', '', 'Play free at your level in ChessMate AI: https://bibek-cse.github.io/chessmate/', 'Subscribe to ChessMate AI for more chess lessons.', '', '{chapters}', '', `Answers (pause before you read): first position ${ans(a)}. Test ${ans(b)}.`, open ? 'Every line is checked with Stockfish.' : `Positions rated ${a.rating} and ${b.rating}, from the open Lichess puzzle database (CC0). Checked with Stockfish.`, '{music}', 'Chess pieces by Colin M.L. Burnett (cburnett), CC BY-SA 3.0 https://creativecommons.org/licenses/by-sa/3.0/', '', '#chess #chesslesson #chesstactics #ChessMateAI', '', 'Puzzle reference: ' + id].join('\n') } };
    }
    return null;
  } finally { fish.quit(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = await make(JSON.parse(readFileSync(process.argv[3], 'utf8')), process.argv[4]);
  writeFileSync(process.argv[2], JSON.stringify(s, null, 1)); console.log(s.yt.title, '|', s.topic, '|', s.id, '|', s.events.length, 'lines');
}
