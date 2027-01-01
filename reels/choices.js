// The three options as arrows on the board, so that nobody needs to know square names such as e6 to follow the question.
// Arrow, letter and answer card share one colour. None of them is the colour of a right or wrong answer, and all three look equally strong.
export const CHOICE = ['#ffb020', '#ff6fb5', '#4db8ff'];
const INK = '#101419';
// Colours the three target squares. Call it before the pieces are drawn, so that a piece that can be taken stays clear.
export function drawTargets(x, list, xy, size, grown) {
  list.forEach((o, i) => { if (!grown[i]) return; const b = xy(o.to); x.save(); x.fillStyle = CHOICE[i]; x.globalAlpha = .6 * grown[i]; x.fillRect((b[0] - .5) * size, (b[1] - .5) * size, size, size); x.restore(); });
}
// list: [{from, to, piece, cap}], xy: square → board units from the centre, grown: 0–1 for each arrow
export function drawChoices(x, list, xy, size, grown) {
  const put = [], u = size / 120, all = list.map((o, i) => ({ ...o, i, a: xy(o.from), b: xy(o.to) })).filter(o => grown[o.i] > 0);
  const far = o => Math.hypot(o.b[0] - o.a[0], o.b[1] - o.a[1]);
  all.sort((p, q) => far(q) - far(p));                                    // the shortest arrow lies on top, so it is never hidden
  const turns = new Set();
  for (const o of all) {
    const g = 1 - (1 - Math.min(1, grown[o.i])) ** 3, [a, b] = [o.a, o.b], dx = b[0] - a[0], dy = b[1] - a[1];
    // A knight's arrow turns the corner, which shows how the piece really moves.
    // Two knight moves that would share a path take different corners.
    let corner = Math.abs(dx) > Math.abs(dy) ? [b[0], a[1]] : [a[0], b[1]]; const way = c => [o.from, Math.sign(c[0] - a[0]), Math.sign(c[1] - a[1])].join();
    if (o.piece === 'n') { if (turns.has(way(corner))) corner = [a[0] + b[0] - corner[0], a[1] + b[1] - corner[1]]; turns.add(way(corner)); }
    const pts = o.piece === 'n' ? [a, corner, b] : [a, b];
    const len = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])), total = len.reduce((s, v) => s + v, 0), start = .3, tip = start + (total - (o.cap ? .3 : .12) - start) * g, head = .34;
    const at = d => { let i = 0; while (i < len.length - 1 && d > len[i]) d -= len[i++]; const [p, q] = [pts[i], pts[i + 1]], t = d / len[i]; return { p: [(p[0] + (q[0] - p[0]) * t) * size, (p[1] + (q[1] - p[1]) * t) * size], r: Math.atan2(q[1] - p[1], q[0] - p[0]) }; };
    if (tip < start + head + .02) continue;
    const body = tip - head + .03, line = [at(start).p, ...(pts[2] && len[0] > start && body > len[0] ? [[pts[1][0] * size, pts[1][1] * size]] : []), at(body).p], e = at(tip);
    const shape = (grow, col) => { x.strokeStyle = x.fillStyle = col; x.lineWidth = 21 * u + 2 * grow; x.lineCap = 'butt'; x.lineJoin = 'round'; x.beginPath(); line.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.stroke();
      x.save(); x.translate(...e.p); x.rotate(e.r); x.beginPath(); x.moveTo(0, 0); x.lineTo(-head * size, -30 * u); x.lineTo(-head * size, 30 * u); x.closePath(); x.fill(); if (grow) { x.lineWidth = 2 * grow; x.stroke(); } x.restore(); };
    x.save();
    shape(4 * u, 'rgba(16,20,25,.92)'); shape(0, CHOICE[o.i]); x.restore();
  }
  // Letters go on last. Each sits on a free corner of its target square, away from the other letters.
  for (const o of all.sort((p, q) => p.i - q.i)) {
    const g = Math.min(1, Math.max(0, grown[o.i] * 2 - 1)); if (!g) continue;
    const back = Math.hypot(...o.a.map((v, j) => v - o.b[j])) || 1, from = o.a.map((v, j) => (v - o.b[j]) / back);
    const spots = [[.36, -.36], [-.36, -.36], [.36, .36], [-.36, .36]].map(([p, q]) => [o.b[0] + p, o.b[1] + q].map(v => Math.max(-3.7, Math.min(3.7, v))));
    const score = s => Math.min(1.2, ...put.map(p => Math.hypot(p[0] - s[0], p[1] - s[1])))                       // not on another letter
      - .5 * Math.max(0, (s[0] - o.b[0]) * from[0] + (s[1] - o.b[1]) * from[1])                                     // not on its own arrow
      - .15 * list.filter(k => k !== list[o.i] && Math.hypot(xy(k.to)[0] - s[0], xy(k.to)[1] - s[1]) < .5).length;
    const s = spots.sort((p, q) => score(q) - score(p))[0]; put.push(s);
    x.save(); x.translate(s[0] * size, s[1] * size); x.scale(g * u, g * u); for (const [r, c] of [[33, INK], [28, CHOICE[o.i]]]) { x.fillStyle = c; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill(); }
    x.fillStyle = INK; x.font = '38px Anton'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('ABC'[o.i], 0, 2); x.restore();
  }
}
