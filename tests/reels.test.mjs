import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, existsSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
import { Chess } from '../js/chess.js'; import { Fish, plan, pool, dress, LIB } from '../reels/pick.mjs';
const cfg = JSON.parse(readFileSync(new URL('../reels/config.json', import.meta.url), 'utf8'));

test('reel settings make sense', () => { assert.match(cfg.channel, /^@[\w.-]+$/); assert.ok(['public', 'unlisted', 'private'].includes(cfg.visibility)); const n = [cfg.per_day].flat(); assert.ok(n.every(x => x >= 1 && x <= 12) && n[0] <= n.at(-1)); assert.ok(cfg.minutes_apart >= 30); });
test('there are enough puzzles, and every one ends in mate', () => { const { list, games } = pool(); assert.ok(list.length > 5000 && new Set(list.map(p => p.id)).size === list.length); for (const p of [...list, ...games]) { const c = new Chess(p.fen); for (const m of p.moves) c.move(m); assert.ok(c.isCheckmate(), p.id); } });
test('a reel plan is legal, timed and has one right answer', async () => {
  const { list, games } = pool(), fish = await new Fish().init(); let n = 0;
  try {
    for (const p of [...games, ...list.filter((_, i) => i % 400 === 0)]) {
      const s = await plan(fish, p); if (!s) continue; n++;
      assert.equal(s.options.length, 3); assert.deepEqual(s.options.filter(o => o.answer).map(o => o.l), [s.answer]);
      for (const o of s.options.filter(o => !o.answer)) { const c = new Chess(s.fen); c.move(o.from + o.to); c.move(o.ref.from + o.ref.to); assert.ok(!c.isCheckmate() || o.why.includes('checkmate for ' + s.otherName)); }
      s.line.forEach((m, i) => assert.ok(!i || m.land >= s.line[i - 1].land + 40)); assert.equal(s.line.at(-1).land, s.t.mate);
      for (const t of s.yt.titles) assert.ok(t.length <= 100 && !/[<>]|bibek/i.test(t)); assert.ok(!/bibek|[<>]/i.test(s.yt.description.replace('https://bibek-cse.github.io/chessmate/', '')));
    }
  } finally { fish.quit(); }
  assert.ok(n >= 10, n + ' plans');
});
test('Memory Reboot takes priority on consecutive reels when installed', () => {
  assert.equal(cfg.music, 'memory-reboot');
  const installed = existsSync(new URL('../reels/music/memory-reboot.ogg', import.meta.url));
  const log = [];
  for (let i = 0; i < 4; i++) {
    const s = dress({id: 'm' + i, yt: {description: 'a\n\n#chess'}}, log);
    assert.equal(s.music === 'memory-reboot', installed);
    assert.equal(s.yt.description.includes('Memory Reboot'), installed);
    assert.notEqual(s.look, log.at(-1)?.look);
    log.push(s);
  }
});

test('music and boards keep changing, and every licensed track is credited', () => {
  const log = [], seen = new Set(); for (const t of LIB.tracks) assert.ok(existsSync(new URL('../reels/music/' + t.file, import.meta.url)), t.file);
  for (let i = 0; i < 80; i++) {
    const s = dress({ id: 'x' + i, yt: { description: 'a\n\n#chess' } }, log, 'rotate'), t = LIB.tracks.find(t => t.title === s.music);
    assert.notEqual(s.music, log.at(-1)?.music); assert.notEqual(s.look, log.at(-1)?.look); assert.equal(s.yt.description.includes('CC BY 4.0'), !!t); seen.add(s.music); log.push({ music: s.music, look: s.look });
  }
  assert.ok(seen.size > 15, seen.size + ' sounds in 80 reels'); assert.ok(log.filter(x => x.music === 'slowed').length > 8);
});
test('release times: inside a window, never close to another reel', () => {
  const py = `
import sys, random; sys.path.insert(0, 'reels')
from datetime import datetime, timedelta, timezone
import youtube as y
log, r = [], random.Random(3)
for d in range(200):
    now = datetime(2027, 1, 1, 6, 20, tzinfo=timezone.utc) + timedelta(days=d // 10)
    t = y.release(log, now, r); m = t.hour * 60 + t.minute; w = [(int(a[:2]) * 60 + int(a[3:]), int(b[:2]) * 60 + int(b[3:])) for a, b in y.CFG['release_windows_utc']]
    assert t > now + timedelta(minutes=30) and any(a <= m <= b or a <= m + 1440 <= b for a, b in w), t
    assert all(abs(t - datetime.fromisoformat(x['public_at'])) >= timedelta(minutes=y.CFG['minutes_apart']) for x in log); log.append({'public_at': t.isoformat()})
assert max(datetime.fromisoformat(x['public_at']) for x in log) < datetime(2027, 1, 1, tzinfo=timezone.utc) + timedelta(days=21, hours=4)
n = [y.count(datetime(2027, 1, 1).date() + timedelta(days=i)) for i in range(60)]; assert set(n) <= set(range(7, 13)) and all(a != b for a, b in zip(n, n[1:]))
b = y.body({'yt': {'title': 'x', 'description': 'y', 'tags': []}}, 'public', t); assert b['status']['privacyStatus'] == 'private' and b['status']['publishAt'].endswith('Z')
assert y.box('a').decrypt(y.box('a').encrypt(b'token')) == b'token'
print('ok')`;
  assert.match(execFileSync('python3', ['-c', py], { cwd: new URL('..', import.meta.url), encoding: 'utf8' }), /ok/);
});

