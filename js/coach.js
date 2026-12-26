// The Coach: a small agent that watches how you play, decides what to train next, and changes its plan after every result.
//   observe → learn (personal model) → plan → act (choose the next puzzle, lesson or game) → observe …
// It is always on: every puzzle in the app comes from next(), and every result goes to observe().
// Everything here runs on the phone and needs no language model. js/llm.js can add one for wording and free questions.
import { Chess } from './chess.js';
import { get, set } from './store.js';
import * as P from './puzzles.js';
import { weakest } from './gameplay.js';

// ---------- skills ----------
// key: [name, test on a Lichess theme, lesson id, thinking habit]
export const SKILLS = {
  loose: ['Loose & trapped pieces', t => /^(hangingPiece|trappedPiece)$/.test(t), 'fork', 'Before each move, scan for pieces that nobody defends, theirs first, then yours.'],
  fork: ['Forks', t => t === 'fork', 'fork', 'Look for one move that attacks two things. Start with knight jumps and queen checks.'],
  line: ['Pins & skewers', t => /^(pin|skewer|xRayAttack)$/.test(t), 'pin', 'Find pieces standing on the same line as their king or queen.'],
  disc: ['Discovered attacks', t => /^(discoveredAttack|discoveredCheck|doubleCheck)$/.test(t), 'discovered', 'If your own piece blocks your bishop, rook or queen, ask where it could jump with a threat.'],
  sac: ['Sacrifices', t => /^(sacrifice|attraction)$/.test(t), 'combine', 'Do not reject a move because it loses a piece. First count the forced replies.'],
  guard: ['Removing the defender', t => /^(deflection|capturingDefender|interference|clearance|intermezzo)$/.test(t), 'pin', 'Name the piece that holds their position together, then ask how to remove, block or distract it.'],
  quiet: ['Quiet moves', t => /^(quietMove|zugzwang)$/.test(t), 'outpost', 'When checks and captures fail, look for a calm move that makes a threat they cannot stop.'],
  def: ['Defence', t => /^(defensiveMove|equality)$/.test(t), 'philidor', 'Write down their threat first. Then look for the move that stops it and does something useful.'],
  mate: ['Mating patterns', t => /^mate|Mate$/.test(t), 'backrank', 'Count the squares the king can run to. Take them away before you give check.'],
  king: ['Attacking the king', t => /^(kingsideAttack|queensideAttack|exposedKing|attackingF2F7)$/.test(t), 'combine', 'Count attackers and defenders near the king. Bring one more piece before you open lines.'],
  pawn: ['Passed pawns & promotion', t => /^(promotion|advancedPawn|underPromotion|enPassant)$/.test(t), 'square', 'Count moves to promotion for both sides before anything else.'],
  end: ['Endgames', t => /endgame/i.test(t), 'opposition', 'Use the king as a fighting piece and calculate pawn races to the end.'],
  calc: ['Long calculation', t => /^(long|veryLong)$/.test(t), 'combine', 'Look one move past the point where you want to stop. Check their best reply each time.'],
  trap: ['Resisting the obvious move', () => false, 'combine', 'When a move looks obvious, look for their strongest reply before you play it.'],
};
export const sname = k => SKILLS[k] ? SKILLS[k][0] : k;
const MOTIFS = ['fork', 'line', 'disc', 'sac', 'guard', 'quiet', 'def', 'mate', 'king', 'pawn'];
const memo = new Map();
export function skillsOf(p) {
  const key = p.id + (p.x ? 'x' : ''); if (memo.has(key)) return memo.get(key);
  const out = Object.keys(SKILLS).filter(k => k === 'trap' ? !!p.x : (p.themes || []).some(SKILLS[k][1]));
  memo.set(key, out); return out;
}
const solverMoves = p => Math.ceil((p.moves.length - (p.noSetup ? 0 : 1)) / 2);
// How much of a "hard combination" a puzzle is: several ideas at once, sacrifices, quiet moves, depth, traps.
export function combo(p) {
  const s = skillsOf(p), has = k => s.includes(k) ? 1 : 0, n = solverMoves(p);
  return Math.max(0, s.filter(k => MOTIFS.includes(k)).length - 1) + has('sac') + has('quiet') + (n >= 3) + (n >= 4) + ((p.h || 0) >= 6) + ((p.h || 0) >= 10) + has('trap');
}
// What counts as hard depends on your level: two ideas at once is a lot at 700, routine at 2300.
export const hardAt = r => r < 1300 ? 2 : r < 1900 ? 3 : 4;

