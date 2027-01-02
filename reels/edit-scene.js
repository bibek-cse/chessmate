// Draws one frame of the daily edit (see edit.mjs). window.draw(frame) returns a JPEG. Everything follows from the time alone, so frames can be drawn in any order.
const s = await (await fetch('/story.json')).json(), canvas = document.querySelector('#o'), X = canvas.getContext('2d');
const W = 1080, H = 1920, CX = 540, CY = 930, Q = 120, T = s.time, HIT = s.hit, END = T.end, FPS = s.fps, N = s.line.length;
const cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, pr = (t, a, b) => cl((t - a) / (b - a)), sm = t => { t = cl(t); return t * t * (3 - 2 * t); };
const io = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, out = t => 1 - Math.pow(1 - cl(t), 3), back = t => { t = cl(t); const c = 2.2; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const rnd = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const FLIP = s.side === 'b' ? -1 : 1, xy = k => [FLIP * (k.charCodeAt(0) - 100.5) * Q, FLIP * (4.5 - k[1]) * Q];       // the side to move sits at the bottom
const layer = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), css = (c, a = 1) => `rgba(${c.map(Math.round)},${a})`, blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
await Promise.all(['80px Anton', '700 40px Inter', '600 36px Inter'].map(v => document.fonts.load(v)));
const mark = new Image(); mark.src = '../icons/icon-512.png'; await mark.decode();

// ---------- colours: one mood for the question, then one for every kind of move ----------
const QUIZ = { indigo: ['#b4bfe6', '#4b5aa3', '#8fa2ff'], violet: ['#cdb9e8', '#6c4aa3', '#c79bff'], forest: ['#bfd8c4', '#3f7a5c', '#8ff0b6'], steel: ['#c0cfdd', '#48677f', '#9fd6ff'] }[s.theme];
const MOOD = Object.fromEntries(Object.entries({ quiz: QUIZ, move: ['#c6f4f0', '#1f9f9f', '#5ffff0'], reply: ['#ecc9c5', '#b53c3a', '#ff7a66'], mate: ['#fae7b2', '#bd8420', '#ffd25e'] }).map(([k, v]) => [k, v.map(rgb)]));
const moods = [{ at: -9, c: MOOD.quiz, from: [0, 0] }, ...s.captions.map((c, i) => ({ at: T.lands[i], c: MOOD[c.tone], from: xy(s.line[i].to) }))];
const moodAt = t => { const i = moods.findLastIndex(m => t >= m.at); return [moods[Math.max(0, i)], moods[Math.max(0, i - 1)]]; };
const glowAt = t => { const [a, b] = moodAt(t); return blend(b.c[2], a.c[2], pr(t, a.at, a.at + .25)); };

// ---------- pieces: the app's own set, with a soft shadow ----------
const pic = {}, shade = {};
await Promise.all([...'wb'].flatMap(c => [...'kqrbnp'].map(async t => {
  const p = document.createElement('span'); p.className = 'pc ' + c + t; document.body.append(p); const url = getComputedStyle(p).backgroundImage; p.remove();
  const img = new Image(); img.src = url.slice(5, -2); await img.decode(); const [v, g] = layer(300, 300); g.drawImage(img, 0, 0, 300, 300); pic[c + t] = v;
  const [d, e] = layer(360, 360); e.filter = 'blur(13px) brightness(0)'; e.drawImage(v, 30, 30); shade[c + t] = d;
})));
const men = []; s.fen.split(' ')[0].split('/').forEach((row, i) => { let f = 0; for (const ch of row) { if (+ch) { f += +ch; continue; } const l = ch.toLowerCase(); men.push({ k: (ch === l ? 'b' : 'w') + l, home: 'abcdefgh'[f] + (8 - i), go: [], gone: 1e9 }); f++; } });
{ const on = {}; men.forEach(m => on[m.home] = m); s.line.forEach((m, i) => { const p = on[m.from], v = on[m.to]; if (v) { v.gone = T.lands[i]; v.by = m; } p.go.push({ from: m.from, to: m.to, at: T.lands[i], i }); on[m.to] = p; delete on[m.from]; }); }
const LIFT = .36, doomed = s.kings.at(-1), victim = (s.side === 'w' ? 'b' : 'w') + 'k';
function pose(m, t) {
  let [x, y] = xy(m.home), lift = 0, rot = 0, moving = 0;
  for (const g of m.go) { if (t < g.at - LIFT) break; const k = pr(t, g.at - LIFT, g.at), a = xy(g.from), b = xy(g.to), e = k * k * k; x = mix(a[0], b[0], e); y = mix(a[1], b[1], e); lift = Math.sin(Math.PI * Math.min(1, k * 1.02)) * (k < 1 ? 1 : 0); moving = k < 1 ? k : 0; }
  if (m.k === victim && t > T.mate + .12) { const k = out(pr(t, T.mate + .12, T.mate + .62)); rot = k * 1.35 * (xy(doomed)[0] > 0 ? -1 : 1); x += Math.sin(t * 46) * 5 * (1 - pr(t, T.mate + .1, T.mate + .5)); }
  return { x, y, lift, rot, moving };
}