test('Shorts app export leaves the music slot and credit for YouTube', () => {
  const s = dress({id: 'app', yt: {description: 'a\n\n#chess'}}, [], 'shorts-app');
  assert.equal(s.music, 'shorts-app');
  assert.equal(s.yt.description, 'a\n\n#chess');
});

test('rotate board and piece designs across uploads, including older log entries', () => {
  const log = [{look:'slate'}], pairs = new Set();
  for (let i=0; i<300; i++) {
    const s = dress({id:'visual'+i, yt:{description:'a\n\n#chess'}}, log);
    assert.ok(s.look && s.pieceSet);
    assert.ok(!log.slice(-6).some(row => row.look === s.look));
    assert.ok(!log.slice(-2).some(row => row.pieceSet === s.pieceSet));
    pairs.add(s.look + '/' + s.pieceSet);
    log.push({look:s.look, pieceSet:s.pieceSet, music:s.music});
  }
  assert.equal(pairs.size,40);
});

import {featured, replay, choose} from '../reels/pick.mjs';
import {position} from '../reels/recent.mjs';
test('championship replays use game moves without claiming mate', async () => {
  assert.equal((await choose([])).id,featured[0].id);
  assert.equal((await choose([featured[0].id,'another'])).id,featured[1].id);
  for (const g of featured) {
    const s = replay(g);
    assert.equal(s.options.find(o=>o.answer).san,s.line[0].san);
    assert.equal(s.line.at(-1).land,s.t.mate);
    assert.ok(s.yt.description.includes(g.source) && s.yt.description.includes('https://bibek-cse.github.io/chessmate/'));
    assert.ok(!/checkmate|mate in/i.test(s.yt.description));
    assert.ok(s.yt.titles[0].length<=100);
  }
  assert.equal(replay(featured[0]).solution,'17. Nxd5 exd5 18. Qxd7');
  assert.equal(replay(featured[1]).solution,'32. e6 Rf8 33. e7');
});

test('broadcast importer rejects unfinished, duplicate and stale scores', () => {
  const c = new Chess();
  c.header('Event','Sample','White','Player A','Black','Player B','Date','2026.12.28','Result','1-0');
  for(const move of 'Nf3 Nf6 b3 b6 Bb2 Bb7 h3 h6 a3 a6 Nc3 e6 g3 Be7 h4 g6 e4 d5 Bb5+ Nbd7 Bxd7+'.split(' ')) c.move(move);
  const read=(g,used=[],date='2026-12-29')=>position(g,'Sample','example',used,Date.parse(date));
  const item=read(c.pgn());
  assert.ok(item.id.startsWith('live-'));
  assert.equal(read(c.pgn(),[item.id]),undefined);
  assert.equal(read(c.pgn().replaceAll('1-0','*')),undefined);
  assert.equal(read(c.pgn(),[],'2027-02-01'),undefined);
});

