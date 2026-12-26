// ChessMate AI: chess puzzles and coach. Offline-first, online-updated.
import { Chess } from './chess.js';
import { Board, badgeHTML, badgeName, setSound, soundOn } from './board.js';
import { I } from './icons.js';
import { get, set, backup, restore, wipe } from './store.js';
import { engine } from './engine.js';
import { esc, uciObj, apply, turn, lineSan, numbered, povVal, wpFor, winPct, fmtScore, CLS, judgeMove, quickClass, hangingSquares, enPrise, isSacrifice, bookName } from './util.js';
import * as P from './puzzles.js';
import * as G from './game.js';
import { CHAPTERS, LESSONS, THEME_NOTES } from './lessons.js';
import { CLASSICS } from './classics.js';
import { LINES } from './book.js';
import * as Coach from './coach.js';
import * as Pos from './gameplay.js';
import * as AI from './llm.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const main = $('#main');
const S = { pzo: Object.assign({ src: 'lichess', angle: '', mode: 'new', hard: 'hard' }, get('pzo', {})), ph: Object.assign({ phase: '', kind: 'any', opp: 'fair', me: '' }, get('pho', {})), pz: null, lesson: null, vg: null, pl: null };
let cleanup = null, inst = 0;
const settings = () => Object.assign({ engineMode: 'auto', depth: 14, gameDepth: 12, think: 1500 }, get('settings', {}));
window.__cm = S;
const nav = h => { if (location.hash === '#' + h) route(); else location.hash = h; };
const setPzo = o => { S.pzo = { ...S.pzo, ...o }; set('pzo', S.pzo); S.pz = null; };

