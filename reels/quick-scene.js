import {boards,sets} from './designs.js';
import {CHOICE,drawChoices,drawTargets} from './choices.js';
import * as T from 'three';
import {SVGLoader} from 'three/addons/loaders/SVGLoader.js';

const s=await (await fetch('/story.json')).json(), canvas=document.querySelector('#o'), x=canvas.getContext('2d');
const W=1080,H=1920,mid=965,SL=s.t.slam,END=s.t.mate;
const appBoard=s.look==='app';
const board=appBoard?[0xdce3ee,0x7088ab,'#566C8E',0x171e2b]:boards[s.look]||boards.slate, finish=sets[s.pieceSet]||sets.classic;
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
if(s.pieceSet==='cburnett'){
 // Use the exact SVGs already bundled in the app's pieces.css.
 await Promise.all([...'wb'].flatMap(c=>Object.keys(paths).map(async t=>{
   const probe=document.createElement('span');
   probe.className='pc '+c+t;
   document.body.append(probe);
   const url=getComputedStyle(probe).backgroundImage;
   probe.remove();
   const img=new Image();
   img.src=url.slice(5,-2);
   await img.decode();
   sprites[c+t]=img;
 })));
}else for(const c of 'wb')for(const t in paths){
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
 const d=(i+j)%2;
 if(appBoard){
   ctx.fillStyle=hex(board[d]);ctx.fillRect(i*200,j*200,200,200);
   ctx.fillStyle=d?'#EDF1F8':board[2];ctx.font='700 39px Inter';
   if(!i)ctx.fillText(String(s.side==='w'?8-j:j+1),9,j*200+48);
   if(j===7)ctx.fillText('abcdefgh'[s.side==='w'?i:7-i],i*200+162,1580);
   continue;
 }
 ctx.fillStyle=d?'#82868c':'#ebece9';ctx.fillRect(i*200,j*200,200,200);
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
const predict=s.edit==='predict', main=positions(s.fen,s.line);
const intro=predict?[]:positions(s.lead.fen,s.lead.line);
const recorded=!predict && s.lead.actual;
const trials=(s.alternatives||[]).map(a=>positions(s.fen,a.line));
const context=s.context||(s.replay?s.game.event:s.game?s.game.title:'MATE IN '+s.n);
const question=s.ask||(s.replay?'What did '+s.game.player+' play?':'Find mate in '+s.n);
const finalMove=main.at(-1), result={...finalMove.before,[finalMove.to]:finalMove.sprite};
delete result[finalMove.from];

// The opening. The last 22 frames run through the same shot with negative time, so the end flows into the first frame.
const HK=s.open||{lines:['ONE MOVE','WINS THIS.']},OUT=s.t.out||47,pop=(f,t0,d=7)=>1-(1-cl((f-t0)/d))**3;
function shout(str,y,size,col,f,t0,out=1e9){if(f<t0)return;const k=pop(f,t0);x.save();x.globalAlpha=cl((f-t0)/3)*(1-ease(out-5,out,f));x.font=size+'px Anton';const w=x.measureText(str).width;if(w>930)size*=930/w;x.translate(540,y);x.scale(mix(1.4,1,k),mix(1.4,1,k));x.shadowColor='rgba(0,0,0,.75)';x.shadowBlur=26;x.shadowOffsetY=7;label(str,0,0,size,col,1000);x.restore()}
const king=(s.kings?.[0]&&xy(s.kings[0]))||[0,0];
function camera(h){const o=ease(OUT-4,OUT+8,h),z=mix(2.3+.0085*(h+22),1,o),l=Math.max(0,4-540/(120*z)),m=Math.max(0,4-700/(120*z));return{z,o,x:mix(cl(king[0],-l-.35,l+.35),0,o),y:mix(cl(king[1]+.35,-m-.9,m+.5),0,o),r:mix(.05+.0006*h,0,o)}}
const HITS=[12,OUT,...s.t.choices];
function study(f){
 const back=f>=s.t.loop&&s.t.loop,h=back?f-s.t.total:f;
 const recap=f>=s.t.recap&&!back, countdown=f>=s.t.countdown && !recap && !back, cam=recap?{z:1,o:1,x:0,y:0,r:0}:camera(h), hook=!recap&&h<s.t.countdown-3;
 const center=875, size=120;
 x.fillStyle=bg;x.fillRect(0,0,W,H);
 const head=()=>{const a=recap?1:ease(s.t.countdown-6,s.t.countdown+4,h);if(!a)return;x.save();x.globalAlpha=a;
  label(context.toUpperCase(),540,125,36,gold,850,'Inter');
  label(recap?s.idea.title:question,540,225,82,ivory,930);
  label(recap?'THE KEY IDEA':s.sideName.toUpperCase()+' TO MOVE',540,326,36,cyan,880,'Inter');x.restore()};
 const jolt=recap?0:HITS.reduce((n,t)=>n+(h>=t?Math.exp(-(h-t)/4)*(t===OUT?1.6:1):0),0);
 x.save();x.translate(540+9*jolt*Math.cos(h*2.1),mix(1010,center,cam.o)+10*jolt*Math.sin(h*2.7));
 x.rotate(cam.r);x.scale(cam.z*(1+.012*jolt),cam.z*(1+.012*jolt));x.translate(-cam.x*size,-cam.y*size);
 if(appBoard){x.beginPath();x.roundRect(-480,-480,960,960,13);x.clip()}
 x.drawImage(boardArt,-480,-480,960,960);
 if(recap)for(const square of [finalMove.from,finalMove.to]){
   const [a,b]=xy(square);
   x.fillStyle=appBoard?'rgba(240,190,78,.5)':'#33ffe690';x.fillRect((a-.5)*size,(b-.5)*size,size,size);
 }
 const grown=s.options.map((_,i)=>cl((h-s.t.choices[i]+4)/12));
 if(!recap&&cam.o<1&&s.kings?.[0]){const c=HK.danger?red:gold,p=(h+44)%17.83/17.83;x.save();x.globalAlpha=(1-cam.o)*(.5+.3*Math.exp(-p*4));x.shadowBlur=30;x.shadowColor=c;x.fillStyle=c;x.fillRect((king[0]-.5)*size,(king[1]-.5)*size,size,size);x.globalAlpha=(1-cam.o)*(1-p)*.9;x.strokeStyle=c;x.lineWidth=5;x.beginPath();x.arc(king[0]*size,king[1]*size,size*(.5+p*.75),0,7);x.stroke();x.restore()}
 if(!recap)drawTargets(x,s.options,xy,size,grown);
 // All pieces are drawn equally here. The three options get arrows of equal strength, so nothing gives the answer away.
 for(const [sq,key] of Object.entries(recap?result:main[0].before)){
   const [a,b]=xy(sq);
   x.drawImage(sprites[key],(a-.5)*size,(b-.5)*size,size,size);
 }
 if(!recap)drawChoices(x,s.options,xy,size,grown);
 x.restore();
 if(!appBoard)for(let i=0;i<8;i++){
   const j=s.side==='w'?i:7-i;
   label('abcdefgh'[j],120+i*size,1384,27,ivory,36,'Inter');
   label(String(8-j),32,455+i*size,26,ivory,36,'Inter');
 }
 if(recap){
   label(s.solution,540,1466,53,cyan,930);
   label(s.idea.text,540,1558,44,ivory,930,'Inter');
   const u=ease(s.t.end-10,s.t.end+8,f);
   x.save();x.globalAlpha=1-u;label('Did you pick '+s.answer+'?',540,1675,52,gold);x.restore();
   x.save();x.globalAlpha=u;rect(156,1618,768,98,49,gold);
   label('Play free in ChessMate AI  ↗',540,1667,43,ink,700,'Inter');x.restore();
 }else{
   if(hook||cam.z>1.01){const g=x.createLinearGradient(0,0,0,H),q=cl(1-ease(s.t.countdown-10,s.t.countdown-1,h));g.addColorStop(0,'#0a0e15');g.addColorStop(.2,'#0a0e15e0');g.addColorStop(.34,'#0a0e1500');g.addColorStop(.74,'#0a0e1500');g.addColorStop(.9,'#0a0e15d8');g.addColorStop(1,'#0a0e15');x.save();x.globalAlpha=q*(1-cam.o);x.fillStyle=g;x.fillRect(0,0,W,H);x.restore()}
   s.options.forEach((o,i)=>{
     const a=ease(s.t.choices[i]-5,s.t.choices[i]+5,h);
     if(!a)return;
     x.save();x.globalAlpha=a;x.translate(214+326*i,1492+35*(1-a));
     rect(-151,-73,302,146,22,'#f6f4ed');
     rect(-151,55,302,18,[0,0,22,22],CHOICE[i]);dot(-97,-15,35,ink);dot(-97,-15,31,CHOICE[i]);label(o.l,-97,-14,38,ink);
     label(o.san,39,-16,57,ink,165);label(o.label,0,35,27,ink,274,'Inter');x.restore();
   });
   if(countdown){
     const left=s.t.lock-f, color=left<=60?red:gold;
     label('Pick A, B or C',470,1640,54,ivory);
     {const z=1+.45*Math.exp(-(150-left)%30/5);x.save();x.translate(748,1640);x.scale(z,z);label(String(Math.ceil(left/30)),0,0,80,color);x.restore()}
     rect(120,1702,840,13,6,'#444857');
     rect(120,1702,840*left/(s.t.lock-s.t.countdown),13,6,color);
   }else label('@ChessMateAI',540,cam.o<1?1790:1650,36,ivory,600,'Inter');
   if(h<0)shout('AND THAT’S WHY…',300,150,gold,h,-16,-2);
   shout(HK.lines[0],245,165,ivory,h,-3,OUT);shout(HK.lines[1],425,190,HK.danger?red:gold,h,12,OUT);
   if(h>=-3&&h<OUT){const who=s.game?.white?s.game.white+'  vs  '+s.game.black:s.card?s.card[0]+'  •  '+s.card[2]:s.rating?context+'  •  rated '+s.rating:context,k=pop(h,-3,9)*(1-ease(OUT-5,OUT,h));x.save();x.globalAlpha=k;x.font='700 38px Inter';const w=Math.min(960,x.measureText(who.toUpperCase()).width+70);rect(540-w/2,1596,w,84,42,'#f6f4ed');label(who.toUpperCase(),540,1640,38,ink,w-50,'Inter');if(s.game?.white&&s.context)label(s.context.toUpperCase(),540,1722,34,gold,900,'Inter');x.restore()}
   shout('3 MOVES.',150,120,ivory,h,OUT+3,s.t.countdown-4);shout('ONLY 1 WORKS.',295,140,gold,h,OUT+10,s.t.countdown-4);
 }
 head();
 {const d=h-12,e=h-OUT;if(!recap&&d>=0&&d<8){x.save();x.globalAlpha=.3*(1-d/8);x.fillStyle=HK.danger?red:gold;x.fillRect(0,0,W,H);x.restore()}if(!recap&&e>=0&&e<7){x.save();x.globalAlpha=.4*(1-e/7);x.fillStyle='#fff';x.fillRect(0,0,W,H);x.restore()}}
 nextCard(f);
  return canvas.toDataURL('image/jpeg',.94);
}

// The last three seconds name the longer video this Short belongs to.
function nextCard(f){
 if(!s.t.more||f<s.t.more||f>s.t.loop+8)return;
 const N=s.next||{label:'FREE CHESS PUZZLES',name:'PLAY NOW'},go=ease(s.t.loop,s.t.loop+8,f),a=ease(s.t.more,s.t.more+6,f)*(1-go),z=mix(1.14,1,1-(1-cl((f-s.t.more)/10))**3)*(1+1.3*go);
 x.save();x.globalAlpha=a;x.fillStyle='#080e19ee';x.fillRect(0,0,W,H);x.translate(540,880);x.rotate(.035+.0004*(f-s.t.more)+.12*go);x.scale(z,z);
 x.shadowBlur=60;x.shadowColor='rgba(0,0,0,.6)';rect(-486,-320,972,640,8,'#faf4e1');x.shadowBlur=0;
 rect(-420,-262,840*ease(s.t.more,s.t.more+14,f),104,0,gold);
 label(N.label||'WATCH NEXT',0,-209,62,ink,820);label(N.name,0,-60,112,ink,868);
 label(s.next?'FULL VIDEO ON OUR CHANNEL':'IN CHESSMATE AI',0,46,36,ink,820,'Inter');label('@ChessMateAI',0,160,92,ink,868);x.restore();
 x.save();x.globalAlpha=a*ease(s.t.more+14,s.t.more+22,f);rect(140,1294,800,104,52,gold);label('Play free in ChessMate AI  ↗',540,1348,46,ink,720,'Inter');x.restore();
}
function focus(m) {
 const a=xy(m.from),b=xy(m.to);
 return b.map((v,i)=>cl(mix(a[i],v,.8),-1.82,1.82));
}
function draw(f) {
 if(predict&&(f<s.t.lock||f>=s.t.recap))return study(f);
 const trial=f<s.t.swap?0:1;
 const opening=predict?f<s.t.trials:f<129,line=opening?(predict?trials[trial]:intro):main;
 let i=0;
 while(i+1<line.length && f>=line[i+1].land-23)i++;
 const m=line[i],last=line[Math.max(0,i-1)],dt=f-m.land,travel=ease(-12,0,dt);
 const first=!opening&&i===0,final=!opening&&i===line.length-1;
 const tint=opening?(recorded?gold:red):first?cyan:final?gold:i%2?'#98ee99':cyan;
 const from=xy(m.from),to=xy(m.to),pan=ease(-23,-3,dt),pulse=dt>=0?Math.exp(-dt/6):0;
 const wide=predict?ease(s.t.trials-17,s.t.trials+7,f)*(1-ease(SL-48,SL-4,f)):ease(90,150,f)*(1-ease(180,218,f));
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
  const badge=m.san.endsWith('#')?'#':m.san.endsWith('+')?'+':first?(s.sac?'!!':'!'):m.cap?'×':opening&&!recorded?'?':'✓';
  x.save();x.translate(dx+(to[0]-target[0]>1.5?-.43:.43)*size,dy-.42*size);
  x.scale(1+pulse*.4,1+pulse*.4);dot(0,0,36,ink);dot(0,0,32,tint);label(badge,0,2,40,ink,55,'Inter');x.restore();
 }
 x.restore();
 const shade=x.createLinearGradient(0,270,0,1610);
 shade.addColorStop(0,'#0c1017');shade.addColorStop(.15,'#0c101700');shade.addColorStop(.84,'#090c1100');shade.addColorStop(1,'#090c11');
 x.fillStyle=shade;x.fillRect(0,270,W,1400);

 label(context.toUpperCase(),540,140,32,gold,870,'Inter');
 const heading=predict?(opening?'OPTION '+s.alternatives[trial].letter+'  /  WHAT IF?':
   first?'ANSWER  '+s.answer+'   •   '+m.san:final&&dt>=0?(m.san.endsWith('#')?'CHECKMATE':s.idea.title):m.solver?'THE FOLLOW-UP':'THE REPLY'):opening?(recorded?s.game.white+' vs '+s.game.black:'WHAT IF '+intro[0].san+'?'):
   final&&dt>=0?(s.replay?s.idea.title:'CHECKMATE'):f<198?s.sideName.toUpperCase()+' TO MOVE':first?(s.sac?'THE SACRIFICE':s.replay?s.game.player.toUpperCase()+'’S MOVE':'THE KEY MOVE'):'THE REPLY';
 label(heading,540,240,80,ivory,920);
 const caption=predict?(opening?(dt<0&&i===0?'Possible variation':m.note):f<SL?(s.replay?'Back to the game':'Back to the puzzle'):m.note):opening?(recorded?'In the game':'Alternative line'):f<200?'Find the move':final&&dt>=0?s.idea.text:m.note;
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
 const card=predict?0:fade(94,159,f,10);
 if(card){
  x.save();x.globalAlpha=card;x.fillStyle='#0a101acf';x.fillRect(0,0,W,H);
  x.translate(540,930+65*(1-card));x.rotate(-.055+.02*(f-94)/65);
  rect(-468,-168,936,336,4,'#f7f2df');
  label(recorded?'THE TURNING POINT':'REWIND   /   TRY AGAIN',0,-106,35,ink,800,'Inter');
  rect(-409,-52,818*ease(97,114,f),148,0,'#ffd34a');
  label(s.replay?'WHAT DID '+s.game.player.toUpperCase()+' PLAY?':'FIND MATE IN '+s.n,0,32,104,ink,778);
  x.restore();
 }
 const show=fade(SL-51,SL-1,f,10);
 if(show){
   x.save();x.globalAlpha=show;x.fillStyle='#09111bb0';x.fillRect(0,0,W,H);
   const t=ease(SL-50,SL-7,f),drop=ease(SL-14,SL,f);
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
