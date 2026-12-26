// Run: node --test tests/*.test.mjs
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, existsSync } from 'node:fs';
import { Chess } from '../js/chess.js'; import * as Coach from '../js/coach.js'; import * as Pos from '../js/gameplay.js'; import * as P from '../js/puzzles.js';
const at = p => new URL('../' + p, import.meta.url), text = p => readFileSync(at(p), 'utf8');
globalThis.self = globalThis; (0, eval)(text('js/version.js'));
Coach.usePack(JSON.parse(text('data/pack.json')));

test('every offline file exists, and every app script is in the offline list', () => {
  for (const f of self.APP.files) assert.ok(f === './' || existsSync(at(f)), f + ' is missing');
  for (const m of text('js/app.js').matchAll(/from '\.\/([\w-]+\.js)'/g)) assert.ok(self.APP.files.includes('js/' + m[1]), m[1] + ' is not in js/version.js');
});
test('manifest icons and screenshots exist', () => { const m = JSON.parse(text('manifest.webmanifest')); for (const x of [...m.icons, ...m.screenshots]) assert.ok(existsSync(at(x.src)), x.src); });
test('every built-in puzzle is legal', () => { for (const r of JSON.parse(text('data/pack.json'))) { const c = new Chess(r[1]); for (const m of r[2].split(' ')) c.move(m); } });
test('puzzles match the chosen difficulty at every rating', () => {
  for (const rating of [600, 1200, 1800, 2400]) for (const goal of [.75, .55, .35]) { const c = Coach.choose({ ...Coach.state(), session: null }, { kind: 'free', goal }, rating); assert.ok(Math.abs(c.q - goal) < .12, `${rating} ${goal} → ${c.q}`); }
});
test('every kind of game has a playable position at every rating', () => {
  for (const rating of [600, 1200, 1800, 2400, 3000]) for (const ph of Object.keys(Pos.PHASES)) for (const [k] of Pos.KINDS[ph]) { const g = Pos.position(ph, k, rating); assert.ok(g && !new Chess(g.fen).isGameOver(), `${rating} ${ph} ${k}`); }
});
test('a session adapts after two misses', () => {
  P.saveProfile({ ...P.profile(), rating: 1200, started: true }); Coach.start({ long: true }); let said = [];
  for (let i = 0; i < 4; i++) { const st = Coach.current(); if (st.p) said.push(Coach.observe(st.p, { ok: false, hints: 0, rating: 1200 }).adapted); Coach.advance(); }
  assert.ok(said.some(x => /easier/.test(x)));
});
test('AI text with an invented move is never shown', async () => {
  const facts = 'The point: 30. Qxd5 Rc1+ 31. Kg2.'; assert.ok(Coach.grounded('Take with Qxd5.', facts)); assert.ok(!Coach.grounded('Play Nxg7.', facts));
  let k = 0; const lie = async () => JSON.stringify(k++ ? { tool: 'answer', arg: '', answer: 'Play Qh7 and win' } : { tool: 'threat', arg: '', answer: '' });
  const r = await Coach.agent('help', { threat: { about: '', run: async () => 'They play Rc1#.' } }, lie); assert.equal(r.text, 'They play Rc1#.');
});
