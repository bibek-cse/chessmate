// Plans the next longer video: node reels/long.mjs out/story.json out/log.json [analysis | fresh | story id | tactic | opening | any]
// Game analyses and lessons take turns (analysis_share in config.json). When one has nothing new, the other one steps in.
import { readFileSync, writeFileSync } from 'node:fs';
import { make as lesson } from './lesson.mjs';
import { make as analysis } from './analysis.mjs';
const [, , OUT, LOG, ASK = ''] = process.argv, log = JSON.parse(readFileSync(LOG, 'utf8')), want = ASK === 'any' ? '' : ASK, share = JSON.parse(readFileSync(new URL('config.json', import.meta.url))).analysis_share;
const long = log.filter(r => r.kind === 'lesson'), games = long.filter(r => r.edit === 'analysis').length;
let s;
if (/^(analysis|fresh|story-)/.test(want)) s = await analysis(log, want === 'analysis' ? '' : want);
else if (want) s = await lesson(log, want);
else { const order = games < (long.length + 1) * share ? [analysis, lesson] : [lesson, analysis]; try { s = await order[0](log); } catch (e) { console.log(e.message); s = await order[1](log); } }
writeFileSync(OUT, JSON.stringify(s, null, 1)); console.log(s.yt.title, '|', s.edit, '|', s.topic, '|', s.id, '|', s.events.length, 'lines');
