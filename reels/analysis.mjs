// Plans one 16:9 game analysis: node reels/analysis.mjs out/story.json out/log.json [story id | fresh]
// The whole game of a story Short: opening, mistakes, the sacrifice, a 10-second question, the finish and what to learn from it.
// Every remark comes from the moves themselves or from Stockfish. lesson_audio.py adds the voice and lesson.js draws it.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Chess } from '../js/chess.js';
import { LINES } from '../js/book.js';
import { Fish, seeded } from './pick.mjs';
import { study, ask, again, replay as legal, TOPICS } from './lesson.mjs';
import { plan, storyId, fresh, replay } from './story.mjs';

const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }, VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }, SIDE = { w: 'White', b: 'Black' };
const other = s => s === 'w' ? 'b' : 'w', cap1 = s => s[0].toUpperCase() + s.slice(1), up = s => s.toUpperCase(), full = x => x.join(' ').trim();
const sq = s => s[0] === 'a' ? 'A' + s[1] : s, ending = san => san.endsWith('#') ? ', checkmate' : san.endsWith('+') ? ', check' : '';
const say = m => /[kq]/.test(m.flags) ? `castles ${m.flags.includes('k') ? 'kingside' : 'queenside'}` : m.promotion ? `pawn to ${sq(m.to)}, and it becomes a ${NAME[m.promotion]}` : m.captured ? `${NAME[m.piece]} takes the ${NAME[m.captured]} on ${sq(m.to)}` : `${NAME[m.piece]} to ${sq(m.to)}`;
const clamp = r => r.mate != null ? (r.mate > 0 ? 1500 : -1500) : Math.max(-1200, Math.min(1200, r.cp));
const kingAt = (fen, c) => new Chess(fen).board().flat().find(p => p && p.type === 'k' && p.color === c).square;
const key = fen => fen.split(' ').slice(0, 3).join(' ');

// The name of the opening, from the app's own small book. Only the part both games share counts.
function opening(fens) {
  let best = null;
  for (const [name, line] of LINES) { const c = new Chess(); let n = 0; for (const m of line.split(' ')) { c.move(m); if (!fens[n + 1] || key(fens[n + 1]) !== key(c.fen())) break; n++; } if (n >= 3 && (!best || n > best.n)) best = { name, n }; }
  // Several openings can share the first moves. Then only the common part of the name is safe to say.
  if (!best) return null;
  const same = LINES.filter(([, line]) => { const c = new Chess(); return line.split(' ').length > best.n && line.split(' ').slice(0, best.n).every((m, i) => { c.move(m); return key(c.fen()) === key(fens[i + 1]); }); }).map(l => l[0].split(':')[0]);
  const names = new Set([best.name.split(':')[0], ...same]);
  return names.size === 1 ? { name: [...names][0], n: best.n } : null;
}