// ---------- small UI helpers ----------
const piece = c => `<span class="pp ${c}" aria-hidden="true"></span>`; // cburnett piece image
const STAGE_PC = ['', 'wp', 'wn', 'wb', 'wr', 'wq', 'wk'];
function toast(t, ms = 2600) { const e = $('#toast'); e.innerHTML = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => e.hidden = true, ms); }
const stageHTML = () => `<div class="lab top" data-lab="top"><span class="nm"></span><span class="clk"></span></div><div class="stage"><div class="ebar"><div class="fill"></div><span class="elab"></span></div><div class="bd"></div></div><div class="lab bot" data-lab="bot"><span class="nm"></span><span class="clk"></span></div>`;
function setEval(el, sc, white) {
  if (!el) return; el.hidden = false;
  const wp = sc ? winPct(sc) : 50;
  el.querySelector('.fill').style.height = wp + '%'; el.classList.toggle('flip', !white);
  const l = el.querySelector('.elab'); l.textContent = sc ? fmtScore(sc) : ''; l.classList.toggle('top', (wp < 50) === white);
}
function labels(top, bot) { const t = $('[data-lab=top] .nm'), b = $('[data-lab=bot] .nm'); if (t) t.textContent = top || ''; if (b) b.textContent = bot || ''; }
function clocks(top, bot, active) {
  for (const [side, v] of [['top', top], ['bot', bot]]) {
    const e = $(`[data-lab=${side}] .clk`); if (!e) continue;
    const t = v || '', c = 'clk' + (v ? ' on' : '') + (active === side ? ' run' : '') + (/^0:\d\d\./.test(t) ? ' low' : '');
    if (e.textContent !== t) e.textContent = t; // write only what changed
    if (e.className !== c) e.className = c;
  }
}
const fmtClock = ms => { ms = Math.max(0, ms); const s = Math.ceil(ms / 1000); return s < 20 && ms < 20000 ? `0:${String(Math.floor(ms / 1000)).padStart(2, '0')}.${Math.floor(ms % 1000 / 100)}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const colName = c => c === 'w' ? 'White' : 'Black';
function header() {
  const pr = P.profile(), st = P.stageOf(pr.rating);
  $('#hstage').textContent = `${st.name} stage`; $('#hrating').textContent = pr.rating;
}
const noteMemo = new WeakMap(); // finished notes never change, so build their HTML once
function noteHTML(n) {
  if (!n.j) return buildNote(n);
  let h = noteMemo.get(n.j); if (!h) noteMemo.set(n.j, h = buildNote(n)); return h;
}
function buildNote(n) {
  if (!n.j) return `<div class="note"><b>${esc(n.san)}</b> <span class="muted">analysing…</span></div>`;
  if (!n.j.cls) return `<div class="note"><b>${esc(n.san)}</b> <span class="muted">no engine result</span></div>`;
  const c = CLS[n.j.cls];
  const ev = n.j.after && n.j.after.mated ? 'Checkmate' : n.j.after ? fmtScore(n.j.after) : '';
  return `<div class="note c-${c[2]}">${badgeHTML(n.j.cls)}<div><b>${esc(n.san)}</b> — ${c[1]} <span class="ev">${ev}</span>${n.j.cls === 'book' && n.j.opening ? `<br><small>${esc(n.j.opening)}</small>` : ''}` +
    (!['best', 'brilliant', 'great', 'book', 'forced'].includes(n.j.cls) && n.j.bestSan ? `<br><small>Best was <b>${esc(n.j.bestSan)}</b>${n.j.lossWp >= 10 ? ` · you lost ${Math.round(n.j.lossWp)}% winning chances` : ''}${n.j.replyLine && n.j.lossWp >= 20 ? ` · reply: ${esc(lineSan(n.fenAfter, n.j.replyLine, 3).join(' '))}` : ''}</small>` : '') + `</div></div>`;
}
async function analyseInto(list, idx, render) {
  const n = list[idx];
  await new Promise(ok => setTimeout(ok, 450)); // let the move (or promotion) finish animating first
  try { n.j = await judgeMove(n.fenBefore, n.uci); } catch (e) { n.j = { cls: null }; }
  render();
}

// =====================================================================
// PUZZLES: home (coach, puzzles at your level) and the full-screen solver
// =====================================================================
const GOALS = { fair: ['Comfortable', .75], hard: ['Hard', .55], max: ['Very hard', .35] }; // target chance that you solve it
// The next puzzle for the current mode: {p, q: predicted chance, step}
function nextPuzzle() {
  const o = S.pzo;
  if (o.mode === 'coach') { const st = Coach.current(); return st && st.p ? { p: st.p, q: st.q, step: st } : null; }
  if (o.mode === 'missed' || o.src === 'chesscom') { const p = P.pick(o); return p ? { p } : null; }
  const n = upNext(); S.next = null; return n;
}
// The free puzzle that comes next. Home shows it on the board, and the solver opens exactly that one.
function upNext() {
  const o = S.pzo, r = P.profile().rating, key = [o.hard, o.angle, r].join('|'); if (S.next && S.next.key === key) return S.next;
  const c = Coach.choose({ ...Coach.state(), session: null }, { kind: o.angle ? 'angle' : o.hard === 'fair' ? 'free' : 'combo', goal: (GOALS[o.hard] || GOALS.hard)[1], angle: o.angle }, r);
  return S.next = c ? { p: c.p, q: c.q, key } : null;
}
// Open whatever the coach wants next: a puzzle, a lesson or a position to play.
async function coachGo() {
  if (!Coach.packSize()) await Coach.load().catch(() => { });
  const st = Coach.current(); S.pz = null;
  if (!st) { if (S.pzo.mode === 'coach') setPzo({ mode: 'new' }); return nav('puzzles'); }
  if (st.kind === 'lesson') { S.lesson = st.lesson; return nav('lesson'); }
  if (st.kind === 'spar') { if (!(S.pl && S.pl.spar && S.pl.start === st.g.fen && !S.pl.over)) playPosition(st.g, true); return nav('board'); }
  setPzo({ mode: 'coach' }); nav('solve');
}
async function coachStart(long, btn) {
  await Coach.load().catch(() => { }); let o = { long };
  if (AI.pref().on && AI.ready()) { // the phone AI may choose the focus, but only among the four skills the model ranks weakest
    if (btn) { btn.disabled = true; btn.textContent = 'Phone AI is planning…'; }
    const top = Coach.needs().slice(0, 4), schema = { type: 'object', properties: { focus: { type: 'string', enum: top.map(x => x.k) }, level: { type: 'integer', enum: [-1, 0, 1] } }, required: ['focus', 'level'], additionalProperties: false };
    try {
      const r = await Promise.race([AI.ask('You plan a chess training session. Pick one focus skill and a level: -1 easier, 0 normal, 1 harder. Reply with JSON.', `Player rating ${P.profile().rating}. Last results: ${get('attempts', []).slice(-8).map(a => a.ok ? 'solved' : 'missed').join(', ') || 'none yet'}.\nSkills (points against the player's rating, attempts):\n${top.map(x => `${x.k} = ${Coach.sname(x.k)}: ${x.d}, ${x.n}`).join('\n')}`, { schema, max: 60, timeout: 15000 }), new Promise((_, no) => setTimeout(no, 20000))]);
      const j = JSON.parse(Coach.clean(r)); if (top.some(x => x.k === j.focus)) o = { long, focus: j.focus, level: Math.sign(+j.level || 0), by: 'ai' };
    } catch (e) { }
  }
  Coach.start(o); coachGo();
}
const skillRows = (list, rating) => list.map(x => `<button class="srow" data-k="${x.k}" aria-label="Train ${Coach.sname(x.k)}"><span>${Coach.sname(x.k)}</span>${x.n < 3 ? '<em>not measured yet</em>' : `<div class="bar"><i class="${x.d < -25 ? 'low' : ''}" style="width:${Math.max(6, Math.min(100, 50 + x.d / 4))}%"></i></div><b>${Math.max(400, rating + x.d)}</b>`}</button>`).join('');
function viewHome() {
  const pr = P.profile(); if (!pr.started) return welcome();
  const cs = Coach.session(), on = cs && !cs.over, o = S.pzo, my = inst, need = Coach.needs(), f = need[0], due = Coach.dueCount(), missed = get('missed', []).length, log = Coach.state().log;
  const open = S.pz && !S.pz.done && o.mode === 'new' && S.pz.start ? S.pz : null, label = q => `${Coach.KIND[q.kind][1]}${q.kind === 'focus' || q.kind === 'lesson' ? `: ${Coach.sname(q.skill)}` : q.kind === 'spar' ? `: ${Pos.PHASES[q.phase].name}` : ''}`, cls = (q, i) => q.res || (i === cs.i ? 'now' : '');
  main.innerHTML = `<div class="home"><section class="hero-l"><button class="next" id="next" aria-label="Open this puzzle"><div class="bd"></div></button>
      <p class="nextcap"><b id="who">Loading puzzles…</b><span id="odds"></span></p>
      <div class="seg" id="hard" role="group" aria-label="Difficulty">${Object.entries(GOALS).map(([k, [n]]) => `<button data-v="${k}" class="${o.hard === k ? 'on' : ''}" aria-pressed="${o.hard === k}">${n}</button>`).join('')}</div>
      <button class="btn green" id="free">${open ? 'Continue this puzzle' : 'Solve this puzzle'}</button>
      <div class="row"><select id="theme" aria-label="Theme">${P.ANGLES.map(([k, v]) => `<option value="${k}" ${o.angle === k ? 'selected' : ''}>${v}</option>`).join('')}</select>${missed ? `<button class="btn" id="retry">Retry ${missed} missed</button>` : ''}</div></section>
    <section class="card coach">${on ? `<h2>Training: ${Coach.sname(cs.focus)}</h2><p class="muted small">Step ${Math.min(cs.i + 1, cs.steps.length)} of ${cs.steps.length}. Next: ${label(cs.steps[Math.min(cs.i, cs.steps.length - 1)]).toLowerCase()}</p>
        <div class="steps" aria-hidden="true">${cs.steps.map((q, i) => `<i class="${cls(q, i)}"></i>`).join('')}</div>
        <div class="row"><button class="btn grow" id="go">Continue training</button><button class="btn ghost" id="quit">End</button></div>
        <details><summary>See the plan</summary><ul class="plan">${cs.steps.map((q, i) => `<li class="${cls(q, i)}"><i></i>${label(q)}</li>`).join('')}</ul></details>`
      : `<h2>Train with your coach</h2><p>${f.n < 3 ? `Today: ${Coach.sname(f.k).toLowerCase()}. I will adjust as you play.` : f.d < 0 ? `Today: ${Coach.sname(f.k).toLowerCase()}. You play them about ${-f.d} points below your rating.` : 'No clear weak spot right now, so we push the level up.'}${due ? ` ${due} old mistake${due > 1 ? 's are' : ' is'} ready to try again.` : ''}</p>
        ${cs && cs.sum && cs.sum.n ? `<p class="sum">Last session: ${cs.sum.ok} of ${cs.sum.n} solved without help, rating ${cs.sum.rating >= 0 ? '+' : ''}${cs.sum.rating}.</p>` : ''}
        <div class="row"><button class="btn grow" id="full">Start training</button><button class="btn ghost" id="quick">5 quick puzzles</button></div>`}
      ${log.length ? `<details><summary>What the coach decided</summary><ul class="clog">${log.slice(0, 6).map(l => `<li>${esc(l.msg)}</li>`).join('')}</ul></details>` : ''}</section></div>`;
  const board = new Board($('.next .bd'), {}), on1 = (id, fn) => { const e = $('#' + id); if (e) e.onclick = fn; };
  const show = () => {
    const n = open ? { p: open.p, q: open.q } : upNext();
    if (!n) { board.set(new Chess().fen(), { interactive: false }); if (Coach.packSize()) { $('#who').textContent = 'No new puzzle for this theme'; $('#odds').textContent = 'Pick another theme'; } $('#free').disabled = true; return; }
    const r = apply(n.p.fen, n.p.moves[0]), w = turn(r.fen) === 'w'; $('#free').disabled = false;
    board.set(open ? open.fen : r.fen, { last: open ? open.last : r, white: w, interactive: false, animate: false });
    $('#who').textContent = `${w ? 'White' : 'Black'} to move`; $('#odds').textContent = n.q ? `You solve about ${Math.round(n.q * 100)}% like this` : '';
  };
  show();
  const solve = () => { if ($('#free').disabled) return; if (!open) setPzo({ mode: 'new', src: 'lichess' }); nav('solve'); };
  on1('free', solve); on1('next', solve);
  on1('go', coachGo); on1('full', e => coachStart(true, e.currentTarget)); on1('quick', e => coachStart(false, e.currentTarget));
  on1('quit', () => { Coach.quit(); if (S.pzo.mode === 'coach') setPzo({ mode: 'new' }); route(); });
  on1('retry', () => { setPzo({ mode: 'missed' }); nav('solve'); });
  $$('#hard button').forEach(b => b.onclick = () => { setPzo({ mode: 'new', hard: b.dataset.v }); route(); });
  $('#theme').onchange = e => { setPzo({ mode: 'new', angle: e.target.value }); route(); };
}
// ---------- phone AI card ----------
let caps = null;
async function aiCard(my) {
  const el = $('#ai'); if (!el) return; const p = AI.pref(), s = AI.status();
  const head = '<h3>Phone AI</h3>', what = '<p class="muted small">Optional. A small language model that runs on this device. It words the explanations, answers your questions and helps plan sessions. Stockfish supplies the chess, and nothing is sent anywhere.</p>';
  if (p.on && s.state === 'loading') el.innerHTML = `${head}<p>Getting the model ready… <b id="aip">${Math.round(s.pct * 100)}%</b></p><div class="bar"><i id="aib" style="width:${s.pct * 100}%"></i></div><p class="muted small">Keep this page open. The download happens only once.</p>`;
  else if (p.on && s.state !== 'error') { el.innerHTML = `${head}<p>On: <b>${p.kind === 'chrome' ? "Chrome's built-in model" : AI.MODELS[p.model][2]}</b></p><div class="row"><button class="btn" id="aioff">Turn off</button>${p.kind === 'webllm' ? '<button class="btn ghost danger" id="aidel">Delete the download</button>' : ''}</div>`;
    $('#aioff').onclick = async () => { await AI.disable(); aiCard(my); }; const d = $('#aidel'); if (d) d.onclick = async () => { d.disabled = true; await AI.disable(true); aiCard(my); }; }
  else {
    if (!caps) caps = await AI.detect(); if (my !== inst || !$('#ai')) return;
    el.innerHTML = `${head}${what}${s.state === 'error' ? `<p class="bad small">It did not start: ${esc(s.err)}</p>` : ''}${caps.chrome ? '<button class="btn" data-k="chrome">Use Chrome\'s built-in AI</button>' : ''}
      ${caps.gpu ? `<div class="seg" id="aim">${Object.entries(AI.MODELS).map(([k, m]) => `<button data-m="${k}" class="${p.model === k ? 'on' : ''}">${m[0]}<small>${m[2]} · ${m[3]}</small></button>`).join('')}</div><button class="btn" data-k="webllm">Download and turn on</button><p class="muted small">Use Wi-Fi. Needs a recent phone with enough free memory.</p>` : ''}
      ${!caps.chrome && !caps.gpu ? '<p class="small">This browser cannot run one. The coach works fully without it.</p>' : ''}`;
    let m = p.model; $$('#aim button').forEach(b => b.onclick = () => { m = b.dataset.m; $$('#aim button').forEach(x => x.classList.toggle('on', x === b)); });
    $$('[data-k]', el).forEach(b => b.onclick = () => AI.enable(b.dataset.k, m));
  }
}
AI.onChange(s => { if (!$('#ai')) return; const b = $('#aib'); if (s.state === 'loading' && b) { b.style.width = s.pct * 100 + '%'; $('#aip').textContent = Math.round(s.pct * 100) + '%'; } else aiCard(inst); });
function viewSolve() {
  const pr = P.profile(), o = S.pzo;
  if (!pr.started) return welcome();
  if (o.mode === 'coach') { const c = Coach.current(); if (!c || !c.p) return void setTimeout(coachGo, 0); if (c.res && !(S.pz && S.pz.p.id === c.p.id)) { Coach.advance(); return void setTimeout(coachGo, 0); } }
  const missed = get('missed', []).length;
  document.body.classList.add('pfull');
  main.innerHTML = `<section class="pz"><div class="pb">${stageHTML()}</div>
      <div class="pinfo"><p id="cline" class="cline"></p><p id="st" class="st" aria-live="polite"></p><div id="say"></div><div id="last"></div></div>
      <div class="pacts" id="acts"></div></section>
    <div id="more" hidden><div class="sh" role="dialog" aria-label="More options"><div class="row sp"><h2>More</h2><button class="x" id="mclose" aria-label="Close">${I('close')}</button></div>
      <div class="row" id="macts"></div>
      <h3>Ask the coach</h3><div class="chips" id="qs"></div><form id="askf" class="askf"><input id="askq" autocomplete="off" maxlength="200" placeholder="e.g. What is the threat? Why not Nf6?" aria-label="Ask the coach"><button class="btn green">Ask</button></form><div id="ans" aria-live="polite"></div>
      <div id="notes"></div><div id="lesson"></div><div id="src"></div>
      <h3>Choose puzzles</h3>
      <div class="chips"><button class="chip ${o.src === 'lichess' && o.mode === 'new' ? 'on' : ''}" data-src="lichess">Lichess</button><button class="chip ${o.src === 'chesscom' && o.mode === 'new' ? 'on' : ''}" data-src="chesscom">Chess.com</button>
        <button class="chip ${o.mode === 'missed' ? 'on' : ''}" id="missed">Missed ${missed}</button>
        <select id="angle" aria-label="Theme" ${o.src === 'chesscom' ? 'disabled' : ''}>${P.ANGLES.map(([k, v]) => `<option value="${k}" ${o.angle === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      <h3>Go to</h3><div class="row"><a class="btn" href="#puzzles">Home</a><a class="btn" href="#play">Play</a><button class="btn" id="mset">Settings</button>${document.fullscreenEnabled ? '<button class="btn" id="mfull">Hide browser bars</button>' : ''}</div>
      <p class="net" id="net"></p></div></div>`;
  const more = $('#more'), openMore = () => { more.hidden = false; $('.sh', more).scrollTop = 0; }, closeMore = () => { more.hidden = true; };
  more.onclick = e => { if (e.target === more) closeMore(); };
  $('#mclose').onclick = closeMore;
  $('#mset').onclick = () => { closeMore(); openSheet(); };
  const mf = $('#mfull');
  if (mf) { if (document.fullscreenElement) mf.textContent = 'Show browser bars'; mf.onclick = async () => { closeMore(); try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch (e) { } mf.textContent = document.fullscreenElement ? 'Show browser bars' : 'Hide browser bars'; }; }
  $('#acts').innerHTML = '<button class="btn green" disabled>Hint</button><button class="btn" disabled>Play Stockfish</button><button class="btn" id="morebtn">More</button>'; $('#morebtn').onclick = openMore;
  $$('[data-src]').forEach(b => b.onclick = () => { setPzo({ src: b.dataset.src, mode: 'new' }); route(); });
  $('#missed').onclick = () => { setPzo({ mode: S.pzo.mode === 'missed' ? 'new' : 'missed' }); route(); };
  $('#angle').onchange = e => { setPzo({ angle: e.target.value, mode: 'new' }); route(); };
  const board = new Board($('.bd'), { onMove: m => onMove(m) }), ebar = $('.ebar'), my = inst;
  ebar.hidden = true;
  const net = () => { const e = $('#net'); if (e) e.textContent = (navigator.onLine === false ? 'Offline · ' : P.isBusy() ? 'Downloading puzzles… ' : '') + `${P.ready(S.pzo).length} puzzles saved for offline`; };
  let t = S.pz;
  const start = () => {
    const got = nextPuzzle(), p = got && got.p;
    if (!p) {
      board.set(new Chess().fen(), { interactive: false }); labels('', '');
      status(navigator.onLine === false ? 'No saved puzzles for this choice yet. Connect once to download some.' : 'Downloading puzzles for your level…');
      P.fill(S.pzo, 12, () => { net(); if (my === inst && !S.pz && nextPuzzle()) route(); });
      return null;
    }
    const me = p.noSetup ? turn(p.fen) : (turn(p.fen) === 'w' ? 'b' : 'w');
    return S.pz = { p, me, fen: p.fen, step: 0, start: p.noSetup ? p.fen : null, notes: [], hint: 0, failed: false, done: false, busy: !p.noSetup, recorded: false, q: got.q, step0: got.step,
      rated: S.pzo.mode !== 'missed' && p.src === 'lichess' && !(got.step && got.step.kind === 'review') };
  };
  function status(h, cls = '') { const e = $('#st'); e.className = 'st ' + cls; e.innerHTML = h; }
  function srcCard() {
    const p = t.p, g = p.game;
    let h = '';
    if (p.src === 'lichess' && g) {
      const pl = x => x ? `${esc(x.name || x.id || '?')}${x.rating ? ' (' + x.rating + ')' : ''}` : '?';
      h = `<div class="card src"><span class="kick">From a real game</span><p><b>${pl(g.white)}</b> vs <b>${pl(g.black)}</b><br><small>Lichess ${esc(g.perf || '')}${g.clock ? ' · ' + esc(g.clock) : ''} · after move ${Math.ceil(g.ply / 2)}</small></p>
        <div class="row">${p.clip && p.clip.length ? '<button class="btn sm" id="clip">Watch how it happened</button>' : ''}<a class="btn sm ghost" href="https://lichess.org/${esc(g.id)}/${g.ply % 2 ? 'white' : 'black'}#${g.ply}" target="_blank" rel="noopener">Open game</a></div></div>`;
    } else if (p.src === 'chesscom') h = `<div class="card src"><span class="kick">Chess.com puzzle</span><p><b>${esc(p.title || 'Puzzle')}</b><br><small>${esc(p.date || '')} · unrated</small></p><a class="btn sm ghost" href="${esc(p.url)}" target="_blank" rel="noopener">Open on Chess.com</a></div>`;
    else if (p.src === 'own') h = `<div class="card src"><span class="kick">From your own game</span><p>You played <b>${esc(p.played || '?')}</b> here. There was something much better.</p></div>`;
    else if (p.src === 'lichess') h = `<div class="card src"><span class="kick">Lichess puzzle, rated ${p.rating}</span><a class="btn sm ghost" href="${esc(p.url)}" target="_blank" rel="noopener">Open on Lichess</a></div>`;
    $('#src').innerHTML = h;
    const c = $('#clip'); if (c) c.onclick = () => { closeMore(); clip(); };
  }
  function draw(msg, cls) {
    if (!t) return;
    const last = t.last || null, cs = S.pzo.mode === 'coach' && Coach.session();
    $('#cline').innerHTML = t.done ? '' : cs ? `<b>${Coach.KIND[t.step0 ? t.step0.kind : 'focus'][1]}, ${Math.min(cs.i + 1, cs.steps.length)} of ${cs.steps.length}.</b> ${esc(Coach.why(t.step0))}` : t.q ? `You solve about ${Math.round(t.q * 100)}% of puzzles like this` : '';
    board.set(t.fen, { last, white: t.me === 'w', interactive: !t.done && !t.busy, arrows: t.arrows || [], marks: t.marks || {}, badge: t.badge, sound: true });
    labels(`${t.p.src === 'chesscom' ? 'Puzzle' : 'Opponent'}, ${colName(t.me === 'w' ? 'b' : 'w')}`, `You, ${colName(t.me)}`);
    status(msg || (t.done ? (t.failed ? 'Missed. You will see it again' : 'Solved') + (t.delta ? `. Rating ${t.delta > 0 ? '+' : ''}${t.delta}` : '') : `Find the best move for <b>${t.me === 'w' ? 'White' : 'Black'}</b>`), cls || (t.done && !t.failed ? 'good' : ''));
    $('#acts').innerHTML = (t.done ? `<button class="btn green" id="next">${cs ? 'Next step' : 'Next puzzle'}</button>` : '<button class="btn green" id="hint">Hint</button>') +
      `<button class="btn" id="play" ${t.start ? '' : 'disabled'}>Play Stockfish</button><button class="btn" id="morebtn">More</button>`;
    $('#macts').innerHTML = t.done ? '' : '<button class="btn" id="sol">Show solution</button><button class="btn" id="skip">Skip puzzle</button>';
    const on = (id, f) => { const e = $('#' + id); if (e) e.onclick = f; };
    on('next', next); on('hint', hint); on('sol', () => { closeMore(); solution(); }); on('morebtn', openMore);
    on('skip', () => { rec(false); next(); });
    on('play', () => { if (!t.done) t.rated = false; S.pl = newPlay(t.start, t.me, 'puzzle ' + (t.p.rating || '')); location.hash = 'board'; });
    renderNotes(); askPanel();
    if (t.done) { lessonPanel(); sayPanel(); }
  }
  function next() { S.pz = null; if (S.pzo.mode === 'coach') { Coach.advance(); coachGo(); } else route(); }
  // ---------- the coach explains: engine facts first, then (if enabled) the phone AI puts them in plain words ----------
  function factsOf() {
    const p = t.p, f0 = t.start || p.fen, sol = p.moves.slice(p.noSetup ? 0 : 1), sans = lineSan(f0, sol, 12), bad = t.notes.find(n => !n.ok && n.j && n.j.cls);
    const ks = Coach.skillsOf(p), st = Coach.state(), weak = ks.slice().sort((a, b) => (st.d[a] || 0) - (st.d[b] || 0))[0], reply = bad && bad.j.replyLine && lineSan(bad.fenAfter, bad.j.replyLine, 1)[0];
    return { solution: numbered(f0, sans), first: sans[0], tried: bad ? bad.san : '', loss: bad ? bad.j.lossWp : 0, reply, trap: p.x ? lineSan(f0, [p.x], 1)[0] : '', habit: weak ? Coach.SKILLS[weak][3] : '',
      idea: [...new Set(p.themes)].filter(x => THEME_NOTES[x] && !['endgame', 'opening'].includes(x)).slice(0, 3).map(x => THEME_NOTES[x][0]) };
  }
  function sayPanel() {
    const el = $('#say'); if (!el || !t.done) return; const f = factsOf(), txt = Coach.explain(f);
    el.innerHTML = `<div class="card say"><p>${txt}</p>${t.said ? `<p class="small"><b>Plan changed:</b> ${esc(t.said)}</p>` : ''}<p id="aitxt" class="aitxt">${t.ai ? esc(t.ai) : ''}</p></div>`;
    if (!AI.pref().on || !AI.ready() || t.ai || t.aiAsked || (t.failed && t.notes.some(n => !n.ok && !n.j))) return;
    t.aiAsked = true; const plain = txt.replace(/<[^>]+>/g, ''), me = t;
    AI.ask(`You are a chess coach for a player rated ${P.profile().rating}. Rewrite the facts as 2 short, friendly sentences that teach how to spot this idea next time. Use only the moves in the facts. No new moves, no lists.`, `Facts: ${plain}\nThe player ${t.failed ? 'missed it' : 'solved it'}.`, { max: 120 })
      .then(r => { const c = Coach.clean(r).slice(0, 420); if (!c || !Coach.grounded(c, plain)) return; me.ai = c; if (S.pz === me && my === inst && $('#aitxt')) $('#aitxt').textContent = c; }).catch(() => { });
  }
  function tools() {
    const side = () => turn(t.fen), one = async (fen, mp = 1) => (await engine.analyse(fen, { multipv: mp })).lines;
    const T = {
      threat: { about: 'what the opponent threatens right now', run: async () => {
        const c = new Chess(t.fen); if (c.inCheck()) return 'You are in check, so that comes first.'; if (c.isGameOver()) return 'The game is over here.';
        const f = t.fen.split(' '); f[1] = f[1] === 'w' ? 'b' : 'w'; f[3] = '-'; const fen = f.join(' '); if (!new Chess(fen).moves().length) return 'The opponent has no move, so there is no threat.';
        const [now] = await one(t.fen), [l] = await one(fen); if (!l) return 'The engine is not available.'; const gain = wpFor(now, side()) - wpFor(l, side());
        return gain < 12 ? 'There is no serious threat at the moment. You have time.' : `If you did nothing, they would play ${lineSan(fen, l.pv, 1)[0]}. That is the threat.`; } },
      check_move: { about: 'check one move with the engine; arg = the move, like Nf6', run: async q => {
        const m = Coach.moveIn(q) || q.trim(), r = apply(t.fen, m); if (!r) return `${m || 'That'} is not a legal move here.`; if (!t.done) t.hint++;
        const j = await judgeMove(t.fen, r.uci); if (!j || !j.cls) return 'The engine is not available.';
        return `${r.san}: ${CLS[j.cls][1].toLowerCase()}${j.after && !j.after.mated ? ` (${fmtScore(j.after)})` : ''}.${j.lossWp >= 5 && j.replyLine ? ` They answer ${lineSan(r.fen, j.replyLine, 1)[0]} and you lose about ${Math.round(j.lossWp)}% of your winning chances.` : ''}`; } },
      idea: { about: 'the tactical idea in this puzzle', run: async () => { const f = factsOf(); if (!t.done) t.hint = Math.max(t.hint, 1); return `${f.idea.length ? `Think about: ${f.idea.join(', ').toLowerCase()}. ` : ''}${f.habit}`; } },
      harder: { about: 'make the next puzzles harder', run: async () => { level(1); return 'Done. The next puzzles will be harder.'; } },
      easier: { about: 'make the next puzzles easier', run: async () => { level(-1); return 'Done. The next puzzles will be easier.'; } },
    };
    if (t.done) T.best_moves = { about: 'the best moves in the starting position of this puzzle', run: async () => { const f0 = t.start || t.p.fen, L = await one(f0, 3); return L.length ? L.map((l, i) => `${i + 1}) ${numbered(f0, lineSan(f0, l.pv, 5))} (${fmtScore(l)})`).join('  ') : 'The engine is not available.'; } };
    return T;
  }
  const level = d => { if (S.pzo.mode === 'coach') Coach.nudge(d); else { const k = Object.keys(GOALS), i = Math.max(0, Math.min(2, k.indexOf(S.pzo.hard) + d)); S.pzo = { ...S.pzo, hard: k[i] }; set('pzo', S.pzo); } };
  async function askCoach(q) {
    const a = $('#ans'), me = t; if (!q || !a) return; a.innerHTML = '<p class="muted small">Looking at the board…</p>';
    const names = { threat: 'Checking their threat…', check_move: 'Checking the move with Stockfish…', best_moves: 'Asking Stockfish…', idea: 'Looking at the idea…' };
    const r = await Coach.agent(q, tools(), AI.pref().on && AI.ready() ? AI.ask : null, n => { if (my === inst) a.innerHTML = `<p class="muted small">${names[n] || 'Working…'}</p>`; });
    if (my === inst && S.pz === me && $('#ans')) $('#ans').innerHTML = `<div class="card say"><p>${esc(r.text)}</p><p class="src">${r.ai ? 'Written by the AI on your device from Stockfish facts' : 'Checked by Stockfish and the puzzle data'}</p></div>`;
  }
  function askPanel() {
    const bad = t.notes.filter(n => !n.ok).slice(-1)[0], q = [['What is the threat?'], t.done ? ['Show the best moves'] : ['Give me an idea'], ...(bad && !t.done ? [[`Why not ${bad.san}?`]] : []), ['Harder please'], ['Easier please']];
    $('#qs').innerHTML = q.map(([x]) => `<button class="chip" data-q="${esc(x)}">${esc(x)}</button>`).join(''); $$('#qs .chip').forEach(b => b.onclick = () => askCoach(b.dataset.q));
    $('#askf').onsubmit = e => { e.preventDefault(); askCoach($('#askq').value.trim()); };
  }
  function renderNotes() { if (my !== inst || S.pz !== t) return; $('#last').innerHTML = t.notes.length ? noteHTML(t.notes[t.notes.length - 1]) : ''; $('#notes').innerHTML = t.notes.length ? `<h3>Your moves, checked by the engine</h3>${t.notes.map(noteHTML).join('')}` : ''; }
  function rec(ok) {
    if (t.recorded) return; t.recorded = true;
    const rating = P.profile().rating, r = P.record(t.p, ok, t.rated && t.hint < 2); t.delta = r.delta; header();
    t.said = Coach.observe(t.p, { ok, hints: t.hint, rating }).adapted;
    if (r.stageUp) toast(`Promoted to <b>Stage ${r.stageUp.n} · ${r.stageUp.name}</b>`, 4000);
  }
  function onMove(m) {
    if (!t || t.done || t.busy) return;
    const before = t.fen, r = apply(before, m); if (!r) return;
    const want = t.p.moves[t.step], ok = r.uci === want || new Chess(r.fen).isCheckmate();
    const n = { san: r.san, uci: r.uci, fenBefore: before, fenAfter: r.fen, side: t.me, ok }; t.notes.push(n);
    analyseInto(t.notes, t.notes.length - 1, () => { renderNotes(); if (t.done && my === inst && S.pz === t) sayPanel(); if (ok && n.j && n.j.cls && S.pz === t && my === inst) { t.badge = { sq: n.uci.slice(2, 4), cls: n.j.cls }; board.setOverlay({ badge: t.badge }); } });
    if (ok) t.badge = null;
    if (!ok) {
      t.failed = true; rec(false);
      board.set(r.fen, { last: r, white: t.me === 'w', interactive: false });
      status(`${esc(r.san)} is not it.`, 'bad');
      setTimeout(() => { if (S.pz === t) draw(`${esc(r.san)} is not it. Try again.`, 'bad'); }, 800);
      return;
    }
    t.fen = r.fen; t.last = r; t.step++; t.arrows = []; t.marks = {};
    if (t.step >= t.p.moves.length || new Chess(t.fen).isGameOver()) { t.done = true; t.t1 = Date.now(); rec(!t.failed); draw(); P.fill(S.pzo, 12, net); return; }
    t.busy = true; draw('Correct. Keep going…', 'good');
    setTimeout(() => { if (S.pz !== t) return; const o = apply(t.fen, t.p.moves[t.step]); t.fen = o.fen; t.last = o; t.step++; t.busy = false; draw(); }, 500);
  }
  function hint() {
    if (t.done || t.busy) return; t.hint++;
    const mv = t.p.moves[t.step], pc = new Chess(t.fen).get(mv.slice(0, 2));
    const th = t.p.themes.filter(x => THEME_NOTES[x] && !['endgame', 'opening', 'mate'].includes(x));
    if (t.hint === 1) draw(`Hint: ${th.length ? th.map(x => THEME_NOTES[x][0]).join(', ') : 'look at every check, capture and threat'}.`);
    else if (t.hint === 2) { t.marks = { [mv.slice(0, 2)]: 'h' }; draw(`Hint: move your ${({ p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' })[pc.type]}. (now unrated)`); }
    else { t.arrows = [{ ...uciObj(mv), c: 'g' }]; draw('Hint: play the arrow.'); }
  }
  function solution() {
    if (t.done) return; t.failed = true; rec(false); t.busy = true; t.arrows = []; t.marks = {};
    const go = () => { if (S.pz !== t) return; if (t.step >= t.p.moves.length) { t.busy = false; t.done = true; t.t1 = Date.now(); draw(); return; }
      const r = apply(t.fen, t.p.moves[t.step]); t.fen = r.fen; t.last = r; t.step++; board.set(t.fen, { last: r, white: t.me === 'w', interactive: false }); setTimeout(go, 750); };
    go();
  }
  function clip() {
    const p = t.p; if (!p.clip) return;
    const wasBusy = t.busy; t.busy = true; let f = p.clipStart, i = 0; const seq = [...p.clip, p.moves[0]];
    status(`Replaying the last ${seq.length} moves of the game…`);
    const stepc = () => {
      if (S.pz !== t || my !== inst) return;
      if (i >= seq.length) { t.busy = wasBusy && t.step === 0; draw(); return; }
      const r = apply(f, seq[i]); f = r.fen; i++;
      board.set(f, { last: r, white: t.me === 'w', interactive: false }); setTimeout(stepc, 900);
    };
    stepc();
  }
  async function lessonPanel() {
    const p = t.p, el = $('#lesson'); if (!el) return;
    const notes = [...new Set(p.themes)].filter(x => THEME_NOTES[x]).slice(0, 3);
    el.innerHTML = `${notes.length ? `<h3>The idea</h3>${notes.map(x => { const n = THEME_NOTES[x]; return `<div class="card idea"><b>${n[0]}</b><p>${n[1]}</p><button class="lnk" data-lesson="${n[2]}">Read the lesson</button></div>`; }).join('')}` : ''}
      <div class="row tags">${p.themes.map(x => `<span>${esc(P.tname(x))}</span>`).join('')}</div>
      ${t.delta != null ? `<p class="small">Rating ${t.delta >= 0 ? '+' : ''}${t.delta}, now <b>${P.profile().rating}</b></p>` : '<p class="small muted">Unrated</p>'}
      <h3>Other options in the starting position</h3><div id="opts"><p class="muted small">Asking the engine…</p></div>`;
    $$('[data-lesson]', el).forEach(b => b.onclick = () => { S.lesson = b.dataset.lesson; location.hash = 'lesson'; });
    const fen0 = t.start || t.p.fen;
    let r; try { r = await engine.analyse(fen0, { multipv: 4 }); } catch (e) { r = null; }
    if (my !== inst || S.pz !== t) return;
    const o = $('#opts'); if (!o) return;
    if (!r || !r.lines.length) { o.innerHTML = '<p class="muted small">Engine unavailable right now.</p>'; return; }
    const solU = t.p.moves[t.p.noSetup ? 0 : 1];
    o.innerHTML = r.lines.map((l, i) => { const sans = lineSan(fen0, l.pv, 6); const isSol = l.pv[0] === solU;
      return `<button class="opt ${isSol ? 'sol' : ''}" data-i="${i}"><span class="ev">${fmtScore(l)}</span><span>${esc(numbered(fen0, sans))}</span>${isSol ? '<em>solution</em>' : ''}</button>`; }).join('') +
      `<p class="src">${r.source === 'cloud' ? 'Lichess cloud analysis' : 'Stockfish on your phone'} · depth ${r.depth}. Tap a line to see it on the board.</p>`;
    setEval(ebar, r.lines[0], t.me === 'w');
    $$('.opt', o).forEach(b => b.onclick = () => { closeMore(); showLine(fen0, r.lines[+b.dataset.i].pv); });
  }
  function showLine(fen0, pv) {
    let f = fen0, i = 0; t.busy = true;
    const go = () => { if (S.pz !== t || my !== inst) return; if (i >= Math.min(pv.length, 8)) { setTimeout(() => { if (S.pz === t) { t.busy = false; draw(); } }, 1200); return; }
      const r = apply(f, pv[i]); if (!r) return; f = r.fen; i++; board.set(f, { last: r, white: t.me === 'w', interactive: false, arrows: [{ from: r.from, to: r.to, c: 'b' }] }); setTimeout(go, 800); };
    board.set(fen0, { white: t.me === 'w', interactive: false }); setTimeout(go, 400);
  }
  if (t && S.pzo.mode === 'coach' && Coach.current().p.id !== t.p.id) t = null;
  if (!t) t = start();
  if (!t) { net(); return; }
  if (!t.t0) t.t0 = Date.now();
  const timer = setInterval(() => { if (my !== inst || S.pz !== t) return clearInterval(timer); const ms = (t.t1 || Date.now()) - t.t0; clocks('', fmtClock(ms).replace(/\.\d$/, ''), t.done ? '' : 'bot'); }, 500);
  srcCard(); net();
  if (t.step === 0 && !t.p.noSetup && !t.started) {
    t.started = true; board.set(t.p.fen, { white: t.me === 'w', interactive: false });
    status('Watch the opponent\'s move…');
    setTimeout(() => { if (S.pz !== t) return; const r = apply(t.fen, t.p.moves[0]); t.fen = r.fen; t.last = r; t.step = 1; t.start = t.fen; t.busy = false; draw(); }, 700);
  } else draw();
  P.fill(S.pzo, 12, net);
  cleanup = () => { clearInterval(timer); };
}
function welcome() {
  main.innerHTML = `<section class="hero"><img src="icons/mark.svg" width="76" height="76" alt=""><h1>Chess puzzles that fit you</h1>
    <p class="muted">Pick your level. The coach learns how you play and chooses every next puzzle and game.</p></section>
    <div class="ladder pick">${P.STAGES.map(s => `<button data-s="${s.n}">${piece(STAGE_PC[s.n])}<b>${['', 'New to chess', 'Beginner', 'Club player', 'Strong club player', 'Expert', 'Master'][s.n]}</b><span>${s.min}${s.n === 6 ? '+' : ' to ' + s.max}</span></button>`).join('')}</div>`;
  $$('[data-s]').forEach(b => b.onclick = () => { const s = P.STAGES[+b.dataset.s - 1], pr = P.profile(); pr.rating = s.min + 100; pr.started = true; P.saveProfile(pr); header(); nav('puzzles'); });
}
// =====================================================================
// PLAY: opening, middlegame, endgame (positions vs Stockfish + the lessons for that part)
// =====================================================================
// Opponent choices: [key, strength, name]
function opponents(phase) { const r = P.profile().rating, b = phase ? Pos.level(phase, r) : Math.min(3200, Math.round((r + 50) / 50) * 50); return [['fair', b, 'Your level'], ['hard', Math.min(3200, b + 300), 'Hard'], ['max', Math.min(3200, b + 1000), 'Very hard']].filter((x, i, a) => a.findIndex(y => y[1] === x[1]) === i); }
function playPosition(p, spar) {
  const ops = opponents(p.phase), lv = (ops.find(x => x[0] === (spar ? 'fair' : S.ph.opp)) || ops[0])[1];
  S.pl = { ...newPlay(p.fen, p.me, p.label), level: lv, phase: p.phase, goal: p.goal, spar: !!spar }; Pos.markPlayed(p.key);
}
function viewPlayHub() {
  if (!P.profile().started) return welcome();
  const w = Pos.weakest(), ph = Pos.PHASES[S.ph.phase] ? S.ph.phase : w.k, D = Pos.PHASES[ph], st = Pos.stats(), x = st[ph], done = get('lessonsDone', {}), ops = opponents(ph), kinds = Pos.KINDS[ph], kind = kinds.some(k => k[0] === S.ph.kind) ? S.ph.kind : 'any', opp = ops.some(y => y[0] === S.ph.opp) ? S.ph.opp : 'fair';
  const upd = o => { S.ph = { ...S.ph, ...o }; set('pho', S.ph); route(); };
  main.innerHTML = `<div class="phs" role="tablist">${Object.entries(Pos.PHASES).map(([k, p]) => `<button role="tab" aria-selected="${k === ph}" data-p="${k}" class="${k === ph ? 'on' : ''}">${piece(p.icon)}${p.name}<small>${st[k].n >= 12 ? Math.round(st[k].acc) + '% accuracy' : k === w.k ? 'recommended' : 'new'}</small></button>`).join('')}</div>
    <section class="card"><p>${ph === w.k ? esc(w.why) : D.blurb}</p>
      <div class="chips" id="kind">${kinds.map(([k, n]) => `<button class="chip ${k === kind ? 'on' : ''}" data-v="${k}">${n}</button>`).join('')}</div>
      ${ph === 'opening' ? `<div class="row"><select id="line" aria-label="Opening"><option value="">Any opening from this group</option>${LINES.map((l, i) => `<option value="${i}">${esc(l[0])}</option>`).join('')}</select></div><div class="seg" id="side">${[['', 'Either side'], ['w', 'White'], ['b', 'Black']].map(([k, n]) => `<button data-v="${k}" class="${S.ph.me === k ? 'on' : ''}">${n}</button>`).join('')}</div>` : ''}
      <h3>Opponent</h3><div class="seg" id="opp">${ops.map(([k, v, n]) => `<button data-v="${k}" class="${k === opp ? 'on' : ''}">${n}<small>Stockfish ${v}</small></button>`).join('')}</div>
      <button class="btn green wide" id="goplay">Play ${D.one}</button>
      ${x.w + x.d + x.l ? `<p class="muted small">Your record here: ${x.w} won, ${x.d} drawn, ${x.l} lost. The opponent gets stronger when you win.</p>` : '<p class="muted small">The opponent starts at your level and gets stronger when you win.</p>'}</section>
    ${D.lessons.map(id => { const c = CHAPTERS.find(y => y.id === id); return `<section class="chapter"><h2>${c.title}</h2><div class="lgrid">${LESSONS.filter(l => l.ch === id).map(l => `<button class="lcard ${done[l.id] ? 'done' : ''}" data-l="${l.id}"><b>${esc(l.title)}</b><span class="lvl">${P.STAGES[l.stage - 1].name} stage${done[l.id] ? ', completed' : ''}</span></button>`).join('')}</div></section>`; }).join('')}
    <section class="chapter"><h2>Master games</h2><p class="muted small">Replay classics and GM games, guess the moves, or take over from any position.</p><a class="btn" href="#masters">Open master games</a></section>`;
  $$('.phs button').forEach(b => b.onclick = () => upd({ phase: b.dataset.p, kind: 'any' }));
  $$('#kind .chip').forEach(b => b.onclick = () => upd({ phase: ph, kind: b.dataset.v }));
  $$('#opp button').forEach(b => b.onclick = () => upd({ phase: ph, opp: b.dataset.v }));
  $$('#side button').forEach(b => b.onclick = () => upd({ phase: ph, me: b.dataset.v }));
  $('#goplay').onclick = async () => {
    await Coach.load().catch(() => { }); const ln = $('#line');
    const g = ln && ln.value !== '' ? Pos.openingAt(+ln.value, S.ph.me) : Pos.position(ph, kind, P.profile().rating, undefined, S.ph.me);
    if (!g) return toast('No new position of this kind near your level. Try "Coach picks".'); playPosition(g); nav('board');
  };
  $$('[data-l]').forEach(b => b.onclick = () => { S.lesson = b.dataset.l; location.hash = 'lesson'; });
}
function viewLesson() {
  const l = LESSONS.find(x => x.id === S.lesson) || LESSONS[0], idx = LESSONS.indexOf(l), my = inst, inCoach = () => { const c = Coach.active() && Coach.current(); return !!c && c.kind === 'lesson' && c.lesson === l.id; };
  const side = turn(l.fen);
  main.innerHTML = `<button class="lnk back" id="back">${I('back')}${inCoach() ? 'Training' : 'Play'}</button>
    <div class="split"><div class="left">${stageHTML()}</div><div class="side">
      <span class="kick">${CHAPTERS.find(c => c.id === l.ch).title}</span><h1 class="lt">${esc(l.title)}</h1>
      ${l.text.map(p => `<p>${esc(p)}</p>`).join('')}
      <ul class="keys">${l.keys.map(k => `<li>${esc(k)}</li>`).join('')}</ul>
      <div class="card task"><p><b>${esc(l.task)}</b></p><p id="st" class="st"></p>
        <div class="row"><button class="btn ghost" id="show">Show the engine's move</button><button class="btn ghost" id="reset">Reset</button></div></div>
      <div id="notes"></div>
      <div class="row">${l.classic ? `<button class="btn" id="classic">Open the full game</button>` : ''}${inCoach() ? '<button class="btn green" id="cnext">Continue training</button>' : LESSONS[idx + 1] ? '<button class="btn green" id="nextl">Next lesson</button>' : ''}</div>
    </div></div>`;
  const board = new Board($('.bd'), { onMove: m => onMove(m) }), ebar = $('.ebar');
  ebar.hidden = true;
  let ex = { fen: l.fen, step: 0, done: false, busy: false, notes: [] };
  const st = (h, c = '') => { const e = $('#st'); e.className = 'st ' + c; e.innerHTML = h; };
  const draw = (arrows = []) => { board.set(ex.fen, { last: ex.last, white: side === 'w', interactive: !ex.done && !ex.busy, arrows, badge: ex.badge, sound: true }); labels(colName(side === 'w' ? 'b' : 'w'), 'You, ' + colName(side)); };
  const renderNotes = () => { if (my === inst) $('#notes').innerHTML = ex.notes.map(noteHTML).join(''); };
  async function onMove(m) {
    if (ex.done || ex.busy) return;
    const before = ex.fen, r = apply(before, m); if (!r) return;
    ex.busy = true; board.set(r.fen, { last: r, white: side === 'w', interactive: false }); st('Checking with the engine…');
    let b, a;
    try {
      b = await engine.analyse(before, { multipv: 1, depth: 16 });
      const mated = new Chess(r.fen).isCheckmate();
      a = mated ? { lines: [{ mate: side === 'w' ? 1 : -1, pv: [] }] } : await engine.analyse(r.fen, { multipv: 1, depth: 16 });
    } catch (e) { ex.busy = false; draw(); st('The engine is not available in this browser.', 'bad'); return; }
    if (my !== inst) return;
    const vb = povVal(b.lines[0], side), va = povVal(a.lines[0], side), mated = new Chess(r.fen).isCheckmate();
    if (mated) a.lines[0].mated = true;
    const ok = l.goal === 'mate' ? (mated || va >= 90000) : l.goal === 'win' ? va >= 250 : l.goal === 'draw' ? va >= -80 : va >= vb - l.tol;
    const lcls = ok ? (b.bestmove === r.uci ? (isSacrifice(before, r.uci) ? 'brilliant' : 'best') : 'excellent') : (povVal(b.lines[0], side) - va > 300 ? 'blunder' : 'mistake');
    ex.badge = { sq: r.uci.slice(2, 4), cls: lcls };
    ex.notes.push({ san: r.san, fenAfter: r.fen, side, j: { cls: lcls, after: a.lines[0], bestSan: lineSan(before, b.lines[0].pv, 1)[0], lossWp: Math.max(0, wpFor(b.lines[0], side) - wpFor(a.lines[0], side)), replyLine: a.lines[0].pv } });
    renderNotes();
    if (!ok) { ex.busy = false; ex.badge = null; draw(); st(`${esc(r.san)} doesn't do the job (${fmtScore(a.lines[0])}). Try again.`, 'bad'); return; }
    ex.fen = r.fen; ex.last = r; ex.step++;
    setEval(ebar, a.lines[0], side === 'w');
    if (mated || ex.step >= l.moves || new Chess(ex.fen).isGameOver()) { ex.done = true; ex.busy = false; draw(); st(mated ? 'Checkmate. Lesson complete' : 'Lesson complete', 'good'); const d = get('lessonsDone', {}); d[l.id] = Date.now(); set('lessonsDone', d); Coach.lessonDone(l.id); return; }
    st('Good. The opponent replies…', 'good');
    setTimeout(() => { if (my !== inst) return; const rep = a.lines[0].pv && a.lines[0].pv[0]; const o = rep && apply(ex.fen, rep); if (o) { ex.fen = o.fen; ex.last = o; } ex.busy = false; draw(); st('Your move again.'); }, 600);
  }
  $('#show').onclick = async () => { try { const r = await engine.analyse(ex.fen, { multipv: 1, depth: 16 }); if (my === inst && r.lines[0]) { draw([{ ...uciObj(r.lines[0].pv[0]), c: 'g' }]); setEval(ebar, r.lines[0], side === 'w'); st(`Engine: ${esc(numbered(ex.fen, lineSan(ex.fen, r.lines[0].pv, 5)))}`); } } catch (e) { st('Engine unavailable.', 'bad'); } };
  $('#reset').onclick = () => { ex = { fen: l.fen, step: 0, done: false, busy: false, notes: [] }; renderNotes(); ebar.hidden = true; draw(); st(''); };
  $('#back').onclick = () => nav(inCoach() ? 'puzzles' : 'play'); const cn = $('#cnext'); if (cn) cn.onclick = () => { Coach.advance(); coachGo(); };
  const nb = $('#nextl'); if (nb) nb.onclick = () => { S.lesson = LESSONS[idx + 1].id; viewLesson(); window.scrollTo(0, 0); };
  const cb = $('#classic'); if (cb) cb.onclick = () => openClassic(l.classic);
  draw(); st('');
}

// =====================================================================
// MASTERS: classic games (offline), Lichess broadcasts + Chess.com GMs (online)
// =====================================================================
function viewMasters() {
  main.innerHTML = `<a class="lnk back" href="#play">${I('back')}Play</a><section class="hero left"><h1>Watch, guess, then play the GMs</h1>
    <p class="muted">Replay any game move by move with engine notes, play "Guess the move", or take over from any position against Stockfish.</p></section>
    <section class="chapter"><h2>Classic games <small class="muted">· offline</small></h2><div class="lgrid">${CLASSICS.map(c =>
      `<button class="lcard" data-c="${c.id}"><span class="lvl">${c.year}</span><b>${esc(c.title)}</b><span class="muted small">${esc(c.white)} – ${esc(c.black)}</span></button>`).join('')}</div></section>
    <section class="chapter"><h2>Elite events <small class="muted">· Lichess broadcasts, online</small></h2><button class="btn" id="bc">Load top events</button><div id="bcl"></div></section>
    <section class="chapter"><h2>Grandmasters online <small class="muted">· Chess.com, online</small></h2><button class="btn" id="gm">Load recent GM games</button><div id="gml"></div></section>`;
  $$('[data-c]').forEach(b => b.onclick = () => openClassic(b.dataset.c));
  const gameList = (el, gs) => { el.innerHTML = gs.length ? `<div class="glist">${gs.map((g, i) => `<button class="gitem" data-i="${i}"><b>${esc(g.white)}${g.welo ? ' ' + esc(g.welo) : ''} – ${esc(g.black)}${g.belo ? ' ' + esc(g.belo) : ''}</b><span>${esc(g.result)} · ${g.moves.length} plies${g.event ? ' · ' + esc(g.event) : ''}</span></button>`).join('')}</div>` : '<p class="muted">No finished games found.</p>';
    $$('.gitem', el).forEach(b => b.onclick = () => { S.vg = gs[+b.dataset.i]; location.hash = 'game'; }); };
  $('#bc').onclick = async () => {
    const el = $('#bcl'); el.innerHTML = '<p class="muted">Loading…</p>';
    try {
      const j = await (await fetch('https://lichess.org/api/broadcast/top')).json();
      const items = [], walk = x => { if (!x || typeof x !== 'object') return; if (x.tour && x.round && x.round.id) items.push(x); else Object.values(x).forEach(walk); };
      walk(j);
      el.innerHTML = `<div class="glist">${items.slice(0, 15).map((x, i) => `<button class="gitem" data-r="${i}"><b>${esc(x.tour.name)}</b><span>${esc(x.round.name || '')}</span></button>`).join('')}</div>`;
      $$('[data-r]', el).forEach(b => b.onclick = async () => {
        const x = items[+b.dataset.r]; el.innerHTML = '<p class="muted">Loading games…</p>';
        try { const txt = await (await fetch(`https://lichess.org/api/broadcast/round/${x.round.id}.pgn`)).text(); gameList(el, G.gamesFromPgn(txt).filter(g => g.moves.length >= 10).map(g => ({ ...g, event: x.tour.name }))); }
        catch (e) { el.innerHTML = '<p class="muted">Could not load this round.</p>'; }
      });
    } catch (e) { el.innerHTML = '<p class="muted">Could not reach Lichess. The classic games work offline.</p>'; }
  };
  $('#gm').onclick = async () => {
    const el = $('#gml'); el.innerHTML = '<p class="muted">Finding grandmasters…</p>';
    try {
      let gms = get('gmlist', null);
      if (!gms || Date.now() - gms.t > 7 * 864e5) { const j = await (await fetch('https://api.chess.com/pub/titled/GM')).json(); gms = { t: Date.now(), list: j.players || [] }; set('gmlist', gms); }
      const out = [];
      for (let k = 0; k < 4 && out.length < 12; k++) {
        const u = gms.list[Math.floor(Math.random() * gms.list.length)]; if (!u) break;
        el.innerHTML = `<p class="muted">Loading games of ${esc(u)}…</p>`;
        const a = await (await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(u)}/games/archives`)).json();
        const last = (a.archives || []).slice(-1)[0]; if (!last) continue;
        const m = await (await fetch(last)).json();
        for (const g of (m.games || []).slice(-30)) {
          if (!g.pgn || (g.white.rating || 0) < 2300 || (g.black.rating || 0) < 2300) continue;
          const gg = G.gamesFromPgn(g.pgn)[0]; if (gg && gg.moves.length >= 20) out.push({ ...gg, event: `Chess.com ${g.time_class}`, welo: g.white.rating, belo: g.black.rating, link: g.url });
        }
      }
      gameList(el, out.slice(-12).reverse());
    } catch (e) { el.innerHTML = '<p class="muted">Could not reach Chess.com.</p>'; }
  };
}
function openClassic(id) {
  const c = CLASSICS.find(x => x.id === id); const g = G.gamesFromPgn(`[Event "${c.event}"]\n[White "${c.white}"]\n[Black "${c.black}"]\n[Result "${c.result}"]\n\n${c.pgn} ${c.result}`)[0];
  S.vg = { ...g, event: `${c.event}, ${c.year}`, note: c.note, title: c.title, classicId: c.id }; location.hash = 'game';
}
function viewGame() {
  const g = S.vg; if (!g) { location.hash = 'masters'; return; }
  const my = inst; let ply = g.startPly ?? 0, guess = null, autoT = 0, white = true;
  main.innerHTML = `<button class="lnk back" id="back">${I('back')}Master games</button>
    <div class="split"><div class="left">${stageHTML()}
      <div class="nav"><button data-n="first" aria-label="Start">${I('first')}</button><button data-n="prev" aria-label="Back">${I('back')}</button><button id="auto" aria-label="Play moves">${I('run')}</button><button data-n="next" aria-label="Forward">${I('fwd')}</button><button data-n="last" aria-label="End">${I('last')}</button><button id="flip" aria-label="Turn the board">${I('flip')}</button></div></div>
      <div class="side"><p class="mvno">Move <b id="mvno">0</b></p>
        <div class="card"><b>${esc(g.title || g.white + ' – ' + g.black)}</b><p class="small muted">${esc(g.event || '')} · ${esc(g.result)}</p>${g.note ? `<p class="small">${esc(g.note)}</p>` : ''}${g.link ? `<a class="small" href="${esc(g.link)}" target="_blank" rel="noopener">Open original</a>` : ''}</div>
        <div class="row"><button class="btn" id="gw">Guess White's moves</button><button class="btn" id="gb">Guess Black's moves</button><button class="btn green" id="pfh">Play from here</button></div>
        <p id="st" class="st"></p><div id="mvnote"></div>
        <h3>Engine: best options here</h3><div id="lines"><p class="muted small">…</p></div>
        <div class="row"><button class="btn ghost" id="full">Analyse whole game</button></div><div id="crit"></div>
        <div class="moves" id="mv"></div></div></div>`;
  const board = new Board($('.bd'), { onMove: m => onGuess(m), canMove: c => !!guess && c === guess.side }), ebar = $('.ebar');
  const fen = () => G.fenAt(g, ply);
  function classes() {
    if (g.analysis) { if (!g._cls) g._cls = g.moves.map((m, i) => { try { const nx = g.moves[i + 1] && g.analysis.best[i + 1] === g.moves[i + 1].uci ? g.analysis.evals[i + 2] : null; return quickClass(G.fenAt(g, i), m.uci, g.analysis.evals[i], g.analysis.evals[i + 1], g.analysis.best[i], nx); } catch (e) { return ''; } }); return g._cls; }
    if (!g._book) g._book = g.moves.map((m, i) => bookName(m.fen) && bookName(G.fenAt(g, i)) ? 'book' : '');
    return g._book;
  }
  function draw() {
    const last = ply ? g.moves[ply - 1] : null;
    const marks = classes();
    board.set(fen(), { last, white, interactive: !!guess && turn(fen()) === guess.side && ply < g.moves.length, sound: true,
      badge: !guess && ply && marks[ply - 1] ? { sq: g.moves[ply - 1].uci.slice(2, 4), cls: marks[ply - 1] } : null });
    labels(white ? `${g.black}${g.belo ? ' (' + g.belo + ')' : ''}, Black` : `${g.white}${g.welo ? ' (' + g.welo + ')' : ''}, White`, white ? `${g.white}${g.welo ? ' (' + g.welo + ')' : ''}, White` : `${g.black}${g.belo ? ' (' + g.belo + ')' : ''}, Black`);
    $('#mvno').textContent = ply ? Math.ceil(ply / 2) : 0;
    const rep = g.analysis ? G.moveReport(g) : null;
    $('#mv').innerHTML = movesList(g, ply, guess ? {} : marks); const on = $('#mv .on'); if (on) on.scrollIntoView({ block: 'nearest' });
    if (rep) { const key = marks.map((c, i) => [c, i]).filter(([c]) => ['brilliant', 'great', 'mistake', 'blunder'].includes(c)).slice(0, 10);
      $('#crit').innerHTML = key.length ? `<p class="small"><b>Key moments</b> — tap to jump</p><div class="chips">${key.map(([c, i]) => `<button class="chip" data-p="${i + 1}">${badgeHTML(c, false)} ${Math.floor(i / 2) + 1}${i % 2 ? '…' : '.'} ${esc(g.moves[i].san)}</button>`).join('')}</div>` : ''; }
    $$('#crit .chip').forEach(b => b.onclick = () => { ply = +b.dataset.p; draw(); analyseHere(); });
    if (guess) $('#st').innerHTML = `Guess the move · score <b>${guess.score}</b> / ${guess.max * 2}${ply >= g.moves.length ? ' · game over' : turn(fen()) === guess.side ? ' · your guess' : ''}`;
  }
  let at = 0, tok = 0;
  function analyseHere() {
    clearTimeout(at); const t = ++tok;
    at = setTimeout(async () => {
      const f = fen();
      if (ply > 0) {
        $('#mvnote').innerHTML = noteHTML({ san: `${Math.ceil(ply / 2)}${ply % 2 ? '.' : '…'} ${g.moves[ply - 1].san}` });
        judgeMove(G.fenAt(g, ply - 1), g.moves[ply - 1].uci).then(j => { if (t === tok && my === inst) { $('#mvnote').innerHTML = noteHTML({ san: `${Math.ceil(ply / 2)}${ply % 2 ? '.' : '…'} ${g.moves[ply - 1].san}`, j, fenAfter: f, side: turn(G.fenAt(g, ply - 1)) }); if (!g.analysis && j && j.cls && !guess) board.setOverlay({ badge: { sq: g.moves[ply - 1].uci.slice(2, 4), cls: j.cls } }); } }).catch(() => { });
      } else $('#mvnote').innerHTML = '';
      try {
        const r = await engine.analyse(f, { multipv: 3 });
        if (t !== tok || my !== inst) return;
        if (!r.lines.length) { $('#lines').innerHTML = '<p class="muted small">Game over.</p>'; return; }
        setEval(ebar, r.lines[0], white);
        $('#lines').innerHTML = r.lines.map(l => `<div class="opt"><span class="ev">${fmtScore(l)}</span><span>${esc(numbered(f, lineSan(f, l.pv, 6)))}</span></div>`).join('') + `<p class="src">${r.source === 'cloud' ? 'Lichess cloud' : 'Stockfish on your phone'} · depth ${r.depth}</p>`;
        if (!guess) board.setOverlay({ arrows: [{ ...uciObj(r.lines[0].pv[0]), c: 'g' }] });
      } catch (e) { if (t === tok) $('#lines').innerHTML = '<p class="muted small">Engine unavailable.</p>'; }
    }, 250);
  }
  function go(n) { ply = Math.max(0, Math.min(g.moves.length, n)); draw(); if (!guess) analyseHere(); }
  $$('[data-n]').forEach(b => b.onclick = () => { stopAuto(); const n = b.dataset.n; go(n === 'first' ? 0 : n === 'prev' ? ply - 1 : n === 'next' ? ply + 1 : g.moves.length); });
  $('#mv').onclick = e => { const b = e.target.closest('.mv'); if (b && !guess) { stopAuto(); go(+b.dataset.p); } };
  $('#flip').onclick = () => { white = !white; board.flip(white); draw(); };
  const stopAuto = () => { clearInterval(autoT); autoT = 0; $('#auto').innerHTML = I('run'); };
  $('#auto').onclick = () => { if (autoT) return stopAuto(); if (guess) return; $('#auto').innerHTML = I('pause'); autoT = setInterval(() => { if (my !== inst || ply >= g.moves.length) return stopAuto(); go(ply + 1); }, 1400); };
  const startGuess = side => { stopAuto(); white = side === 'w'; board.flip(white); guess = { side, score: 0, max: 0 }; ply = 0; $('#lines').innerHTML = '<p class="muted small">Hidden while you guess.</p>'; ebar.hidden = true; draw(); autoOther(); };
  $('#gw').onclick = () => startGuess('w'); $('#gb').onclick = () => startGuess('b');
  function autoOther() { if (!guess || ply >= g.moves.length || turn(fen()) === guess.side) return draw(); setTimeout(() => { if (my !== inst || !guess) return; ply++; draw(); autoOther(); }, 700); }
  async function onGuess(m) {
    if (!guess) return; const f = fen(), r = apply(f, m); if (!r) return;
    const gm = g.moves[ply]; guess.max++; board.set(r.fen, { last: r, white, interactive: false });
    let msg;
    if (r.uci === gm.uci) { guess.score += 2; msg = `<span class="good">Exact! ${esc(gm.san)} is what was played. +2</span>`; }
    else {
      $('#st').textContent = 'Comparing with the engine…';
      try { const [a, b] = await Promise.all([judgeMove(f, r.uci), judgeMove(f, gm.uci)]); const diff = wpFor(b.after, guess.side) - wpFor(a.after, guess.side);
        if (diff <= 4) { guess.score += 1; msg = `<span class="good">${esc(r.san)} is about as good (${fmtScore(a.after)}). They played <b>${esc(gm.san)}</b>. +1</span>`; }
        else msg = `<span class="bad">${esc(r.san)} (${fmtScore(a.after)}). They played <b>${esc(gm.san)}</b> (${fmtScore(b.after)}).</span>`; }
      catch (e) { msg = `They played <b>${esc(gm.san)}</b>.`; }
    }
    if (my !== inst) return;
    ply++; draw(); $('#mvnote').innerHTML = `<p>${msg}</p>`;
    const best = get('guess', {}); const key = g.classicId || g.white + g.black + g.moves.length; best[key] = Math.max(best[key] || 0, guess.score); set('guess', best);
    autoOther();
  }
  $('#pfh').onclick = () => { S.pl = newPlay(fen(), turn(fen()), `${g.white} – ${g.black}, move ${Math.ceil((ply + 1) / 2)}`); location.hash = 'board'; };
  $('#full').onclick = async () => {
    const b = $('#full'); b.disabled = true;
    await G.analyseGame(g, (p, n) => { if (my === inst) b.textContent = `Analysing ${p}/${n}…`; }, () => my !== inst);
    if (my === inst) { g._cls = null; b.textContent = 'Analysed'; draw(); }
  };
  $('#back').onclick = () => location.hash = 'masters';
  draw(); analyseHere();
  cleanup = () => { clearInterval(autoT); };
}
function movesList(g, cur, marks = {}) {
  const c = new Chess(g.startFen); let n = c.moveNumber(), w = c.turn() === 'w', h = '';
  g.moves.forEach((m, i) => { if (w) h += `<span class="mn">${n}.</span>`; else if (i === 0) h += `<span class="mn">${n}…</span>`;
    h += `<button class="mv ${i + 1 === cur ? 'on' : ''}" data-p="${i + 1}">${marks[i] && !['good', 'excellent'].includes(marks[i]) ? badgeHTML(marks[i], false) : ''}${esc(m.san)}</button>`; if (!w) n++; w = !w; });
  return h;
}

// =====================================================================
// PLAY IT OUT vs Stockfish (from any puzzle / master position) with move-by-move analysis
// =====================================================================
function newPlay(fen, me, label) { const r = P.profile().rating; return { start: fen, fen, me, label, hist: [fen], moves: [], notes: [], level: Math.min(3200, r + 1000), over: false, showEval: false, guide: get('guide', true), tc: get('tc', '5+3'), undos: 0 }; }
const TCS = [['none', 'No clock'], ['3+2', '3 + 2'], ['5+3', '5 + 3'], ['10+5', '10 + 5']];
function viewPlay() {
  const g = S.pl; if (!g) { location.hash = 'play'; return; }
  const my = inst; let tok = 0, gseq = 0;
  const started = () => g.moves.length > 0;
  if (!g.clock && g.tc !== 'none') { const [m, inc] = g.tc.split('+').map(Number); g.clock = { w: m * 60000, b: m * 60000, inc: inc * 1000, run: null, ts: 0 }; }
  main.innerHTML = `<div class="split"><div class="left">${stageHTML()}
      <div class="nav"><button id="undo" aria-label="Undo">${I('undo')}Undo</button><button id="gd" aria-label="Guide">${I('guide')}Guide</button><button id="ev" aria-label="Evaluation bar">${I('evalbar')}Eval</button><button id="fl" aria-label="Turn the board">${I('flip')}</button></div></div>
    <div class="side"><p class="mvno">Move <b id="mvno">1</b></p>
    <p class="small muted">${g.phase ? `<b>${Pos.PHASES[g.phase].name}</b> · ` : 'From '}${esc(g.label)}</p>${g.goal ? `<p class="goal">${esc(g.goal)}</p>` : ''}
    <div id="setup"><div class="chips" id="lv">${opponents(g.phase).concat([['full', 3200, 'Full strength']]).map(([, v, n]) => [v, `${n}${v < 3200 ? ' ' + v : ''}`]).filter((x, i, a) => a.findIndex(y => y[0] === x[0]) === i).map(([v, t]) => `<button class="chip ${g.level === v ? 'on' : ''}" data-v="${v}">${t}</button>`).join('')}</div>
      <div class="chips" id="tc">${TCS.map(([k, t]) => `<button class="chip ${g.tc === k ? 'on' : ''}" data-v="${k}">${t}</button>`).join('')}</div></div>
    <p id="st" class="st"></p><div class="row" id="acts"></div><div id="gtip" class="small muted"></div><h3>Every move, analysed</h3><div id="notes"></div></div></div>`;
  const board = new Board($('.bd'), { onMove: m => userMove(m), canMove: c => c === g.me, onSelect: sq => guide(sq), onHover: sq => guide(sq) }), ebar = $('.ebar');
  $$('#lv .chip').forEach(b => b.onclick = () => { if (started()) return; g.level = +b.dataset.v; route(); });
  $$('#tc .chip').forEach(b => b.onclick = () => { if (started()) return; g.tc = b.dataset.v; set('tc', g.tc); g.clock = null; route(); });
  const renderNotes = () => { if (my === inst) $('#notes').innerHTML = g.notes.length ? g.notes.slice().reverse().map(noteHTML).join('') : '<p class="muted small">Each of your moves gets an icon: !! brilliant, ! great, ★ best, 📖 book … ?? blunder.</p>'; };
  // ---------- guide: own hanging pieces + safe / risky / danger squares ----------
  let scores = null;
  function baseTints() {
    const t = {};
    if (g.guide && !g.over && turn(g.fen) === g.me) for (const sq of hangingSquares(g.fen, g.me)) t[sq] = 'hang';
    return t;
  }
  function staticTints(sq) {
    const c = new Chess(g.fen), t = baseTints();
    for (const m of c.moves({ square: sq, verbose: true })) {
      const a = new Chess(g.fen); a.move(m.lan);
      t[m.to] = a.isCheckmate() ? 'safe' : (enPrise(a, m.to, g.me) && (m.captured ? 0 : 1) || isSacrifice(g.fen, m.lan)) ? 'danger' : 'maybe';
    }
    return t;
  }
  function engineTints(sq) {
    if (!scores) return null;
    const c = new Chess(g.fen), t = baseTints(), vals = Object.values(scores).map(v => wpFor(v, g.me)), best = Math.max(...vals);
    for (const m of c.moves({ square: sq, verbose: true })) {
      const sc = scores[m.lan]; if (!sc) { t[m.to] = 'maybe'; continue; }
      const loss = best - wpFor(sc, g.me); t[m.to] = loss < 4 ? 'safe' : loss < 14 ? 'risky' : 'danger';
    }
    return t;
  }
  let gsel = null;
  function guide(sq) {
    gsel = sq;
    if (!g.guide || g.over || turn(g.fen) !== g.me) return;
    if (!sq) { board.setOverlay({ tints: baseTints() }); $('#gtip').textContent = ''; return; }
    const et = engineTints(sq);
    board.setOverlay({ tints: et || staticTints(sq) });
    $('#gtip').innerHTML = et ? '<span class="key k-safe"></span> safe <span class="key k-risky"></span> risky <span class="key k-danger"></span> loses material or the game' : 'Quick check… <span class="key k-danger"></span> = the piece can be taken';
  }
  async function computeGuide() {
    scores = null; if (!g.guide || g.over || turn(g.fen) !== g.me) return;
    const seq = ++gseq, fen0 = g.fen, ucis = new Chess(fen0).moves({ verbose: true }).map(m => m.lan);
    try { const sc = await engine.scoreMoves(fen0, ucis, { depth: 8, isStale: () => seq !== gseq || g.fen !== fen0 }); if (seq !== gseq || g.fen !== fen0 || my !== inst) return; scores = sc; if (gsel) guide(gsel); } catch (e) { }
  }
  // ---------- clock ----------
  const myLabel = () => `You, ${colName(g.me)}`, oppLabel = () => `Stockfish ${g.level >= 3200 ? 'full strength' : g.level}, ${colName(g.me === 'w' ? 'b' : 'w')}`;
  function clockTick() {
    if (!g.clock) { clocks('', ''); return; }
    const k = g.clock, now = Date.now(), live = c => k[c] - (k.run === c && !g.over ? now - k.ts : 0);
    const opp = g.me === 'w' ? 'b' : 'w';
    clocks(fmtClock(live(opp)), fmtClock(live(g.me)), k.run === opp ? 'top' : k.run === g.me ? 'bot' : '');
    if (!g.over && k.run && live(k.run) <= 0) { k[k.run] = 0; finish(k.run !== g.me, false, k.run === g.me ? 'You lost on time' : 'Stockfish lost on time'); }
  }
  function switchClock(justMoved) {
    const k = g.clock; if (!k || g.over) return; const now = Date.now();
    if (k.run === justMoved) { k[justMoved] -= now - k.ts; k[justMoved] += k.inc; }
    k.run = justMoved === 'w' ? 'b' : 'w'; k.ts = now;
  }
  // Tenths are only shown under 20 s, so tick slowly until then (battery).
  let timer = 0;
  const loop = () => { if (my !== inst || !board.el.isConnected) return; clockTick(); const k = g.clock; timer = setTimeout(loop, !k || !k.run || g.over ? 1000 : k[k.run] - (Date.now() - k.ts) < 21000 ? 100 : 250); };
  loop();
  // ---------- drawing ----------
  function draw(msg) {
    board.set(g.fen, { last: g.last, white: (g.me === 'w') !== !!g.flipped, interactive: !g.over && !g.thinking && turn(g.fen) === g.me, badge: g.badge, tints: baseTints(), sound: true });
    labels(oppLabel(), myLabel()); clockTick();
    $('#mvno').textContent = new Chess(g.fen).moveNumber();
    ebar.hidden = !g.showEval && !g.over;
    $('#setup').hidden = started();
    $('#st').innerHTML = msg || (g.over ? `<b>${esc(g.text)}</b>${g.acc != null ? ` · your accuracy ${g.acc}%` : ''}${g.undos ? ` · ${g.undos} undo${g.undos > 1 ? 's' : ''}` : ''}` : g.thinking ? 'Stockfish is thinking…' : 'Your move' + (g.guide ? ' — tap a piece to see safe squares' : ''));
    $('#acts').innerHTML = g.over ? (g.spar ? '<button class="btn green" id="cont">Continue training</button>' : g.phase ? '<button class="btn green" id="nextp">New position</button>' : '') + `<button class="btn ${g.phase ? '' : 'green'}" id="again">Play again</button><button class="btn" id="bk">${g.phase ? 'Play menu' : 'Back to puzzles'}</button>` : '<button class="btn ghost danger" id="res">Resign</button>';
    const on = (id, f) => { const e = $('#' + id); if (e) e.onclick = f; };
    on('again', () => { S.pl = { ...newPlay(g.start, g.me, g.label), level: g.level, tc: g.tc, phase: g.phase, goal: g.goal, spar: g.spar }; route(); });
    on('cont', () => { Coach.advance(); coachGo(); }); on('nextp', () => { const p = Pos.position(g.phase, S.ph.kind, P.profile().rating); if (p) { playPosition(p); route(); } });
    on('bk', () => { location.hash = g.phase ? 'play' : 'solve'; });
    on('res', () => finish(false, false, 'You resigned'));
    $('#gd').classList.toggle('on', g.guide); $('#ev').classList.toggle('on', g.showEval);
    $('#undo').disabled = g.over || g.moves.length < 1 || (g.moves.length < 2 && turn(g.start) !== g.me && !g.thinking);
    renderNotes();
  }
  async function evalNow() { try { const r = await engine.analyse(g.fen, { multipv: 1, depth: 12 }); if (my === inst && r.lines[0]) setEval(ebar, r.lines[0], g.me === 'w'); } catch (e) { } }
  function push(r) { g.fen = r.fen; g.last = r; g.moves.push(r.uci); g.hist.push(r.fen); }
  function userMove(m) {
    if (g.over || g.thinking || turn(g.fen) !== g.me) return;
    const before = g.fen, r = apply(before, m); if (!r) return;
    gseq++; engine.local.stopTag('guide'); scores = null;
    push(r); switchClock(g.me); g.badge = null;
    const n = { san: `${new Chess(before).moveNumber()}${g.me === 'w' ? '.' : '…'} ${r.san}`, uci: r.uci, fenBefore: before, fenAfter: r.fen, side: g.me, ply: g.moves.length };
    g.notes.push(n);
    analyseInto(g.notes, g.notes.length - 1, () => { renderNotes(); if (n.j && n.j.cls && g.notes.includes(n) && my === inst) { g.badge = { sq: n.uci.slice(2, 4), cls: n.j.cls }; board.setOverlay({ badge: g.badge }); if (['brilliant', 'great'].includes(n.j.cls)) toast(`${badgeHTML(n.j.cls, false)} ${badgeName(n.j.cls)}!`); } if (g.over) summary(); });
    if (!end()) engineMove(); // draws the move itself
  }
  async function engineMove() {
    const t = ++tok; g.thinking = true; draw();
    const k = g.clock, cap = k ? Math.max(100, Math.min(3000, (k[g.me === 'w' ? 'b' : 'w'] / 30) + k.inc * 0.6)) : null;
    let mv; try { mv = await engine.play(g.fen, g.level >= 3200 ? 3200 : g.level, cap); } catch (e) { g.thinking = false; draw('The engine could not start in this browser.'); return; }
    if (t !== tok || my !== inst || S.pl !== g || g.over) return;
    g.thinking = false; const r = apply(g.fen, mv); if (!r) return; push(r); switchClock(g.me === 'w' ? 'b' : 'w');
    if (!end()) { draw(); if (g.showEval) evalNow(); computeGuide(); }
  }
  function undo() {
    if (g.over || !g.moves.length) return;
    tok++; g.thinking = false; gseq++; engine.local.stopTag('guide');
    const pop = () => { g.moves.pop(); g.hist.pop(); g.fen = g.hist[g.hist.length - 1]; };
    if (turn(g.fen) === g.me) pop();           // take back the engine's reply…
    if (g.moves.length && turn(g.fen) !== g.me) pop(); // …and your move
    while (g.notes.length && g.notes[g.notes.length - 1].ply > g.moves.length) g.notes.pop();
    g.last = g.moves.length ? { from: g.moves[g.moves.length - 1].slice(0, 2), to: g.moves[g.moves.length - 1].slice(2, 4) } : null;
    g.badge = null; g.undos++;
    if (g.clock) { g.clock.run = turn(g.fen); g.clock.ts = Date.now(); }
    draw(); if (turn(g.fen) !== g.me) engineMove(); else computeGuide();
  }
  function end() {
    const c = new Chess(g.fen);
    if (c.isCheckmate()) { finish(c.turn() !== g.me, false, c.turn() !== g.me ? 'Checkmate — you beat Stockfish!' : 'Checkmate — Stockfish wins'); return true; }
    if (c.isDraw()) { finish(false, true, c.isStalemate() ? 'Stalemate — draw' : 'Draw'); return true; }
    return false;
  }
  function summary() { const done = g.notes.filter(n => n.j && n.j.cls && n.j.lossWp != null); if (!done.length) return; g.acc = Math.round(done.reduce((s, n) => s + Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * n.j.lossWp) - 3.1669)), 0) / done.length); if (my === inst) draw();
    // Once every move is judged: update how well each part of the game went, and turn the worst mistakes into puzzles.
    if (g.over && !g.learned && g.notes.every(n => n.j)) { g.learned = true; Pos.recordMoves(g.notes); Coach.mine(g.notes, async f => (await engine.analyse(f, { multipv: 2 })).lines, (a, b, side) => wpFor(a, side) - wpFor(b, side)).then(k => { if (k) toast(`Coach: ${k} mistake${k > 1 ? 's' : ''} from this game became ${k > 1 ? 'puzzles' : 'a puzzle'} for you`, 3500); }).catch(() => { }); } }
  function finish(win, draw_, text) {
    if (g.over) return;
    if (g.clock && g.clock.run) { g.clock[g.clock.run] -= Date.now() - g.clock.ts; g.clock.run = null; }
    g.over = true; g.thinking = false; g.text = text; tok++; gseq++;
    const s = get('playstats', { w: 0, d: 0, l: 0, acc: [] }); s[win ? 'w' : draw_ ? 'd' : 'l']++; set('playstats', s);
    if (g.phase && (g.moves.length > 1 || win)) { const clean = win && !g.undos; Pos.recordGame(g.phase, clean, draw_ || (win && !clean)); if (g.spar) Coach.gameDone(g, { win, draw: draw_ }); }
    summary(); draw(); evalNow();
    if (win) toast('You beat Stockfish', 3500);
    setTimeout(() => { if (g.acc != null) { const s2 = get('playstats', { w: 0, d: 0, l: 0, acc: [] }); s2.acc = (s2.acc || []).concat(g.acc).slice(-30); set('playstats', s2); } }, 4000);
  }
  $('#undo').onclick = undo;
  $('#gd').onclick = () => { g.guide = !g.guide; set('guide', g.guide); draw(); if (g.guide) computeGuide(); toast(g.guide ? 'Guide on: red = danger, green = safe' : 'Guide off'); };
  $('#ev').onclick = () => { g.showEval = !g.showEval; draw(); if (g.showEval) evalNow(); };
  $('#fl').onclick = () => { g.flipped = !g.flipped; draw(); };
  draw();
  if (!g.over && turn(g.fen) !== g.me) { if (g.clock && !g.clock.run) { g.clock.run = turn(g.fen); g.clock.ts = Date.now(); } engineMove(); }
  else { if (g.clock && !g.clock.run && started()) { g.clock.run = g.me; g.clock.ts = Date.now(); } computeGuide(); }
  cleanup = () => { tok++; gseq++; clearTimeout(timer); };
}

// =====================================================================
// PROGRESS: stage ladder + review of strengths and weaknesses
// =====================================================================
function viewProgress() {
  const pr = P.profile(), st = P.stageOf(pr.rating), ps = get('playstats', { w: 0, d: 0, l: 0, acc: [] }), done = get('lessonsDone', {}), need = Coach.needs();
  const th = Object.entries(pr.themes).filter(([k]) => !['short', 'long', 'veryLong', 'oneMove', 'advantage', 'crushing', 'equality', 'master', 'masterVsMaster', 'superGM'].includes(k)).sort((a, b) => b[1].n - a[1].n);
  const known = need.filter(x => x.n >= 3).sort((a, b) => a.d - b.d), fresh = need.filter(x => x.n < 3), h = pr.hist, W = 300, H = 70, pct = v => Math.round(v.ok / v.n * 100) + '%';
  let spark = '';
  if (h.length > 1) { const lo = Math.min(...h.map(x => x[1])) - 20, hi = Math.max(...h.map(x => x[1])) + 20; spark = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" class="spark" role="img" aria-label="Rating over time"><polyline points="${h.map((x, i) => `${(i / (h.length - 1) * W).toFixed(1)},${(H - (x[1] - lo) / (hi - lo) * H).toFixed(1)}`).join(' ')}"/></svg>`; }
  main.innerHTML = `<a class="lnk back" href="#puzzles">${I('back')}Puzzles</a>
    <div class="prog"><div><h1>${st.name} stage</h1><p class="muted">${st.n < 6 ? `${st.max + 1 - pr.rating} points to the ${P.STAGES[st.n].name} stage` : 'The top stage'}</p></div><div class="num" aria-label="Puzzle rating ${pr.rating}">${pr.rating}</div></div>
    <div class="climb" aria-hidden="true">${P.STAGES.map(s => `<div class="${s.n === st.n ? 'on' : s.n < st.n ? 'past' : ''}">${piece(STAGE_PC[s.n])}<i style="height:${6 + s.n * 7}px"></i>${s.min}</div>`).join('')}</div>
    ${spark ? `<section class="card">${spark}</section>` : ''}
    <section class="card"><h2>Skills</h2><p class="muted small">Weakest first. Tap one to train it.</p>${skillRows(known.slice(0, 5), pr.rating)}${known.length ? `<details><summary>All ${need.length} skills</summary>${skillRows(known.slice(5).concat(fresh), pr.rating)}</details>` : skillRows(fresh, pr.rating)}</section>
    <div class="tiles"><div><b>${pr.n}</b><span>rated puzzles</span></div><div><b>${pr.n ? pct(pr) : '0%'}</b><span>solved</span></div><div><b>${ps.w}-${ps.d}-${ps.l}</b><span>won, drawn, lost</span></div><div><b>${Object.keys(done).length} of ${LESSONS.length}</b><span>lessons done</span></div></div>
    <section class="card">${th.length ? `<details><summary>Results by theme</summary><table><thead><tr><th>Theme</th><th class="n">Tried</th><th class="n">Solved</th></tr></thead><tbody>${th.map(([k, v]) => `<tr><td>${esc(P.tname(k))}</td><td class="n">${v.n}</td><td class="n">${pct(v)}</td></tr>`).join('')}</tbody></table></details>` : ''}
      <details><summary>Change my level</summary><div class="chips">${P.STAGES.map(s => `<button class="chip" data-st="${s.n}">${s.name} ${s.min}</button>`).join('')}</div></details></section>`;
  $$('.srow').forEach(b => b.onclick = async () => { await Coach.load().catch(() => { }); Coach.quit(); Coach.start({ long: false, focus: b.dataset.k }); coachGo(); });
  $$('[data-st]').forEach(b => b.onclick = () => { const s = P.STAGES[+b.dataset.st - 1], p2 = P.profile(); p2.rating = s.min + 100; p2.challenge = 0; p2.started = true; P.saveProfile(p2); S.pz = null; route(); toast(`Level set to ${s.name}, ${s.min + 100}`); });
}

// =====================================================================
// SETTINGS sheet
// =====================================================================
let installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
function openSheet() {
  const s = settings(), ios = /iphone|ipad|ipod/i.test(navigator.userAgent), standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  $('#sheet').innerHTML = `<div class="sh" role="dialog" aria-modal="true" aria-label="Settings"><div class="row sp"><h2>Settings</h2><button class="x" id="close" aria-label="Close">${I('close')}</button></div>
    ${standalone ? '' : `<h3>Install</h3>${installEvt ? '<button class="btn green" id="inst">Install ChessMate AI</button>' : `<p class="muted small">${ios ? 'In Safari, tap Share, then Add to Home Screen.' : 'Open the browser menu, then Install app.'}</p>`}`}
    <h3>Sound</h3><div class="seg" id="snd"><button data-v="1" class="${soundOn() ? 'on' : ''}">On</button><button data-v="" class="${soundOn() ? '' : 'on'}">Off</button></div>
    <h3>Engine</h3><div class="seg" id="em">${[['auto', 'Auto', 'cloud first'], ['cloud', 'Cloud', 'saves battery'], ['device', 'Phone', 'fully offline']].map(([k, a, b]) => `<button data-v="${k}" class="${s.engineMode === k ? 'on' : ''}">${a}<small>${b}</small></button>`).join('')}</div>
    <h3>Analysis depth</h3><div class="seg" id="dp">${[[12, 'Fast', s.depth < 14], [14, 'Balanced', s.depth >= 14 && s.depth < 18], [20, 'Deep', s.depth >= 18]].map(([v, n, on]) => `<button data-v="${v}" class="${on ? 'on' : ''}">${n}<small>depth ${v}</small></button>`).join('')}</div>
    <section id="ai"></section>
    <h3>Offline puzzles</h3><p class="muted small" id="offst">${Coach.packSize() || 'All'} built-in puzzles work offline. ${P.queue().length} more downloaded.</p><button class="btn" id="dl">Download 30 new puzzles</button>
    <h3>Your progress</h3><p class="muted small">Saved only on this device. Back it up before you change phones.</p><div class="row"><button class="btn" id="bak">Back up</button><button class="btn" id="res0">Restore</button><button class="btn ghost danger" id="reset">Reset</button><input type="file" id="resf" accept="application/json,.json" hidden></div>
    <h3>Share</h3><div class="share"><img src="docs/qr.png" width="112" height="112" alt="QR code for the app"><div><p class="muted small">Scan to open it on another phone.</p><button class="btn" id="copy">Copy link</button></div></div>
    <h3>About</h3><p class="muted small">ChessMate AI ${self.APP.v}. Free, no account, no ads, no tracking. Positions are sent to Lichess for cloud analysis unless the engine is set to Phone.</p>
    <p class="muted small">Puzzles from <a href="https://database.lichess.org/#puzzles" target="_blank" rel="noopener">Lichess</a> (CC0) and the Chess.com public API. Engine: <a href="https://github.com/official-stockfish/Stockfish" target="_blank" rel="noopener">Stockfish 19</a> (GPLv3). Pieces: cburnett (CC BY-SA 3.0). <a href="https://github.com/bibek-cse/chessmate" target="_blank" rel="noopener">Source code</a></p></div>`;
  const sheet = $('#sheet'); sheet.hidden = false; aiCard(inst);
  const close = () => { sheet.hidden = true; sheet.innerHTML = ''; $('#gear').focus({ preventScroll: true }); };
  $('#close').onclick = close; sheet.onclick = e => { if (e.target === sheet) close(); }; openSheet.close = close; $('#close').focus({ preventScroll: true });
  const mark = (id, b) => $$(`#${id} button`).forEach(x => x.classList.toggle('on', x === b));
  const seg = (id, fn) => $$(`#${id} button`).forEach(b => b.onclick = () => { fn(b.dataset.v); mark(id, b); });
  seg('snd', v => setSound(!!v)); seg('em', v => set('settings', { ...settings(), engineMode: v })); seg('dp', v => set('settings', { ...settings(), depth: +v }));
  const ib = $('#inst'); if (ib) ib.onclick = async () => { installEvt.prompt(); await installEvt.userChoice; installEvt = null; openSheet(); };
  $('#dl').onclick = async () => {
    const b = $('#dl'), say = t => { const e = $('#offst'); if (e) e.textContent = t; }; b.disabled = true; const n0 = P.queue().length;
    try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { }
    await P.fill({ ...S.pzo, src: 'lichess', mode: 'new' }, n0 + 30, () => say(`Downloading. ${P.queue().length - n0} of 30 so far.`));
    b.disabled = false; const got = P.queue().length - n0; say(got ? `${got} new puzzles saved for offline.` : 'No puzzles downloaded. Check your connection, or wait a minute and try again.');
  };
  $('#bak').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([backup()], { type: 'application/json' })); a.download = 'chessmate-ai-progress.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  $('#res0').onclick = () => $('#resf').click();
  $('#resf').onchange = async e => { const f = e.target.files[0]; if (!f) return; if (restore(await f.text())) location.reload(); else toast('That file is not a ChessMate AI backup.'); };
  $('#copy').onclick = async () => { const u = location.href.split('#')[0].replace(/index\.html$/, ''); try { await navigator.clipboard.writeText(u); toast('Link copied'); } catch (e) { toast(esc(u)); } };
  $('#reset').onclick = e => { const b = e.currentTarget; if (!b.dataset.arm) { b.dataset.arm = 1; b.textContent = 'Tap again to delete all progress'; return; } wipe(); location.hash = ''; location.reload(); };
}

// =====================================================================
// router
// =====================================================================
const VIEWS = { puzzles: viewHome, solve: viewSolve, play: viewPlayHub, board: viewPlay, lesson: viewLesson, masters: viewMasters, game: viewGame, progress: viewProgress, learn: viewPlayHub };
const TAB = { solve: 'puzzles', progress: 'puzzles', learn: 'play', board: 'play', lesson: 'play', masters: 'play', game: 'play' };
function route() {
  if (cleanup) { try { cleanup(); } catch (e) { } cleanup = null; }
  inst++; document.body.classList.remove('pfull');
  const v = (location.hash || '#puzzles').slice(1), f = VIEWS[v] || viewHome, tab = TAB[v] || (VIEWS[v] ? v : 'puzzles');
  $$('#tabs a').forEach(a => { const on = a.getAttribute('href') === '#' + tab; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  document.title = `${{ puzzles: 'Puzzles', solve: 'Puzzle', play: 'Play', board: 'Game', lesson: 'Lesson', masters: 'Master games', game: 'Master game', progress: 'Progress' }[v] || 'Chess puzzles'} | ChessMate AI`;
  try { f(); } catch (e) { console.error(e); main.innerHTML = `<section class="card"><h2>This screen could not open</h2><p class="muted">Your progress is safe. Reload the app to continue. (${esc(e.message)})</p><button class="btn green">Reload</button></section>`; const rb = $('main button'); if (rb) rb.onclick = () => { location.hash = ''; location.reload(); }; }
  window.scrollTo(0, 0); header();
}
window.addEventListener('hashchange', route);
window.addEventListener('online', () => { if (location.hash === '#solve' && !S.pz) route(); });
$('#gear').innerHTML = I('gear'); $('#gear').onclick = openSheet;
$('#tabs a[href="#puzzles"]').insertAdjacentHTML('afterbegin', I('puzzle')); $('#tabs a[href="#play"]').insertAdjacentHTML('afterbegin', I('play'));
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller; let told = false;
  navigator.serviceWorker.register('sw.js').then(r => { document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => { }); }); }).catch(() => { });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had || told) return; told = true; toast('A new version is ready. <button id="upd">Reload</button>', 15000); $('#upd').onclick = () => location.reload(); });
}
document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; const m = $('#more'); if (!$('#sheet').hidden) openSheet.close(); else if (m) m.hidden = true; });
route();
Coach.load().then(() => { const h = location.hash || '#puzzles'; if (h === '#puzzles' || h === '#play' || (h === '#solve' && !S.pz)) route(); }).catch(() => { });
