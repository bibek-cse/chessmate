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

// Keep the original quiz timings and YouTube metadata. Each alternative
// starts from the untouched position, independently of the other one.
export function predictionEdit(s) {
  s.edit='predict';
  s.t.choices=[180,220,260];
  s.t.countdown=300;
  s.t.lock=450;
  s.alternatives=s.options.filter(o=>!o.answer).map((o,i)=>{
    const land=486+124*i;
    return {letter:o.l,line:[{...compact(o),land,note:o.first},
      {...compact(o.ref),land:land+34,note:o.why}]};
  });
  return s;
}
