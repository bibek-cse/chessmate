// The Coach: a small agent that watches how you play, decides what to train next, and changes its plan after every result.
//   observe → learn (personal model) → plan → act (puzzle, lesson, sparring) → observe …
// Everything here runs on the phone and needs no language model. js/llm.js can add one for wording and free questions.
import { Chess } from './chess.js';
import { get, set } from './store.js';
import * as P from './puzzles.js';
import * as Pos from './gameplay.js';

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
const blank = () => ({ d: {}, v: {}, n: {}, srs: {}, log: [], session: null, seeded: false, sessions: 0 });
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
export function pool(s = state()) {
  const seen = P.seen(), used = new Set(s.session ? s.session.steps.map(x => x.p && x.p.id) : []), ids = new Set();
  return pack.concat(P.queue().filter(p => p.src === 'lichess' && p.rating)).filter(p => !seen[p.id] && !used.has(p.id) && !ids.has(p.id) && ids.add(p.id));
}
// Pick the puzzle whose predicted chance of success is closest to the goal, preferring the wanted skill and real combinations.
export function choose(s, step, rating) {
  const goal = Math.max(.25, Math.min(.92, step.goal + (s.session ? s.session.shift : 0))), all = pool(s);
  const rank = list => list.map(p => ({ p, q: predict(p, rating, s) })).map(o => ({ ...o, c: Math.abs(o.q - goal) * 6 - Math.min(8, combo(o.p)) * (step.kind === 'warm' ? 0 : .06) - (step.like ? overlap(o.p, step.like) : 0) - (o.p.clip ? .1 : 0) + Math.random() * .35 })).sort((a, b) => a.c - b.c);
  const hard = hardAt(rating), tests = step.kind === 'combo' || step.kind === 'boss' ? [p => combo(p) >= hard && (!step.skill || skillsOf(p).includes(step.skill)), p => combo(p) >= hard, p => combo(p) >= hard - 1]
    : step.angle ? [p => p.themes.includes(step.angle)] : step.skill ? [p => skillsOf(p).includes(step.skill)] : [];
  let best = null;
  for (const t of tests) { const r = rank(all.filter(t)); if (r[0] && Math.abs(r[0].q - goal) < .12) return r[0]; if (r[0] && (!best || r[0].c < best.c)) best = r[0]; }
  return best || (step.angle ? null : rank(all)[0] || null);
}
const overlap = (p, ks) => { const a = skillsOf(p); return a.filter(k => ks.includes(k)).length / Math.max(1, Math.max(a.length, ks.length)); };