// ---------- camera ----------
const KING = xy(s.kings[0]), near = (p, m = 250) => p.map(v => cl(v, -m, m));
// what matters stays below the headline
const under = (c, ...pts) => { const top = Math.min(...pts.map(q => CY + Math.sin(c.r) * c.z * (q[0] - c.p[0]) + Math.cos(c.r) * c.z * (q[1] - c.p[1]))); return top < 590 ? { ...c, p: [c.p[0], c.p[1] - (590 - top) / c.z] } : c; };
const shot = i => { const m = s.line[i], a = xy(m.from), b = xy(m.to); return under({ p: near([mix(a[0], b[0], .72), mix(a[1], b[1], .72)], 290), z: i % 2 ? 1.5 : 1.58, r: (i % 2 ? -1 : 1) * (.05 + .02 * rnd(s.seed % 99 + i)) }, b, ...(Math.abs(a[1] - b[1]) < 3 * Q ? [a] : [])); };
const last = (() => { const a = xy(doomed), b = xy(s.checker || doomed), d = Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]) * .7); return under({ p: near([mix(a[0], b[0], .42), mix(a[1], b[1], .42)], 260), z: cl(880 / (d + 210), 1.3, 2), r: -.07 }, a, b); })();      // the king and the piece that gives mate
const SHOTS = [{ at: -9, p: near(KING, 300), z: 2.05, r: -.085 }, { at: T.ask, p: [0, 0], z: 1.06, r: .012 }, ...s.line.map((_, i) => ({ at: T.lands[i], ...(i === N - 1 ? { ...last, z: last.z * .93, r: .05 } : shot(i)) })), { at: T.mate + HIT, ...last }, { at: T.promo, p: [0, 0], z: 1.12, r: .05 }];
function camera(t) {
  let i = SHOTS.findLastIndex(c => t >= c.at - .3); i = Math.max(0, i); const b = SHOTS[i], a = SHOTS[Math.max(0, i - 1)], k = io(pr(t, b.at - .3, b.at + .06)), age = t - b.at;
  let x = mix(a.p[0], b.p[0], k), y = mix(a.p[1], b.p[1], k), z = mix(a.z, b.z, k), r = mix(a.r, b.r, k);
  z *= 1 + (i === 0 ? .035 * (t + .5) : i === 1 ? .012 * age : .03 * cl(age, 0, 3)); r += .012 * Math.sin(t * 1.1);
  for (const [n, h] of T.lands.entries()) { const d = t - h; if (d >= 0 && d < .6) { const g = (n % 2 ? .55 : 1) * Math.exp(-d * 9); x += 15 * g * Math.sin(d * 95); y += 13 * g * Math.cos(d * 83); z *= 1 + .07 * g; r += .012 * g * Math.sin(d * 70); } }
  z *= 1 + .012 * bass(t); return { x, y, z, r };
}
const bass = t => (s.bass[cl(Math.round(t * FPS), 0, s.bass.length - 1)] || 0) / 99;
const place = (g, c) => { const a = Math.cos(c.r) * c.z, b = Math.sin(c.r) * c.z; g.setTransform(a, b, -b, a, CX - a * c.x + b * c.y, CY - b * c.x - a * c.y); };
const onScreen = (c, [x, y]) => { const a = Math.cos(c.r) * c.z, b = Math.sin(c.r) * c.z; return [CX + a * (x - c.x) - b * (y - c.y), CY + b * (x - c.x) + a * (y - c.y)]; };