import {quickEdit} from '../reels/quick.mjs';
test('quick championship edits lead into the exact position and keep the game credit', () => {
  for (const game of featured) {
    const s=quickEdit(replay(game));
    assert.equal(s.t.total,468);
    assert.equal(s.line[0].land,222);
    assert.ok(s.yt.description.includes(game.source));
    assert.doesNotMatch(s.yt.description,/A, B or C|mate in/i);
    const board=new Chess(s.lead.fen);
    for (const move of s.lead.line) board.move(move.san);
    if(s.lead.actual) assert.equal(board.fen(),s.fen);
    else assert.match(s.yt.description,/reset/);
  }
  assert.ok(quickEdit(replay(featured[0])).lead.actual);
});
test('quick puzzle previews label the alternative and fit the soundtrack', () => {
  for (let n=2;n<=5;n++) {
    const s=replay(featured[0]);
    Object.assign(s,{replay:false,game:null,n,rating:1400});
    s.line=Array.from({length:n*2-1},(_,i)=>({...s.line[i%3]}));
    quickEdit(s);
    assert.equal(s.lead.actual,false);
    assert.equal(s.lead.fen,s.fen);
    assert.match(s.yt.description,/reset/);
    assert.ok(s.line.every((m,i)=>!i || m.land>=s.line[i-1].land+30));
    assert.ok(s.t.total<=600 && s.t.total>s.line.at(-1).land);
  }
});

import {predictionEdit} from '../reels/quick.mjs';
test('prediction keeps all options visible for five seconds before explaining each line', () => {
  for(const game of featured){
    const story=replay(game), original=structuredClone(story);
    const s=predictionEdit(story);
    assert.deepEqual(s.yt,original.yt);
    assert.deepEqual(s.line.map(m=>m.san),original.line.map(m=>m.san));
    assert.equal(s.t.lock-s.t.countdown,150);
    assert.ok(s.t.choices.length===3 && s.t.choices.every(f=>f+6<=s.t.countdown));
    assert.deepEqual([...s.alternatives.map(a=>a.letter),s.answer].sort(),['A','B','C']);
    let prev=s.t.lock;
    for(const a of s.alternatives){
      const c=new Chess(s.fen);
      for(const m of a.line){
        assert.equal(c.move(m.san).to,m.to);
        assert.ok(m.note && m.land>prev);
        prev=m.land;
      }
    }
    assert.ok(prev<s.t.slam && s.t.slam===457 && s.t.recap>s.t.mate);
    assert.equal(s.open.lines.length,2);
  }
});

test('prediction Shorts keep the app board across uploads unless rotation is requested', () => {
  const log=[];
  for(const game of featured){
    const s=dress(predictionEdit(replay(game)),log);
    assert.equal(s.look,'app');
    assert.equal(s.pieceSet,'cburnett');
    assert.match(s.yt.description,/Colin M.L. Burnett/);
    log.push(s);
  }
  assert.notEqual(dress(predictionEdit(replay(featured[0])),log,undefined,'rotate').look,'app');
});

test('each option is drawn as an arrow with its own colour, and letters never leave the board or cover each other', async () => {
  const { drawChoices, CHOICE } = await import('../reels/choices.js'), xy = k => [k.charCodeAt(0) - 100.5, 4.5 - Number(k[1])];
  for (const list of [[['f7', 'd8', 'n'], ['f7', 'h8', 'n'], ['f7', 'h6', 'n']], [['d6', 'e7', 'b'], ['d5', 'e7', 'n'], ['f3', 'f8', 'q']], [['b8', 'c8', 'q'], ['b8', 'c7', 'q'], ['a1', 'a8', 'r']]]) {
    const at = [], spots = []; let here = [0, 0];
    const x = new Proxy({}, { get: (_, k) => k === 'translate' ? (a, b) => { here = [a / 120, b / 120]; } : k === 'fillText' ? t => { at.push(t); spots.push(here); } : () => {}, set: () => true });
    drawChoices(x, list.map(([from, to, piece]) => ({ from, to, piece })), xy, 120, [1, 1, 1]);
    assert.deepEqual(at, ['A', 'B', 'C']); assert.equal(new Set(CHOICE).size, 3);
    spots.forEach((p, i) => { assert.ok(p.every(v => Math.abs(v) <= 3.75)); spots.slice(i + 1).forEach(q => assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) > .5)); });
  }
});