// ---------- planner ----------
export const KIND = { review: ['↻', 'Try again'], warm: ['♙', 'Warm-up'], focus: ['◎', 'Focus'], twin: ['≈', 'Same idea'], combo: ['✦', 'Hard combination'], boss: ['♛', 'Stretch'], lesson: ['♝', 'Lesson'], spar: ['⚔', 'Play a position'] };
const due = s => Object.values(s.srs).filter(x => x.due <= Date.now()).sort((a, b) => a.due - b.due);
export const dueCount = () => due(state()).length;
export function start({ long = true, focus, level = 0, by = 'rules' } = {}) {
  const s = state(), pr = P.profile();
  if (!s.seeded) { get('missed', []).slice(0, 20).forEach((p, i) => { s.srs[p.id] = { p, n: 0, due: Date.now() + Math.floor(i / 3) * DAY }; }); s.seeded = true; } // old misses, three a day
  const rank = needs(s), f = SKILLS[focus] ? focus : rank[0].k, f2 = rank.find(x => x.k !== f).k, done = get('lessonsDone', {}), st = [];
  for (const r of due(s).slice(0, long ? 2 : 1)) st.push({ kind: 'review', p: r.p });
  st.push({ kind: 'warm', goal: .85 });
  if (long && !done[SKILLS[f][2]]) st.push({ kind: 'lesson', skill: f, lesson: SKILLS[f][2] });
  st.push({ kind: 'focus', skill: f, goal: .7 });
  if (long) st.push({ kind: 'focus', skill: f, goal: .62 });
  st.push({ kind: 'combo', goal: .55 }, { kind: 'combo', skill: f2, goal: .48 });
  if (long) st.push({ kind: 'spar', phase: Pos.weakest().k });
  s.session = { steps: st, i: 0, focus: f, by, shift: level < 0 ? .1 : level > 0 ? -.1 : 0, miss: 0, run: 0, from: pr.rating, d0: s.d[f] || 0, t0: Date.now(), over: false };
  s.sessions++;
  const m = rank.find(x => x.k === f);
  note(s, m.n < 3 ? `New session. I have not seen enough of your ${low(f)} yet, so today measures and trains them.` : `New session on ${low(f)}: ${m.d < 0 ? `you play them about ${-m.d} points below your rating` : 'worth keeping sharp'}.`);
  return save(s).session;
}
const low = k => (sname(k) || 'this').toLowerCase();
export const session = () => state().session;
export const active = () => { const x = session(); return !!x && !x.over; };
// The step to do now; puzzle steps get their puzzle on first access, using everything learned so far.
export function current() {
  const s = state(), x = s.session; if (!x || x.over) return null;
  while (x.i < x.steps.length) {
    const st = x.steps[x.i];
    if (st.kind === 'lesson') return st;
    if (!st.p && !st.g && !pack.length && !failed) return null; // still loading: do not skip the step
    if (st.kind === 'spar') { if (!st.g) { st.g = Pos.position(st.phase, 'any', P.profile().rating, s); if (!st.g) { x.i++; continue; } save(s); } return st; }
    if (!st.p) { const c = choose(s, st, P.profile().rating); if (!c) { x.i++; continue; } st.p = c.p; st.q = c.q; save(s); }
    return st;
  }
  finish(s); return null;
}
export function why(st) {
  if (!st) return ''; const pct = st.q ? ` I give you about ${Math.round(st.q * 100)}%.` : '';
  return { review: st.p && st.p.src === 'own' ? 'This is from your own game. You missed the best move here.' : 'You missed this one before. Let us see if it stuck.', warm: 'An easier one to get your eyes working.' + pct,
    focus: `Training ${low(st.skill)}.${pct}`, twin: 'Same idea as the one you missed, a little easier.' + pct, combo: `Several ideas in one combination${st.p ? `, ${solverMoves(st.p)} move${solverMoves(st.p) > 1 ? 's' : ''} deep` : ''}.${pct}`,
    boss: 'You are on a roll, so this one is above your level.' + pct, lesson: `A short lesson first: it covers the idea behind ${low(st.skill)}.`, spar: `Use it in a real game: ${(Pos.PHASES[st.phase] || Pos.PHASES.middle).one} against Stockfish at your level.` }[st.kind];
}

