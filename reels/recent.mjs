// Finished games only. No video footage, analysis or annotations are imported.
import { Chess } from '../js/chess.js';
import { createHash } from 'node:crypto';

export async function get(path) {
  const res = await fetch('https://lichess.org/api/broadcast/'+path, {
    headers:{'User-Agent':'ChessMateAI/1.0 (https://github.com/bibek-cse/chessmate)'},
    signal:AbortSignal.timeout(12000)
  });
  if (!res.ok) throw Error('Lichess HTTP '+res.status);
  let size=0, chunks=[];
  for await (const data of res.body) {
    size+=data.length;
    if(size>6000000) throw Error('Round exceeds download limit');
    chunks.push(data);
  }
  return Buffer.concat(chunks).toString('utf8');
}

const names={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'};
export const valid = s => typeof s==='string' && /^[\p{L}\p{M}\d .,()'’&:/–-]{2,85}$/u.test(s);
export function position(pgn, tour, url, used, today=Date.now()) {
  const c=new Chess();
  c.loadPgn(pgn);
  const {White:white,Black:black,Date:date,Result:result,FEN,Variant}=c.getHeaders();
  if(FEN || (Variant && Variant!=='Standard') || ![white,black,tour].every(valid)) return;
  if(!/^\d{4}\.\d{2}\.\d{2}$/.test(date)) return;
  const age=today-Date.parse(date.replaceAll('.','-')+'T00:00:00Z');
  if(!(age>=0 && age<=30*86400000)) return;
  const side={'1-0':'w','0-1':'b'}[result];
  if(!side) return;
  const line=c.history({verbose:true});
  const id='live-'+createHash('sha256').update(line.map(m=>m.san).join(' ')).digest('hex').slice(0,16);
  if(used.includes(id)) return;
  // Quiz a check followed by a material capture, not an inferred mate or "best move".
  for(let i=line.length-3;i>=18;i--){
    const [a,b,d]=line.slice(i,i+3);
    if(a.color!==side || !a.san.endsWith('+') || !d.captured || d.captured==='p' ||
       [a,b,d].some(m=>m.promotion||/[ekq]/.test(m.flags))) continue;
    const player=side==='w'?white:black;
    const event=tour.slice(0,46)+' • '+date;
    return {id,white,black,player,event,place:tour,year:Number(date.slice(0,4)),source:url,
      moves:line.slice(0,i+3).map(m=>m.san).join(' '),
      hook:['GUESS','THE GAME','MOVE'],title:player+' gave check. Can you find the move? | '+tour.slice(0,20),
      notes:['Check with the '+names[a.piece]+'.','The reply was '+b.san+'.','The '+names[d.piece]+' takes the '+names[d.captured]+'.'],
      idea:{title:'CHECK, THEN CAPTURE',text:a.san+' drew '+b.san+'. Then came '+d.san+'.'},
      result:player+' won the game ('+result+').',fen:a.before};
  }
}

export async function recent(used) {
  const data=JSON.parse(await get('top'));
  const rounds=data.past?.currentPageResults || [];
  if (!rounds.length) throw Error('No finished Lichess broadcasts');
  const priority = t => /world|rapid|blitz|india/i.test(t.tour.name)?1:0;
  const choices=rounds.filter(t=>/^[a-zA-Z0-9]{8}$/.test(t.round?.id)).sort((a,b)=>priority(b)-priority(a));
  for(const item of choices.slice(0,3)){
    const id=item.round.id;
    await new Promise(resolve=>setTimeout(resolve,1100));
    const games=(await get('round/'+id+'.pgn?moves=true&clocks=false&comments=false&variations=false')).split(/\r?\n\s*(?=\[Event ")/);
    for(const pgn of games.slice(0,40)){
      try {
        const game=position(pgn,item.tour.name,'https://lichess.org/broadcast/-/-/'+id,used);
        if(game) return game;
      } catch { /* skip incomplete scores */ }
    }
  }
}