// ---------- memory ----------
const K = Math.LN10 / 400, PRIOR = 150 * 150, DAY = 864e5, GAPS = [1, 3, 7, 16, 35];
const blank = () => ({ d: {}, v: {}, n: {}, srs: {}, log: [], seeded: false,
  auto: { shift: 0, miss: 0, run: 0, n: 0, since: 3, like: null, focus: null, left: 0 } });
export function state() { const s = Object.assign(blank(), get('coach', {})); return s; }
const save = s => { set('coach', s); return s; };
function note(s, msg) { s.log.unshift({ t: Date.now(), msg }); s.log = s.log.slice(0, 40); }

// ---------- personal model ----------
// Online Bayesian logistic regression. Each skill has an offset in rating points (plus uncertainty) on top of your puzzle rating.
const sig = z => 1 / (1 + Math.exp(-z));
export function predict(p, rating, s = state()) {
  const k = skillsOf(p), w = k.length ? 1 / Math.sqrt(k.length) : 0;
  return sig(K * (rating + k.reduce((a, x) => a + (s.d[x] || 0), 0) * w - (p.rating || rating)));
}
export function learn(s, p, y, rating) {
  if (!p.rating) return; const k = skillsOf(p); if (!k.length) return;
  const w = 1 / Math.sqrt(k.length), q = predict(p, rating, s), info = q * (1 - q) * K * K * w * w;
  for (const x of k) {
    const v = 1 / (1 / Math.min(PRIOR, (s.v[x] || PRIOR) + 40) + info); // +40: you change over time, so certainty fades a little
    s.v[x] = v; s.d[x] = (s.d[x] || 0) + v * K * w * (y - q); s.n[x] = (s.n[x] || 0) + 1;
  }
}
export const sd = (s, k) => Math.sqrt(s.v[k] || PRIOR);
// What to work on: weak skills first, but unmeasured skills get a turn too.
// Before anything is measured, start with what matters most at the player's level.
const FIRST = r => r < 1200 ? ['loose', 'fork', 'mate'] : r < 1900 ? ['line', 'sac', 'guard'] : ['calc', 'quiet', 'def'];
export function needs(s = state()) { const f = FIRST(P.profile().rating); return Object.keys(SKILLS).map(k => ({ k, d: Math.round(s.d[k] || 0), sd: Math.round(sd(s, k)), n: s.n[k] || 0, need: -(s.d[k] || 0) + 0.5 * sd(s, k) + ((s.n[k] || 0) < 3 && f.includes(k) ? 6 - f.indexOf(k) : 0) })).sort((a, b) => b.need - a.need); }