// ---------- light sprites ----------
const [dot, dg] = layer(256, 256); { const g = dg.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); dg.fillStyle = g; dg.fillRect(0, 0, 256, 256); }
const [bok, bg] = layer(96, 96); { const g = bg.createRadialGradient(48, 48, 0, 48, 48, 46); g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(.82, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); bg.fillStyle = g; bg.fillRect(0, 0, 96, 96); }
const tinted = new Map(), tint = (src, c) => { const k = (src === dot ? 'd' : 'b') + c.map(v => Math.round(v / 12)); if (!tinted.has(k)) { if (tinted.size > 60) tinted.clear(); const [v, g] = layer(src.width, src.height); g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = css(c); g.fillRect(0, 0, 256, 256); tinted.set(k, v); } return tinted.get(k); };
const light = (g, x, y, r, c, a) => { if (a <= 0) return; g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = cl(a); g.drawImage(tint(dot, c), x - r, y - r, 2 * r, 2 * r); g.restore(); };
const [vig, vg] = layer(W / 4, H / 4); { const g = vg.createRadialGradient(W / 8, CY / 4, 90, W / 8, CY / 4, 275); g.addColorStop(0, 'rgba(4,6,14,0)'); g.addColorStop(.55, 'rgba(4,6,14,.32)'); g.addColorStop(1, 'rgba(4,6,14,.93)'); vg.fillStyle = g; vg.fillRect(0, 0, W / 4, H / 4); }

