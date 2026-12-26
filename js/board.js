// Phone-first board: animated pieces, finger drag, tap-to-move, arrows, coloured guide squares, move badges.
import { Chess } from './chess.js';

const FILES = 'abcdefgh';
const BADGE = {
  brilliant: ['!!', 'Brilliant'], great: ['!', 'Great move'], best: ['★', 'Best move'], excellent: ['<svg viewBox="0 0 24 24"><path d="M2 21h3V10H2v11zm20-10a2 2 0 0 0-2-2h-6.3l1-4.6v-.3a1.5 1.5 0 0 0-.4-1L13.2 2 7.6 7.6c-.4.4-.6.9-.6 1.4V19a2 2 0 0 0 2 2h9c.8 0 1.5-.5 1.8-1.2l3-7.1c.1-.2.2-.5.2-.7v-1z" fill="currentColor"/></svg>', 'Excellent'],
  good: ['✓', 'Good'], book: ['<svg viewBox="0 0 24 24"><path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v16H6.5a1.5 1.5 0 0 0 0 3H20v1H6.5A2.5 2.5 0 0 1 4 19.5v-15z" fill="currentColor"/></svg>', 'Book move'],
  inacc: ['?!', 'Inaccuracy'], mistake: ['?', 'Mistake'], blunder: ['??', 'Blunder'], miss: ['✕', 'Miss'], forced: ['→', 'Forced'],
};
export const badgeHTML = (cls, title = true) => BADGE[cls] ? `<span class="bdg b-${cls}"${title ? ` title="${BADGE[cls][1]}"` : ''}>${BADGE[cls][0]}</span>` : '';
export const badgeName = cls => BADGE[cls] ? BADGE[cls][1] : '';
let audio = null, quiet = 0;
const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const SLIDE = 200; // ms, same as .pcs .pc transition in app.css
// Runs after the next frame is on screen, so sound never delays the animation. The audio device is released when silent (battery).
const tick = capture => requestAnimationFrame(() => setTimeout(() => beep(capture), 0));
function beep(capture) {
  try { navigator.vibrate && navigator.vibrate(capture ? 18 : 8); } catch (e) { }
  try {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    clearTimeout(quiet); quiet = setTimeout(() => audio.suspend(), 1500);
    const o = audio.createOscillator(), g = audio.createGain(); o.type = 'triangle'; o.frequency.value = capture ? 220 : 330;
    g.gain.setValueAtTime(0.0001, audio.currentTime); g.gain.exponentialRampToValueAtTime(0.18, audio.currentTime + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.09);
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.1);
  } catch (e) { }
}
export function setSound(on) { try { localStorage.setItem('cm_sound', on ? '1' : '0'); } catch (e) { } }
export const soundOn = () => { try { return localStorage.getItem('cm_sound') !== '0'; } catch (e) { return true; } };