// ---------- puzzle pool: the offline pack + whatever was downloaded ----------
let pack = [], loading = null, failed = false;
export const unpack = r => ({ id: 'li_' + r[0], src: 'lichess', fen: r[1], moves: r[2].split(' '), rating: r[3], themes: r[4].split(' ').filter(Boolean), h: r[5], x: r[6], url: 'https://lichess.org/training/' + r[0] });
export function usePack(rows) { pack = rows.map(unpack); return pack.length; }
export const packSize = () => pack.length;
export function load() { return loading || (loading = fetch('data/pack.json').then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(usePack).catch(e => { loading = null; failed = true; throw e; })); }
export function pool() {
  const seen = P.seen(), ids = new Set();
  return pack.concat(P.queue().filter(p => p.src === 'lichess' && p.rating)).filter(p => !seen[p.id] && !ids.has(p.id) && ids.add(p.id));
}
// Pick the puzzle whose predicted chance of success is closest to the goal, preferring the wanted skill and real combinations.
export function choose(s, step, rating) {
  const goal = Math.max(.25, Math.min(.92, step.goal)), all = pool();
  const rank = list => list.map(p => ({ p, q: predict(p, rating, s) })).map(o => ({ ...o, c: Math.abs(o.q - goal) * 6 - Math.min(8, combo(o.p)) * (step.kind === 'easy' ? 0 : .06) - (step.like ? overlap(o.p, step.like) : 0) - (o.p.clip ? .1 : 0) + Math.random() * .35 })).sort((a, b) => a.c - b.c);
  const hard = hardAt(rating), tests = step.kind === 'combo' ? [p => combo(p) >= hard && (!step.skill || skillsOf(p).includes(step.skill)), p => combo(p) >= hard, p => combo(p) >= hard - 1]
    : step.angle ? [p => p.themes.includes(step.angle)] : step.skill ? [p => skillsOf(p).includes(step.skill)] : [];
  let best = null;
  for (const t of tests) { const r = rank(all.filter(t)); if (r[0] && Math.abs(r[0].q - goal) < .12) return r[0]; if (r[0] && (!best || r[0].c < best.c)) best = r[0]; }
  return best || (step.angle ? null : rank(all)[0] || null);
}
const overlap = (p, ks) => { const a = skillsOf(p); return a.filter(k => ks.includes(k)).length / Math.max(1, Math.max(a.length, ks.length)); };

// ---------- plan: what comes next ----------
const due = s => Object.values(s.srs).filter(x => x.due <= Date.now()).sort((a, b) => a.due - b.due);
const low = k => (sname(k) || 'this').toLowerCase();
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// goal: the chance of success the player asked for (difficulty). Returns {p, q: predicted chance, kind, why}.
export function next(goal, angle, rating) {
  const s = state(), a = s.auto;
  if (!s.seeded) { get('missed', []).slice(0, 20).forEach((p, i) => { s.srs[p.id] = { p, n: 0, due: Date.now() + Math.floor(i / 3) * DAY }; }); s.seeded = true; save(s); } // old misses, three a day
  const pick = (step, why = '') => { const c = choose(s, step, rating); return c && { p: c.p, q: c.q, kind: step.kind, why }; }, g = clamp(goal + a.shift, .3, .88);
  if (angle) return pick({ kind: 'theme', angle, goal: g });
  if (a.like) return pick({ kind: 'twin', like: a.like, skill: a.like.filter(k => MOTIFS.includes(k)).sort((x, y) => (s.d[x] || 0) - (s.d[y] || 0))[0] || a.like[0], goal: Math.max(g, .72) }, 'Same idea as the one you missed, a little easier.');
  const r = due(s)[0]; if (r && a.since >= 3) return { p: r.p, q: null, kind: 'review', why: r.p.src === 'own' ? 'From your own game. You missed the best move here.' : 'You missed this one before.' };
  if (a.left > 0 && SKILLS[a.focus]) return pick({ kind: 'focus', skill: a.focus, goal: g }, `Training ${low(a.focus)}.`);
  if (goal >= .7) return pick(a.n % 2 ? { kind: 'focus', skill: needs(s)[0].k, goal: g } : { kind: 'easy', goal: g });
  return pick(a.n % 2 ? { kind: 'focus', skill: needs(s)[0].k, goal: g } : { kind: 'combo', goal: g }); // weak skill, then a hard combination
}
// The player picked a skill to train: the next five puzzles are about it.
export function focusOn(k) { const s = state(); Object.assign(s.auto, { focus: k, left: 5, like: null, shift: 0 }); note(s, `You chose to train ${low(k)}.`); save(s); }

