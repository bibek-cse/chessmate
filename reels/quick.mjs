import {Chess} from '../js/chess.js';

const names={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'};
const plain=m=>!m.promotion && !/[ekq]/.test(m.flags);
const compact=m=>({from:m.from,to:m.to,san:m.san,cap:!!m.captured,piece:m.piece});

// A recorded lead-in must reach exactly the same position as the quiz.
// Otherwise explicitly show an alternative line and reset before the reveal.
function opening(s) {
  if(s.replay && s.game.moves) {
    const c=new Chess(), moves=s.game.moves.split(' ').slice(0,-3);
    const history=moves.map(m=>c.move(m,{strict:true})).slice(-2);
    if(history.length===2 && history.every(plain) && c.fen()===s.fen)
      return {actual:true,fen:history[0].before,line:history.map(compact)};
  }
  const wrong=s.options.find(o=>!o.answer && o.ref);
  return {actual:false,fen:s.fen,line:[wrong,wrong.ref].map(compact)};
}

export function quickEdit(s) {
  const lead=opening(s);
  lead.line.forEach((m,i)=>m.land=[14,69][i]);
  const step=Math.round(132/(s.line.length-1));
  s.line.forEach((m,i)=>m.land=222+i*Math.max(30,step));
  const end=s.line.at(-1).land;
  s.t={slam:222,reply:s.line[1].land,mate:end,recap:end+32,end:end+72,total:end+114};
  s.edit='quick';
  s.lead=lead;
  const piece=names[s.line[0].piece];
  const question=s.replay?'What did '+s.game.player+' play?':'Can you find mate in '+s.n+'?';
  const titles=s.replay?[s.game.title.slice(0,91)]:
    [s.sac?'Why give up the '+piece+'?':s.sideName+' to move. Can you see the mate in '+s.n+'?',
     s.game?.title ? s.game.title+' • Find the finish' : 'One '+piece+' move changes everything | Mate in '+s.n];
  s.yt.titles=titles.map(x=>x.slice(0,91)+' #Shorts');
  s.yt.start=s.seed%s.yt.titles.length;
  const source=s.replay?s.game.result+'\nGame score: '+s.game.source:
    s.game?s.game.white+' vs '+s.game.black+', '+s.game.place+' '+s.game.year:'Lichess puzzle • '+s.rating+' rating. Solution checked with Stockfish.';
  s.yt.description=[s.replay?s.game.white+' vs '+s.game.black+' • '+s.game.event:s.sideName+' to move.',question,
    lead.actual?'':'The opening variation is a try. Watch the board reset for the solution.',
    '',s.solution,s.idea.text,source,'','Play free in ChessMate AI: https://bibek-cse.github.io/chessmate/',
    '', '#chess #ChessMateAI '+(s.replay?'#GuessTheMove':'#checkmate')+' #shorts','','Puzzle reference: '+s.id].join('\n');
  return s;
}

// The puzzle Short, 25 to 33 seconds long and made to be watched twice.
// 0–3.5 s hook: a close-up with two lines of text, then the whole board with the three options. 3.5–8.5 s the timer.
// Then both wrong answers, the answer on the music's drop (frame 457), why it works, the longer video, and back into the first frame.
export const BAR = 428 / 6;                       // one bar of Memory Reboot in frames. The length is a whole number of bars, so the music loops too
const HOOKS = {
  trap: [['THIS LOOKS SAFE.', 'IT IS A TRAP.'], ['ONE CARELESS MOVE', 'LOSES HERE.']],
  mate: [['THIS KING', 'IS DOOMED.'], ['THIS KING', 'CANNOT ESCAPE.'], ['ONE MOVE', 'ENDS THIS GAME.']],
  win: [['ONE MOVE', 'WINS THIS.'], ['IT LOOKS EQUAL.', 'IT IS NOT.'], ['ONE MOVE', 'CHANGES IT ALL.']] };
export function predictionEdit(s, bar = BAR) {
  s.edit = 'predict';
  // The camera move and the three options land on the beats before the drop.
  const beat = bar / 4, top = 457 - Math.ceil((457 - 101.5) / beat) * beat, hit = k => Math.min(99, Math.round(top - k * beat));
  const t = { out: hit(3), choices: [hit(2), hit(1), hit(0)], countdown: 105, lock: 255, swap: 327, trials: 415, slam: 457, reply: 513 };
  s.line.forEach((m, i) => { m.land = i ? t.reply + 38 * (i - 1) : t.slam; });
  t.mate = s.line.at(-1).land; t.recap = t.mate + 46;
  t.total = Math.round(Math.ceil((t.recap + 72 + 64 + 22) / bar) * bar); t.loop = t.total - 22; t.more = t.loop - 64; t.end = Math.round(t.recap + (t.more - t.recap) * .6);
  s.t = t;
  const kind = s.trap ? 'trap' : s.line.at(-1).san.endsWith('#') && !s.game ? 'mate' : 'win', list = HOOKS[kind].filter(h => kind !== 'win' || h[0] !== 'IT LOOKS EQUAL.' || s.equal);
  s.open = s.open || { lines: list[(s.seed || 0) % list.length], danger: kind === 'mate' };
  s.alternatives = s.options.filter(o => !o.answer).map((o, i) => { const land = t.lock + 24 + 72 * i; return { letter: o.l, line: [{ ...compact(o), land, note: o.first }, { ...compact(o.ref), land: land + 32, note: o.why }] }; });
  return s;
}
