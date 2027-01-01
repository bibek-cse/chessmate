import {boards,sets} from './designs.js';
import * as T from 'three';
import {SVGLoader} from 'three/addons/loaders/SVGLoader.js';

const s=await (await fetch('/story.json')).json(), canvas=document.querySelector('#o'), x=canvas.getContext('2d');
const W=1080,H=1920,mid=965,SL=s.t.slam,END=s.t.mate;
const board=boards[s.look]||boards.slate, finish=sets[s.pieceSet]||sets.classic;
const cyan='#56ffea',gold='#ffd461',ivory='#fffaf0',ink='#101419',red='#ff695a';
const hex=c=>'#'+c.toString(16).padStart(6,'0');
const mix=(a,b,t)=>a+(b-a)*t,cl=(v,l=0,h=1)=>Math.min(h,Math.max(l,v));
const smooth=v=>cl(v)**2*(3-2*cl(v)),ease=(a,b,f)=>smooth((f-a)/(b-a));
const fade=(a,b,f,d=7)=>ease(a,a+d,f)*(1-ease(b-d,b,f));
const xy=k=>{const r=k.charCodeAt(0)-100.5,v=4.5-Number(k[1]);return s.side==='w'?[r,v]:[-r,-v]};
const brand=new Image();brand.src='../icons/mark.svg';await brand.decode();
await Promise.all(['80px Anton','700 40px Inter','500 36px Inter'].map(v=>document.fonts.load(v)));

