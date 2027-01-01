// The second choice of music for Shorts. Memory Reboot is the default; "other_music" in config.json is the share that gets one of the
// tracks in music/mix.json instead. They take turns, and the length and the hits of the Short follow the track's own beat.
import { existsSync, readFileSync } from 'node:fs';
const at = f => new URL(f, import.meta.url), CFG = JSON.parse(readFileSync(at('config.json')));
export const MIX = JSON.parse(readFileSync(at('music/mix.json'))).tracks.filter(t => existsSync(at('music/' + t.file)));
// log: every upload so far. Returns a track, or null for the default.
export function nextTrack(log, edit, share = CFG.other_music || 0, force = process.env.MUSIC || '') {
  const fits = MIX.filter(t => edit !== 'story' || t.story), shorts = log.filter(r => r.kind !== 'lesson'), k = shorts.length;
  if (force && force !== 'auto') return fits.find(t => t.id === force) || null;
  if (!fits.length || Math.floor((k + 1) * share + 1e-9) === Math.floor(k * share + 1e-9)) return null;
  const last = t => shorts.findLastIndex(r => r.music === t.id);
  return [...fits].sort((a, b) => last(a) - last(b))[0];                   // the one that has waited longest
}
export const credit = (s, t) => { s.music = t.id; s.yt.description = s.yt.description.replace('\n\n#chess', () => `\n\nMusic: ${t.title} — ${t.credit}.\n\n#chess`); return s; };
// A story Short keeps its timing up to the answer; only the end moves, so that it closes on a whole bar.
export function retime(s, t) {
  const B = { ...s.beat }, total = Math.round(Math.ceil((B.more + 72) / t.bar) * t.bar); Object.assign(B, { total, loop: total - 22, more: total - 80 });
  s.beat = B; s.t = { ...s.t, total }; return credit(s, t);
}
