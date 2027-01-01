// Draws one frame of a 16:9 lesson. Same look as the "predict" Shorts in quick-scene.js: palette, pieces, camera, glows, badges and cards.
// The plan comes from lesson.mjs and its timing from lesson_audio.py. window.draw(frame) returns a JPEG.
import {CHOICE,drawChoices,drawTargets} from './choices.js';
import * as T from 'three';import {SVGLoader} from 'three/addons/loaders/SVGLoader.js';
const S=await(await fetch('/story.json')).json(),E=S.events,END=S.t.total/S.fps,cv=document.querySelector('#o'),x=cv.getContext('2d'),W=1920,H=1080;cv.width=W;cv.height=H;
const cyan='#56ffea',gold='#ffd461',ivory='#fffaf0',ink='#101419',red='#ff695a',green='#98ee99',cream='#f6f4ed';
const COL={cyan,gold,red,green,blue:cyan,mint:green};
const mix=(a,b,t)=>a+(b-a)*t,cl=(v,l=0,h=1)=>Math.min(h,Math.max(l,v)),smooth=v=>cl(v)**2*(3-2*cl(v)),ease=(a,b,t)=>smooth((t-a)/(b-a)),eo=t=>1-(1-cl(t))**3;
await Promise.all(['80px Anton','700 40px Inter','600 40px Inter'].map(v=>document.fonts.load(v)));
const brand=new Image();{const v=(await(await fetch('/icons/mark.svg')).text()).replace('<svg ','<svg width="448" height="448" ');brand.src='data:image/svg+xml,'+encodeURIComponent(v);await brand.decode()}
const sprites={};await Promise.all([...'wb'].flatMap(c=>[...'pnbrqk'].map(async p=>{const el=document.createElement('span');el.className='pc '+c+p;document.body.append(el);const i=new Image();i.src=getComputedStyle(el).backgroundImage.slice(5,-2);el.remove();await i.decode();const k=document.createElement('canvas');k.width=k.height=360;k.getContext('2d').drawImage(i,0,0,360,360);sprites[c+p]=k})));
// piece shapes of the spinning 3D piece, from quick-scene.js
const src=await(await fetch('/reels/quick-scene.js')).text(),paths=Object.fromEntries([...src.match(/const paths=\{([\s\S]*?)\};/)[1].matchAll(/(\w):'([^']+)'/g)].map(m=>[m[1],m[2]]));
const ren=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});ren.setSize(640,640);
const heroes={};function hero(p,w,t){const k=p+w;if(!heroes[k]){const sc=new T.Scene(),cam=new T.PerspectiveCamera(34,1,1,600);cam.position.z=210;const v=new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${paths[p]}"/></svg>`),g=new T.ExtrudeGeometry(v.paths[0].toShapes(true),{depth:16,bevelSegments:3,bevelThickness:2,bevelSize:1.3});g.center();g.rotateX(Math.PI);const m=new T.Mesh(g,[new T.MeshStandardMaterial({color:w?0xfafff8:0x233449,metalness:.24,roughness:.27}),new T.MeshStandardMaterial({color:0x15d8c3,roughness:.31,metalness:.54})]),l=new T.DirectionalLight(0xffffff,2.7);l.position.set(3,6,6);sc.add(m,l,new T.AmbientLight(0xc9ffff,1.5));heroes[k]=[sc,cam,m]}const[sc,cam,m]=heroes[k];m.rotation.set(.3*(1-t),Math.PI*2*t,-.18*(1-t));ren.render(sc,cam);return ren.domElement}
const art=[0,1].map(f=>{const c=document.createElement('canvas');c.width=c.height=1600;const q=c.getContext('2d');for(let i=0;i<8;i++)for(let j=0;j<8;j++){const d=(i+j)%2;q.fillStyle=d?'#7088ab':'#dce3ee';q.fillRect(i*200,j*200,200,200);q.fillStyle=d?'#EDF1F8':'#566C8E';q.font='700 37px Inter';if(!i)q.fillText(String(f?j+1:8-j),9,j*200+44);if(j===7)q.fillText('abcdefgh'[f?7-i:i],i*200+164,1584)}return c});
// ---------- states
const parse=fen=>{const o={};fen.split(' ')[0].split('/').forEach((r,i)=>{let f=0;for(const c of r){if(+c)f+=+c;else o['abcdefgh'[f++]+(8-i)]=(c===c.toLowerCase()?'b':'w')+c.toLowerCase()}});return o};
const xy=(k,f)=>{const a=k.charCodeAt(0)-100.5,b=4.5-Number(k[1]);return f?[-a,-b]:[a,b]};
let pos={},flip=0,evv='',panel={},marks=[],last=null,cam=[0,0,1,0],solver='w';const ST=[];
E.forEach((e,i)=>{const pr=ST[i-1],s={t:e.t,e,prev:{...pos},pf:flip,evp:evv,cam0:cam};
 if(e.fen){pos=parse(e.fen);flip=e.flip||0;last=null;evv='';s.reset=1;solver=flip?'b':'w'}
 s.base={...pos};
 if(e.mv){const a=e.mv.slice(0,2),b=e.mv.slice(2,4),promo=e.mv[4];s.mt=e.t+(e.md??.15)+.4;const pc=pos[a],cap=pos[b];if(!pc)throw Error('no piece '+e.mv);const sol=pc[0]===solver,mate=e.ev?.[0]==='#';
  last={a,b,pc,cap,land:s.mt,prev:last,tint:COL[e.tn||(mate?'gold':sol?'cyan':'green')],badge:mate?'#':e.bd||(cap?'×':'✓'),before:{...pos}};pos={...pos};delete pos[a];pos[b]=promo?pc[0]+promo:pc;
  if(pc[1]==='k'&&Math.abs(a.charCodeAt(0)-b.charCodeAt(0))===2){const r=b[0]==='g'?['h'+b[1],'f'+b[1]]:['a'+b[1],'d'+b[1]];last.rook=r;pos[r[1]]=pos[r[0]];delete pos[r[0]]}
  if(pc[1]==='p'&&a[0]!==b[0]&&!cap){last.ep=b[0]+a[1];delete pos[last.ep]}}
 if(e.cp!=null){s.cp0=pr?.cp??0;s.cp=e.cp}else s.cp=s.cp0=pr?.cp??0;
 if(e.ev!=null)evv=e.ev;if(e.p){panel=e.p;s.pt=e.t}else s.pt=pr?.pt??0;
 if(e.marks||e.fen||e.mv){marks=e.marks||[];s.kt=e.t+(e.mv?.75:.05)}else s.kt=pr?.kt??0;
 if(e.wide)cam=[0,0,1,0];
 else if(e.mv||e.z||(e.marks&&e.marks.length)){const q=[];if(e.mv)q.push(last.a,last.b,last.b);for(const m of marks)q.push(m[1],...(m[0]==='a'?[m[2]]:[]));if(e.fo){q.length=0;q.push(e.fo)}const P=q.map(k=>xy(k,flip)),mx=j=>{const v=P.map(p=>p[j]);return[Math.min(...v),Math.max(...v)]},[x0,x1]=mx(0),[y0,y1]=mx(1);const big=e.flash||e.ev?.[0]==='#';let z=e.z||Math.min(big?1.5:1.36,1060/117/(x1-x0+2.6),960/117/(y1-y0+2.6));z=Math.max(1.06,z);const lim=j=>Math.max(0,(j?1.9:2.0)*Math.min(1,(z-1)/.3));const c=e.mv&&!marks.length?xy(last.b,flip).map((v,j)=>mix(xy(last.a,flip)[j],v,.8)):[(x0+x1)/2,(y0+y1)/2];cam=[cl(c[0],-lim(0),lim(0)),cl(c[1],-lim(1),lim(1)),z,(i%2?-1:1)*.022]}
 Object.assign(s,{cam,flip,ev:evv,p:panel,pp:pr?.p,marks,last,after:{...pos},end:E[i+1]?.t??END});ST.push(s)});
// ---------- helpers
function label(str,px,py,size,col=ivory,max=720,font='Anton',al='center',w='700'){x.textAlign=al;x.textBaseline='middle';x.fillStyle=col;x.font=(font==='Inter'?w+' ':'')+size+'px '+font;x.fillText(str,px,py,max)}
function rect(a,b,w,h,r,c){x.fillStyle=c;x.beginPath();x.roundRect(a,b,w,h,r);x.fill()}
function disc(a,b,r,c){x.fillStyle=c;x.beginPath();x.arc(a,b,r,0,7);x.fill()}
function wrap(s,font,max){x.font=font;const o=[];let l='';for(const k of s.split(' ')){if(l&&x.measureText(l+' '+k).width>max){o.push(l);l=''}l+=(l?' ':'')+k}o.push(l);if(o.length===2&&o[1].length<o[0].length*.45){const all=s.split(' ');let best=null;for(let i=1;i<all.length;i++){const a=all.slice(0,i).join(' '),b=all.slice(i).join(' '),m=Math.max(x.measureText(a).width,x.measureText(b).width);if(m<=max&&(!best||m<best[0]))best=[m,a,b]}if(best)return[best[1],best[2]]}return o}
const bg=x.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#0c1017');bg.addColorStop(.48,'#171e2b');bg.addColorStop(1,'#090c11');
const BCX=560,BCY=522,CX=1500,PW=740;
function arrowG(a,b,size,col,g){const p=a.map(v=>v*size),q=b.map(v=>v*size),dx=q[0]-p[0],dy=q[1]-p[1],L=Math.hypot(dx,dy),u=size/117,e=30*u+(L-42*u)*g;if(e<70*u)return;x.save();x.translate(...p);x.rotate(Math.atan2(dy,dx));x.beginPath();const w=10*u,h=29*u,n=40*u;x.moveTo(34*u,-w);x.lineTo(e-n,-w);x.lineTo(e-n,-h);x.lineTo(e,0);x.lineTo(e-n,h);x.lineTo(e-n,w);x.lineTo(34*u,w);x.closePath();x.lineJoin='round';x.lineWidth=7*u;x.strokeStyle='rgba(16,20,25,.9)';x.stroke();x.shadowBlur=26;x.shadowColor=col;x.fillStyle=col;x.fill();x.restore()}
function badge(a,b,size,str,col,sc=1){x.save();x.translate(a,b);x.scale(sc*size/150,sc*size/150);disc(0,0,37,ink);disc(0,0,32,col);label(str,0,2,str.length>1?33:40,ink,55,'Inter');x.restore()}
function board(t,s){
 const k=ease(s.t,s.t+(s.e.mv?.55:.85),t),c=s.cam.map((v,j)=>mix(s.cam0[j],v,k)),L=s.last,dt=L?(t-L.land)*30:-99,f=t*30;
 const zoomed=cl((c[2]-1)/.3),pulse=dt>=0&&s.e.mv?Math.exp(-dt/6):0,size=117*(c[2]+.06*pulse*zoomed+.02*zoomed*Math.sin(f*.04)),rot=zoomed*(.045*Math.sin(f*.018))+c[3];
 x.save();x.beginPath();x.rect(0,0,1190,H);x.clip();
 x.translate(BCX+9*pulse*Math.cos(dt*2),BCY+11*pulse*Math.sin(dt*3));x.rotate(rot);x.translate(-size*c[0],-size*c[1]);
 x.save();x.shadowColor='rgba(0,0,0,.55)';x.shadowBlur=40;rect(-size*4-8,-size*4-8,size*8+16,size*8+16,15,'#171e2b');x.restore();
 x.save();x.beginPath();x.roundRect(-size*4,-size*4,size*8,size*8,12);x.clip();x.drawImage(art[s.flip],-size*4,-size*4,size*8,size*8);x.restore();
 const fl=s.flip,Q=(q,col,a,pad=0)=>{const[u,v]=xy(q,fl);x.save();x.globalAlpha=a;x.shadowBlur=34;x.shadowColor=col;rect((u-.5)*size+pad,(v-.5)*size+pad,size-2*pad,size-2*pad,2,col);x.restore()};
 const moving=s.e.mv&&dt<0;
 if(L&&!s.e.clean){if(moving&&L.prev&&!s.reset)for(const q of[L.prev.a,L.prev.b])Q(q,L.prev.tint,.45*(1-ease(-12,-4,dt)));for(const q of[L.a,L.b])Q(q,L.tint,dt<0?.25*ease(-14,-8,dt):.66)}
 const mk=ease(s.kt,s.kt+.3,t);
 for(const m of s.marks){if(m[0]==='s')Q(m[1],COL[m[2]],mk*(.58+.14*Math.sin(t*5)));if(m[0]==='x')Q(m[1],red,mk*.72)}
 const mate=s.ev[0]==='#'&&(!s.e.mv||dt>=0);if(mate){const lo=s.ev==='#b'?'wk':'bk',q=Object.keys(s.after).find(q=>s.after[q]===lo);Q(q,red,s.e.mv?ease(0,8,dt)*.85:.8)}
 const piece=(key,a,b,sc=1,glow='',al=1)=>{x.save();x.globalAlpha=al;x.translate(a*size,b*size);x.scale(sc,sc);x.shadowBlur=glow?30:6;x.shadowColor=glow||'#0006';x.shadowOffsetY=glow?0:5;x.drawImage(sprites[key],-size/2,-size/2,size,size);x.restore()};
 const fx=q=>xy(q,fl),grown=s.e.pick?.map((_,i)=>i>=s.e.show?0:i===s.e.show-1&&s.pp?.show!==s.e.show?cl((t-s.t-.1)/.5):1);if(grown)drawTargets(x,s.e.pick,fx,size,grown);
 const rs=s.reset&&s!==ST[0]?ease(s.t,s.t+.4,t):1;
 if(s.reset&&rs<1&&s.pf===fl)for(const q in s.prev)piece(s.prev[q],...xy(q,fl),1,'',1-rs);
 if(s.e.mv){for(const q in L.before){if(q===L.a||(q===L.b&&dt>=0)||q===L.rook?.[0]||(q===L.ep&&dt>=0))continue;piece(L.before[q],...xy(q,fl),q===L.b?1-.75*ease(-4,0,dt):1,'',rs)}
  if(L.rook){const k=ease(-9,2,dt),[u,v]=L.rook.map(q=>xy(q,fl));piece(L.before[L.rook[0]],mix(u[0],v[0],k),mix(u[1],v[1],k),1,'',rs)}
  const tr=ease(-12,0,dt),arc=Math.sin(tr*Math.PI),A=xy(L.a,fl),B=xy(L.b,fl);piece(L.pc,mix(A[0],B[0],tr),mix(A[1],B[1],tr)-arc*(L.pc[1]==='n'?.52:.14),1+arc*.32+pulse*.16,dt>=-10?L.tint:'',rs)}
 else for(const q in s.base)piece(s.base[q],...xy(q,fl),1,L&&q===L.b&&!s.e.clean?L.tint:'',rs);
 if(L&&dt>=0&&!s.e.clean){const[u,v]=xy(L.b,fl);if(s.e.mv&&dt<15){x.save();x.strokeStyle=L.tint;x.lineWidth=8*(1-dt/15);x.globalAlpha=1-dt/15;x.beginPath();x.arc(u*size,v*size,size*(.33+dt*.065),0,7);x.stroke();x.restore()}}
 for(const m of s.marks){if(m[0]==='a')arrowG(xy(m[1],fl),xy(m[2],fl),size,COL[m[3]],eo((t-s.kt)/.4));
  if(m[0]==='o'){const[u,v]=xy(m[1],fl),z=.2+.025*Math.sin(t*6+u*2);x.save();x.globalAlpha=mk;x.shadowBlur=26;x.shadowColor=cyan;disc(u*size,v*size,size*z,cyan);x.shadowBlur=0;label('?',u*size,v*size+2,size*.27,ink,80,'Inter');x.restore()}
  if(m[0]==='x'&&mk>0){const[u,v]=xy(m[1],fl);badge((u+.36)*size,(v-.36)*size,size,'×',red,mk)}}
 if(s.e.pick)drawChoices(x,s.e.pick,fx,size,grown);
 if(L&&dt>=0&&!s.e.clean){const[u,v]=xy(L.b,fl);badge((u+(u>3?-.43:.43))*size,(v+(v<-3?.43:-.42))*size,size,L.badge,L.tint,1+pulse*.4)}
 x.restore();
 // soft edges, like the zoomed view of the Shorts
 if(zoomed>0){x.save();x.fillStyle=bg;for(let i=0;i<30;i++){x.globalAlpha=zoomed*smooth((i+1)/30);x.fillRect(1040+i*5,0,5,H)}x.globalAlpha=zoomed;const g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,'#0c1017');g.addColorStop(.12,'#0c101700');g.addColorStop(.8,'#090c1100');g.addColorStop(1,'#090c11');x.fillStyle=g;x.fillRect(0,0,W,H);x.restore()}
 if(s.e.mv&&dt>=0){const str=s.p.line?s.p.line[s.p.n-1]:null,al=ease(0,4,dt),san=s.p.alt?s.p.alt.split(' ').at(-1):str||s.e.san;if(san){x.save();x.globalAlpha=al;x.font='72px Anton';const w=x.measureText(san).width+80;rect(BCX-w/2,926,w,106,20,ink);label(san,BCX,982,72,L.tint);x.restore()}}
}
// Who is better? White fills the bar from White's side of the board.
function evalBar(t,s){if(!S.bar)return;const k=s.e.cp!=null?ease(s.t+(s.e.mv?.55:0),s.t+(s.e.mv?.95:.4),t):1,c=mix(s.cp0,s.cp,k),w=cl(1/(1+Math.exp(-c/260)),.03,.97),y0=54,h=936;rect(22,y0-6,48,h+12,12,'#090c11');x.save();x.beginPath();x.roundRect(28,y0,36,h,8);x.clip();x.fillStyle='#2b3547';x.fillRect(28,y0,36,h);x.fillStyle='#f2f5fb';if(s.flip)x.fillRect(28,y0,36,h*w);else x.fillRect(28,y0+h*(1-w),36,h*w);x.fillStyle=gold;x.fillRect(28,y0+h/2-1.5,36,3);x.restore()}
function cards(p,y,s,t){p.cards.forEach((c,i)=>{if(i>=p.show)return;const neu=i===p.show-1&&(!s.pp||s.pp.cards?.[0][0]!==p.cards[0][0]||s.pp.show<p.show),a=neu?ease(s.pt,s.pt+.35,t):1,miss=p.miss?.includes(i),hit=p.hit===i,foc=p.focus===i;
 x.save();x.globalAlpha=a*(miss&&!foc?.38:p.focus!=null&&!foc?.55:1);x.translate(CX+(i-1)*250,y+35*(1-a));const z=hit?1.05+.02*Math.sin(t*5):1;x.scale(z,z);if(hit){x.shadowBlur=40;x.shadowColor=cyan}rect(-117,-72,234,144,20,hit?cyan:cream);x.shadowBlur=0;
 if(foc&&!miss){x.lineWidth=7;x.strokeStyle=gold;x.beginPath();x.roundRect(-117,-72,234,144,20);x.stroke()}
 if(!hit)rect(-117,56,234,16,[0,0,20,20],CHOICE[i]);disc(-74,-16,33,ink);disc(-74,-16,29,CHOICE[i]);label('ABC'[i],-74,-15,35,ink);label(c[0],38,-17,54,ink,140);label(c[1],0,36,26,ink,214,'Inter');
 if(miss){const k=foc?ease(s.pt+.55,s.pt+.85,t):1;x.strokeStyle=red;x.lineWidth=11;x.lineCap='round';x.beginPath();x.moveTo(-100,54);x.lineTo(-100+200*k,54-108*k);if(k>0)x.stroke()}x.restore()})}
function timer(t,s,y){const n=s.e.count,left=Math.max(0,n-(t-s.t)),hot=left<=3,c=hot?red:gold,u=(t-s.t)%1;label(s.p.cards?'Pick A, B or C':'Find the move',CX-95,y,64,ivory,520);x.save();x.translate(CX+225,y);const z=1+.3*(1-eo(u*4));x.scale(z,z);label(String(Math.ceil(left)),0,2,128,c);x.restore();rect(CX-360,y+92,720,16,8,'#444857');if(left>0)rect(CX-360,y+92,Math.max(16,720*left/n),16,8,c);label('Pause the video for more time',CX,y+152,28,'#a8b4c9',700,'Inter')}
function moves(p,t,s,y){const rows=Math.ceil(p.line.length/2);for(let r=0;r<rows;r++)for(const q of[0,1]){const i=r*2+q;if(!p.line[i]||i>=p.n){if(q===0&&i<p.line.length){label((r+(p.from||1))+'.',CX-270,y+r*76,46,'#444e61',60,'Anton','left')}continue}const now=i===p.n-1,neu=now&&s.e.mv&&s.pt===s.t&&!p.alt,a=neu?ease(s.last.land,s.last.land+.15,t):1,sol=p.mine?(p.mine==='w')===(q===0):q===0,col=p.line[i].endsWith('#')?gold:sol?cyan:green;if(q===0)label((r+(p.from||1))+'.',CX-270,y+r*76,46,'#8893a8',60,'Anton','left');x.save();x.globalAlpha=a*(now?1:.78);label(p.line[i],CX-205+q*260,y+r*76,now?62:54,now?col:ivory,230,'Anton','left');x.restore()}}
function list(p,t,s,y){p.list.forEach((q,i)=>{const st=p.stag?s.pt+1.55+i*1.02:s.pt,on=i<p.n,a=on?(p.stag||i===p.n-1?ease(st,st+.3,t):1):0,Y=y+i*124;rect(CX-360,Y,720,104,20,'#1d2636');label(String(i+1),CX-306,Y+54,44,'#566C8E');if(a>0){x.save();x.globalAlpha=a;x.translate(CX,Y+52);x.scale(.94+.06*a,.94+.06*a);rect(-360,-52,720,104,20,cream);disc(-306,0,32,ink);label(String(i+1),-306,1,38,gold);label(q,30,2,47,ink,560);x.restore()}})}
// Big words for the first seconds and the last one. The first line is already there in the first frame.
function shout(p,t,s){const one=s===ST[0],col=p.lead?[gold,gold]:p.red?[red,ivory,ivory]:[ivory,p.hook.length>2?ivory:gold,gold],L=p.hook,sz=p.hook.length>2?178:200;let y=540-(L.length-1)*sz*.62;
 L.forEach((l,i)=>{const at=s.pt+(one?-.3:0)+i*.3,k=eo((t-at)/.28),out=p.lead?1-ease(END-.12,END,t):1;if(t<at)return;x.save();x.globalAlpha=cl((t-at)/.1)*out;x.font=sz+'px Anton';const w=x.measureText(l).width,g=Math.min(1,740/w)*mix(1.4,1,k);x.translate(CX,y+i*sz*1.24);x.scale(g,g);x.shadowColor='rgba(0,0,0,.7)';x.shadowBlur=24;x.shadowOffsetY=6;label(l,0,0,sz,col[i]||gold,2000);x.restore()});
 x.drawImage(brand,CX-152,980,50,50);label('@ChessMateAI',CX+36,1007,33,'#f2f5fb',300,'Inter')}
function side(t,s){const p=s.p;if(p.end)return;if(p.hook)return shout(p,t,s);
 const same=s.pp?.t===p.t,a=same||s.pt!==s.t?1:ease(s.pt,s.pt+.3,t);x.save();x.globalAlpha=s.pp?.k===p.k?1:a;label(p.k,CX,128,33,gold,PW,'Inter');x.restore();
 const sz=104,L=wrap(p.t,sz+'px Anton',PW);let y=222;x.save();x.globalAlpha=a;x.translate(0,20*(1-a));for(const l of L){label(l,CX,y,sz,ivory,PW);y+=114}x.restore();y-=8;
 if(p.s){label(p.s,CX,y,34,cyan,PW,'Inter');y+=64}
 if(p.d){const da=same&&s.pp?.d===p.d||s.pt!==s.t?1:ease(s.pt+.1,s.pt+.45,t);x.save();x.globalAlpha=da;y+=4;for(const l of wrap(p.d,'600 41px Inter',PW)){label(l,CX,y,41,ivory,PW,'Inter','center','600');y+=54}x.restore()}
 if(p.alt){label(p.alt,CX,y+48,66,gold,PW);}
 if(p.mat)p.mat.forEach((row,i)=>{const a=ease(s.pt+.25+i*.3,s.pt+.6+i*.3,t),Y=600+i*160;if(s.pp?.mat&&s.pp.t===p.t)x.globalAlpha=1;else x.globalAlpha=a;rect(CX-360,Y,720,136,20,'#dce3ee');label(row[0],CX-335,Y+70,46,ink,170,'Anton','left');[...row[1]].forEach((c,k)=>{const X=CX-150+k*122;if(c==='!')return;if(row[1][k+1]==='!'){x.save();x.shadowBlur=30;x.shadowColor=red;rect(X,Y+10,116,116,12,red);x.restore()}x.drawImage(sprites[row[2]+c],X+2,Y+12,112,112)});x.globalAlpha=1});
 if(p.cards)cards(p,p.count?566:700,s,t);if(p.count)timer(t,s,p.cards?745:690);
 if(p.line)moves(p,t,s,662);if(p.list)list(p,t,s,Math.max(y+14,p.list.length>3?430:470));
 x.drawImage(brand,CX-152,980,50,50);label('@ChessMateAI',CX+36,1007,33,'#f2f5fb',300,'Inter');
}
function cream2(t,s){const c=s.e.card,d=s.end-s.t,k=Math.min(s.t===E[0].t?1:ease(s.t,s.t+.2,t),1-ease(s.end-.35,s.end-.02,t));if(k<=0)return;x.save();x.globalAlpha=k;x.fillStyle='#080e19';x.fillRect(0,0,W,H);x.translate(960,505);x.rotate(-.05+.012*(t-s.t));const z=mix(1.12,1,eo((t-s.t)/.4));x.scale(z,z);x.shadowBlur=60;x.shadowColor='rgba(0,0,0,.6)';rect(-690,-320,1380,640,8,'#faf4e1');x.shadowBlur=0;const g=ease(s.t-.1,s.t+.45,t);rect(-600,-250,1200*g,116,0,gold);label(c[0],0,-190,74,ink,1120);label(c[1],0,-50,112,ink,1200);label(c[2],0,52,42,ink,1100,'Inter');label(c[3],0,194,156,ink,1240);x.restore();x.save();x.globalAlpha=k;x.drawImage(brand,812,948,64,64);label('ChessMate AI',895,982,52,ivory,600,'Anton','left');x.restore()}
function heroFx(t,s){const a=Math.max(s.t+.25,s.end-2.3),b=s.end+.1;const k=ease(a,a+.33,t)*(1-ease(s.end-.12,b,t));if(k<=0)return;x.save();x.globalAlpha=k;x.fillStyle='#09111bcc';x.fillRect(0,0,W,H);const u=ease(a+.05,s.end-.1,t),dr=ease(s.end-.35,s.end,t);x.translate(960,540+dr*160);x.rotate(-.085);x.shadowBlur=45;x.shadowColor=cyan;rect(-1150,-40,2300,80,1,cyan);x.shadowBlur=0;const w=760*k*(1+.09*u);x.drawImage(hero(s.e.hero,!s.flip,u),-w/2,-w/2,w,w);x.restore()}
const CH=E.filter(e=>e.ch);
function prog(t){const seg=CH.map((c,i)=>[c.t,CH[i+1]?.t??END]);seg[0][0]=0;for(const[a,b]of seg){const u=W*a/END+2,w=W*(b-a)/END-4;rect(u,1068,w,8,4,'#2a3344');const k=cl((t-a)/(b-a));if(k>0)rect(u,1068,Math.max(8,w*k),8,4,gold)}}
function endcard(t,s){x.save();x.globalAlpha=ease(s.t,s.t+.5,t);x.fillStyle=bg;x.fillRect(0,0,W,H);x.restore();x.save();x.globalAlpha=ease(s.t+.25,s.t+.8,t);x.drawImage(brand,850,90,220,220);label('ChessMate AI',960,404,150,ivory,1200);label('FREE PUZZLES PICKED FOR YOUR LEVEL',960,520,42,cyan,1200,'Inter');
 const z=1+.012*Math.sin(t*4);x.save();x.translate(960,662);x.scale(z,z);rect(-470,-62,940,124,62,gold);label('Play free in ChessMate AI  ↗',0,2,56,ink,860,'Inter');x.restore();
 const a=ease(s.t+1.4,s.t+1.9,t);x.globalAlpha*=a;rect(600,790,720,110,20,cream);label(S.edit==='analysis'?'SUBSCRIBE FOR THE NEXT GAME':'SUBSCRIBE FOR THE NEXT LESSON',960,847,52,ink,660);label('@ChessMateAI',960,968,38,'#f2f5fb',500,'Inter');x.restore()}
window.draw=f=>{const t=f/S.fps,s=ST.findLast(s=>s.t<=t)||ST[0];x.globalAlpha=1;x.fillStyle=bg;x.fillRect(0,0,W,H);if(s.e.end&&t>s.t+.55)endcard(t,s);else{board(t,s);evalBar(t,s);side(t,s);prog(s.e.loop?0:t);if(s.e.card)cream2(t,s);if(s.e.hero)heroFx(t,s);const i=ST.indexOf(s),b=ST[i-1];if(b?.e.hero&&t<s.t+.1)heroFx(t,b);
  if(s.e.flash&&s.e.mv){const d=(t-s.last.land)*30;if(d>=0&&d<9){x.save();x.globalAlpha=.35*(1-d/9);x.fillStyle=s.last.tint;x.fillRect(0,0,W,H);x.restore()}}if(s.e.end)endcard(t,s);if(b?.e.end&&t<s.t+.45){const k=ease(s.t,s.t+.45,t);x.save();x.translate(-W*k,0);x.beginPath();x.rect(0,0,W,H);x.clip();endcard(t,b);x.restore()}}return cv.toDataURL('image/jpeg',.92)};
// The YouTube thumbnail: the whole first position and three big lines.
window.thumb=()=>{const s0=ST[Math.max(1,ST.findIndex(s=>s.e.thumb))],c=[0,0,1.02,-.03],[a,b,d]=S.thumb;x.globalAlpha=1;x.fillStyle=bg;x.fillRect(0,0,W,H);board(5,{...s0,marks:[],t:-9,kt:-9,e:{},last:null,reset:0,cam0:c,cam:c});
 label(a,1530,140,150,ivory,660);label(b,1530,352,236,gold,690);label(d,1530,566,150,ivory,660);
 if(S.edit==='analysis'){rect(1190,690,680,124,20,cream);label(S.names,1530,756,62,ink,630)}else ['A','B','C'].forEach((l,i)=>{x.save();x.translate(1530+(i-1)*220,752);x.rotate((i-1)*.03);rect(-98,-84,196,168,22,cream);disc(0,0,62,ink);label(l,0,5,84,gold);x.restore()});
 rect(1190,876,680,140,70,red);label(S.edit==='analysis'?'FULL GAME ANALYSIS':'10 SECONDS!',1530,952,96,ink,620);return cv.toDataURL('image/jpeg',.9)};
window.ready=true;