// ---------- observe and adapt ----------
// Called after every puzzle in the app, also outside a session. r = {ok, hints, rating (before)}
export function observe(p, r) {
  const s = state(), x = s.session, st = x && !x.over ? x.steps[x.i] : null, mine = !!(st && st.p && st.p.id === p.id && !st.res);
  const old = s.srs[p.id];
  if (!old && p.src !== 'own') learn(s, p, r.ok ? (r.hints ? .5 : 1) : 0, r.rating); // repeats say little about skill
  if (r.ok && old) { old.n++; if (old.n >= GAPS.length) delete s.srs[p.id]; else old.due = Date.now() + GAPS[old.n] * DAY; }
  else if (!r.ok) {
    s.srs[p.id] = { p, n: 0, due: Date.now() + DAY };
    const ks = Object.keys(s.srs); if (ks.length > 120) delete s.srs[ks.sort((a, b) => s.srs[b].due - s.srs[a].due)[0]];
  }
  if (mine) { st.res = r.ok ? (r.hints ? 'half' : 'ok') : 'miss'; adapt(s, x, st, p, r); }
  save(s); return { adapted: mine ? x.said : '' };
}
function adapt(s, x, st, p, r) {
  x.said = ''; const say = m => { x.said = m; note(s, m); }, rest = x.steps.slice(x.i + 1), room = x.steps.length < 12;
  if (r.ok && !r.hints) {
    x.miss = 0; x.run++;
    if (x.run >= 3 && room && !x.steps.some(k => k.kind === 'boss')) { x.shift = Math.max(-.2, x.shift - .06); x.steps.splice(insertAt(x), 0, { kind: 'boss', goal: .35 }); say('Three clean solves in a row. I am adding a harder one and raising the level.'); }
  } else if (!r.ok) {
    x.miss++; x.run = 0; const ks = skillsOf(p);
    if (x.miss >= 2) {
      x.shift = Math.min(.25, x.shift + .12); const k = ks.map(k => ({ k, d: s.d[k] || 0 })).sort((a, b) => a.d - b.d)[0], L = k && SKILLS[k.k][2];
      if (k && room && !get('lessonsDone', {})[L] && !x.steps.some(q => q.kind === 'lesson' && q.lesson === L)) { x.steps.splice(x.i + 1, 0, { kind: 'lesson', skill: k.k, lesson: L }); say(`Two misses in a row. I am making the next ones easier and adding a short lesson on ${low(k.k)}.`); }
      else say('Two misses in a row. I am making the next ones easier.');
      x.miss = 0;
    } else if (st.kind !== 'review' && st.kind !== 'warm' && room && !rest.some(k => k.kind === 'twin')) {
      x.steps.splice(x.i + 1, 0, { kind: 'twin', like: ks, skill: ks.filter(k => MOTIFS.includes(k)).sort((a, b) => (s.d[a] || 0) - (s.d[b] || 0))[0] || ks[0], goal: .72 }); say('Missed. Next you get the same idea in an easier position, and this one comes back tomorrow.');
    }
  } else x.run = 0;
}
const insertAt = x => { const k = x.steps.findIndex((q, i) => i > x.i && q.kind === 'spar'); return k < 0 ? x.steps.length : k; };
export function advance() {
  const s = state(), x = s.session; if (!x || x.over) return null;
  const st = x.steps[x.i]; if (st && !st.res) st.res = 'skip'; x.i++; x.said = ''; if (x.i >= x.steps.length) finish(s); save(s); return current();
}
export function lessonDone(id) { const s = state(), x = s.session, st = x && !x.over && x.steps[x.i]; if (st && st.kind === 'lesson' && st.lesson === id && !st.res) { st.res = 'ok'; save(s); return true; } return false; }
export function gameDone(g, res) {
  const s = state(), x = s.session, st = x && !x.over && x.steps[x.i]; let mine = false;
  if (st && st.kind === 'spar' && st.g && st.g.fen === g.start && !st.res) { mine = true; st.res = res.win ? 'ok' : res.draw ? 'half' : 'miss'; note(s, `${Pos.PHASES[st.phase].name} game against ${g.level}: ${res.win ? 'won' : res.draw ? 'drawn' : 'lost'}. ${res.win ? 'The next opponent there will be stronger.' : 'I will check the moves for puzzles.'}`); }
  save(s); return mine;
}
// The player (or the phone AI) asks for harder (+1) or easier (-1) puzzles for the rest of the session.
export function nudge(d) { const s = state(), x = s.session; if (!x || x.over) return; x.shift = Math.max(-.25, Math.min(.25, x.shift - d * .1)); x.steps.slice(x.i + 1).forEach(q => { if (q.p && q.kind !== 'review') { delete q.p; delete q.q; } }); note(s, d > 0 ? 'You asked for harder puzzles.' : 'You asked for easier puzzles.'); save(s); }
export function quit() { const s = state(); if (s.session && !s.session.over) { finish(s); save(s); } }
function finish(s) {
  const x = s.session; if (!x || x.over) return; x.over = true; const pz = x.steps.filter(q => q.p && q.res && q.res !== 'skip'), ok = pz.filter(q => q.res === 'ok').length;
  x.sum = { n: pz.length, ok, rating: P.profile().rating - x.from, skill: Math.round((s.d[x.focus] || 0) - x.d0), miss: [...new Set(pz.filter(q => q.res === 'miss').flatMap(q => skillsOf(q.p)))].slice(0, 3) };
  if (pz.length) note(s, `Session done: ${ok} of ${pz.length} solved without help.`);
  save(s);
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
