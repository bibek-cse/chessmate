// Tiny local storage layer: everything stays on this device. The 'crown_' prefix is older than the app's name; keep it, or players lose their progress.
const P = 'crown_', mem = {};
const KEEP = ['settings', 'llm', 'evalcache']; // a reset clears progress, not preferences
export function get(k, d) {
  if (k in mem) return mem[k] ?? d;
  try { const v = localStorage.getItem(P + k); mem[k] = v ? JSON.parse(v) : null; } catch (e) { mem[k] = null; }
  return mem[k] ?? d;
}
export function set(k, v) {
  mem[k] = v;
  try { if (v == null) localStorage.removeItem(P + k); else localStorage.setItem(P + k, JSON.stringify(v)); return true; } catch (e) { return false; }
}
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const keys = () => Object.keys(localStorage).filter(k => k.startsWith(P)).map(k => k.slice(P.length));
export function wipe() { for (const k of keys()) if (!KEEP.includes(k)) set(k, null); }
// Backup file: {app, date, data}. Only plain data comes back in: no markup, and only names this app uses.
const NAMES = ['prof', 'seen', 'missed', 'attempts', 'playstats', 'lessonsDone', 'guess', 'coach', 'phases', 'played', 'pzo', 'pho', 'settings', 'queue'];
export function backup() { return JSON.stringify({ app: 'chessmate-ai', date: new Date().toISOString(), data: Object.fromEntries(NAMES.map(k => [k, get(k, null)]).filter(x => x[1] != null)) }); }
export function restore(text) {
  try {
    const j = JSON.parse(text); if (!['chessmate-ai', 'tactiking'].includes(j.app) || !j.data || !j.data.prof || !(j.data.prof.rating > 0) || /[<>]/.test(text)) return false;
    wipe(); for (const k of NAMES) if (j.data[k] != null) set(k, j.data[k]); return true;
  } catch (e) { return false; }
}