export async function analyse(fish, g, log = []) {
  const s = await plan(fish, g, log); if (!s) return null;
  const side = g.r, foe = other(side), r = replay(g.m, side), P = g.p, N = r.list.length, W = s.winner, L = s.loser, id = 'analysis-' + s.id.replace('story-', ''), rnd = seeded(id), pick = a => a[Math.floor(rnd() * a.length)];
  const known = g.she !== undefined, he = known ? (g.she ? 'she' : 'he') : W, his = known ? (g.she ? 'her' : 'his') : 'the', who = c => c === side ? W : L, flip = side === 'b' ? 1 : 0;
  // White's view, before every move and after the last one
  const ev = []; for (let i = 0; i <= N; i++) { const c = new Chess(r.fens[i]); if (c.isCheckmate()) { ev.push({ cp: c.turn() === 'w' ? -1500 : 1500 }); continue; } if (c.isGameOver()) { ev.push({ cp: 0 }); continue; } const q = await fish.go(r.fens[i], '', 13); ev.push({ cp: clamp(q) * (c.turn() === 'w' ? 1 : -1), best: q.pv[0], mate: q.mate }); }
  const loss = i => (ev[i].cp - ev[i + 1].cp) * (r.list[i].color === 'w' ? 1 : -1), mine = i => ev[i].cp * (side === 'w' ? 1 : -1);
  const word = cp => { const a = Math.abs(cp), S = cp > 0 ? 'White' : 'Black'; return a < 70 ? 'The game is about equal' : a < 170 ? `${S} is a little better` : a < 400 ? `${S} is clearly better` : `${S} is winning`; };

  const before = P - 2, out = [], A = (a, b, col) => ['a', a, b, col], where = `${g.pl}, ${g.y}`, sans = r.list.map(m => m.san), event = g.ev && !g.ev.startsWith(g.pl) ? g.ev : '';
  const row = i => { const a = Math.max(0, (i >> 1) * 2 - 6); return { line: sans.slice(a, Math.min(N, a + 8)).slice(0, i + 1 - a), from: a / 2 + 1, n: i + 1 - a, mine: side }; };
  const no = i => `${(i >> 1) + 1}${i % 2 ? '...' : '.'} ${sans[i]}`, base = i => ({ mv: r.list[i].lan, san: sans[i], cp: ev[i + 1].cp, ev: sans[i].endsWith('#') ? (r.list[i].color === 'w' ? '#' : '#b') : '' });

  // ---------- which moves deserve a remark ----------
  const book = opening(r.fens.slice(0, P - 2)), swing = i => r.points[Math.min(i + 2, P - 2)] - r.points[i && r.list[i - 1].captured && r.list[i - 1].to === r.list[i].to ? i - 1 : i];
  const notes = new Map(); let heard = '', bad = [];
  for (let i = 0; i < before; i++) {
    const m = r.list[i], l = loss(i), decided = Math.abs(ev[i].cp) > 700 && Math.abs(ev[i + 1].cp) > 500, d = swing(i);
    if (l >= 130 && !decided && ev[i].best && ev[i].best !== m.lan) {
      const q = await fish.go(r.fens[i], '', 16), w = await fish.go(r.fens[i], m.lan, 16); if (!q || !w) continue;
      const real = clamp(q) - clamp(w); if (real >= 110 && q.pv[0] !== m.lan) { const b = new Chess(r.fens[i]).move(q.pv[0]); notes.set(i, { w: 4 + Math.min(real, 600) / 150, type: 'bad', b, real }); bad.push([real, i]); continue; }
    }
    if (m.captured && m.captured !== 'p' && Math.abs(d) >= 2) notes.set(i, { w: 3.2, type: 'win', d });
    else if (m.captured && m.captured !== 'p' && !(i && r.list[i - 1].captured && r.list[i - 1].to === m.to)) notes.set(i, { w: 1.2, type: 'trade' });
    else if (/[kq]/.test(m.flags)) notes.set(i, { w: 1.6, type: 'castle' });
    else if (m.san.includes('+')) notes.set(i, { w: 1.8, type: 'check' });
  }
  const chosen = new Set([...notes].map(([i, n]) => [n.w + (i > before - 8 ? .6 : 0) + rnd() * .2, i]).sort((a, b) => b[0] - a[0]).slice(0, 13).map(x => x[1]));

  // ---------- the story ----------
  // The first seconds show the best moment of the game, before anybody is introduced.
  const mine0 = known ? up(his) : 'A', cold = r.list[P - 2], grab = r.list[P - 1];
  out.push({ fen: r.fens[P - 2], flip, ev: '', cp: ev[P - 1].cp, mv: cold.lan, san: cold.san, flash: 1, sfx: 'big', bd: '!!', say: `${W} gives away ${known ? his : 'a'} ${s.gave}.`, p: { hook: [up(W), 'GIVES AWAY', `${mine0} ${up(s.gave)}.`] }, marks: [], after: .1 });
  out.push({ mv: grab.lan, san: grab.san, cp: ev[P].cp, tn: 'red', flash: 1, say: `${L} takes it. ${W} is ${s.deficit} points behind.`, p: { hook: [`${s.deficit} POINTS`, 'BEHIND.'], red: 1 }, marks: [], after: .1 });
  out.push({ say: `And ${W} still wins this game.`, p: { hook: ['AND STILL', 'WINS.', 'HOW?'] }, marks: [['s', r.fens && kingAt(r.fens[P], foe), 'red']], z: 1.45, sfx: 'big', after: .3 });
  out.push({ ch: 'The players', fen: r.fens[0], flip, ev: '', cp: ev[0].cp, card: [up(where), up(full(g.w)), 'AGAINST', up(full(g.b))], say: `${where}. ${full(g.w)} plays White against ${full(g.b)}${event ? `, at the ${event}` : ''}.`, p: { k: up(where), t: `${up(g.w[1])} VS ${up(g.b[1])}`, s: event ? up(event) : 'FULL GAME ANALYSIS' }, marks: [], wide: 1, after: .3 });
  out.push({ say: `So how can you lose a ${s.gave} and still win? Let's go through the game, move by move.`, p: { k: 'GAME ANALYSIS', t: `HOW DO YOU LOSE A ${up(s.gave)} AND STILL WIN?`, d: 'Let’s go move by move.' }, marks: [], wide: 1, after: .3 });
  let fast = 0, phase = 0;
  for (let i = 0; i < before; i++) {
    const m = r.list[i], S = who(m.color), n = chosen.has(i) ? notes.get(i) : null, ch = i === 0 ? { ch: 'The opening' } : !phase && i >= Math.min(20, before - 6) && (n || fast) ? (phase = 1, { ch: 'The middlegame' }) : {}, P0 = { k: `MOVE ${(i >> 1) + 1}`, t: no(i), ...row(i) };
    if (i === 0) { out.push({ ...ch, ...base(i), say: `${W} has the ${SIDE[side].toLowerCase()} pieces. ${g.r === 'w' ? W : L} starts with ${say(m)}.`, p: { ...P0, k: 'THE OPENING' }, marks: [], wide: 1 }); continue; }
    if (book && i === book.n - 1 && !(n && n.type === 'bad')) { out.push({ ...ch, ...base(i), say: `This is the ${book.name}.`.replace('the Italian:', 'the Italian'), p: { ...P0, k: 'THE OPENING', t: up(book.name) }, marks: [], wide: 1, after: .2 }); continue; }
    if (!n && ++fast >= 7 && !chosen.has(i + 1) && i < before - 2) {     // never a long silence
      fast = 0; const now = word(ev[i + 1].cp), quiet = pick(['Quiet moves for now.', 'Both sides improve their pieces.', 'No fireworks yet.', `${S} takes a little time to prepare.`, 'The tension grows.']);
      out.push({ ...ch, ...base(i), say: `${cap1(say(m))}${ending(m.san)}. ${quiet} ${now !== heard ? now + '.' : ''}`.trim(), p: { ...P0, d: now + '.' }, marks: [], after: .1 }); heard = now; continue;
    }
    if (!n) { out.push({ ...ch, ...base(i), wait: .78, p: P0, marks: [], wide: 1 }); continue; }
    fast = 0; let text, d, e = {}; const now = word(ev[i + 1].cp), tell = now !== heard ? now : ''; heard = now;
    if (n.type === 'bad') {
      const reply = ev[i + 1].best ? new Chess(r.fens[i + 1]).move(ev[i + 1].best) : null;
      const grade = n.real >= 300 ? 'a big mistake' : 'a mistake'; text = `${S} plays ${say(m)}${ending(m.san)}. ${pick([`The engine calls it ${grade}.`, `That is ${grade}.`])} ${cap1(say(n.b))} was better. ${reply ? `Now ${who(other(m.color))} can answer with ${say(reply)}${ending(reply.san)}. ` : ''}${tell ? tell + '.' : ''}`; d = `Better was ${n.b.san}.`;
      e = { tn: 'red', bd: n.real >= 300 ? '??' : '?', after: .5, marks: /[kq]/.test(n.b.flags) ? [] : [A(n.b.from, n.b.to, 'green')] };
    } else if (n.type === 'win') { const won = m.color === side ? n.d > 0 : n.d < 0, pts = r.points[i + 1]; text = `${S} ${pick(['takes', 'captures'])} the ${NAME[m.captured]} on ${sq(m.to)}${ending(m.san)}.${won && pts <= -2 && m.color !== side ? ` ${W} is ${-pts} points behind now.` : ''} ${tell ? 'But look at the engine: '.repeat(m.color !== side && ev[i + 1].cp * (side === 'w' ? 1 : -1) > 70 ? 1 : 0) + (tell + '.') : ''}`; d = pts <= -2 && m.color !== side ? `${W} is ${-pts} points behind.` : `The ${NAME[m.captured]} is gone.`; }
    else if (n.type === 'trade') { text = `${S} plays ${say(m)}${ending(m.san)}. ${tell ? tell + '.' : ''}`; d = tell ? tell + '.' : 'Pieces start to come off.'; }
    else if (n.type === 'castle') { text = `${S} ${say(m)}, to bring the king to safety. ${tell ? tell + '.' : ''}`; d = tell ? tell + '.' : 'The king looks for safety.'; }
    else { text = `${cap1(say(m))}, check. ${tell ? tell + '.' : `${S} keeps the pressure on.`}`; d = tell ? tell + '.' : 'The king is under attack.'; }
    out.push({ ...ch, ...base(i), say: text.replace(/\s+/g, ' ').trim(), p: { ...P0, d }, marks: [], after: .2, ...e });
  }

  // ---------- the sacrifice ----------
  const lure = r.list[P - 2], take = r.list[P - 1], bq = await fish.go(r.fens[P - 1], '', 16), tq = await fish.go(r.fens[P - 1], take.lan, 16), put = lure.to === take.to;
  const gap = clamp(bq) - clamp(tq), behind = -r.points[P - 2], alt = bq.pv[0] !== take.lan ? new Chess(r.fens[P - 1]).move(bq.pv[0]) : null;
  out.push({ ch: 'The sacrifice', say: `Now look at this position. It is ${W}'s move${behind >= 2 ? `, and ${he} is already ${behind} points behind` : ''}. What happens next is the reason we remember this game.`, p: { k: 'THE BIG MOMENT', t: `${up(W)} TO MOVE`, d: behind >= 2 ? `Already ${behind} points behind.` : 'Something is coming.' }, marks: [], wide: 1, clean: 1, after: .5 });
  out.push({ ...base(P - 2), flash: 1, sfx: 'big', bd: '!!', say: `${cap1(say(lure))}${ending(lure.san)}! ${put ? `The ${s.gave} goes where it can be taken.` : `The ${s.gave} is left behind, free to take.`}`, p: { k: 'THE SACRIFICE', t: no(P - 2), d: put ? `${W} offers the ${s.gave}.` : `${W} leaves the ${s.gave} behind.`, ...row(P - 2) }, marks: put ? [] : [A(take.from, take.to, 'red')], after: .5 });
  const choice = alt && gap >= 120 ? `The engine says ${L} should not take. ${cap1(say(alt))} was the best try${clamp(bq) < -150 ? `, even if ${SIDE[side]} is still better` : ''}. But who can resist a free ${s.gave}?`
    : clamp(bq) <= -300 ? `Can ${L} say no? The engine finds nothing better. ${SIDE[side]} is winning in every line.` : `The engine agrees that taking is a natural answer.`;
  out.push({ say: choice, p: { k: 'TAKE IT OR LEAVE IT?', t: alt && gap >= 120 ? `BETTER WAS ${alt.san}` : 'WHAT ELSE?', d: alt && gap >= 120 ? 'A free piece is hard to refuse.' : clamp(bq) <= -300 ? 'Nothing helps any more.' : 'Taking is natural.' }, marks: alt && gap >= 120 && !/[kq]/.test(alt.flags) ? [A(alt.from, alt.to, 'green')] : [], wide: 1, after: .4 });
  out.push({ ...base(P - 1), tn: 'red', say: `${L} takes the ${s.gave}${ending(take.san)}. ${W} is ${s.deficit} points behind.`, p: { k: 'TAKEN', t: no(P - 1), d: `${W} is ${s.deficit} points behind.`, ...row(P - 1) }, marks: [], after: .4 });

  // ---------- the question, taken from the game itself ----------
  let end = Math.min(N, P + 7); if ((end - P) % 2 === 0) end--;
  let q = null; for (; end > P && !q; end -= 2) q = await study(fish, { id: s.id, pre: r.fens[P - 1], moves: r.list.slice(P - 1, end).map(m => m.lan), rating: 0, themes: [s.topic] });
  if (!q) return null; end = P + q.line.length;
  ask(out, q, false, pick, { keep: 1, real: 1, k: 'THE KEY MOMENT', first: { ch: 'The challenge', say: `Now it's your turn. You are ${W}. One move wins. You get ten seconds to find it.` } });
  for (let i = end; i < N; i++) { const m = r.list[i], lastOne = i === N - 1; out.push({ ...(i === end ? { ch: 'The finish' } : {}), ...base(i), ...(lastOne ? { say: `${cap1(say(m))}${ending(m.san)}${m.san.endsWith('#') ? '!' : '.'}`, after: .5 } : { wait: 1 }), p: { k: 'THE FINISH', t: no(i), ...row(i) }, marks: [], wide: lastOne ? 0 : 1 }); }
  out.push({ say: `And ${W} won the game.`, p: { k: 'THE RESULT', t: `${up(W)} WINS`, s: side === 'w' ? '1 - 0' : '0 - 1' }, marks: [], clean: 1, wide: 1, after: .5 });

  // ---------- what to take home ----------
  const M = TOPICS[s.topic], K = s.key; bad = bad.filter(([, i]) => r.list[i].color === foe).sort((a, b) => b[0] - a[0]).slice(0, 1).map(x => x[1]);
  out.push({ ch: 'Why it worked', say: `So why did it work? ${K.bait} ${K.text}`, p: { k: 'WHY IT WORKED', t: K.title, d: K.bait }, marks: [], clean: 1, wide: 1, after: .4 });
  const moments = [...(bad.length ? [[`${no(bad[0])}  •  THE MISTAKE`, `${L}'s ${say(r.list[bad[0]])} on move ${(bad[0] >> 1) + 1}`]] : []), [`${no(P - 2)}  •  THE SACRIFICE`, `${W}'s sacrifice on move ${((P - 2) >> 1) + 1}`], [`${no(P)}  •  THE BLOW`, `and the follow-up, ${say(r.list[P])}`]], ML = moments.map(x => x[0]);
  out.push({ say: `${['', '', 'Two', 'Three'][moments.length]} moments decided this game. ${cap1(moments.map(x => x[1]).join(', '))}.`.replace(', and', ' and'), p: { k: 'THE TURNING POINTS', t: `${['', '', 'TWO', 'THREE'][moments.length]} MOMENTS`, list: ML, n: ML.length, stag: 1 }, marks: [], clean: 1, wide: 1, after: .6 });
  const signs = M ? M.signs : [['IS THE KING SHORT OF SQUARES?', 'The enemy king has few safe squares.'], ['ARE YOUR PIECES CLOSE?', 'Your pieces are close to that king.'], ['DO YOU HAVE A FORCING MOVE?', 'You have a check or a big threat after the sacrifice.']];
  out.push({ ch: 'Use it in your games', say: pick(['When can you try this in your own games? Look for three signs.', 'How do you find a move like this yourself? There are three signs.']), card: ['IN YOUR OWN GAMES', 'LOOK FOR', M ? up(M.name) : 'A SACRIFICE THAT WORKS', 'THREE SIGNS'], sfx: 'whoosh', lead: .1, after: .2, p: { k: 'IN YOUR OWN GAMES', t: 'THREE SIGNS', list: signs.map(x => x[0]), n: 0 }, marks: [], clean: 1, wide: 1 });
  signs.forEach((x, i) => out.push({ say: `${['One', 'Two', 'Three'][i]}. ${x[1]}`, p: { k: 'IN YOUR OWN GAMES', t: 'THREE SIGNS', list: signs.map(x => x[0]), n: i + 1 }, marks: [], clean: 1, wide: 1, after: .15 }));
  out.push({ say: `Would you have given away the ${s.gave}? Write yes or no in the comments, and tell me which game to analyse next.`, p: { k: 'YOUR TURN', t: `WOULD YOU GIVE AWAY THE ${up(s.gave)}?`, s: 'YES OR NO? WRITE IT IN THE COMMENTS' }, marks: [], clean: 1, wide: 1, after: .3 });
  out.push({ end: 1, say: 'You can practise positions like this for free in Chess Mate A.I. The link is in the description. Subscribe, and I\'ll see you in the next game.', p: { end: 1 }, after: 1.8 });
  out.push(again(out, 'So now you know why.', ['NOW YOU', 'KNOW WHY…']));
  legal(out);

  const had = new Set(log.map(x => x.title)), G = cap1(s.gave), His = known ? cap1(his) : 'the';
  const titles = [`Why ${W} Gave Away ${His} ${G} | ${W} vs ${L}, ${g.y}, Full Analysis`, `${W} vs ${L}, ${where}: The ${G} Sacrifice Explained`, `${s.deficit} Points Behind and Still Winning | ${W} vs ${L} Explained`, `The ${G} Was a Trap | ${full(g.w)} vs ${full(g.b)}, ${g.y}`, `Would You Take This ${G}? | ${W} vs ${L}, Move by Move`].filter(t => t.length <= 100), k0 = Math.floor(rnd() * titles.length);
  const title = [...titles.slice(k0), ...titles.slice(0, k0)].find(t => !had.has(t)) || `${W} vs ${L}, ${g.y} | Game Analysis`, L3 = 'ABC'[q.at], moves = sans.map((x, i) => (i % 2 ? '' : `${i / 2 + 1}. `) + x).join(' ');
  return { id, kind: 'lesson', edit: 'analysis', topic: s.topic, category: 'game', record: g, name: `${up(W)} VS ${up(L)}`, names: `${up(W)} VS ${up(L)}`, look: 'app', pieceSet: 'cburnett', music: '', fps: 30, bar: 1, events: out, t: { total: 0 }, thumb: [known ? (g.she ? 'SHE GAVE UP' : 'HE GAVE UP') : `${up(W)} GAVE UP`, `${known ? up(his) : 'A'} ${up(s.gave)}`, 'AND WON'],
    yt: { title, tags: ['chess', 'chess analysis', 'chess game analysis', W, L, `${s.gave} sacrifice`, 'chess history', 'famous chess games', 'learn chess', 'ChessMate AI'].filter((x, i, a) => a.indexOf(x) === i),
      description: [`${where}${event ? `, ${event}` : ''}. ${full(g.w)} plays White against ${full(g.b)}. ${W} gives away ${known ? his : 'a'} ${s.gave}, falls ${s.deficit} points behind, and still wins. This is the whole game, move by move, in simple words.`, '', 'You get 10 seconds to find the winning move. A, B or C? Comment your letter!', '', 'Play free at your level in ChessMate AI: https://bibek-cse.github.io/chessmate/', 'Subscribe to ChessMate AI for a new game analysis every day.', '', '{chapters}', '', `Answer (pause before you read): ${L3}, ${q.line.map(x => x.m.san).join(' ')}.`, `Moves: ${moves} ${side === 'w' ? '1-0' : '0-1'}`, `Checked with Stockfish.${r.mate ? ' The final moves are shown as the database gives them. In some old games the loser resigned first.' : ''}`, '{music}', 'Chess pieces by Colin M.L. Burnett (cburnett), CC BY-SA 3.0 https://creativecommons.org/licenses/by-sa/3.0/', '', '#chess #chessanalysis #chesshistory #ChessMateAI', '', 'Puzzle reference: ' + id].join('\n') } };
}