// ---------- observe and adapt ----------
// Called after every puzzle. r = {ok, hints, rating (before), kind (from next(), or '' if the player chose the puzzle)}
// Returns {said, lesson, game}: what changed, and a lesson or a part of the game worth playing now.
export function observe(p, r) {
  const s = state(), a = s.auto, old = s.srs[p.id], out = { said: '', lesson: null, game: null }, say = m => { out.said = m; note(s, m); };
  if (!old && p.src !== 'own') learn(s, p, r.ok ? (r.hints ? .5 : 1) : 0, r.rating); // repeats say little about skill
  if (r.ok && old) { old.n++; if (old.n >= GAPS.length) delete s.srs[p.id]; else old.due = Date.now() + GAPS[old.n] * DAY; }
  else if (!r.ok) {
    s.srs[p.id] = { p, n: 0, due: Date.now() + DAY };
    const ks = Object.keys(s.srs); if (ks.length > 120) delete s.srs[ks.sort((x, y) => s.srs[y].due - s.srs[x].due)[0]];
  }
  if (r.kind) {
    a.n++; a.since = r.kind === 'review' ? 0 : a.since + 1; if (r.kind === 'twin') a.like = null; if (r.kind === 'focus' && a.left > 0) a.left--;
    if (r.ok && !r.hints) {
      a.miss = 0; a.run++; if (a.shift > 0) a.shift = Math.max(0, a.shift - .04);
      if (a.run % 3 === 0) { a.shift = clamp(a.shift - .05, -.2, .25); say('Three clean solves in a row. The next ones are harder.'); }
    } else if (r.ok) a.run = 0;
    else {
      a.miss++; a.run = 0; const ks = skillsOf(p), weak = ks.slice().sort((x, y) => (s.d[x] || 0) - (s.d[y] || 0))[0];
      if (a.miss >= 2) { a.shift = clamp(a.shift + .12, -.2, .25); a.miss = 0; a.like = null; const L = weak && SKILLS[weak][2]; if (L && !get('lessonsDone', {})[L]) out.lesson = L; say('Two misses in a row. The next ones are easier.'); }
      else if (ks.length && !['twin', 'review', 'theme'].includes(r.kind)) { a.like = ks; say('Next you get the same idea in an easier position. This one comes back tomorrow.'); }
    }
    if (a.n % 10 === 0) out.game = weakest().k; // every ten puzzles: use it in a game
  }
  save(s); return out;
}

// ---------- your own mistakes become puzzles ----------
// notes: judged moves of a finished game. two(fen) must return the engine's two best lines: only positions with ONE good move are kept.
export async function mine(notes, two, gap) {
  const got = [];
  for (const n of notes.filter(n => n.j && n.j.lossWp >= 20 && n.j.best).sort((a, b) => b.j.lossWp - a.j.lossWp).slice(0, 3)) {
    const L = await two(n.fenBefore); if (!L || L.length < 2 || gap(L[0], L[1], n.side) < 12) continue;
    got.push({ id: 'me_' + n.fenBefore.split(' ').slice(0, 2).join('').replace(/\W/g, ''), src: 'own', noSetup: true, fen: n.fenBefore, moves: [L[0].pv[0]], rating: null, themes: [], played: n.san, title: 'From your game' });
  }
  if (got.length) { const s = state(); for (const p of got) if (!s.srs[p.id]) s.srs[p.id] = { p, n: 0, due: Date.now() }; note(s, `I turned ${got.length} mistake${got.length > 1 ? 's' : ''} from your game into ${got.length > 1 ? 'puzzles' : 'a puzzle'} for you.`); save(s); }
  return got.length;
}