// The flat pieces and the rotating extruded piece share the same silhouette.
const paths={
 p:'M24 87 Q23 76 32 72 Q38 60 40 50 A19 19 0 1 1 60 50 Q62 60 68 72 Q77 76 76 87Z',
 n:'M15 88 Q17 79 24 75 Q26 66 48 48 L23 58 L13 47 L35 24 L32 10 L46 17 L56 9 Q86 23 81 74 L87 88Z',
 b:'M15 88 L19 77 L31 72 L36 59 Q15 42 42 23 L46 20 A7 7 0 1 1 54 20 Q83 40 64 59 L69 72 L81 77 L85 88Z',
 r:'M14 88 L16 77 L26 70 L28 42 L17 35 L17 14 L31 14 L31 25 L43 25 L43 14 L57 14 L57 25 L69 25 L69 14 L83 14 L83 35 L72 42 L74 70 L84 77 L86 88Z',
 q:'M14 88 L19 76 L25 71 L11 27 L32 45 L31 18 L44 43 L50 12 L56 43 L69 18 L68 45 L89 27 L75 71 L81 76 L86 88Z',
 k:'M17 88 L20 76 L26 72 L24 60 C-2 29 31 26 45 43 L45 25 L35 25 L35 16 L45 16 L45 7 L55 7 L55 16 L65 16 L65 25 L55 25 L55 43 C69 26 102 29 76 60 L74 72 L80 76 L83 88Z'
};
const detail={p:'M33 73 H67',n:'M39 32 L45 31 M27 76 H80 M61 23 Q77 41 71 62',b:'M35 60 H65 M31 72 H69 M62 28 L48 45',r:'M28 42 H72 M26 70 H74',q:'M24 61 Q50 53 76 61 M25 71 Q50 64 75 71',k:'M24 60 Q50 51 76 60 M26 72 Q50 65 74 72 M50 45 V55'};
const sprites={};
for(const c of 'wb')for(const t in paths){
 const v=document.createElement('canvas');v.width=v.height=320;
 const g=v.getContext('2d');g.scale(3.2,3.2);g.lineJoin=g.lineCap=s.pieceSet==='prism'?'butt':'round';
 const shape=new Path2D(paths[t]),light=c==='w';
 g.strokeStyle=light?'#14151b':'#faf4e6';g.lineWidth=light?6:4;
 g.fillStyle=finish[light?4:5];g.stroke(shape);g.fill(shape);
 g.lineWidth=3;g.stroke(new Path2D(detail[t]));
 if(t==='q')for(const [a,b] of [[11,27],[31,18],[50,12],[69,18],[89,27]]){g.beginPath();g.arc(a,b,4,0,Math.PI*2);g.fill();g.stroke()}
 if(s.pieceSet==='regency'){g.strokeStyle='#c59336';g.lineWidth=3;g.stroke(new Path2D('M26 82 H74'))}
 sprites[c+t]=v;
}
function makeHero(){
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
 renderer.setSize(650,650);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(34,1,1,600);camera.position.z=210;
 const path=paths[s.line[0].piece];
 const vector=new SVGLoader().parse('<svg xmlns="http://www.w3.org/2000/svg"><path d="'+path+'"/></svg>');
 const geo=new T.ExtrudeGeometry(vector.paths[0].toShapes(true),{depth:16,bevelSegments:3,bevelThickness:2,bevelSize:1.3});
 geo.center();geo.rotateX(Math.PI);
 const mesh=new T.Mesh(geo,[new T.MeshStandardMaterial({color:s.side==="w"?0xfafff8:0x233449,metalness:.24,roughness:.27}),new T.MeshStandardMaterial({color:0x15d8c3,roughness:.31,metalness:.54})]);
 const light=new T.DirectionalLight(0xffffff,2.7);light.position.set(3,6,6);
 scene.add(mesh,light,new T.AmbientLight(0xc9ffff,1.5));
 return t=>{mesh.rotation.set(.3*(1-t),Math.PI*2*t,-.18*(1-t));renderer.render(scene,camera);return renderer.domElement};
}
const hero=makeHero();
function label(str,px,py,size,col=ivory,max=950,font='Anton',align='center'){
 x.save();x.textAlign=align;x.textBaseline='middle';x.fillStyle=col;x.font=(font==='Inter'?'700 ':'')+size+'px '+font;
 x.fillText(str,px,py,max);x.restore();
}
function rect(px,py,w,h,r,col){x.fillStyle=col;x.beginPath();x.roundRect(px,py,w,h,r);x.fill()}
function dot(px,py,r,col){x.fillStyle=col;x.beginPath();x.arc(px,py,r,0,7);x.fill()}
const bg=x.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#0c1017');bg.addColorStop(.48,hex(board[3]));bg.addColorStop(1,'#090c11');
const boardArt=document.createElement('canvas');boardArt.width=boardArt.height=1600;
const ctx=boardArt.getContext('2d');
for(let i=0;i<8;i++)for(let j=0;j<8;j++){
 const d=(i+j)%2;ctx.fillStyle=d?'#82868c':'#ebece9';ctx.fillRect(i*200,j*200,200,200);
 ctx.globalAlpha=d?.43:.18;ctx.fillStyle=hex(board[d]);ctx.fillRect(i*200,j*200,200,200);ctx.globalAlpha=1;
}
function positions(fen,line){
 const pieces={},frames=[];
 fen.split(' ')[0].split('/').forEach((row,i)=>{let col=0;for(const a of row){if(+a)col+=+a;else pieces['abcdefgh'[col++]+(8-i)]=(a===a.toLowerCase()?'b':'w')+a.toLowerCase()}});
 for(const m of line){
  if(!pieces[m.from])throw Error('Missing piece at '+m.from);
  frames.push({...m,before:{...pieces},sprite:pieces[m.from]});
  pieces[m.to]=pieces[m.from];delete pieces[m.from];
 }
 return frames;
}
const intro=positions(s.lead.fen,s.lead.line),main=positions(s.fen,s.line);
function focus(m) {
 const a=xy(m.from),b=xy(m.to);
 return b.map((v,i)=>cl(mix(a[i],v,.8),-1.82,1.82));
}
function draw(f) {
 const opening=f<129,line=opening?intro:main;
 let i=0;
 while(i+1<line.length && f>=line[i+1].land-23)i++;
 const m=line[i],last=line[Math.max(0,i-1)],dt=f-m.land,travel=ease(-12,0,dt);
 const first=!opening&&i===0,final=!opening&&i===line.length-1;
 const tint=opening?(s.lead.actual?gold:red):first?cyan:final?gold:i%2?'#98ee99':cyan;
 const from=xy(m.from),to=xy(m.to),pan=ease(-23,-3,dt),pulse=dt>=0?Math.exp(-dt/6):0;
 const wide=ease(90,150,f)*(1-ease(180,218,f));
 const magnify=(1-wide)*(first||final?1.5:1.28)+wide;
 const size=124*(magnify+.065*pulse+.028*Math.sin(f*.04));
 const target=focus(m).map((v,j)=>mix(focus(last)[j],v,pan)*(1-wide));
 const rotation=(1-wide)*(.055*Math.sin(f*.024)+.02*(i%2?-1:1));
 x.fillStyle=bg;x.fillRect(0,0,W,H);
 x.save(); x.beginPath();x.rect(0,310,W,1270);x.clip();
 x.translate(540+10*pulse*Math.cos(dt*2),mid+13*pulse*Math.sin(dt*3));x.rotate(rotation);
 x.translate(-size*target[0],-size*target[1]);
 rect(-size*4-10,-size*4-10,size*8+20,size*8+20,14,hex(board[3]));
 x.drawImage(boardArt,-size*4,-size*4,size*8,size*8);
 for(const [a,b] of [from,to]){
  x.save();x.globalAlpha=(dt<0?.22:.65)*(1-wide);x.shadowBlur=36;x.shadowColor=tint;
  rect((a-.5)*size,(b-.5)*size,size,size,2,tint);x.restore();
 }
 function piece(key,a,b,scale=1,glow=false){
  x.save();x.translate(a*size,b*size);x.scale(scale,scale);
  x.shadowBlur=glow?30:6;x.shadowColor=glow?tint:'#0006';x.shadowOffsetY=glow?0:5;
  x.drawImage(sprites[key],-size/2,-size/2,size,size);x.restore();
 }
 for(const [square,key] of Object.entries(m.before)){
   if(square===m.from || (square===m.to&&dt>=0))continue;
   piece(key,...xy(square),square===m.to?1-.75*ease(-4,0,dt):1);
 }
 const arc=Math.sin(travel*Math.PI);
 piece(m.sprite,mix(from[0],to[0],travel),mix(from[1],to[1],travel)-arc*(m.piece==='n'?.52:.14),1+arc*.32+pulse*.16,dt>=-10);
 if(dt>=0){
  const dx=to[0]*size,dy=to[1]*size;
  if(dt<15){
   x.save();x.strokeStyle=tint;x.lineWidth=8*(1-dt/15);x.globalAlpha=1-dt/15;
   x.beginPath();x.arc(dx,dy,size*(.33+dt*.065),0,7);x.stroke();x.restore();
  }
  const badge=m.san.endsWith('#')?'#':m.san.endsWith('+')?'+':first?(s.sac?'!!':'!'):m.cap?'×':opening&&!s.lead.actual?'?':'✓';
  x.save();x.translate(dx+(to[0]-target[0]>1.5?-.43:.43)*size,dy-.42*size);
  x.scale(1+pulse*.4,1+pulse*.4);dot(0,0,36,ink);dot(0,0,32,tint);label(badge,0,2,40,ink,55,'Inter');x.restore();
 }
 x.restore();
 const shade=x.createLinearGradient(0,270,0,1610);
 shade.addColorStop(0,'#0c1017');shade.addColorStop(.15,'#0c101700');shade.addColorStop(.84,'#090c1100');shade.addColorStop(1,'#090c11');
 x.fillStyle=shade;x.fillRect(0,270,W,1400);
 const context=s.replay?s.game.event:s.game?s.game.title:'MATE IN '+s.n;
 label(context.toUpperCase(),540,140,32,gold,870,'Inter');
 const heading=opening?(s.lead.actual?s.game.white+' vs '+s.game.black:'WHAT IF '+intro[0].san+'?'):
   final&&dt>=0?(s.replay?s.idea.title:'CHECKMATE'):f<198?s.sideName.toUpperCase()+' TO MOVE':first?(s.sac?'THE SACRIFICE':s.replay?s.game.player.toUpperCase()+'’S MOVE':'THE KEY MOVE'):'THE REPLY';
 label(heading,540,240,80,ivory,920);
 const caption=opening?(s.lead.actual?'In the game':'Alternative line'):f<200?'Find the move':final&&dt>=0?s.idea.text:m.note;
 if(dt>=0){
   const str=m.san; x.font='72px Anton';const w=x.measureText(str).width+78;
   rect(540-w/2,1396,w,104,20,ink);label(str,540,1454,72,tint);
 }
 label(caption||'',540,1552,43,ivory,890,'Inter');
 const close=ease(END+48,END+64,f);
 x.save();x.globalAlpha=1-close;x.drawImage(brand,380,1644,55,55);label('@ChessMateAI',571,1674,34,'#f2f5fb',320,'Inter');x.restore();
 if(close){
  x.save();x.globalAlpha=close;
  rect(166,1620,748,94,47,gold);label('Play free in ChessMate AI  ↗',540,1667,42,ink,680,'Inter');x.restore();
 }
 // Editorial cutaway hides the reset from a hypothetical variation.
 const card=fade(94,159,f,10);
 if(card){
  x.save();x.globalAlpha=card;x.fillStyle='#0a101acf';x.fillRect(0,0,W,H);
  x.translate(540,930+65*(1-card));x.rotate(-.055+.02*(f-94)/65);
  rect(-468,-168,936,336,4,'#f7f2df');
  label(s.lead.actual?'THE TURNING POINT':'REWIND   /   TRY AGAIN',0,-106,35,ink,800,'Inter');
  rect(-409,-52,818*ease(97,114,f),148,0,'#ffd34a');
  label(s.replay?'WHAT DID '+s.game.player.toUpperCase()+' PLAY?':'FIND MATE IN '+s.n,0,32,104,ink,778);
  x.restore();
 }
 const show=fade(171,221,f,10);
 if(show){
   x.save();x.globalAlpha=show;x.fillStyle='#09111bb0';x.fillRect(0,0,W,H);
   const t=ease(172,215,f),drop=ease(208,222,f);
   x.translate(540,910+drop*180);x.rotate(-.085);x.shadowBlur=45;x.shadowColor=cyan;
   rect(-600,-38,1200,76,1,cyan);x.shadowBlur=0;
   const w=560*show*(1+.09*t);x.drawImage(hero(t),-w/2,-w/2,w,w);x.restore();
 }
 if(f>=SL && f<SL+9){x.save();x.globalAlpha=.35*(1-(f-SL)/9);x.fillStyle=cyan;x.fillRect(0,0,W,H);x.restore()}
 if(f>s.t.total-7){x.fillStyle='rgba(0,0,0,'+ease(s.t.total-7,s.t.total,f)+')';x.fillRect(0,0,W,H)}
 return canvas.toDataURL('image/jpeg',.94);
}
window.draw=draw;
window.ready=true;