// ---------- the board and everything that stands on it ----------
function world(g, t) {
  const c = camera(t), [now, was] = moodAt(t), age = t - now.at, glow = glowAt(t), gone = T.promo; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = css(blend([8, 10, 20], glow, .07)); g.fillRect(0, 0, W, H); place(g, c);
  g.fillStyle = css(blend([14, 17, 30], glow, .16)); g.beginPath(); g.roundRect(-4 * Q - 26, -4 * Q - 26, 8 * Q + 52, 8 * Q + 52, 20); g.fill();
  const radius = age * 2300;                                            // the new colour spreads from the square that was hit
  for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) {
    const x = (f - 4) * Q, y = (r - 4) * Q, dark = (f + r) % 2, d = Math.hypot(x + Q / 2 - now.from[0], y + Q / 2 - now.from[1]), k = now.at < -1 ? 1 : sm((radius - d) / 150 + .5), edge = now.at < -1 ? 0 : Math.max(0, 1 - Math.abs(radius - d) / 130) * Math.exp(-age * 2.2);
    let col = blend(was.c[dark], now.c[dark], k); col = blend(col, [255, 255, 255], edge * .55); g.fillStyle = css(col); g.fillRect(x - .4, y - .4, Q + .8, Q + .8);
  }
  const grain = g.createLinearGradient(-4 * Q, -4 * Q, 4 * Q, 4 * Q); grain.addColorStop(0, 'rgba(255,255,255,.10)'); grain.addColorStop(.5, 'rgba(255,255,255,0)'); grain.addColorStop(1, 'rgba(0,0,0,.20)'); g.fillStyle = grain; g.fillRect(-4 * Q, -4 * Q, 8 * Q, 8 * Q);
  const i = s.line.findLastIndex((_, n) => t >= T.lands[n] - LIFT), m = s.line[i], landed = i >= 0 && t >= T.lands[i], cap = s.captions[i], tone = cap && MOOD[cap.tone][2];
  // the danger on the king, in the hook and at the end
  const danger = (k, a) => { const [x, y] = xy(k); g.fillStyle = `rgba(255,38,38,${.62 * a})`; g.fillRect(x - Q / 2, y - Q / 2, Q, Q); light(g, x, y, Q * 1.7, [255, 50, 40], .55 * a); };
  if (t < T.ask) danger(s.kings[0], (.45 + .55 * bass(t)) * (1 - pr(t, T.ask - .25, T.ask)));
  if (t >= T.mate) danger(doomed, .75 + .25 * Math.sin((t - T.mate) * 9));
  if (i >= 0) {
    const a = xy(m.from), b = xy(m.to), k = pr(t, T.lands[i] - LIFT, T.lands[i]), e = k * k * k, hx = mix(a[0], b[0], e), hy = mix(a[1], b[1], e), fadeOut = 1 - .45 * pr(t, T.lands[i] + .5, T.lands[i] + 1);
    g.fillStyle = css(tone, .34 * k * fadeOut); g.fillRect(a[0] - Q / 2, a[1] - Q / 2, Q, Q);
    if (landed) { g.fillStyle = css(tone, .5); g.fillRect(b[0] - Q / 2, b[1] - Q / 2, Q, Q); g.strokeStyle = css(blend(tone, [255, 255, 255], .4), .95); g.lineWidth = 5; g.strokeRect(b[0] - Q / 2 + 2.5, b[1] - Q / 2 + 2.5, Q - 5, Q - 5); light(g, b[0], b[1], Q * 1.5, tone, .5 * fadeOut); }
    g.save(); g.lineCap = 'round'; for (const [w, al] of [[34, .16], [18, .3], [7, .85]]) { const l = g.createLinearGradient(a[0], a[1], hx + .01, hy); l.addColorStop(0, css(tone, 0)); l.addColorStop(1, css(blend(tone, [255, 255, 255], w < 10 ? .5 : 0), al * (landed ? fadeOut * (1 - .5 * pr(t, T.lands[i], T.lands[i] + .7)) : 1))); g.strokeStyle = l; g.lineWidth = w; g.beginPath(); g.moveTo(...a); g.lineTo(hx, hy); g.stroke(); } g.restore();
  }
  if (t >= T.mate && s.checker) { const a = xy(s.checker), b = xy(doomed), k = out(pr(t, T.mate, T.mate + .18)); g.save(); g.lineCap = 'round'; for (const [w, al] of [[30, .22], [10, .9]]) { g.strokeStyle = `rgba(255,${w > 20 ? 70 : 210},${w > 20 ? 50 : 190},${al * (.8 + .2 * Math.sin(t * 20))})`; g.lineWidth = w; g.beginPath(); g.moveTo(...a); g.lineTo(mix(a[0], b[0], k), mix(a[1], b[1], k)); g.stroke(); } g.restore(); }
  if (t >= T.mate + .05) { const [x, y] = xy(doomed), k = out(pr(t, T.mate + .05, T.mate + .3)); g.save(); g.strokeStyle = 'rgba(40,6,4,.55)'; g.lineJoin = 'bevel'; for (let j = 0; j < 8; j++) { let an = j / 8 * 6.283 + rnd(j) * .6, px = x, py = y; for (let q = 0; q < 3; q++) { g.lineWidth = 5 - 1.5 * q; g.beginPath(); g.moveTo(px, py); an += (rnd(j * 5 + q) - .5) * 1.1; px += Math.cos(an) * 34 * k; py += Math.sin(an) * 34 * k; g.lineTo(px, py); g.stroke(); } } g.restore(); }
  // pieces that stand, then the one that flies
  const draw = (p, o, size = 1, al = 1) => { g.save(); g.translate(o.x, o.y); g.globalAlpha = .55 * al; const d = 10 + 34 * o.lift, w = Q * 1.17 * size; g.drawImage(shade[p.k], -w / 2 + d * .5, -w / 2 + d, w, w); g.globalAlpha = al; if (o.rot) { g.translate(0, Q * .34); g.rotate(o.rot); g.translate(0, -Q * .34); } const z = Q * .97 * size * (1 + .3 * o.lift); g.drawImage(pic[p.k], -z / 2, -z / 2 - 20 * o.lift, z, z); g.restore(); };
  let fly = null; for (const p of men) { if (t >= p.gone) continue; const o = pose(p, t); if (o.moving) fly = [p, o]; else { const last = p.go.findLast(v => t >= v.at), sq = last ? 1 + .16 * Math.exp(-(t - last.at) * 10) * Math.cos((t - last.at) * 30) : 1, beat = t < T.ask && p.k === victim ? 1 + .07 * bass(t) : 1; draw(p, o, sq * beat); } }
  if (fly) { const [p, o] = fly, v = p.go.find(v => t >= v.at - LIFT && t < v.at); for (let n = 4; n > 0; n--) { const q = pose(p, Math.max(v.at - LIFT, t - n * .018)); draw(p, { ...q, lift: q.lift }, 1, .13 * (5 - n) * .6); } draw(p, o); }
  for (const p of men) { const d = t - p.gone; if (d < 0 || d > .75) continue; const a = xy(p.by.from), b = xy(p.by.to), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, e = out(d / .75), x = b[0] + (b[0] - a[0]) / L * 330 * e, y = b[1] + (b[1] - a[1]) / L * 330 * e - 150 * Math.sin(Math.PI * d / .75); draw(p, { x, y, lift: .9, rot: 0 }, 1 + .5 * e, 1 - sm(d / .75)); }
  // impact
  for (const [n, h] of T.lands.entries()) { const d = t - h; if (d < 0 || d > .8) continue; const [x, y] = xy(s.line[n].to), big = n % 2 ? .65 : n === N - 1 || n === 0 ? 1.25 : 1, col = MOOD[s.captions[n].tone][2];
    light(g, x, y, Q * 3.2 * big, blend(col, [255, 255, 255], .5), .72 * Math.exp(-d * 9)); g.save(); g.globalCompositeOperation = 'lighter';
    for (const [w, sp, dl] of [[16, 620, 0], [6, 900, .05], [3, 470, .09]]) { const q = d - dl; if (q <= 0) continue; const k = out(q / .7); g.strokeStyle = css(blend(col, [255, 255, 255], .35), (1 - k) * .95); g.lineWidth = w * (1 - k) + 1; g.beginPath(); g.arc(x, y, 40 + sp * big * k * .55, 0, 7); g.stroke(); }
    for (let j = 0; j < 30; j++) { const an = rnd(j + n * 50) * 6.283, v = (260 + 620 * rnd(j * 3 + n)) * big, k = out(d / .8), r0 = 55 + v * k * .62, l = 46 * (1 - k) * (.5 + rnd(j)); g.strokeStyle = css(blend(col, [255, 255, 255], .5 * rnd(j + 9)), (1 - k) * .95); g.lineWidth = 2 + 4 * rnd(j * 7); g.beginPath(); g.moveTo(x + Math.cos(an) * r0, y + Math.sin(an) * r0); g.lineTo(x + Math.cos(an) * (r0 + l), y + Math.sin(an) * (r0 + l)); g.stroke(); } g.restore(); }
  // the mark of the move on the corner of its square
  if (landed && cap.badge && t < gone + .2) { const d = t - T.lands[i], [x, y] = xy(m.to), k = back(d / .28), up = y < -3 * Q ? 1 : -1, right = x > 3 * Q ? -1 : 1; g.save(); g.translate(x + right * Q * .5, y + up * Q * .5); g.rotate(-c.r); g.scale(k, k); light(g, 0, 0, 90, tone, .8); g.fillStyle = css(blend(tone, [0, 0, 0], .28)); g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 36, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.font = '700 42px Inter'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(cap.badge, 0, 3); g.restore(); }
  fuse(g, t); g.setTransform(1, 0, 0, 1, 0, 0); return c;
}