import { BAR } from '../reels/quick.mjs';
import { BEAT } from '../reels/story.mjs';
test('Shorts last 22 to 35 seconds, hook within two seconds and end on a whole bar so that they loop', () => {
  for (const plies of [2, 3, 5, 7, 9]) {
    const s = replay(featured[0]); s.line = Array.from({ length: plies }, (_, i) => ({ ...s.line[i % 3] }));
    const t = predictionEdit(s).t; assert.ok(t.total / 30 >= 22 && t.total / 30 <= 35, `${plies}: ${t.total / 30}`);
    assert.ok(Math.abs(t.total / BAR - Math.round(t.total / BAR)) < .01);
    assert.ok(t.recap > t.mate && t.end > t.recap && t.more > t.end && t.loop - t.more >= 60 && t.total - t.loop === 22);
    assert.ok(t.choices[0] < 75 && t.lock - t.countdown === 150);
  }
  const order = [BEAT.land, BEAT.take, ...BEAT.hits, BEAT.won, BEAT.rewind, BEAT.card, BEAT.start, ...BEAT.beats, BEAT.tease, BEAT.drop, BEAT.gone, BEAT.ask, BEAT.lock, BEAT.answer, ...BEAT.next, BEAT.why, BEAT.more, BEAT.loop, BEAT.total];
  assert.deepEqual(order, [...order].sort((a, b) => a - b)); assert.equal(BEAT.lock - BEAT.ask, 150); assert.equal(BEAT.total, 960);
});

import { MIX, nextTrack, retime } from '../reels/mix.mjs';
test('two in five Shorts get another track, the tracks take turns, and each Short ends on a bar of its own music', () => {
  assert.equal(MIX.length, 4); const log = [];
  for (let i = 0; i < 100; i++) { const edit = i % 4 ? 'predict' : 'story', t = nextTrack(log, edit, .4, ''); if (t && edit === 'story') assert.ok(t.story); log.push({ kind: 'short', edit, music: t ? t.id : 'memory-reboot' }, { kind: 'lesson', music: 'memory-reboot' }); }
  const other = log.filter(r => r.kind === 'short' && r.music !== 'memory-reboot').map(r => r.music); assert.equal(other.length, 40);
  for (const t of MIX) assert.ok(other.filter(m => m === t.id).length >= 7, t.id);
  assert.ok(other.every((m, i) => !i || m !== other[i - 1])); assert.equal(nextTrack([], 'predict', 0, ''), null);
  for (const t of MIX) {
    for (const plies of [3, 5, 7]) { const s = replay(featured[0]); s.line = Array.from({ length: plies }, (_, i) => ({ ...s.line[i % 3] })); const q = predictionEdit(s, t.bar).t;
      assert.ok(Math.abs(q.total / t.bar - Math.round(q.total / t.bar)) < .01 && q.total <= 35 * 30 && q.total >= 22 * 30);
      assert.ok(q.out >= 30 && q.choices[2] + 6 <= q.countdown && q.slam === 457); }
    if (t.story) { const s = retime({ beat: BEAT, t: {}, yt: { description: 'a\n\n#chess' } }, t); assert.ok(s.beat.total <= 35 * 30 && s.beat.more > BEAT.why + 60 && s.yt.description.includes(t.credit)); }
  }
});

test('the daily edit lands every move on a beat and ends on a whole bar', async () => {
  const { beats, captions, BAR, HIT } = await import('../reels/edit.mjs');
  for (const n of [2, 3, 4]) {
    const line = Array.from({ length: 2 * n - 1 }, (_, i) => ({ piece: i ? 'r' : 'q', san: i === 2 * n - 2 ? 'Re8#' : 'Re1+', legal: 1, cap: false })), t = beats({ line });
    assert.ok(t.lands.every((x, i) => Math.abs((x - t.drop) / HIT - i) < 1e-9) && Math.abs(t.drop - 3 * BAR) < 1e-9);
    assert.ok(Math.abs(t.end / BAR - Math.round(t.end / BAR)) < 1e-9 && t.end > 15 && t.end < 25 && t.promo - t.mate > 1.5 * HIT, JSON.stringify(t));
    const c = captions({ line, sac: true, otherName: 'Black' }); assert.equal(c[0].big, 'QUEEN SACRIFICE'); assert.equal(c.at(-1).big, 'CHECKMATE');
  }
});
