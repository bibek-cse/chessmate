// Builds data/pack.json: rated Lichess puzzles (CC0) + two Stockfish measurements per puzzle.
//   node tools/build-pack.mjs puzzles.json data/pack.json [depth] [workers]
// Input rows: {i: id, f: fen before the opponent's move, m: "uci uci …", r: rating, t: "theme theme …"}
// Output rows: [id, fen, moves, rating, themes, h, x]
//   h = "hidden depth": the search depth from which Stockfish settles on the solution (1 = obvious, 13 = still not seen at depth 12)
//   x = the trap: a move that looks best at first sight but throws away the win ('' = none)
import { readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Chess } from '../js/chess.js';
import { winPct } from '../js/engine.js';

const [, , IN, OUT, D = '12', W = '2'] = process.argv, DEPTH = +D;
const SF = fileURLToPath(new URL('../engine/stockfish-19-lite-single.js', import.meta.url));

// ---------- 1. validate: nothing goes in unless every move is legal ----------
const seen = new Set(), rows = []; let bad = 0;
for (const p of JSON.parse(readFileSync(IN, 'utf8'))) {
  const mv = String(p.m).split(' '), th = String(p.t || '').split(' ').filter(Boolean);
  if (!/^[A-Za-z0-9]{5}$/.test(p.i) || seen.has(p.i) || !(p.r >= 400 && p.r <= 3400) || mv.length < 2 || mv.length % 2 || !th.every(t => /^[A-Za-z0-9]+$/.test(t))) { bad++; continue; }
  try {
    const c = new Chess(p.f); let mid = '';
    mv.forEach((m, i) => { if (c.move(m).lan !== m) throw 0; if (i === 0) mid = c.fen(); });
    if (th.includes('mate') && !c.isCheckmate()) throw 0;
    seen.add(p.i); rows.push({ i: p.i, f: p.f, m: mv, r: p.r, t: th, mid });
  } catch (e) { bad++; }
}
console.log(`${rows.length} valid, ${bad} rejected`);

// ---------- 2. measure with Stockfish ----------
class SFish {
  constructor() { this.p = spawn('node', [SF]); this.buf = ''; this.on = null; this.p.stdout.on('data', d => { this.buf += d; let k; while ((k = this.buf.indexOf('\n')) >= 0) { const l = this.buf.slice(0, k).trim(); this.buf = this.buf.slice(k + 1); this.on && this.on(l); } }); }
  send(s) { this.p.stdin.write(s + '\n'); }
  wait(tok) { return new Promise(ok => { this.on = l => { if (l === tok) ok(); }; }); }
  async init() { let w = this.wait('uciok'); this.send('uci'); await w; this.send('setoption name Hash value 16'); w = this.wait('readyok'); this.send('isready'); await w; }
  go(fen, moves) {
    return new Promise(ok => {
      const best = {}; let sc = null;
      this.on = l => {
        const m = l.match(/^info depth (\d+) .*score (cp|mate) (-?\d+).* pv (\S+)/);
        if (m && !l.includes('bound')) { best[+m[1]] = m[4]; sc = m[2] === 'cp' ? { cp: +m[3] } : { mate: +m[3] }; }
        else if (l.startsWith('bestmove')) ok({ best, wp: sc ? winPct(sc) : 50 });
      };
      this.send('ucinewgame'); this.send('position fen ' + fen); this.send(`go depth ${DEPTH}` + (moves ? ' searchmoves ' + moves : ''));
    });
  }
}
let k = 0;
async function worker() {
  const e = new SFish(); await e.init();
  while (k < rows.length) {
    const p = rows[k++], sol = p.m[1], a = await e.go(p.mid), ds = Object.keys(a.best).map(Number).sort((x, y) => y - x);
    let h = DEPTH + 1; for (const d of ds) { if (a.best[d] !== sol) break; h = d; }
    p.h = h; p.x = '';
    const first = [1, 2, 3, 4].map(d => a.best[d]).find(u => u && u !== sol);
    if (first) { const s = a.best[ds[0]] === sol ? a : await e.go(p.mid, sol), t = await e.go(p.mid, first); if (s.wp - t.wp >= 15) p.x = first; }
    if (k % 500 === 0) console.log(k);
  }
  e.send('quit');
}
await Promise.all(Array.from({ length: +W }, worker));
writeFileSync(OUT, '[\n' + rows.sort((a, b) => a.r - b.r).map(p => JSON.stringify([p.i, p.f, p.m.join(' '), p.r, p.t.join(' '), p.h, p.x])).join(',\n') + '\n]\n');
console.log('written', OUT);