// ---------- text ----------
const fit = (g, text, size, room, font = 'Anton', w = '') => { g.font = `${w} ${size}px ${font}`; const k = g.measureText(text).width; return k > room ? size * room / k : size; };
function write(text, x, y, size, { col = '#fff', font = 'Anton', w = '', glow = null, a = 1, scale = 1, room = 960, ls = 0, line = 1 } = {}) { if (a <= 0) return; X.save(); X.globalAlpha = cl(a); X.letterSpacing = ls + 'px'; size = fit(X, text, size, room, font, w); X.translate(x, y); X.scale(scale, scale); X.font = `${w} ${size}px ${font}`; X.textAlign = 'center'; X.textBaseline = 'middle'; X.lineJoin = 'round'; X.strokeStyle = 'rgba(5,7,16,.85)'; X.lineWidth = size * .13; if (line) X.strokeText(text, 0, 0); if (glow) { X.shadowColor = css(glow); X.shadowBlur = 42; } X.fillStyle = col; X.fillText(text, 0, 0); X.restore(); }
const slam = (t, at, d = .22) => { const k = pr(t, at, at + d); return { scale: 1 + .9 * Math.pow(1 - k, 3), a: pr(t, at, at + .07) }; };
function bar(t, a) {                                                     // who is winning, at the left edge
  const i = s.line.findLastIndex((_, n) => t >= T.lands[n]), k = i < 0 ? 0 : out(pr(t, T.drop, T.drop + .45)), x = 30, y = 560, h = 740, w = 40, mine = mix(.5 + .03 * Math.sin(t * 3), 1, k), white = s.side === 'w' ? mine : 1 - mine;
  X.save(); X.globalAlpha = a; X.shadowColor = 'rgba(0,0,0,.6)'; X.shadowBlur = 18; X.fillStyle = '#15171f'; X.beginPath(); X.roundRect(x, y, w, h, 20); X.fill(); X.shadowBlur = 0; X.clip(); const top = s.side === 'w'; X.fillStyle = '#f4f2ec'; top ? X.fillRect(x, y + h * (1 - white), w, h) : X.fillRect(x, y, w, h * white); X.restore();
  X.save(); X.globalAlpha = a; X.font = '700 25px Inter'; X.textAlign = 'center'; X.textBaseline = 'middle'; X.fillStyle = i < 0 ? '#8d93a6' : s.side === 'w' ? '#15171f' : '#f4f2ec'; X.fillText(i < 0 ? '?' : i === N - 1 ? '#' : 'M' + Math.max(1, s.n - Math.floor(i / 2) - 1), x + w / 2, y + h - 24); X.restore();
}
function visualizer(t, a, look = t) { const row = s.bars[cl(Math.round(t * FPS), 0, s.bars.length - 1)], n = row.length, w = 15, gap = (W - 110 - n * w) / (n - 1), c = glowAt(look); X.save(); X.globalAlpha = a; X.shadowColor = css(c); X.shadowBlur = 16; X.fillStyle = css(blend(c, [255, 255, 255], .72)); X.beginPath(); for (let i = 0; i < n; i++) { const h = Math.max(w, row[i] / 99 * 150), x = 55 + i * (w + gap); X.roundRect(x, 1530 - h, w, h, w / 2); } X.fill(); X.restore(); }