export class Board {
  constructor(el, opts = {}) {
    this.el = el; this.opts = opts; this.white = true; this.fen = new Chess().fen();
    this.sel = null; this.arrows = []; this.last = null; this.interactive = true; this.marks = {}; this.tints = {}; this.badge = null;
    this.pieces = {}; // square -> {el, code}
    this.over = null; this.promoted = null;
    el.classList.add('board');
    el.innerHTML = '<div class="sqs"></div><div class="pcs"></div><svg class="arrows" viewBox="0 0 8 8"><defs>' +
      ['g', 'r', 'b', 'a'].map(c => `<marker id="ah-${c}" markerWidth="3" markerHeight="3" refX="1.6" refY="1.5" orient="auto"><path d="M0,0 L3,1.5 L0,3z" class="ah-${c}"/></marker>`).join('') +
      '</defs><g></g></svg><div class="bdgs"></div><div class="promo" hidden></div>';
    this.sqEl = el.querySelector('.sqs'); this.pcEl = el.querySelector('.pcs'); this.svg = el.querySelector('svg g');
    this.bdgEl = el.querySelector('.bdgs'); this.promo = el.querySelector('.promo');
    this.build();
    el.addEventListener('pointerdown', e => this.down(e));
    el.addEventListener('pointermove', e => this.move(e));
    el.addEventListener('pointerup', e => this.up(e));
    el.addEventListener('pointercancel', () => this.cancelDrag());
    el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !this.drag) this.hover(null); });
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
  // One parsed position per FEN, shared by every lookup below (read-only: never call .move() on it).
  pos() { if (this._fen !== this.fen) { this._pos = new Chess(this.fen); this._fen = this.fen; } return this._pos; }
  at(sq, extra = '') { const [x, y] = this.xy(sq); return `translate(${x * 100}%,${y * 100}%)${extra}`; }
  xy(sq) { const f = FILES.indexOf(sq[0]), r = +sq[1] - 1; return this.white ? [f, 7 - r] : [7 - f, r]; }
  build() {
    let h = '';
    for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) {
      const f = this.white ? col : 7 - col, r = this.white ? 7 - row : row, n = FILES[f] + (r + 1);
      h += `<div class="sq ${(f + r) % 2 ? 'l' : 'd'}" data-sq="${n}">` + (col === 0 ? `<i class="rk">${r + 1}</i>` : '') + (row === 7 ? `<i class="fl">${FILES[f]}</i>` : '') + '</div>';
    }
    this.sqEl.innerHTML = h; this.cells = {}; this.state = {}; for (const c of this.sqEl.children) this.cells[c.dataset.sq] = c;
    this.pcEl.innerHTML = ''; this.pieces = {};
  }
  flip(white) { if (white === undefined) white = !this.white; if (white !== this.white) { this.white = white; this.build(); this.render(false); } }
  set(fen, o = {}) {
    const prevFen = this.fen;
    this.fen = fen; this.last = o.last || null; this.arrows = o.arrows || []; this.marks = o.marks || {}; this.tints = o.tints || {};
    this.badge = o.badge || null; this.interactive = o.interactive !== false;
    let rebuilt = false;
    if (o.white !== undefined && o.white !== this.white) { this.white = o.white; this.build(); rebuilt = true; }
    this.sel = null; this.promo.hidden = true;
    this.render(!rebuilt && o.animate !== false);
    if (o.sound && prevFen !== fen && soundOn()) tick(!!(o.last && o.last.captured) || /x/.test((o.last && o.last.san) || ''));
  }
  setOverlay(o = {}) { if ('tints' in o) this.tints = o.tints || {}; if ('arrows' in o) this.arrows = o.arrows || []; if ('badge' in o) this.badge = o.badge; this.renderSquares(); this.renderArrows(); this.renderBadge(); }
  render(animate = true) { this.renderSquares(); this.renderPieces(animate); this.renderArrows(); this.renderBadge(); }
  renderSquares() {
    const c = this.pos(), check = c.inCheck() ? c.turn() : null, L = this.last;
    const dests = new Set(this.sel ? c.moves({ square: this.sel, verbose: true }).map(m => m.to) : []);
    for (const n in this.cells) {
      const p = c.get(n), mark = this.marks[n] || '', t = this.tints[n] || '';
      const cls = (L && (L.from === n || L.to === n) ? ' last' : '') + (this.sel === n ? ' sel' : '') + (dests.has(n) ? (p ? ' cap' : ' dest') : '') + (p && p.type === 'k' && p.color === check ? ' chk' : '');
      const key = cls + '|' + mark + '|' + t; if (this.state[n] === key) continue; // touch only squares that changed
      this.state[n] = key;
      const cell = this.cells[n]; cell.className = 'sq ' + (cell.classList.contains('l') ? 'l' : 'd') + cls;
      cell.dataset.mark = mark; cell.dataset.t = t;
    }
  }
  renderPieces(animate) {
    const want = {};
    for (const row of this.pos().board()) for (const p of row) if (p) want[p.square] = p.color + p.type;
    const old = this.pieces, keep = {}, free = [];
    // Promotion: the pawn itself travels to the last rank and is crowned there (and turns back into a pawn if the move is taken back).
    const u = (this.last && this.last.uci) || '', pf = u.slice(0, 2), pt = u.slice(2, 4), back = this.promoted;
    let crown = null;
    if (animate && u.length === 5 && old[pf] && old[pf].code[1] === 'p' && want[pt] && want[pt][0] === old[pf].code[0] && !want[pf]) { crown = old[pf]; this.promoted = { from: pf, to: pt }; }
    else if (animate && back && old[back.to] && !want[back.to] && want[back.from] === old[back.to].code[0] + 'p') {
      const el = old[back.to].el; el.className = 'pc ' + want[back.from]; keep[back.from] = { el, code: want[back.from] }; this.promoted = null;
    }
    for (const sq in old) {
      if (crown === old[sq] || (keep[back && back.from] && keep[back.from].el === old[sq].el)) continue;
      if (want[sq] === old[sq].code) keep[sq] = old[sq]; else free.push({ sq, ...old[sq] });
    }
    if (crown) { keep[pt] = { el: crown.el, code: want[pt] }; this.crown(crown.el, pf, pt, want[pt]); }
    for (const sq in want) {
      if (keep[sq]) continue;
      const code = want[sq], [x, y] = this.xy(sq);
      let best = null, bd = 99;
      if (animate) for (const f of free) { if (f.code !== code || f.used) continue; const [fx, fy] = this.xy(f.sq), d = Math.abs(fx - x) + Math.abs(fy - y); if (d < bd) { bd = d; best = f; } }
      let el;
      if (best) { el = best.el; best.used = true; }
      else { el = document.createElement('div'); el.className = 'pc ' + code; el.style.transform = this.at(sq); this.pcEl.appendChild(el); }
      keep[sq] = { el, code };
    }
    for (const sq in keep) { const { el } = keep[sq]; el.classList.remove('drag'); delete el.dataset.at; el.style.transform = this.at(sq); }
    for (const f of free) if (!f.used) { f.el.classList.add('gone'); setTimeout(() => f.el.remove(), 160); }
    this.pieces = keep;
  }
  // Slide the pawn, then swap it for the new piece with a small pop. Transform only, so the GPU does the work.
  crown(el, from, to, code) {
    const arrived = el.dataset.at === to; delete el.dataset.at;
    const swap = () => {
      if (!el.isConnected || !Object.values(this.pieces).some(p => p.el === el && p.code === code)) return; // taken back meanwhile
      el.className = 'pc ' + code;
      if (el.animate && !still() && this.pieces[to] && this.pieces[to].el === el) el.animate([{ transform: this.at(to, ' scale(.72)') }, { transform: this.at(to, ' scale(1.14)'), offset: .6 }, { transform: this.at(to) }], { duration: 200, easing: 'ease-out' });
    };
    if (still()) queueMicrotask(swap); else setTimeout(swap, arrived ? 0 : SLIDE - 20);
  }
  renderArrows() {
    this.svg.innerHTML = this.arrows.map(a => {
      const [x1, y1] = this.xy(a.from), [x2, y2] = this.xy(a.to);
      const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, k = (L - 0.32) / L;
      return `<line x1="${x1 + .5}" y1="${y1 + .5}" x2="${x1 + .5 + dx * k}" y2="${y1 + .5 + dy * k}" class="ar ar-${a.c || 'g'}" marker-end="url(#ah-${a.c || 'g'})"/>`;
    }).join('');
  }
  renderBadge() {
    if (!this.badge || !BADGE[this.badge.cls]) { this.bdgEl.innerHTML = ''; return; }
    const [x, y] = this.xy(this.badge.sq);
    this.bdgEl.innerHTML = `<div class="bpos" style="left:${(x + 1) * 12.5}%;top:${y * 12.5}%">${badgeHTML(this.badge.cls)}</div>`;
  }
  sqAt(e, r = this.el.getBoundingClientRect()) {
    const x = Math.floor((e.clientX - r.left) / r.width * 8), y = Math.floor((e.clientY - r.top) / r.height * 8);
    if (x < 0 || x > 7 || y < 0 || y > 7) return null;
    const f = this.white ? x : 7 - x, rk = this.white ? 7 - y : y; return FILES[f] + (rk + 1);
  }
  mine(sq) { const c = this.pos(), p = c.get(sq); return p && p.color === c.turn() && (!this.opts.canMove || this.opts.canMove(p.color)); }
  down(e) {
    if (!this.interactive || !this.promo.hidden) return;
    const sq = this.sqAt(e); if (!sq) return;
    if (this.sel && sq !== this.sel && this.tryMove(this.sel, sq)) return;
    if (this.mine(sq)) {
      const changed = this.sel !== sq; this.sel = sq; this.renderSquares();
      if (changed && this.opts.onSelect) this.opts.onSelect(sq);
      const p = this.pieces[sq]; if (!p) return;
      const r = this.el.getBoundingClientRect();
      this.drag = { from: sq, el: p.el, x0: e.clientX, y0: e.clientY, moved: false, r };
      try { this.el.setPointerCapture(e.pointerId); } catch (er) { }
    } else { if (this.sel) { this.sel = null; this.renderSquares(); this.opts.onSelect && this.opts.onSelect(null); } }
  }
  move(e) {
    const d = this.drag;
    if (!d) { if (e.pointerType === 'mouse') this.hover(this.sqAt(e)); return; }
    if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 6) return;
    d.moved = true; d.el.classList.add('drag');
    const s = d.r.width / 8; d.px = e.clientX - d.r.left - s / 2; d.py = e.clientY - d.r.top - s / 2; d.over = this.sqAt(e, d.r);
    if (!d.raf) d.raf = requestAnimationFrame(() => { d.raf = 0; d.el.style.transform = `translate(${d.px}px,${d.py}px) scale(1.12)`; this.mark(d.over); });
  }
  mark(sq) { if (sq === this.over) return; if (this.over) this.cells[this.over].classList.remove('over'); if (sq) this.cells[sq].classList.add('over'); this.over = sq; }
  up(e) {
    const d = this.drag; this.drag = null; if (!d) return;
    if (d.raf) cancelAnimationFrame(d.raf);
    this.mark(null);
    if (!d.moved) return;
    const sq = this.sqAt(e);
    d.el.classList.remove('drag');
    if (!sq || sq === d.from || !this.tryMove(d.from, sq)) d.el.style.transform = this.at(d.from);
  }
  cancelDrag() { const d = this.drag; this.drag = null; if (d) { if (d.raf) cancelAnimationFrame(d.raf); this.mark(null); d.el.classList.remove('drag'); d.el.style.transform = this.at(d.from); } }
  hover(sq) { if (sq === this.hov) return; this.hov = sq; if (this.opts.onHover && this.interactive) this.opts.onHover(sq && this.mine(sq) ? sq : null); }
  tryMove(from, to) {
    const c = this.pos();
    const ms = c.moves({ square: from, verbose: true }).filter(m => m.to === to);
    if (!ms.length) return false;
    if (ms.length > 1 || ms[0].promotion) { this.askPromo(from, to, c.turn()); return true; }
    this.sel = null; this.opts.onSelect && this.opts.onSelect(null);
    this.opts.onMove && this.opts.onMove({ from, to });
    return true;
  }
  // The pawn steps onto the last rank at once; the choice opens right there, queen under the finger.
  askPromo(from, to, color) {
    const pc = this.pieces[from], [x, y] = this.xy(to), dir = y === 0 ? 1 : -1;
    if (pc) { pc.el.classList.remove('drag'); pc.el.style.transform = this.at(to); pc.el.dataset.at = to; }
    this.sel = null; this.renderSquares(); this.opts.onSelect && this.opts.onSelect(null);
    this.promo.innerHTML = ['q', 'r', 'b', 'n'].map((t, i) => `<button class="pp ${color}${t}" data-t="${t}" aria-label="${{ q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' }[t]}" style="left:${x * 12.5}%;top:${(y + i * dir) * 12.5}%"></button>`).join('');
    this.promo.hidden = false;
    let armed = false; // the tap that opened this box must not also answer it
    this.promo.onpointerdown = () => { armed = true; };
    this.promo.onclick = e => {
      if (!armed && e.detail) return;
      const t = e.target.dataset.t; this.promo.hidden = true;
      if (t) this.opts.onMove && this.opts.onMove({ from, to, promotion: t }); else { if (pc) delete pc.el.dataset.at; this.render(true); }
    };
  }
}
