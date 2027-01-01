// Which longer video a Short belongs to. Every Short ends by naming its video and links it in the description.
import { readFileSync } from 'node:fs';
import { MOTIFS } from './motifs.mjs';
import { OPENINGS } from './openings.mjs';

const TOPICS = { ...MOTIFS, ...OPENINGS };      // not from lesson.mjs: pick.mjs loads this file while it is still running
const CFG = JSON.parse(readFileSync(new URL('config.json', import.meta.url)));
export const isLong = r => r.kind === 'lesson' && r.video && r.visibility === 'public';
// What the last card of the Short says about the video.
export function card(r) {
  if (r.edit === 'analysis') return { video: r.video, title: r.title, name: r.name, label: 'FULL GAME ANALYSIS', same: true };
  const M = TOPICS[r.topic]; return { video: r.video, title: r.title, name: M ? M.name.toUpperCase() : r.name || 'CHESS LESSON', label: M?.open ? 'LEARN THIS OPENING' : 'LEARN THIS TACTIC', same: true };
}
// The newest videos first until each has its share of Shorts, then whichever has the fewest. So one video can go on feeding new Shorts.
export function parents(log, want = CFG.shorts_per_video) {
  const kids = {}; for (const r of log) if (r.parent) kids[r.parent] = (kids[r.parent] || 0) + 1;
  // On the daily run, leave out a video that goes public too late for a Short to follow it before the next 06:00 IST.
  const end = new Date(); if (end.getUTCHours() * 60 + end.getUTCMinutes() >= 30) end.setUTCDate(end.getUTCDate() + 1); end.setUTCHours(0, 30, 0, 0);
  const late = r => process.env.DAILY === 'true' && r.public_at && end - new Date(r.public_at) <= 61 * 6e4;
  const rows = log.filter(r => isLong(r) && !late(r)).map((r, i) => ({ r, i, n: kids[r.video] || 0 }));
  return [...rows.filter(x => x.n < want).sort((a, b) => b.i - a.i), ...rows.filter(x => x.n >= want).sort((a, b) => a.n - b.n || b.i - a.i)].map(x => x.r);
}
export const link = n => `${n.label === 'FULL GAME ANALYSIS' ? 'Full game analysis, move by move' : n.label === 'WATCH NEXT' ? 'Watch next' : 'Learn it step by step in the full lesson'}: ${n.title}\nhttps://youtu.be/${n.video}`;