function hook(t) {
  const a = 1 - pr(t, T.ask - .22, T.ask - .05), one = slam(t, -.3), two = slam(t, -.12); write('THIS KING HAS', CX, 300, 128, { ...one, a: one.a * a }); write(`${s.n} MOVES TO LIVE`, CX, 462, 156, { room: 900, ...two, a: two.a * a, col: '#ff5a4d', glow: [255, 40, 30], scale: two.scale * (1 + .03 * bass(t)) });
}
function ask(t) {
  const a = pr(t, T.ask - .05, T.ask + .12) * (1 - pr(t, T.drop - .14, T.drop)); if (a <= 0) return; const c = MOOD.quiz[2], k = slam(t, T.ask);
  write(`${s.sideName.toUpperCase()} TO MOVE`, CX, 185, 76, { a, col: css(blend(c, [255, 255, 255], .4)), ls: 4 }); write(`FIND MATE IN ${s.n}`, CX, 305, 138, { ...k, a: k.a * a });
  const left = (T.drop - t) / HIT, n = Math.ceil(left), age = (n - left) * HIT; if (n < 1 || n > 4) return;     // four beats to think
  const last = n === 1 ? [255, 90, 77] : c; write(String(n), CX, CY, 620, { line: 0, a: .85 * Math.exp(-age * 3.6) * pr(age, 0, .04), scale: .86 + .3 * Math.exp(-age * 7), col: css(blend(last, [255, 255, 255], n === 1 ? .25 : .8)) });
}
function fuse(g, t) { if (t < T.ask || t > T.drop) return; const e = 4 * Q + 13, k = cl((T.drop - t) / (4 * HIT)), c = T.drop - t < HIT ? [255, 90, 77] : MOOD.quiz[2]; g.save(); g.lineWidth = 12; g.lineCap = 'round'; g.strokeStyle = css(c); g.shadowColor = css(c); g.shadowBlur = 26; g.setLineDash([8 * e * k, 8 * e]); g.beginPath(); g.moveTo(-e, -e); g.lineTo(e, -e); g.lineTo(e, e); g.lineTo(-e, e); g.closePath(); if (k > .002) g.stroke(); g.restore(); }
function moves(t) {
  for (const [i, c] of s.captions.entries()) { const at = T.lands[i], end = i === N - 1 ? T.promo - .08 : T.lands[i + 1] - .1; if (t < at || t > end) continue; const k = slam(t, at), a = k.a * (1 - pr(t, end - .1, end)), col = MOOD[c.tone][2], mate = c.tone === 'mate';
    write(c.big, CX, 300, mate ? 200 : 142, { ...k, a, col: mate ? '#fff3cf' : '#fff', glow: col }); const y = mate ? 440 : 420; X.save(); X.globalAlpha = a; X.font = '700 52px Inter'; const w = X.measureText(c.small).width + 64; X.fillStyle = 'rgba(7,9,18,.8)'; X.strokeStyle = css(col, .9); X.lineWidth = 4; X.beginPath(); X.roundRect(CX - w / 2, y - 42, w, 84, 42); X.fill(); X.stroke(); X.fillStyle = css(blend(col, [255, 255, 255], .45)); X.textAlign = 'center'; X.textBaseline = 'middle'; X.fillText(c.small, CX, y + 3); X.restore(); }
}
// The last two bars: the channel. One new thing on every hit.
function promo(t) {
  if (t < T.promo - .12) return; const end = END - .42, a = pr(t, T.promo - .12, T.promo) * (1 - pr(t, end - .05, end + .1)), h = n => T.promo + n * HIT, gold = [255, 210, 94]; X.save(); X.globalAlpha = a * .8; X.fillStyle = '#070a14'; X.fillRect(0, 0, W, H); X.restore();
  light(X, CX, 700, 620, gold, .2 * a * (1 + bass(t)));
  const k = slam(t, h(0), .26), z = 330 * k.scale * (1 + .035 * bass(t)); X.save(); X.globalAlpha = k.a * a; X.shadowColor = css(gold, .8); X.shadowBlur = 60; X.drawImage(mark, CX - z / 2, 640 - z / 2, z, z); X.restore();
  const d = t - h(0); if (d > 0 && d < .8) { X.save(); X.globalCompositeOperation = 'lighter'; for (const v of [1, .7]) { X.strokeStyle = css(gold, (1 - d / .8) * v * a); X.lineWidth = 12 * (1 - d / .8) + 1; X.beginPath(); X.arc(CX, 640, 170 + 640 * out(d / .8) * v, 0, 7); X.stroke(); } X.restore(); }
  const n = slam(t, h(0) + .12); write('CHESSMATE AI', CX, 905, 150, { ...n, a: n.a * a }); const q = slam(t, h(1)); write('ONE PUZZLE EVERY DAY', CX, 1050, 92, { ...q, a: q.a * a, col: '#ffd25e', glow: gold });
  const b = slam(t, h(2)), tap = t >= h(3), press = Math.exp(-Math.abs(t - h(3)) * 14) * .09, w = 560, y = 1215; X.save(); X.globalAlpha = b.a * a; X.translate(CX, y); X.scale(b.scale * (1 - press), b.scale * (1 - press)); X.fillStyle = tap ? '#2b3040' : '#ff0033'; X.shadowColor = tap ? 'rgba(0,0,0,.5)' : 'rgba(255,0,51,.7)'; X.shadowBlur = 40; X.beginPath(); X.roundRect(-w / 2, -64, w, 128, 64); X.fill(); X.shadowBlur = 0; X.fillStyle = '#fff'; X.font = '700 58px Inter'; X.textAlign = 'center'; X.textBaseline = 'middle'; X.fillText(tap ? 'Subscribed ✓' : 'Subscribe', 0, 4); X.restore();
  write('@ChessMateAI', CX, 1355, 54, { ...b, a: b.a * a, font: 'Inter', w: '700' });
  if (t > h(2) + .15) { const g = io(pr(t, h(2) + .15, h(3))), x = mix(960, CX + 218, g), yy = mix(1560, y + 14, g); X.save(); X.globalAlpha = a * pr(t, h(2) + .15, h(2) + .3); X.translate(x, yy); X.scale(2.3 * (1 - press), 2.3 * (1 - press)); X.fillStyle = '#fff'; X.strokeStyle = '#10131d'; X.lineWidth = 2.4; X.lineJoin = 'round'; X.beginPath(); X.moveTo(0, 0); X.lineTo(0, 34); X.lineTo(8.5, 26.5); X.lineTo(14, 39); X.lineTo(20, 36.4); X.lineTo(14.6, 24.2); X.lineTo(26, 24); X.closePath(); X.fill(); X.stroke(); X.restore(); if (tap) light(X, x, yy, 150, [255, 255, 255], .8 * Math.exp(-(t - h(3)) * 7) * a); }
}

