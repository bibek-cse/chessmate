// Films a reel plan: node reels/render.mjs out/story.json out/reel.mp4 [music.wav]
//   node reels/render.mjs out/story.json --shots 60,440,850 out/   → still frames, to look at before a full render
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, renameSync, mkdirSync, rmSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { cpus } from 'node:os';
import { dirname, extname, normalize, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), [, , STORY, OUT, A3, A4] = process.argv, story = readFileSync(STORY), plan=JSON.parse(story), N=plan.t.total, fps=plan.fps||30;
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json' };
const web = createServer((q, r) => { const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)); try { const b = p === '/story.json' ? story : readFileSync(join(ROOT, p)); r.writeHead(200, { 'content-type': TYPE[extname(p)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } });
web.listen(0, '127.0.0.1'); await once(web, 'listening');
const URL_ = `http://127.0.0.1:${web.address().port}/reels/index.html${["lesson","story","analysis","beat"].includes(plan.edit)?"?"+(plan.edit==="analysis"?"lesson":plan.edit):["quick","predict"].includes(JSON.parse(story).edit)?"?quick":""}`;
const run = (cmd, a) => new Promise((ok, no) => { const p = spawn(cmd, a, { stdio: ['ignore', 'inherit', 'inherit'] }); p.on('error', no); p.on('close', c => c ? no(Error(cmd + ' failed')) : ok()); });
async function open() {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-accelerated-2d-canvas', '--no-sandbox'] }), g = await b.newPage(); let err = '';
  g.on('pageerror', e => { err = err || String(e); });
  await g.goto(URL_); await g.waitForFunction('window.ready', null, { timeout: 120000 }).catch(() => { throw Error('The scene did not start: ' + err); });
  return { frame: async f => Buffer.from((await g.evaluate(f => window.draw(f), f)).split(',')[1], 'base64'), thumb: async () => Buffer.from((await g.evaluate(() => window.thumb())).split(',')[1], 'base64'), close: () => b.close() };
}
if (OUT === '--shots') { const p = await open(); mkdirSync(A4, { recursive: true }); for (const f of A3.split(',')) writeFileSync(join(A4, `f${f.padStart(4, '0')}.jpg`), await p.frame(+f)); if (plan.thumb) writeFileSync(join(A4, 'thumb.jpg'), await p.thumb()); await p.close(); web.close(); }
else {
  const dir = join(dirname(OUT), 'parts'); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  const jobs = Math.max(1, Math.min(4, +process.env.JOBS || cpus().length)), size = Math.ceil(N / (jobs * 2)), parts = []; for (let a = 0; a < N; a += size) parts.push([a, Math.min(N, a + size)]);
  let k = 0; const t0 = Date.now();
  await Promise.all(Array.from({ length: jobs }, async () => { while (k < parts.length) { const i = k++, [a, b] = parts[i], p = await open(), tmp = join(dir, `tmp${i}.mp4`);
    const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps), '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-crf', '20', '-maxrate', '14M', '-bufsize', '28M', '-preset', 'veryfast', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', tmp], { stdio: ['pipe', 'inherit', 'inherit'] }), done = once(ff, 'close');
    for (let f = a; f < b; f++) if (!ff.stdin.write(await p.frame(f))) await once(ff.stdin, 'drain');
    ff.stdin.end(); const [c] = await done; await p.close(); if (c) throw Error('ffmpeg failed on part ' + i); renameSync(tmp, join(dir, `part${i}.mp4`)); console.log(`part ${i + 1}/${parts.length}  ${Math.round((Date.now() - t0) / 1000)}s`); } }));
  if (plan.thumb) { const p = await open(); writeFileSync(OUT.replace(/\.mp4$/, '.jpg'), await p.thumb()); await p.close(); }
  web.close(); writeFileSync(join(dir, 'list.txt'), parts.map((_, i) => `file part${i}.mp4`).join('\n') + '\n');
  // A video that loops gets one fixed volume. A volume that adapts along the way would jump where the end meets the beginning.
  let level = 'loudnorm=I=-14:TP=-1.5:LRA=11';
  if (A3 && (plan.t.loop || plan.beat?.loop || plan.loops)) { const e = spawnSync('ffmpeg', ['-hide_banner', '-i', A3, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' }).stderr, I = +[...e.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].at(-1)[1]; level = `volume=${(-14 - I).toFixed(2)}dB,alimiter=limit=0.84:attack=2:release=60:level=false,aresample=48000,atrim=end_sample=${Math.ceil(N / fps * 48000 / 1024) * 1024}`; }
  // The sound repeats past the end before it is cut, and the cut falls on a whole AAC frame, so the last few milliseconds are music and not encoder silence.
  const sound = A3 ? [...(level.startsWith('volume') ? ['-stream_loop', '-1'] : []), '-i', A3, '-map', '0:v', '-map', '1:a', '-af', level, '-ar', '48000', '-c:a', 'aac', '-b:a', '224k'] : [], tmp = OUT.replace(/\.mp4$/, '.tmp.mp4');
  await run('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-i', join(dir, 'list.txt'), ...sound, '-c:v', 'copy', '-movflags', '+faststart', ...(level.startsWith('volume') ? [] : ['-t', String(N / fps)]), tmp]); renameSync(tmp, OUT); rmSync(dir, { recursive: true, force: true }); console.log(OUT);
}
