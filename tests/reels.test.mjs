import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
import { Chess } from '../js/chess.js'; import { Fish, plan, pool } from '../reels/pick.mjs';
const cfg = JSON.parse(readFileSync(new URL('../reels/config.json', import.meta.url), 'utf8'));

test('reel settings make sense', () => { assert.match(cfg.channel, /^@[\w.-]+$/); assert.ok(['public', 'unlisted', 'private'].includes(cfg.visibility)); assert.ok(cfg.per_day >= 1 && cfg.per_day <= 5); });
test('there are enough puzzles, and every one ends in mate', () => { const { list, games } = pool(); assert.ok(list.length > 600); for (const p of [...list, ...games]) { const c = new Chess(p.fen); for (const m of p.moves) c.move(m); assert.ok(c.isCheckmate(), p.id); } });
test('a reel plan is legal, timed and has one right answer', async () => {
  const { list, games } = pool(), fish = await new Fish().init(); let n = 0;
  try {
    for (const p of [...games, ...list.filter((_, i) => i % 60 === 0)]) {
      const s = await plan(fish, p); if (!s) continue; n++;
      assert.equal(s.options.length, 3); assert.deepEqual(s.options.filter(o => o.answer).map(o => o.l), [s.answer]);
      for (const o of s.options.filter(o => !o.answer)) { const c = new Chess(s.fen); c.move(o.from + o.to); c.move(o.ref.from + o.ref.to); assert.ok(!c.isCheckmate() || o.why.includes('checkmate for ' + s.otherName)); }
      s.line.forEach((m, i) => assert.ok(!i || m.land >= s.line[i - 1].land + 40)); assert.equal(s.line.at(-1).land, s.t.mate);
      for (const t of s.yt.titles) assert.ok(t.length <= 100 && !/[<>]|bibek/i.test(t)); assert.ok(!/bibek|[<>]/i.test(s.yt.description));
    }
  } finally { fish.quit(); }
  assert.ok(n >= 10, n + ' plans');
});
test('release times: inside a window, never close to another reel', () => {
  const py = `
import sys, random; sys.path.insert(0, 'reels')
from datetime import datetime, timedelta, timezone
import youtube as y
log, r = [], random.Random(3)
for d in range(40):
    now = datetime(2027, 1, 1, 6, 20, tzinfo=timezone.utc) + timedelta(days=d)
    t = y.release(log, now, r); m = t.hour * 60 + t.minute; w = [(int(a[:2]) * 60 + int(a[3:]), int(b[:2]) * 60 + int(b[3:])) for a, b in y.CFG['release_windows_utc']]
    assert t > now + timedelta(minutes=30) and any(a <= m <= b or a <= m + 1440 <= b for a, b in w), t
    assert all(abs(t - datetime.fromisoformat(x['public_at'])) >= timedelta(hours=2) for x in log); log.append({'public_at': t.isoformat()})
b = y.body({'yt': {'title': 'x', 'description': 'y', 'tags': []}}, 'public', t); assert b['status']['privacyStatus'] == 'private' and b['status']['publishAt'].endswith('Z')
assert y.box('a').decrypt(y.box('a').encrypt(b'token')) == b'token'
print('ok')`;
  assert.match(execFileSync('python3', ['-c', py], { cwd: new URL('..', import.meta.url), encoding: 'utf8' }), /ok/);
});