// ---------- one frame ----------
const [blurred, G] = layer(W, H);
window.draw = f => {
  let t = f / FPS; const again = t >= END - .36, real = t; if (again) t -= END;                     // the last moments already show the first picture, so a replay has no seam
  X.setTransform(1, 0, 0, 1, 0, 0); X.globalAlpha = 1; const dt = .5 / FPS, a = camera(t - dt), b = camera(t + dt), speed = Math.hypot((b.x - a.x) * b.z, (b.y - a.y) * b.z) + Math.abs(b.z - a.z) * 500 + Math.abs(b.r - a.r) * 600, n = speed > 9 ? Math.min(14, 3 + Math.round(speed / 7)) : 1;
  let c; if (n === 1) c = world(X, t); else for (let i = 0; i < n; i++) { c = world(G, t + (i / (n - 1) - .5) * 1.5 / FPS); X.globalAlpha = 1 / (i + 1); X.drawImage(blurred, 0, 0); } X.globalAlpha = 1;
  const glow = glowAt(t), hit = T.lands.reduce((m, h, i) => t >= h ? Math.max(m, Math.exp(-(t - h) * 4) * (i % 2 ? .5 : 1)) : m, 0), quiet = t > T.ask && t < T.drop;
  X.save(); X.globalCompositeOperation = 'lighter'; for (let i = 0; i < 6; i++) { const x = 60 + i * 192, an = .3 * Math.sin(t * (.5 + .13 * i) + i * 1.7) + (540 - x) / 2600, L = 1500, w = 150 + 60 * rnd(i), al = (quiet ? .05 : .08 + .07 * bass(t)) + .26 * hit, x2 = x + Math.sin(an) * L, y2 = Math.cos(an) * L, g = X.createLinearGradient(x, -40, x2, y2); g.addColorStop(0, css(blend(glow, [255, 255, 255], .5), al)); g.addColorStop(1, css(glow, 0)); X.fillStyle = g; X.beginPath(); X.moveTo(x - 10, -40); X.lineTo(x + 10, -40); X.lineTo(x2 + w, y2); X.lineTo(x2 - w, y2); X.fill(); } X.restore();
  X.drawImage(vig, 0, 0, W, H);
  X.save(); X.globalCompositeOperation = 'lighter'; const dust = tint(bok, blend(glow, [255, 255, 255], .6)), push = T.lands.reduce((m, h) => t >= h ? m + 60 * out((t - h) / .9) : m, 0); for (let i = 0; i < 74; i++) { const z = .35 + rnd(i * 2.1) * 1.1, big = rnd(i * 5.3) > .86, r = (big ? 16 + 22 * rnd(i) : 2 + 5 * rnd(i * 3)) * z, sp = 24 + 60 * rnd(i * 7); let y = (rnd(i * 11) * 2000 - (t + 3) * sp - push * z) % 2000; if (y < 0) y += 2000; const x = rnd(i * 13) * W + 26 * Math.sin(t * (.6 + rnd(i)) + i), loopFade = 1; X.globalAlpha = (big ? .2 : .75) * (.45 + .55 * Math.sin(t * 2 + i * 2) ** 2) * loopFade; X.drawImage(dust, x - r, y - 40 - r, 2 * r, 2 * r); } X.restore();
  // the advantage bar comes with the answer: before that it would cover the edge of the board
  const show = pr(real, T.drop - .05, T.drop + .2) * (1 - pr(real, T.promo - .15, T.promo)); if (show > 0) bar(t, show);  visualizer(real, 1, t);
  if (t < T.ask) hook(t); ask(t); moves(t); if (!again) promo(real);
  const flash = (t >= T.drop && t < T.drop + .3 ? .55 * Math.exp(-(t - T.drop) * 16) : 0) + (t >= T.mate && t < T.mate + .3 ? .4 * Math.exp(-(t - T.mate) * 15) : 0) + (real > END - .5 && real < END - .1 ? .9 * Math.exp(-Math.abs(real - END + .36) * 22) : 0); if (flash > .01) { X.fillStyle = `rgba(255,255,255,${cl(flash)})`; X.fillRect(0, 0, W, H); }
  return canvas.toDataURL('image/jpeg', .93);
};
window.ready = true;
