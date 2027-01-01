// Draws one frame of a story Short, 1080x1920. Same look as the predict Shorts: the app's board and pieces, a moving camera, glows, badges and cream cards.
// The plan, with the frame of every move and caption, comes from story.mjs. window.draw(frame) returns a JPEG.
import {CHOICE,drawChoices,drawTargets} from './choices.js';import * as T from 'three';import {SVGLoader} from 'three/addons/loaders/SVGLoader.js';
const S=await(await fetch('/story.json')).json(),B=S.beat,cv=document.querySelector('#o'),x=cv.getContext('2d'),W=1080,H=1920;cv.width=W;cv.height=H;
const cyan='#56ffea',gold='#ffd461',ivory='#fffaf0',ink='#101419',red='#ff5d50',green='#98ee99',cream='#f6f4ed',COL={cyan,gold,ivory,red,green};
const mix=(a,b,t)=>a+(b-a)*t,cl=(v,l=0,h=1)=>Math.min(h,Math.max(l,v)),smooth=v=>cl(v)**2*(3-2*cl(v)),ease=(a,b,f)=>smooth((f-a)/(b-a)),eo=t=>1-(1-cl(t))**3;
await Promise.all(['80px Anton','700 40px Inter','600 40px Inter'].map(v=>document.fonts.load(v)));
const brand=new Image();{const v=(await(await fetch('/icons/mark.svg')).text()).replace('<svg ','<svg width="448" height="448" ');brand.src='data:image/svg+xml,'+encodeURIComponent(v);await brand.decode()}
const sprites={},redMen={};await Promise.all([...'wb'].flatMap(c=>[...'pnbrqk'].map(async p=>{const el=document.createElement('span');el.className='pc '+c+p;document.body.append(el);const i=new Image();i.src=getComputedStyle(el).backgroundImage.slice(5,-2);el.remove();await i.decode();const k=document.createElement('canvas');k.width=k.height=360;k.getContext('2d').drawImage(i,0,0,360,360);sprites[c+p]=k;if(c==='b'){const r=document.createElement('canvas');r.width=r.height=120;const g=r.getContext('2d');g.drawImage(i,0,0,120,120);g.globalCompositeOperation='source-in';g.fillStyle=red;g.fillRect(0,0,120,120);redMen[p]=r}})));
const src=await(await fetch('/reels/quick-scene.js')).text(),paths=Object.fromEntries([...src.match(/const paths=\{([\s\S]*?)\};/)[1].matchAll(/(\w):'([^']+)'/g)].map(m=>[m[1],m[2]]));
const ren=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});ren.setSize(640,640);
const flip=S.side==='b'?1:0,MV=S.moves,P=S.P,ans=MV[P];
const hero=(()=>{const sc=new T.Scene(),cam=new T.PerspectiveCamera(34,1,1,600);cam.position.z=210;const v=new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${paths[ans.p]}"/></svg>`),g=new T.ExtrudeGeometry(v.paths[0].toShapes(true),{depth:16,bevelSegments:3,bevelThickness:2,bevelSize:1.3});g.center();g.rotateX(Math.PI);const m=new T.Mesh(g,[new T.MeshStandardMaterial({color:flip?0x233449:0xfafff8,metalness:.24,roughness:.27}),new T.MeshStandardMaterial({color:0x15d8c3,roughness:.31,metalness:.54})]),l=new T.DirectionalLight(0xffffff,2.7);l.position.set(3,6,6);sc.add(m,l,new T.AmbientLight(0xc9ffff,1.5));return t=>{m.rotation.set(.3*(1-t),Math.PI*2*t,-.18*(1-t));ren.render(sc,cam);return ren.domElement}})();
const art=document.createElement('canvas');art.width=art.height=1600;{const q=art.getContext('2d');for(let i=0;i<8;i++)for(let j=0;j<8;j++){const d=(i+j)%2;q.fillStyle=d?'#7088ab':'#dce3ee';q.fillRect(i*200,j*200,200,200);q.fillStyle=d?'#EDF1F8':'#566C8E';q.font='700 37px Inter';if(!i)q.fillText(String(flip?j+1:8-j),9,j*200+44);if(j===7)q.fillText('abcdefgh'[flip?7-i:i],i*200+164,1584)}}
const POS=S.fens.map(fen=>{const o={};fen.split(' ')[0].split('/').forEach((r,i)=>{let f=0;for(const c of r){if(+c)f+=+c;else o['abcdefgh'[f++]+(8-i)]=(c===c.toLowerCase()?'b':'w')+c.toLowerCase()}});return o});
const xy=k=>{const a=k.charCodeAt(0)-100.5,b=4.5-Number(k[1]);return flip?[-a,-b]:[a,b]};
// ---------- timeline
const hook=[{i:P-2,land:B.land,key:2,hk:1},{i:P-1,land:B.take,key:3,hk:1}],fwd=S.forward;
const clampC=([a,b],z)=>{const l=Math.max(0,2.1*Math.min(1,(z-1)/.3));return[cl(a,-l,l),cl(b,-l,l),z]};
const shot=m=>{const a=xy(MV[m.i].from),b=xy(MV[m.i].to),d=Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1])),z=Math.max(1.12,Math.min(m.key>=2?1.62:1.46,8.4/(d+2.6)));return clampC([mix(a[0],b[0],.7),mix(a[1],b[1],.7)],z)};
const keys=[];const K=(f,c,r=0)=>keys.push([f,...c,r]);
const wide=[0,0,1];{const h0=shot(hook[0]),h1=shot(hook[1]);K(-30,h0,.05);K(B.take-8,h0,.02);K(B.take,h1,-.03);K(B.won-6,clampC([h1[0],h1[1]],h1[2]*1.06),.02);
 const kk=xy(Object.keys(POS[P]).find(q=>POS[P][q]===(flip?'w':'b')+'k'));K(B.won,clampC(kk,1.62),.05);K(B.rewind-2,clampC(kk,1.75),.02);K(B.rewind+10,wide,0);K(B.start,wide,0);
 const ks=fwd.filter(m=>m.key);ks.forEach((m,n)=>{const c=shot(m),r=(n%2?-1:1)*.03,prev=keys.at(-1)[0],nx=ks[n+1]?.land??B.why;const gap=m.land-(ks[n-1]?.land??B.start);
  if(m.key===4)K(B.answer-22,wide,0);else if(gap>34&&m.key<3)K(Math.max(prev+1,m.land-44),[c[0]*.35,c[1]*.35,mix(1,c[2],.25)],r/2);
  K(m.land-4,c,r);if(nx-m.land>30)K(Math.min(nx-16,m.land+(m.key===3?7:30)),[c[0],c[1],c[2]*1.03],r*.6);
  if(m.key===3)K(B.ask+3,wide,0)});
 K(B.why-4,keys.at(-1).slice(1,4),0);K(B.why+14,wide,0);K(B.more,wide,0);K(B.more+50,clampC(xy(MV[P-2].to),1.3),.04);K(B.total+1,h0,.05)}
