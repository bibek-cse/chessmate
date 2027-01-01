import {readFileSync,writeFileSync} from 'node:fs';
import {Chess} from '../js/chess.js';
import {LESSONS} from '../js/lessons.js';
import {Fish,seeded} from './pick.mjs';

const log=JSON.parse(readFileSync(process.argv[3],'utf8'));
const past=log.filter(r=>r.kind==='lesson'),used=new Set(log.map(r=>r.id));
const categories={opening:'Opening',tactics:'Tactics',strategy:'Middlegame strategy',endgame:'Endgame'};
const chapter=Object.keys(categories)[past.length%4], category=categories[chapter];
const pool=JSON.parse(readFileSync(new URL('../data/pack.json',import.meta.url)));
const patterns={
 fork:['Double attacks','Find a square that attacks two targets. Check which target can move with tempo.'],
 pin:['Playing against a pin','Trace the line beyond each defender. What would be exposed if the defender moved?'],
 skewer:['The skewer','Find two targets on the same line. Force the front piece away and look behind it.'],
 discoveredAttack:['Discovered attacks','Which long-range piece is hidden behind a blocker? Look for a useful move by that blocker.'],
 deflection:['Deflection','Identify the defender with the most important job. Can a forcing move pull it away?'],
 quietMove:['The quiet move','Look for a threat the opponent cannot meet. Compare a quiet improvement with the obvious checks.'],
 pawnEndgame:['Pawn races','Count moves to promotion for both sides. Include captures and check whether the king can catch the runner.'],
 rookEndgame:['Active rooks','Compare checking distance and rook activity. Which rook can get behind a passed pawn?'],
 backRankMate:['The back rank','Count the escape squares around the king and trace the files leading to its back rank.'],
 clearance:['Clearance','Which square or line would be useful if one of your pieces moved out of the way?'],
 sacrifice:['Counting compensation','Before giving up material, calculate the most forcing reply and count what you get back.']
};
function *candidates(){
 for(const l of LESSONS)if(l.ch===chapter&&!used.has('lesson-'+l.id))
   yield {...l,...(l.id==='outpost'?{
     title:'Knight outpost or pawn break?',
     text:['White can secure a knight on d5. The black c- and e-pawns have advanced past the point where they could chase it away.',
       'Compare that long-term plan with breaking the pawn chain immediately. Which move gives Black fewer useful replies?'],
     task:'Would you occupy d5 or open a file first?'}:{}),id:'lesson-'+l.id,source:'ChessMate AI training course'};
 const rows=pool.filter(([id,,moves,,tags])=>!used.has('lesson-'+id)&&!used.has(id)&&moves.split(' ').length>=4&&
   (chapter==='strategy'?/middlegame/.test(tags)&&/quietMove|defensiveMove|intermezzo|advantage/.test(tags)&&!tags.includes('mateIn'):
    chapter==='tactics'?tags.split(' ').some(t=>patterns[t])&&!tags.includes('endgame'):tags.includes(chapter)));
 const offset= Math.floor(seeded(String(past.length))()*rows.length);
 for(const [id,fen,moves,rating,tags] of rows.slice(offset).concat(rows.slice(0,offset))){
   const c=new Chess(fen);c.move(moves.split(' ')[0]);
   const motif=tags.split(' ').find(t=>patterns[t]);
   const [topic,tip]=patterns[motif]||['Choosing a plan','Compare forcing moves with improving your least active piece. Check the reply before deciding.'];
   const tip2={opening:'Count developed pieces and check king safety. Can you gain time by attacking while developing?',
    tactics:'List checks, captures and threats. For each candidate, calculate the opponent’s strongest defence.',
    strategy:'Find the weakest target, then count its defenders. Which exchange would change that balance?',
    endgame:'Compare king activity and passed pawns. Calculate the consequences before trading the last pieces.'}[chapter];
   yield {id:'lesson-'+id,fen:c.fen(),title:topic+' • '+rating+' puzzle',text:[tip2,tip],
     task:'Which move would you choose?',keys:[tip,tip2],source:'Lichess • https://lichess.org/training/'+id};
 }
}
const piece={p:'pawn',r:'rook',n:'knight',b:'bishop',q:'queen',k:'king'};
function explain(c,m){
 const who=m.color==='w'?'White':'Black';
 if(c.isCheckmate())return who+' delivers checkmate. The king cannot escape, block the check or capture the attacker.';
 if(c.isDraw())return 'The position is drawn. Check the remaining material and legal moves.';
 if(m.isKingsideCastle()||m.isQueensideCastle())return who+' castles, moving the king away from the centre and bringing the rook into play.';
 const lead=who+' '+(m.captured?'takes the '+piece[m.captured]+' on ':'moves the '+piece[m.piece]+' to ')+m.to+(m.promotion?' and promotes to a '+piece[m.promotion]:'')+'. ';
 const attacks=c.board().flat().filter(p=>p&&p.color!==m.color&&c.attackers(p.square,m.color).includes(m.to))
  .map(p=>'the '+piece[p.type]+' on '+p.square);
 if(attacks.length)return lead+'The '+piece[m.promotion||m.piece]+' now attacks '+attacks.slice(0,2).join(' and ')+'.';
 if(c.isCheck())return lead+'The king is in check. The reply must remove the check.';
 const center=['d4','e4','d5','e5'].filter(q=>c.attackers(q,m.color).includes(m.to));
 return lead+(center.length?'It controls '+center.join(' and ')+'.':c.moves().length===1?'Only one legal reply remains.':'Check what changed on '+m.from+' before choosing a reply.');
}
function variation(fen,analysis){
 const c=new Chess(fen),line=[];
 for(const u of analysis.pv.slice(0,7)){
   const m=c.move(u);
   line.push({fen:c.fen(),from:m.from,to:m.to,san:m.san,note:explain(c,m)});
   if(c.isGameOver())break;
 }
 const score=analysis.mate!=null?(analysis.mate>0?'Mate in ':'Faces mate in ')+Math.abs(analysis.mate):
  (analysis.cp>0?'+':'')+(analysis.cp/100).toFixed(2);
 return {line,score};
}
function plan(l,lines){
 const side=new Chess(l.fen).turn()==='w'?'White':'Black', slides=[];
 let time=0;
 const add=(section,title,text,seconds,pos={},extra={})=>{
   slides.push({section,title,text,start:time,seconds,fen:l.fen,...pos,...extra});time+=seconds;
 };
 const answer=Math.floor(seeded(l.id)()*3),choices=lines.map(v=>v.line[0].san);
 choices.splice(answer,0,choices.shift());
 const letter='ABC'[answer];
 add('Position',l.title,l.task,7);
 for(const t of l.text.slice(0,l.id==='lesson-develop'?undefined:1))add('Game plan',l.title,t,Math.max(9,Math.ceil(t.length/14)));
 add('Your turn',side+' to move','Pick A, B or C. Calculate one reply for each move before you decide.',12,{}, {choices});
 let other=1;
 for(const [i,san] of choices.entries()){
   if(i===answer)continue;
   const v=lines[other++];
   for(const m of v.line.slice(0,3)) add('Alternative '+ 'ABC'[i]+'  /  '+san,m.san,m.note,6,m);
   add('Compare',san+'   '+v.score,'Stockfish evaluation from '+side+'’s perspective. Positive values favour '+side+'. Other moves can also be playable.',7,v.line[Math.min(2,v.line.length-1)]);
 }
 const best=lines[0];
 add('The reveal',letter+'   '+best.line[0].san,'Stockfish’s first choice at depth 16. Follow the reply and look for the idea behind this move.',6,{}, {choices,answer});
 if(l.id!=='lesson-develop')for(const t of l.text.slice(1))add('The idea',l.title,t,Math.max(9,Math.ceil(t.length/14)));
 for(const [i,m] of best.line.entries())add('Main line  /  '+(i+1)+' of '+best.line.length,m.san,m.note,7,m);
 add('Replay','Find the move again',l.task,6);
 add('Remember',best.line[0].san+'   '+best.score,l.keys.join(' • '),Math.max(11,Math.ceil(l.keys.join(' ').length/14)),best.line[0]);
 add('ChessMate AI','Your next move','Practise the position in ChessMate AI. Subscribe for the next lesson.',6,best.line.at(-1));
 const title=(category+' | '+l.title+' • Lesson '+(past.length+1)).slice(0,99);
 const chapters=slides.filter((m,i)=>!i||['Your turn','The reveal','Replay'].includes(m.section)).map(m=>Math.floor(m.start/60)+':'+String(m.start%60).padStart(2,'0')+' '+m.section);
 return {id:l.id,kind:'lesson',edit:'lesson',topic:chapter,side,category,slides,look:'app',pieceSet:'cburnett',music:'memory-reboot',fps:12,t:{total:time*12},
   yt:{title,tags:['chess',category,l.title,'ChessMate AI','chess lessons'],description:[l.task,l.text[0],'',...chapters,'',
   'Train free in ChessMate AI • https://bibek-cse.github.io/chessmate/',l.source,'Stockfish analysis • depth 16',
   'Music: Memory Reboot (Ultra slowed & reverb) — edit by 1ofDkindz.',
   'Chess pieces by Colin M.L. Burnett (cburnett), CC BY-SA 3.0 https://creativecommons.org/licenses/by-sa/3.0/','',
   '#Chess #ChessLessons #ChessMateAI','Puzzle reference: '+l.id].join('\n')}};
}
const fish=await new Fish().init();
try{
 let story;
 for(const l of candidates()){
   const available=new Chess(l.fen).moves({verbose:true}).map(m=>m.lan);
   if(available.length<3)continue;
   const lines=[];
   for(let i=0;i<3;i++){
     const v=await fish.go(l.fen,i?available.join(' '):'',16);
     if(!v?.pv?.length||!available.includes(v.pv[0]))break;
     available.splice(available.indexOf(v.pv[0]),1);
     lines.push(variation(l.fen,v));
   }
   if(lines.length!==3)continue;
   story=plan(l,lines);break;
 }
 if(!story)throw Error('No unused lesson available in '+chapter);
 writeFileSync(process.argv[2],JSON.stringify(story));console.log(story.yt.title, story.t.total/story.fps);
}finally{fish.quit()}