// ---------- explaining: engine facts first, wording second ----------
// f: {solution: 'numbered line', first: SAN, tried: SAN, reply: 'line', loss: win% lost, idea: [names], trap: SAN, habit}
export function explain(f) {
  const a = [];
  if (f.tried) a.push(`<b>${f.tried}</b> loses ${f.loss >= 5 ? `about ${Math.round(f.loss)}% of your winning chances` : 'the thread'}${f.reply ? ` after <b>${f.reply}</b>` : ''}.`);
  a.push(`The point: <b>${f.solution}</b>${f.idea.length ? ` (${f.idea.join(' + ').toLowerCase()})` : ''}.`);
  if (f.trap && f.trap !== f.tried && f.trap !== f.first) a.push(`The tempting <b>${f.trap}</b> does not work.`);
  if (f.habit) a.push(`<i>Habit:</i> ${f.habit}`);
  return a.join(' ');
}
const MOVE = /\b(?:O-O-O|O-O|[KQRBN][a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?|[a-h]x[a-h][1-8](?:=[QRBN])?|[a-h][18]=[QRBN])/g;
const norm = m => m.replace(/[x+#]/g, '');
// A small language model will invent moves. Text is shown only if every move in it also appears in the engine's facts.
export function grounded(text, facts) { const ok = new Set((facts.match(MOVE) || []).map(norm)); return (text.match(MOVE) || []).every(m => ok.has(norm(m))); }
export const clean = t => String(t || '').replace(/<think>[\s\S]*?(<\/think>|$)/g, '').replace(/[*#`_]{1,3}(?=\S)|(?<=\S)[*`_]{1,3}/g, '').trim();

// ---------- "Ask the coach": a tool-using loop ----------
// tools: {name: {about, run(arg) → text}}. ask: the language model, or null → a simple keyword router uses the same tools.
export async function agent(q, tools, ask, onStep, tries = 3) {
  const names = Object.keys(tools), facts = [];
  const use = async (n, arg) => { onStep && onStep(n); let r; try { r = await tools[n].run(arg || ''); } catch (e) { r = 'That tool failed.'; } facts.push(r); return r; };
  if (!ask) return { text: await use(route(q, names), q), tool: true };
  const schema = { type: 'object', properties: { tool: { type: 'string', enum: [...names, 'answer'] }, arg: { type: 'string' }, answer: { type: 'string' } }, required: ['tool', 'arg', 'answer'], additionalProperties: false };
  const sys = `You are a friendly chess coach. You cannot calculate chess yourself: use a tool for every chess fact.\nTools:\n${names.map(n => `- ${n}: ${tools[n].about}`).join('\n')}\nReply with JSON. To use a tool, set "tool" and "arg". When the facts answer the question, set "tool" to "answer" and write 1-3 short sentences in "answer". Mention only moves that a tool returned.`;
  for (let i = 0, used = new Set(); i < tries; i++) {
    let j; try { j = JSON.parse(clean(await ask(sys, `Question: ${q}\nFacts so far:\n${facts.length ? facts.join('\n') : '(none)'}`, { schema, max: 220 }))); } catch (e) { break; }
    if (j.tool === 'answer') { const t = clean(j.answer); if (facts.length && t && grounded(t, facts.join('\n') + '\n' + q)) return { text: t, facts, ai: true }; break; }
    const id = j.tool + '|' + j.arg; if (!tools[j.tool] || used.has(id)) break; used.add(id); await use(j.tool, j.arg);
  }
  if (!facts.length) await use(route(q, names), q);
  return { text: facts[facts.length - 1], tool: true };
}
const SAN = /(?:^|\s)(O-O-O|O-O|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=?[QRBN])?[+#]?)(?=$|[\s?.!,])/;
export const moveIn = q => { const m = String(q).match(SAN); return m ? m[1] : ''; };
export function route(q, names) {
  const has = n => names.includes(n), t = q.toLowerCase();
  if (moveIn(q) && has('check_move')) return 'check_move';
  if (/threat|danger|opponent want/.test(t) && has('threat')) return 'threat';
  if (/hard|tough|challeng/.test(t) && has('harder')) return 'harder';
  if (/eas(y|ier)|too much|simpl/.test(t) && has('easier')) return 'easier';
  if (/best|engine|line|solution/.test(t) && has('best_moves')) return 'best_moves';
  return has('idea') ? 'idea' : names[0];
}