const camera=f=>{let i=0;while(i+1<keys.length-1&&f>=keys[i+1][0])i++;const a=keys[i],b=keys[i+1],t=smooth((f-a[0])/(b[0]-a[0]));return[1,2,3,4].map(j=>mix(a[j],b[j],t))};
// ---------- helpers
function label(str,px,py,size,col=ivory,max=980,font='Anton',al='center',w='700'){x.textAlign=al;x.textBaseline='middle';x.fillStyle=col;x.font=(font==='Inter'?w+' ':'')+size+'px '+font;x.fillText(str,px,py,max)}
function rect(a,b,w,h,r,c){x.fillStyle=c;x.beginPath();x.roundRect(a,b,w,h,r);x.fill()}
function disc(a,b,r,c){x.fillStyle=c;x.beginPath();x.arc(a,b,r,0,7);x.fill()}
function wrap(s,font,max){x.font=font;const o=[];let l='';for(const k of s.split(' ')){if(l&&x.measureText(l+' '+k).width>max){o.push(l);l=''}l+=(l?' ':'')+k}o.push(l);return o}
const bg=x.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#0c1017');bg.addColorStop(.48,'#171e2b');bg.addColorStop(1,'#090c11');
function big(lines,y,f,a,z,size=150){const out=1-ease(z-7,z,f);if(f<a||out<=0)return;lines.forEach(([str,col],i)=>{const t0=a+i*5,k=eo((f-t0)/7);if(f<t0)return;x.save();x.globalAlpha=out*cl((f-t0)/3);const s=mix(1.35,1,k);let sz=size*(i?1.16:1);x.font=sz+'px Anton';const w=x.measureText(str).width;if(w>980)sz*=980/w;x.translate(540,y+i*size*1.2);x.scale(s,s);x.shadowColor='rgba(0,0,0,.65)';x.shadowBlur=22;x.shadowOffsetY=6;label(str,0,0,sz,COL[col]||col);x.restore()})}
const chips=[];{let s=7;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;for(let i=0;i<70;i++)chips.push({a:rnd()*6.283,v:2+rnd()*9,u:-5-rnd()*9,r:rnd()*6,w:(rnd()-.5)*.5,z:7+rnd()*17,k:rnd()})}
function shatter(px,py,dt,col){if(dt<0||dt>34)return;for(const c of chips){const a=px+Math.cos(c.a)*c.v*dt*1.1,b=py+Math.sin(c.a)*c.v*dt*.75+c.u*dt+.42*dt*dt*.9;x.save();x.globalAlpha=1-ease(20,34,dt);x.translate(a,b);x.rotate(c.r+c.w*dt);x.fillStyle=col==='w'?(c.k>.5?'#fff':'#dfe6f1'):(c.k>.5?'#0d1118':'#3b4a63');x.strokeStyle=col==='w'?'#1b2433':'#dfe6f1';x.lineWidth=1.5;x.beginPath();x.moveTo(0,-c.z);x.lineTo(c.z*.9,c.z*.7);x.lineTo(-c.z*.8,c.z*.5);x.closePath();x.fill();x.stroke();x.restore()}}
function badge(a,b,size,str,col,sc=1){x.save();x.translate(a,b);x.scale(sc*size/150,sc*size/150);disc(0,0,38,ink);disc(0,0,32,col);label(str,0,2,str.length>1?33:40,ink,55,'Inter');x.restore()}
function arrowG(a,b,size,col,g){const dx=(b[0]-a[0])*size,dy=(b[1]-a[1])*size,L=Math.hypot(dx,dy),u=size/117,e=30*u+(L-42*u)*g;if(e<70*u)return;x.save();x.translate(a[0]*size,a[1]*size);x.rotate(Math.atan2(dy,dx));x.beginPath();const w=10*u,h=29*u,n=40*u;x.moveTo(34*u,-w);x.lineTo(e-n,-w);x.lineTo(e-n,-h);x.lineTo(e,0);x.lineTo(e-n,h);x.lineTo(e-n,w);x.lineTo(34*u,w);x.closePath();x.lineJoin='round';x.lineWidth=7*u;x.strokeStyle='rgba(16,20,25,.9)';x.stroke();x.shadowBlur=26;x.shadowColor=col;x.fillStyle=col;x.fill();x.restore()}
const tintOf=m=>{const c=MV[m.i].c===S.side;return m.key===3?red:m.key===4?(S.key.mate?gold:cyan):/#/.test(MV[m.i].san)?gold:m.key===1?(c?cyan:MV[m.i].x?red:green):c?cyan:green};
const badgeOf=m=>{const s=MV[m.i].san;return /#/.test(s)?'#':m.key===2?'?!':m.key===4?'!!':MV[m.i].x?'×':/\+/.test(s)?'+':''};
const CY=940,Q0=120;
function board(f){
 const isHook=f<B.rewind,L=isHook?hook:fwd;let base=isHook?P-2:0,cur=null,last=null;
 if(f>=B.rewind&&f<B.start){const k=cl((f-B.rewind)/(B.card-B.rewind));base=Math.round(P*(1-k))}
 else for(const m of L){const d=m.fast?Math.min(8,Math.max(2,m.d||6)):12;if(f>=m.land){base=m.i+1;last=m}else if(f>=m.land-d){cur={...m,d};base=m.i;break}else break}
 const c=camera(f),zoomed=cl((c[2]-1)/.3),act=last&&!last.fast?last:null,dt=act?f-act.land:-99,pulse=dt>=0&&act?Math.exp(-dt/6):0,size=Q0*(c[2]+.06*pulse*zoomed),rot=c[3]+zoomed*.02*Math.sin(f*.03);
 x.save();x.beginPath();x.rect(0,330,W,1250);x.clip();x.translate(540+10*pulse*Math.cos(dt*2),CY+12*pulse*Math.sin(dt*3));x.rotate(rot);x.translate(-size*c[0],-size*c[1]);
 x.save();x.shadowColor='rgba(0,0,0,.55)';x.shadowBlur=40;rect(-size*4-8,-size*4-8,size*8+16,size*8+16,15,'#171e2b');x.restore();
 x.save();x.beginPath();x.roundRect(-size*4,-size*4,size*8,size*8,12);x.clip();x.drawImage(art,-size*4,-size*4,size*8,size*8);x.restore();
 const glow=(q,col,a)=>{const[u,v]=xy(q);x.save();x.globalAlpha=a;x.shadowBlur=34;x.shadowColor=col;rect((u-.5)*size,(v-.5)*size,size,size,2,col);x.restore()};
 const quiz=f>=B.ask&&f<B.answer-12,show=cur&&!cur.fast?cur:act;
 if(show&&!quiz){const m=MV[show.i],t=tintOf(show),a=cur&&!cur.fast?.25*ease(show.land-14,show.land-6,f):.66;glow(m.from,t,a);glow(m.to,t,a)}
 else if(last&&last.fast&&!quiz){const m=MV[last.i];x.fillStyle='rgba(240,190,78,.45)';for(const q of[m.from,m.to]){const[u,v]=xy(q);x.fillRect((u-.5)*size,(v-.5)*size,size,size)}}
 if(isHook&&f>=B.won){glow(Object.keys(POS[P]).find(q=>POS[P][q]===(flip?'w':'b')+'k'),gold,.75*ease(B.won,B.won+8,f))}
 const over=f>=B.answer&&f<B.more&&S.mate&&/#/.test(MV[Math.max(0,base-1)].san);if(over){const lk=Object.keys(POS[base]).find(q=>POS[base][q]===(flip?'w':'b')+'k');glow(lk,red,.85*ease(0,8,dt<0?9:dt))}
 const picks=S.options.map(o=>({from:o[2],to:o[3],piece:o[4],cap:o[0].includes('x')})),grown=picks.map((_,i)=>quiz?cl((f-B.ask-6-i*9)/14):0);drawTargets(x,picks,xy,size,grown);
 const piece=(key,a,b,sc=1,g='',al=1)=>{x.save();x.globalAlpha=al;x.translate(a*size,b*size);x.scale(sc,sc);x.shadowBlur=g?30:6;x.shadowColor=g||'#0006';x.shadowOffsetY=g?0:5;x.drawImage(sprites[key],-size/2,-size/2,size,size);x.restore()};
 const pos=POS[Math.min(base,POS.length-1)];
 if(cur){const m=MV[cur.i],tr=ease(cur.land-cur.d,cur.land,f),arc=cur.fast?0:Math.sin(tr*Math.PI),A=xy(m.from),Z=xy(m.to),castle=/[kq]/.test(m.flag)?(m.flag.includes('k')?['h'+m.to[1],'f'+m.to[1]]:['a'+m.to[1],'d'+m.to[1]]):null;
  for(const q in pos){if(q===m.from||castle?.[0]===q)continue;piece(pos[q],...xy(q),q===m.to?1-.6*ease(cur.land-4,cur.land,f):1)}
  if(castle){const a=xy(castle[0]),b=xy(castle[1]);piece(pos[castle[0]],mix(a[0],b[0],tr),mix(a[1],b[1],tr))}
  piece(pos[m.from],mix(A[0],Z[0],tr),mix(A[1],Z[1],tr)-arc*(m.p==='n'?.52:.16),1+arc*.34,cur.fast?'':tintOf(cur))}
 else for(const q in pos)piece(pos[q],...xy(q),act&&q===MV[act.i].to?1+pulse*.16:1,act&&!quiz&&q===MV[act.i].to?tintOf(act):'');
 if(act&&!quiz){const m=MV[act.i],[u,v]=xy(m.to),t=tintOf(act);if(dt<15){x.save();x.strokeStyle=t;x.lineWidth=8*(1-dt/15);x.globalAlpha=1-dt/15;x.beginPath();x.arc(u*size,v*size,size*(.33+dt*.065),0,7);x.stroke();x.restore()}
  if(m.x)shatter(u*size,v*size,dt,m.c==='w'?'b':'w');const b=badgeOf(act);if(b&&f<B.more)badge((u+(u>3?-.43:.43))*size,(v+(v<-3?.43:-.42))*size,size,b,t,1+pulse*.4)}
 if(f>=B.why+10&&f<B.more&&!S.mate){const to=xy(ans.to),g=eo((f-B.why-12)/12);if(base===P+1)for(const q of S.key.targets)arrowG(to,xy(q),size,gold,g)}
 if(quiz)drawChoices(x,picks,xy,size,grown);
 x.restore();
 {const a=zoomed;if(a>0){x.save();x.globalAlpha=a;const g=x.createLinearGradient(0,325,0,1585);g.addColorStop(0,'#0e131b');g.addColorStop(.07,'#0e131bd0');g.addColorStop(.19,'#0e131b00');g.addColorStop(.84,'#0c101700');g.addColorStop(1,'#0c1017');x.fillStyle=g;x.fillRect(0,325,W,1262);x.restore()}}
 return{base,act,dt,quiz}
}
// What the winner has given away so far
function strip(f,base,y){const pts=S.points[Math.min(base,S.points.length-1)],old=S.points[Math.max(0,Math.min(base,S.points.length-1)-1)];rect(90,y,900,150,24,'#0b1019ee');label(`${S.winner} has given away`,130,y+40,29,'#a8b4c9',560,'Inter','left','600');
 const b=S.fens[Math.min(base,S.fens.length-1)].split(' ')[0],cnt=(t,w)=>b.split(w?t.toUpperCase():t).length-1,w=S.side==='w';const gone=[];for(const t of 'qr')for(let k=cnt(t,w);k<cnt(t,!w);k++)gone.push(t);let li=cnt('b',!w)+cnt('n',!w)-cnt('b',w)-cnt('n',w);for(;li>0;li--)gone.push(cnt('b',w)<cnt('b',!w)?'b':'n');
 if(gone.length)gone.slice(0,6).forEach((t,i)=>x.drawImage(redMen[t],120+i*84,y+58,82,82));else label('nothing yet',130,y+98,38,'#5b6a84',400,'Inter','left','600');
 const t=pts>0?'−'+pts:pts<0?'+'+-pts:'0';label(t,900,y+62,84,pts>0?red:ivory,170);label('points',900,y+124,27,'#a8b4c9',170,'Inter','center','600')}
function pill(f,st){if(!st.act||st.quiz||st.dt<0)return;const str=MV[st.act.i].san;x.save();x.globalAlpha=ease(0,4,st.dt);x.font='66px Anton';const w=x.measureText(str).width+72;rect(540-w/2,1322,w,92,20,ink);label(str,540,1372,64,tintOf(st.act));x.restore()}
function handle(y=1650,a=1){x.save();x.globalAlpha=a;x.drawImage(brand,382,y-30,52,52);label('@ChessMateAI',572,y,33,'#f2f5fb',320,'Inter');x.restore()}
function cards(f,hit){S.options.forEach((o,i)=>{const a=ease(B.ask+i*3,B.ask+i*3+8,f),h=hit&&i===S.at;if(!a)return;x.save();x.globalAlpha=a*(hit&&!h?.35:1);x.translate(210+330*i,1512+35*(1-a));if(h){x.shadowBlur=40;x.shadowColor=cyan;x.scale(1.05,1.05)}rect(-154,-75,308,150,22,h?cyan:cream);x.shadowBlur=0;rect(-154,57,308,18,[0,0,22,22],CHOICE[i]);disc(-99,-15,36,ink);disc(-99,-15,32,CHOICE[i]);label('ABC'[i],-99,-14,38,ink);label(o[0],39,-16,58,ink,175);label(o[1],0,36,28,ink,284,'Inter');x.restore()})}
function paper(rows,a,rot,f,f0){if(a<=0)return;x.save();x.globalAlpha=a;x.fillStyle='#080e19ee';x.fillRect(0,0,W,H);x.translate(540,880);x.rotate(rot+.0004*(f-f0));const z=mix(1.14,1,eo((f-f0)/10));x.scale(z,z);x.shadowBlur=60;x.shadowColor='rgba(0,0,0,.6)';rect(-486,-320,972,640,8,'#faf4e1');x.shadowBlur=0;rect(-420,-262,840*ease(f0-2,f0+12,f),104,0,gold);for(const[s,y,z2,font]of rows)label(s,0,y,z2,ink,font==='Inter'?820:868,font||'Anton');x.restore()}
window.draw=f=>{
 const back=f>=B.loop;x.globalAlpha=1;x.fillStyle=bg;x.fillRect(0,0,W,H);const st=board(back?f-B.total:f),G=S.game,where=`${G.place}, ${G.year}`.toUpperCase();
 if(f<B.won){big([[S.hook[0],'ivory'],[S.hook[1],'gold']],205,f,-12,B.hits[0]-3,148);
  if(f>=B.hits[0]-2){const n=B.hits.filter(h=>f>=h).length,v=Math.round(S.deficit*Math.max(1,n)/3),h=B.hits[Math.max(0,n-1)],k=eo((f-h)/7),o=1-ease(B.won-6,B.won,f);x.save();x.globalAlpha=o;x.translate(540,235);x.scale(mix(1.4,1,k),mix(1.4,1,k));label('−'+v,-20,0,230,red);x.restore();x.save();x.globalAlpha=o;label('POINTS BEHIND',540,398,60,ivory);x.restore()}handle()}
 else if(f<B.rewind){big([['AND STILL','ivory'],['WON.','gold']],210,f,B.won,B.rewind+2,160);handle()}
 if(f>=B.rewind&&f<B.card+8){const k=cl((f-B.rewind)/(B.card-B.rewind-4)),now=S.now||new Date().getFullYear(),y=Math.round(now-(now-G.year)*eo(k)),a=ease(B.rewind,B.rewind+4,f);x.save();x.globalAlpha=a*.55;x.fillStyle='#090c11';x.fillRect(0,0,W,H);x.globalAlpha=a;label('◀◀',540,690,110,gold,400,'Inter');label(now-G.year>1?String(y):'REWIND',540,890,260,ivory);x.globalAlpha=a*.16;for(let i=0;i<9;i++)rect(0,(i*227+f*61)%H,W,5,0,'#fff');x.restore()}
 {const a=ease(B.card-4,B.card+4,f)*(1-ease(B.start-4,B.start+8,f));paper([[where,-209,64],[G.white,-92,92],['VS',2,36,'Inter'],[G.black,98,92],[G.event&&!G.event.startsWith(G.place)?G.event.toUpperCase():'A TRUE STORY',232,42,'Inter']],a,-.05,f,B.card-4);if(a>0){x.save();x.globalAlpha=a;x.drawImage(brand,370,1300,64,64);label('ChessMate AI',455,1335,52,ivory,500,'Anton','left');x.restore()}}
 const play=f>=B.start&&f<B.ask,end=f>=B.answer-2&&f<B.why;
 if(play||end){x.save();x.globalAlpha=play?ease(B.start,B.start+8,f):1;label(where,540,122,32,gold,900,'Inter');x.restore();
  for(const t of S.text)if(f>=t.a&&f<t.z){const two=t.lines.length>1;big(t.lines,two?207:240,f,t.a,t.z,two?100:128);if(t.sub){x.save();x.globalAlpha=ease(t.a+5,t.a+11,f)*(1-ease(t.z-7,t.z,f));const L=wrap(t.sub,'600 42px Inter',960);label(L[0],540,two?404:345,42,ivory,960,'Inter','center','600');x.restore()}}
  if(f>=B.gone&&f<B.ask)big([[`${S.gave.toUpperCase()}. GONE.`,'red']],250,f,B.gone,B.ask+2,150);
  strip(f,st.base,1440);if(play||f>=B.answer+2)pill(f,st);handle(1660)}
 if(f>=B.ask&&f<B.answer-2){const a=ease(B.ask,B.ask+8,f),left=Math.max(0,B.lock-f),n=Math.ceil(left/30),hot=n<=2,c=hot?red:gold;x.save();x.globalAlpha=a;label(where,540,130,34,gold,900,'Inter');label(S.ask,540,232,92,ivory,980);label((flip?'BLACK':'WHITE')+' TO MOVE  •  5 SECONDS',540,336,35,cyan,900,'Inter');x.restore();cards(f);
  x.save();x.globalAlpha=a;label('Pick A, B or C',430,1656,62,ivory,520);x.translate(790,1654);const z=1+.35*(1-eo((((f-B.ask)%30)/30)*4));x.scale(z,z);label(String(Math.max(1,n)),0,2,112,c);x.restore();rect(100,1728,880,16,8,'#444857');if(left>0)rect(100,1728,Math.max(16,880*left/(B.lock-B.ask)),16,8,c)}
 if(f>=B.answer-26&&f<B.answer+3){const k=ease(B.answer-26,B.answer-17,f)*(1-ease(B.answer-3,B.answer+2,f)),u=ease(B.answer-25,B.answer-3,f),dr=ease(B.answer-8,B.answer,f);x.save();x.globalAlpha=k;x.fillStyle='#09111bcc';x.fillRect(0,0,W,H);x.translate(540,880+dr*160);x.rotate(-.085);x.shadowBlur=45;x.shadowColor=cyan;rect(-700,-38,1400,76,1,cyan);x.shadowBlur=0;const w=640*k*(1+.09*u);x.drawImage(hero(u),-w/2,-w/2,w,w);x.restore()}
 if(f>=B.why-4&&f<B.more+6){const a=ease(B.why-4,B.why+6,f)*(1-ease(B.more-4,B.more+5,f));x.save();x.globalAlpha=a;label('WHY IT WORKS',540,130,34,gold,900,'Inter');label(S.key.title,540,236,112,ivory,980);label(S.solution,540,346,46,cyan,940);
  rect(60,1446,960,200,26,'#0b1019ee');const L=[...wrap(S.key.bait,'600 42px Inter',880),...wrap(S.key.text,'600 42px Inter',880)];const hgt=56,y0=1548-(L.length-1)*hgt/2;L.forEach((l,i)=>label(l,540,y0+i*hgt,42,i<wrap(S.key.bait,'600 42px Inter',880).length?gold:ivory,880,'Inter','center','600'));x.restore();handle(1706,a)}
 {const a=ease(B.more-2,B.more+6,f)*(1-ease(B.loop,B.loop+8,f)),N=S.next;if(a>0){paper([[N.label||(N.same?'LEARN THIS TACTIC':'WATCH NEXT'),-209,62],[N.name,-60,112],['FULL VIDEO ON OUR CHANNEL',46,36,'Inter'],['@ChessMateAI',160,92]],a,.035,f,B.more-2);x.save();x.globalAlpha=a*ease(B.more+14,B.more+22,f);const z=1+.015*Math.sin(f*.25);x.translate(540,1346);x.scale(z,z);rect(-400,-52,800,104,52,gold);label('Play free in ChessMate AI  ↗',0,2,46,ink,720,'Inter');x.restore()}}
 // The end runs into the beginning: "And that's how…" → "She gave away her queen."
 if(back){big([['AND THAT’S HOW…','gold']],300,f,B.loop+4,B.total,150);handle()}
 const flash=(t,c,p=.35)=>{const d=f-t;if(d>=0&&d<9){x.save();x.globalAlpha=p*(1-d/9);x.fillStyle=c;x.fillRect(0,0,W,H);x.restore()}};
 flash(B.land,gold,.4);flash(B.take,red,.3);B.hits.forEach(h=>flash(h,red,.18));flash(B.won,gold,.3);flash(B.drop,gold,.35);flash(B.gone,red,.35);flash(B.answer,S.key.mate?gold:cyan,.4);
 return cv.toDataURL('image/jpeg',.93)};
window.ready=true;