export async function make(log, wanted = '') {
  // A game stays free until its analysis is up, even when a Short about it was posted earlier.
  const used = new Set(log.filter(r => r.edit === 'analysis').map(r => r.id.replace('analysis-', 'story-'))), past = used.size, fish = await new Fish().init();
  try {
    if (wanted === 'fresh' || !wanted && past % 3 === 2) try { const s = await fresh(fish, log, new Set([...used, ...log.map(r => r.id)])); if (s) { const a = await analyse(fish, s.record, log); if (a) return a; } } catch (e) { console.log('No fresh game today:', e.message); }
    if (wanted === 'fresh') throw Error('No story in the latest tournament games');
    const lib = JSON.parse(readFileSync(new URL('stories.json', import.meta.url))).map(g => ({ ...g, id: storyId(g.m) })), rnd = seeded('analysis' + past);
    for (const [, g] of lib.filter(g => wanted ? g.id === wanted : !used.has(g.id)).slice(0, 14).map((g, i) => [i + rnd() * 9, g]).sort((a, b) => a[0] - b[0])) { const { id, ...game } = g, a = await analyse(fish, game, log); if (a) return a; }
    throw Error('No unused game is left. Add games to reels/stories.json');
  } finally { fish.quit(); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = await make(JSON.parse(readFileSync(process.argv[3], 'utf8')), process.argv[4]);
  writeFileSync(process.argv[2], JSON.stringify(s, null, 1)); console.log(s.yt.title, '|', s.topic, '|', s.id, '|', s.events.length, 'lines');
}
