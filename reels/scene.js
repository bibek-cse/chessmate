import {boards,sets} from './designs.js';
import * as T from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
// Draws one frame of a chess reel from story.json (see pick.mjs). window.draw(f) returns a JPEG.
const Y=await(await fetch('/story.json')).json(),{t:TM}=Y;
const W=1080,H=1920,TOTAL=TM.total,SL=TM.slam,R0=TM.reply,MT=TM.mate,RC=TM.recap,EN=TM.end;
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),lerp=(a,b,t)=>a+(b-a)*t,
 ss=t=>{t=clamp(t);return t*t*(3-2*t)},pr=(f,a,b)=>clamp((f-a)/(b-a)),eo=t=>1-Math.pow(1-clamp(t),3);
const rnd=(n)=>{const s=Math.sin(n*127.1+311.7)*43758.5453;return s-Math.floor(s)};
const FLIP=Y.side=='b'?-1:1,sq=s=>[FLIP*(s.charCodeAt(0)-97-3.5),FLIP*(3.5-(+s[1]-1))]; // the side to move sits at the bottom
const LOOK=boards[Y.look]||boards.slate, finish=sets[Y.pieceSet]||sets.classic;
const prism=Y.pieceSet==='prism', royal=Y.pieceSet==='regency', studio=Y.pieceSet==='studio';
const AMB=LOOK[5],RED='#FF4B33',BLU='#7FD4FF',GRN='#9BE28A',INK='#EDF1F8';

// ---------- renderer, lights
const R=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});R.setSize(W,H);
R.shadowMap.enabled=true;R.shadowMap.type=T.PCFShadowMap;R.toneMapping=T.ACESFilmicToneMapping;
const S=new T.Scene();S.background=new T.Color(LOOK[4]);S.fog=new T.Fog(LOOK[4],12,30);
const ENV=new T.PMREMGenerator(R).fromScene(new RoomEnvironment(),.04).texture; // reflections only on the pieces: on a computer without a graphics card they cost half the time
const C=new T.PerspectiveCamera(30,W/H,.1,120);
const key=new T.SpotLight(0xffe7c4,1,0,.62,.7,0);key.position.set(-5,13,4);key.target.position.set(.5,0,0);key.castShadow=true;
key.shadow.mapSize.set(2048,2048);key.shadow.camera.near=4;key.shadow.camera.far=30;key.shadow.bias=-.0004;key.shadow.normalBias=.02;key.shadow.radius=3;
const rim=new T.DirectionalLight(0x8fd4ff,1);rim.position.set(6,5,-9);
const rim2=new T.DirectionalLight(0xffa860,1);rim2.position.set(-9,3,-2);
const amb=new T.HemisphereLight(0xe2eaff,0x223344,1);S.add(key,key.target,rim,rim2,amb);

// ---------- board
const std=(c,r,m=0)=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:m});
const lightM=std(LOOK[0],.62),darkM=std(LOOK[1],.6),frameM=std(LOOK[3],.35),tableM=std(LOOK[4],.7);
const box=new T.BoxGeometry(1,.2,1);const cells={};
for(let f=0;f<8;f++)for(let r=0;r<8;r++){const n='abcdefgh'[f]+(r+1),m=new T.Mesh(box,(f+r)%2?lightM:darkM);const[x,z]=sq(n);m.position.set(x,-.1,z);m.receiveShadow=true;S.add(m);cells[n]=m}
const fr=new T.Mesh(new T.BoxGeometry(8.5,.3,8.5),frameM);fr.position.y=-.17;fr.receiveShadow=true;S.add(fr);
const tb=new T.Mesh(new T.PlaneGeometry(90,90),tableM);tb.rotation.x=-Math.PI/2;tb.position.y=-.32;tb.receiveShadow=true;S.add(tb);

// ---------- pieces
const lathe=(pts)=>{const o=[];pts.forEach((p,i)=>{o.push(new T.Vector2(p[0],p[1]));const q=pts[i+1];if(!prism&&q&&q[2]){for(let k=1;k<8;k++){const t=k/8;o.push(new T.Vector2(lerp(p[0],q[0],t)+q[2]*Math.sin(Math.PI*t),lerp(p[1],q[1],t)))}}});const g=new T.LatheGeometry(o,prism?8:48);return g};
const base=(r)=>prism?[[0,0],[r,0],[r,.11],[r-.1,.23]]:
 studio?[[0,0],[r,0],[r,.065],[r-.04,.1],[r-.09,.23,-.025]]:
 royal?[[0,0],[r,0],[r+.02,.055,.012],[r,.09],[r-.065,.12],[r-.012,.16,.012],[r-.1,.23]]:[[0,0],[r,0],[r+.01,.03],[r+.01,.09,.012],[r-.03,.12],[r-.05,.2,.03],[r-.1,.23]];
const G={};
G.p=[lathe([...base(.31),[.1,.56,-.04],[.19,.58],[.19,.62,.01],[.1,.65],[.11,.66],[.001,.98,.135]])];
G.b=[lathe([...base(.34),[.1,.8,-.06],[.21,.82],[.21,.87,.01],[.12,.9],[.14,.92],[.03,1.3,.09],[.055,1.32],[.001,1.42,.045]])];
G.q=[lathe([...base(.37),[.115,1.02,-.07],[.24,1.05],[.24,1.1,.012],[.13,1.13],[.14,1.16],[.27,1.5,-.035],[.2,1.5],[.13,1.53],[.001,1.6,.03]])];
G.k=[lathe([...base(.38),[.125,1.08,-.07],[.25,1.11],[.25,1.16,.012],[.14,1.19],[.15,1.22],[.24,1.53,-.01],[.2,1.57],[.001,1.66,.04]])];
G.r=[lathe([...base(.35),[.2,.76,-.035],[.28,.82],[.28,1.06],[.2,1.06],[.2,.97],[.001,.97]])];
// Keep the identifying tops and change the bodies, crowns and bases.
if(studio){
 G.p=[lathe([...base(.32),[.145,.5],[.19,.54],[.19,.61],[.055,.85,.075],[0,.86]])];
 G.b=[lathe([...base(.34),[.145,.79],[.205,.81],[.205,.86],[.16,.87],[.001,1.32,.076]])];
 G.r=[lathe([...base(.36),[.245,.84],[.29,.84],[.29,1.06],[.001,1.06]])];
 G.q=[lathe([...base(.36),[.14,1,-.025],[.285,1.44],[.001,1.5]])];
 G.k=[lathe([...base(.38),[.158,1.1,-.02],[.225,1.51],[.001,1.66]])];
}
const jewels=studio?6:royal?12:9;
for(let i=0;i<jewels;i++){const g=new T.SphereGeometry(.048,14,10);const a=i/jewels*6.283;g.translate(.245*Math.cos(a),studio?1.46:1.51,.245*Math.sin(a));G.q.push(g)}
{const g=new T.SphereGeometry(.075,18,14);g.translate(0,1.65,0);G.q.push(g)}
{const a=new T.BoxGeometry(.07,.3,.07);a.translate(0,1.8,0);const b=new T.BoxGeometry(.21,.07,.07);b.translate(0,1.83,0);G.k.push(a,b)}
const teeth=prism?4:royal?7:5;
for(let i=0;i<teeth;i++){const g=new T.BoxGeometry(.1,prism?.16:.1,prism?.21:.15);g.translate(.235,1.1,0);g.rotateY(i/teeth*6.283);G.r.push(g)}
{const s=new T.Shape();s.moveTo(-.25,.2);s.bezierCurveTo(-.36,.55,-.33,.98,-.08,1.13);s.lineTo(-.05,1.3);s.lineTo(.07,1.14);
 s.bezierCurveTo(.2,1.08,.33,.92,.41,.76);s.bezierCurveTo(.45,.66,.38,.58,.29,.6);s.bezierCurveTo(.22,.66,.16,.72,.07,.71);s.bezierCurveTo(0,.66,.05,.55,.14,.45);s.bezierCurveTo(.23,.36,.25,.3,.24,.2);s.closePath();
 const g=new T.ExtrudeGeometry(s,{depth:.2,bevelEnabled:true,bevelSize:.035,bevelThickness:.09,bevelSegments:prism?1:5,curveSegments:prism?3:14});g.translate(0,0,-.1);
 const p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i);let k=lerp(1.25,.72,ss((y-.25)/.75));if(x>.12&&y>.5)k*=lerp(1,.72,clamp((x-.12)/.3));if(y>1.12)k*=.55;p.setZ(i,p.getZ(i)*k)}
 g.computeVertexNormals();G.n=[lathe([...base(.35),[.001,.25]]),g];
 for(const z of[-1,1]){const e=new T.SphereGeometry(.03,10,8);e.translate(.13,.97,z*.125);G.n.push(e)}
 if(!studio)for(let i=0;i<5;i++){const e=new T.SphereGeometry(.07,12,8);e.scale(.8,1,.7);const t=i/4;e.translate(lerp(-.31,-.13,t*t),lerp(.5,1.1,t),0);G.n.push(e)}}
const matW=std(finish[0],finish[2],finish[3]),matB=std(finish[1],finish[2],finish[3]);
matW.flatShading=matB.flatShading=prism;
matW.envMap=matB.envMap=ENV;
const trim=std(0xf7c454,.27,.5);trim.envMap=ENV;
if(royal)for(const t in G){
 const band=new T.TorusGeometry(({p:.28,k:.35,q:.34,b:.31,n:.32,r:.32})[t],.021,8,36);
 band.rotateX(Math.PI/2);band.translate(0,.13,0);G[t].push(band);
}
const glyph={k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'};
const gTex={};for(const c of'wb')for(const t in glyph){const v=document.createElement('canvas');v.width=v.height=256;const x=v.getContext('2d');x.font=(studio?'209':royal?'231':'226')+'px "DejaVu Sans"';x.textAlign='center';x.textBaseline='alphabetic';x.lineJoin=prism?'bevel':'round';
 const m=x.measureText(glyph[t]),y=128+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2;x.lineWidth=studio?23:16;x.strokeStyle=c=='w'?finish[5]:finish[4];x.strokeText(glyph[t]+'\uFE0E',128,y);x.fillStyle=c=='w'?finish[4]:finish[5];x.fillText(glyph[t]+'\uFE0E',128,y);
 const q=new T.CanvasTexture(v);q.colorSpace=T.SRGBColorSpace;q.anisotropy=4;gTex[c+t]=q}
const P={};
function add(c,t,s){const g=new T.Group();for(const geo of G[t]){const m=new T.Mesh(geo,geo.type==='TorusGeometry'?trim:c=='w'?matW:matB);m.castShadow=m.receiveShadow=true;g.add(m)}
 if(studio)g.scale.set(1.04,.88,1.04);
 if(royal)g.scale.set(.96,1.05,.96);
 if(t=='n')g.rotation.y=c==Y.side?.75:-2.4;const h=new T.Group();h.add(g);S.add(h);
 const sp=new T.Mesh(new T.PlaneGeometry(.94,.94),new T.MeshBasicMaterial({map:gTex[c+t],transparent:true,toneMapped:false,depthWrite:false,fog:false}));sp.rotation.x=-Math.PI/2;S.add(sp);
 P[s]={c,t,s,h,sp,ev:[]}}
Y.fen.split(' ')[0].split('/').forEach((row,i)=>{let f=0;for(const ch of row){if(+ch){f+=+ch;continue}const l=ch.toLowerCase();add(ch==l?'b':'w',l,'abcdefgh'[f]+(8-i));f++}});

// ---------- timeline of moves: land = frame the piece arrives. Pieces keep the name of their first square.
const landings=[],now={};for(const k in P)now[k]=k;                       // square -> piece name
const arcOf=p=>p=='n'?.8:p=='k'?.25:.35;
const go=(id,to,land,dur,o={})=>{P[id].ev.push({f0:land-dur,f1:land,to,arc:o.silent?0:arcOf(P[id].t),...o});if(!o.silent)landings.push({land,to,...o})};
const cap=(id,at,dir,back)=>P[id].ev.push({cap:at,dir,back});
// wrong answers are played on the flat board and taken back
const WRONG=Y.options.filter(o=>!o.answer).map((o,i)=>({...o,b:464+i*124}));
for(const o of WRONG){const id=now[o.from],r=o.ref,b=o.b,rid=r.from==o.to?id:now[r.from];
 go(id,o.to,b+22,16);if(o.cap)cap(now[o.to],b+18,null,b+110);
 go(rid,r.to,b+56,14);if(r.cap)cap(r.to==o.to?id:now[r.to],b+52,null,b+110);
 go(id,o.from,b+110,1,{silent:1});go(rid,r.from,b+118,12,{silent:1})}
// the solution
const LINE=Y.line;
LINE.forEach((m,i)=>{const id=now[m.from],[ax,az]=sq(m.from),[bx,bz]=sq(m.to),L=Math.hypot(bx-ax,bz-az)||1,mate=i==LINE.length-1;
 if(m.cap)cap(now[m.to],m.land-(i?3:1),[(bx-ax)/L*.8+.25,(bz-az)/L*.8-.2]);
 if(i==0){P[id].ev.push({f0:778,f1:SL,to:m.to,slam:1});landings.push({land:SL,to:m.to,big:1})}else go(id,m.to,m.land,mate?26:18,mate?{big:1}:{});
 now[m.to]=id;delete now[m.from]});
const kingPath=[[Y.kings[0],SL]];LINE.forEach((m,i)=>{if(m.piece=='k'&&!m.solver)kingPath.push([m.to,m.land])});
const KE=Y.replay?LINE.at(-1).to:Y.kings.at(-1),KID=now[KE],[KX,KZ]=sq(KE);           // the mated king
const kingAt=f=>{let k=kingPath[0][0];for(const[q,a]of kingPath)if(f>=a-10)k=q;return k};
window.landings=landings;

function piece(p,f){let[x,z]=sq(p.s),y=0,rx=0,rz=0,vis=true;
 for(const e of p.ev){
  if(e.cap!=null){if(f>=e.cap&&!(e.back&&f>=e.back)){if(!e.dir){vis=false}else{const t=(f-e.cap)/30;if(t>1.5)vis=false;x+=e.dir[0]*6.5*t;z+=e.dir[1]*6.5*t;y=2.8*t-5.2*t*t+.1;rx=e.dir[1]*9*t;rz=-e.dir[0]*9*t;if(y<-.1){y=-.1}}}continue}
  if(f<e.f0)continue;const[tx,tz]=sq(e.to);
  if(e.slam){const up=ss(pr(f,778,800)),q=pr(f,SL-11,SL),g=q*q;y=1.15*up*(1-q*q*q)+.05*Math.sin(f*.2)*up*(q>0?0:1);const dx=tx-x,dz=tz-z,L=Math.hypot(dx,dz)||1;x=lerp(x,tx,g);z=lerp(z,tz,g);rx=.28*Math.sin(Math.PI*q)*dz/L;rz=-.28*Math.sin(Math.PI*q)*dx/L;continue}
  const t=pr(f,e.f0,e.f1),s=ss(t);x=lerp(x,tx,s);z=lerp(z,tz,s);y=e.arc*Math.sin(Math.PI*s)}
 return{x,y,z,rx,rz,vis}}

// ---------- fx meshes
const plane=(w,h,col)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:col,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,fog:false}));m.rotation.x=-Math.PI/2;m.position.y=.006;S.add(m);return m};
const trail=kingPath.map(([s])=>{const m=plane(1,1,0xff3018);m.material.blending=T.NormalBlending;const[x,z]=sq(s);m.position.x=x;m.position.z=z;return m});
const ring=new T.Mesh(new T.RingGeometry(.86,1,64),new T.MeshBasicMaterial({color:0xffc060,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,toneMapped:false,fog:false}));ring.rotation.x=-Math.PI/2;S.add(ring);
const beamT=(()=>{const v=document.createElement('canvas');v.width=8;v.height=64;const x=v.getContext('2d'),g=x.createLinearGradient(0,0,0,64);g.addColorStop(0,'#000');g.addColorStop(.42,'#a33');g.addColorStop(.5,'#fff');g.addColorStop(.58,'#a33');g.addColorStop(1,'#000');x.fillStyle=g;x.fillRect(0,0,8,64);return new T.CanvasTexture(v)})();
const beams=[0,1].map(i=>{const m=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:beamT,color:0xff8a50,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,toneMapped:false,fog:false}));if(i)m.rotation.x=-Math.PI/2;S.add(m);return m});
const dN=110,dp=new Float32Array(dN*3),dg=new T.BufferGeometry();dg.setAttribute('position',new T.BufferAttribute(dp,3));
const dv=document.createElement('canvas');dv.width=dv.height=32;{const x=dv.getContext('2d'),g=x.createRadialGradient(16,16,0,16,16,16);g.addColorStop(0,'#fff');g.addColorStop(1,'#000');x.fillStyle=g;x.fillRect(0,0,32,32)}
const dust=new T.Points(dg,new T.PointsMaterial({size:.07,map:new T.CanvasTexture(dv),color:0xffd9a0,transparent:true,opacity:.5,depthWrite:false,blending:T.AdditiveBlending}));dust.frustumCulled=false;S.add(dust);

// ---------- camera
const TOPD=30.6,TOPZ=1.35;
const mix=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t)],clampP=([x,z],m=2.6)=>[clamp(x,-m,m),clamp(z,-3,2.9)];
const TALL={p:1,n:1.35,b:1.42,r:1.12,q:1.65,k:1.95};
// the yaw from which the fewest pieces stand in front of what matters
function yawFor(f,target,look,pitch,dist,want=0,lim=52){let best=want,bs=1e9;const a=pitch*Math.PI/180;
 for(let y=-lim;y<=lim;y+=4){const r=y*Math.PI/180,cx=look[0]+Math.sin(r)*Math.cos(a)*dist,cz=look[2]+Math.cos(r)*Math.cos(a)*dist,cy=look[1]+Math.sin(a)*dist;let s=Math.abs(y-want)/70;
  for(const[tx,tz]of target)for(const id in P){const q=piece(P[id],f);if(!q.vis)continue;const dx=tx-cx,dz=tz-cz,L2=dx*dx+dz*dz,t=((q.x-cx)*dx+(q.z-cz)*dz)/L2;if(t<.15||t>1-.5/Math.sqrt(L2))continue;
   const off=Math.hypot(cx+dx*t-q.x,cz+dz*t-q.z);if(off<.62&&lerp(cy,.7,t)<TALL[P[id].t]+.25)s+=1.4-off}
  if(s<bs){bs=s;best=y}}return best}
const A0=sq(LINE[0].from),B0=sq(LINE[0].to),K0=sq(Y.kings[0]),L3=([x,z],y)=>[x,y,z];
const hk=clampP(mix(mix(A0,B0,.5),K0,.5),2.3),y0=yawFor(0,[K0,A0],L3(hk,1.75),10,9.4,(rnd(Y.seed%997)>.5?1:-1)*34);
const sm=clampP(mix(A0,B0,.22),3.1),y1=yawFor(SL,[B0],L3(clampP(B0),1),14,8.2,A0[0]>B0[0]?28:-28);
const K=[[0,...L3(hk,1.75),y0,10,9.4,36],[100,...L3(mix(hk,[0,0],.15),1.75),y0*.45,15,11.5,36],[158,0,0,TOPZ,0,90,TOPD,30],[715,0,0,TOPZ,0,90,TOPD,30],
 [788,...L3(sm,1.45),y1-5,14,9.6,36],[826,...L3(clampP(B0),1.3),y1,13,8.2,36],[SL+48,...L3(clampP(B0),.75),y1+9,18,9,36],'cut'];
{const pts=[];let y=0;const list=landings.filter(l=>l.land>=R0-1&&l.land<=MT);const f0=SL+49;
 const at=f=>{const l=list.find(l=>l.land>=f)||list[list.length-1];return clampP(mix(sq(kingAt(f)),sq(l.to),.5),2.1)};
 y=yawFor(R0,[sq(kingAt(R0)),sq(list[0].to)],L3(at(f0),.8),30,11.5,-y1*.6,44);
 pts.push([f0,...L3(at(f0),1.05),y+8,24,10,36]);
 for(let f=R0+22;f<MT-24;f+=40)pts.push([f,...L3(mix(at(f),[0,0],.12),.75),y-(f-R0)*.07,35,13,36]);
 pts.push([MT+17,...L3(mix(at(MT),[0,0],.1),.8),y-(MT-R0)*.07-4,33,12,36]);K.push(...pts,'cut')}
const y3=yawFor(MT+30,[[KX,KZ]],[KX*.94,1.15,KZ*.94],15,7.4,KX>0?-30:30,60);
K.push([MT+18,KX*.94,1.3,KZ*.94,y3-6,14,7.9,36],[RC-1,KX*.94,1.1,KZ*.94,y3+6,18,6.6,36],'cut',[RC,0,0,TOPZ,0,90,TOPD,30],[TOTAL,0,0,TOPZ,0,90,TOPD,30]);
const cam=[];{let seg=[],segs=[seg];for(const k of K){if(k==='cut'){seg=[];segs.push(seg)}else seg.push(k)}
 for(const s of segs){const a=s[0][0],b=s[s.length-1][0],raw=[];for(let f=a;f<=b;f++){let i=0;while(i<s.length-2&&f>s[i+1][0])i++;const t=s.length<2?0:pr(f,s[i][0],s[i+1][0]);raw.push(s[i].slice(1).map((v,j)=>lerp(v,s[i+1][j+1],t)))}
  let cur=raw;for(let pass=0;pass<2;pass++){const w=9;cur=cur.map((_,i)=>cur[0].map((_,j)=>{let q=0;for(let d=-w;d<=w;d++){q+=cur[clamp(i+d,0,cur.length-1)][j]}return q/(2*w+1)}))}
  cur.forEach((v,i)=>cam[a+i]=v)}}
const eul=new T.Euler(0,0,0,'YXZ'),off=new T.Vector3();
function setCam(f){const c=cam[Math.min(f,cam.length-1)];eul.set(-c[4]*Math.PI/180,c[3]*Math.PI/180,0);C.quaternion.setFromEuler(eul);off.set(0,0,c[5]).applyEuler(eul);C.position.set(c[0],c[1],c[2]).add(off);C.fov=c[6];
 let sh=0;for(const l of landings){const d=f-l.land;if(d>=0&&d<16&&flat(f)<.5)sh+=(l.big?.13:.022)*Math.exp(-d/4)}
 C.position.x+=sh*Math.sin(f*2.9);C.position.y+=sh*Math.cos(f*3.7);C.updateProjectionMatrix();C.updateMatrixWorld();return c}
const FALL=(()=>{const s=KX>0?1:-1;for(const[dx,dz]of[[s,0],[-s,0],[0,1],[s*.7,.7],[-s*.7,.7]]){const x=KX+Math.sign(dx),z=KZ+Math.sign(dz);if(Math.abs(x)>3.6||Math.abs(z)>3.6||!Object.values(P).some(p=>{const q=piece(p,MT+30);return q.vis&&Math.hypot(q.x-x,q.z-z)<.3}))return{dx,dz,max:1.45}}return{dx:s,dz:0,max:.35}})(); // the king falls onto a free square
const BEAM=(()=>{const c=Y.checker;if(!c||'np'.includes(P[now[c]].t))return null;const[x,z]=sq(c),dx=KX-x,dz=KZ-z,L=Math.hypot(dx,dz);return L<1.5?null:{x,z,L,r:Math.atan2(-dz,dx)}})();
const flat=f=>f>=RC?1:ss(pr(f,118,150))*(1-ss(pr(f,730,768)));
const v3=new T.Vector3(),proj=(x,y,z)=>{v3.set(x,y,z).project(C);return[(v3.x+1)/2*W,(1-v3.y)/2*H]};

// ---------- 2D overlay
const o=document.getElementById('o'),X=o.getContext('2d');
const mk=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d')]};
const[bl,blx]=mk(270,480),[bm,bmx]=mk(180,320),[tl,tlx]=mk(270,480);
const[gr,grx]=mk(540,960);{const d=grx.createImageData(540,960);for(let i=0;i<d.data.length;i+=4){const v=rnd(i)*255;d.data[i]=d.data[i+1]=d.data[i+2]=v;d.data[i+3]=14}grx.putImageData(d,0,0)}
function txt(s,x,y,size,{col=INK,font='Anton',w='',al='left',a=1,ls=0,sh=true}={}){X.save();X.globalAlpha=clamp(a);X.font=`${w} ${size}px ${font}`;X.letterSpacing=ls+'px';X.textAlign=al;X.textBaseline='alphabetic';if(sh){X.shadowColor='rgba(0,0,0,.75)';X.shadowBlur=size*.35}X.fillStyle=col;X.fillText(s,x,y);X.restore()}
const inout=(f,a,b,i=9,q=8)=>ss(pr(f,a,a+i))*(1-ss(pr(f,b-q,b)));
function rr(x,y,w,h,r){X.beginPath();X.roundRect(x,y,w,h,r)}
function arrow(a,b,col,al,grow=1,wd=20){const[ax,az]=sq(a),[bx,bz]=sq(b),p=proj(ax,0,az),q=proj(bx,0,bz);let dx=q[0]-p[0],dy=q[1]-p[1],L=Math.hypot(dx,dy);dx/=L;dy/=L;const s0=34,e=(L-8)*grow;if(e<s0+60||al<=0)return;X.save();X.globalAlpha=al;X.translate(p[0],p[1]);X.rotate(Math.atan2(dy,dx));X.fillStyle=col;X.shadowColor='rgba(0,0,0,.5)';X.shadowBlur=14;X.beginPath();X.moveTo(s0,-wd/2);X.lineTo(e-48,-wd/2);X.lineTo(e-48,-wd*1.15);X.lineTo(e,0);X.lineTo(e-48,wd*1.15);X.lineTo(e-48,wd/2);X.lineTo(s0,wd/2);X.closePath();X.lineJoin='round';X.lineWidth=7;X.strokeStyle='#0d1420';X.stroke();X.shadowBlur=0;X.fill();X.restore()}
function badge(l,x,y,r,col,al){if(al<=0)return;X.save();X.globalAlpha=al;X.fillStyle='#0d1420';X.beginPath();X.arc(x,y,r+5,0,7);X.fill();X.fillStyle=col;X.beginPath();X.arc(x,y,r,0,7);X.fill();X.fillStyle='#0d1420';X.font=`${r*1.25}px Anton`;X.textAlign='center';X.fillText(l,x,y+r*.5);X.restore()}
const COL=[BLU,AMB,GRN],SP={A:180,B:220,C:260};
const OPT=Y.options.map((q,i)=>({...q,c:COL[i],at:SP[q.l],w:WRONG.find(o=>o.l==q.l)})),ANS=OPT.find(q=>q.answer);
const fit=(s,size,max,o={})=>{X.save();X.font=`${o.w||''} ${size}px ${o.font||'Anton'}`;const w=X.measureText(s).width;X.restore();return w>max?size*max/w:size};
function cards(f){const gone=ss(pr(f,722,740));if(f<178||gone>=1)return;
 OPT.forEach((q,i)=>{const e=eo(pr(f,q.at,q.at+12));if(e<=0)return;const w=312,x=54+i*330,y=1322+(1-e)*60,h=176;let al=e*(1-gone),dead=q.w&&f>=q.w.b+72,win=q.answer&&f>=704;
  const focus=(q.w&&f>=q.w.b-2&&f<q.w.b+118)||win;if(f>=462&&!focus&&!dead)al*=.55;if(dead&&!focus)al*=.4;
  X.save();X.globalAlpha=al;const pulse=win?1+.035*Math.sin(pr(f,704,716)*Math.PI):1;X.translate(x+w/2,y+h/2);X.scale(pulse,pulse);X.translate(-w/2,-h/2);
  rr(0,0,w,h,26);X.fillStyle=win?q.c:'rgba(32,42,59,.96)';X.fill();X.lineWidth=focus?6:3;X.strokeStyle=q.c;X.stroke();X.restore();
  const D=win?'#171E2B':INK;badge(q.l,x+50,y+60,30,win?'#171E2B':q.c,al);if(win){X.save();X.globalAlpha=al;X.fillStyle=q.c;X.font='38px Anton';X.textAlign='center';X.fillText(q.l,x+50,y+75);X.restore()}
  txt(q.san,x+94,y+80,fit(q.san,54,w-112),{col:D,a:al,sh:false});txt(q.label,x+w/2,y+142,fit(q.label,30,w-34,{font:'Inter',w:600}),{col:D,font:'Inter',w:600,al:'center',a:al,sh:false});
  if(dead){const k=eo(pr(f,q.w.b+72,q.w.b+80));X.save();X.globalAlpha=al;X.strokeStyle=RED;X.lineWidth=12;X.lineCap='round';X.beginPath();X.moveTo(x+24,y+h-24);X.lineTo(x+24+(w-48)*k,y+h-24-(h-48)*k);X.stroke();X.restore()}})}
function head(a,b,f,s,e,col=INK){const k=inout(f,s,e),y=(1-ss(pr(f,s,s+10)))*24;if(k<=0)return;txt(a,54,232+y,fit(a,84,955),{a:k,col});txt(b,56,292+y,fit(b,38,955,{font:'Inter',w:500}),{font:'Inter',w:500,a:k*.92})}
const logo=new Image();{const v=(await(await fetch('/icons/mark.svg')).text()).replace('<svg ','<svg width="448" height="448" ');logo.src='data:image/svg+xml,'+encodeURIComponent(v);await logo.decode()}
function overlay(f){const fl=flat(f);
 {const k=ss(pr(f,0,1))*0+1-ss(pr(f,EN,EN+10));if(k>0){X.save();X.globalAlpha=k;X.shadowColor='rgba(0,0,0,.6)';X.shadowBlur=14;X.drawImage(logo,52,70,56,56);X.restore();txt('ChessMate AI',122,113,42,{font:'Bricolage',w:700,a:k,ls:-1})}}
 // hook
 {const k=inout(f,-9,104,9,12);if(k>0){txt(Y.sub,70,330,fit(Y.sub,42,920,{font:'Inter',w:600}),{font:'Inter',w:600,a:k,col:AMB});Y.hook.forEach((s,i)=>{const e=1;txt(s,64,520+i*178+(1-e)*30,fit(s,182,940),{a:k*e})});}}
 // puzzle
 head(Y.sideName.toUpperCase()+' TO MOVE',Y.replay?'Which move did '+Y.game.player+' play?':'Three tempting ideas. Only one forces mate.',f,162,300);
 if(f>=300&&f<456){const n=5-Math.floor((f-300)/30),u=((f-300)%30)/30,k=inout(f,300,456,6,6);txt('WHICH ONE?',54,232,84,{a:k});txt('Comment A, B or C before time runs out.',56,292,38,{font:'Inter',w:500,a:k*.92});
  if(n>0){X.save();X.globalAlpha=k;X.lineWidth=12;X.strokeStyle='rgba(255,255,255,.18)';X.beginPath();X.arc(950,212,64,0,7);X.stroke();X.strokeStyle=n<=2?RED:AMB;X.lineCap='round';X.beginPath();X.arc(950,212,64,-Math.PI/2,-Math.PI/2+6.283*(1-(f-300)/150));X.stroke();X.restore();const z=1+.35*(1-eo(u*4));X.save();X.translate(950,212);X.scale(z,z);txt(''+n,0,28,76,{al:'center',a:k,col:n<=2?RED:INK});X.restore()}}
 if(fl>.02){const lab=(t,x,z,c)=>{const p=proj(x,0,z);txt(t,p[0],p[1],22,{font:'Inter',w:700,al:'center',a:fl*.9,col:c,sh:false})};for(let i=0;i<8;i++){lab('abcdefgh'[FLIP>0?i:7-i],i-3.5+.4,3.95,i%2?LOOK[2]:'#EDF1F8');lab(''+(FLIP>0?i+1:8-i),-3.92,3.5-i-.28,i%2?LOOK[2]:'#EDF1F8')}}
 if(f>=178&&f<740){const same={};OPT.forEach(q=>{const g=eo(pr(f,q.at,q.at+16)),w=q.answer&&f>=704;let al=.92*(1-ss(pr(f,456,466)));if(w)al=.95*(1-ss(pr(f,724,738)));
  const k=same[q.from]=(same[q.from]||0)+1;if(f<466||w){arrow(q.from,q.to,q.c,al,w?eo(pr(f,704,716)):g);const[ax,az]=sq(q.from),p=proj(ax,0,az);badge(q.l,p[0]+(k==1?-38:38),p[1]+(k==3?-38:36),23,q.c,al*pr(f,q.at,q.at+6))}})}
 // eliminations
 for(const o of WRONG){const q=OPT.find(q=>q.l==o.l);head(o.l+(o===WRONG[0]?' LOOKS STRONG':' IS TEMPTING'),f<o.b+56?o.first:o.why,f,o.b,o.b+118,q.c);
  if(f>=o.b+58&&f<o.b+106)arrow(o.ref.from,o.ref.to,RED,.85*inout(f,o.b+58,o.b+106),eo(pr(f,o.b+58,o.b+70)),20)}
 head((Y.replay?'THE GAME MOVE WAS ':'IT HAS TO BE ')+Y.answer,Y.replay?Y.game.player+' chose '+ANS.san+'.':Y.sac?'The one nobody wants to play.':'The only move that forces mate.',f,706,742,ANS.c);
 cards(f);
 // the first move
 if(f>=SL&&f<SL+62){const k=1-ss(pr(f,SL+50,SL+62)),e=eo(pr(f,SL,SL+8)),z=lerp(1.7,1,e),t=LINE[0].san+(Y.sac?'!!':'!'),z0=fit(t,250,960);X.save();X.translate(540,470);X.scale(z,z);txt(t,0,0,z0,{al:'center',a:k*e,col:AMB});X.restore();txt(LINE[0].note,540,560,fit(LINE[0].note,50,960,{font:'Inter',w:600}),{font:'Inter',w:600,al:'center',a:k*ss(pr(f,SL+12,SL+22))})}
 // the moves after it
 LINE.forEach((m,i)=>{if(!i||i==LINE.length-1)return;const a=m.land-3,e=i==LINE.length-2?MT-36:LINE[i+1].land-4;if(f<a||f>=e)return;const k=inout(f,a,e,4,6),z=lerp(1.25,1,eo(pr(f,a,a+8))),big=m.solver?190:150;
  X.save();X.translate(540,430);X.scale(z,z);txt(m.san,0,0,fit(m.san,big,960),{al:'center',a:k});X.restore();txt(m.note,540,512,fit(m.note,48,960,{font:'Inter',w:600}),{font:'Inter',w:600,al:'center',a:k,col:m.solver?AMB:INK})});
 if(f>=R0-6&&f<MT+17){const k=inout(f,R0-6,MT+17),S=LINE.filter(m=>m.solver),n=S.filter(m=>f>=m.land).length;S.forEach((m,i)=>{const on=f>=m.land,x=540+(i-(S.length-1)/2)*84;X.save();X.globalAlpha=k;X.beginPath();X.arc(x,1400,20*(on?1+.6*(1-eo(pr(f,m.land,m.land+10))):1),0,7);X.fillStyle=on?AMB:'rgba(255,255,255,.22)';X.fill();X.restore()});
  txt(`Move ${n} of ${S.length}`,540,1482,44,{font:'Inter',w:600,al:'center',a:k})}
 if(f>=MT-32&&f<MT-3){const k=inout(f,MT-32,MT-3,7,5);txt(Y.replay?'Watch the follow-up…':'And the last move...',540,430,58,{font:'Inter',w:600,al:'center',a:k})}
 if(f>=MT&&f<RC){const k=1-ss(pr(f,RC-6,RC)),e=eo(pr(f,MT,MT+8)),z=lerp(1.5,1,e),t=LINE[LINE.length-1].san;X.save();X.translate(540,440);X.scale(z,z);txt(Y.replay?t:'CHECKMATE',0,0,206,{al:'center',a:e*k,col:AMB});X.restore();txt(Y.replay?LINE.at(-1).note:t+'  Mate in '+Y.n+'.',540,526,46,{font:'Inter',w:600,al:'center',a:k*ss(pr(f,MT+10,MT+20))})}
 // the idea, on the flat board
 if(f>=RC&&f<EN+14){const m=LINE[LINE.length-1],u=eo(pr(f,RC+10,RC+24)),k=1-ss(pr(f,EN-4,EN+6));head(Y.idea.title,Y.idea.text,f,RC+2,EN+8,AMB);arrow(m.from,m.to,AMB,.9*k,u);
  if(Y.checker&&Y.checker!=m.to)arrow(Y.checker,KE,RED,.9*k,eo(pr(f,RC+24,RC+38)));
  const rows=Y.solution.split(/ (?=\d+\. )/),per=rows.length>3?2:1,L=[];for(let i=0;i<rows.length;i+=per)L.push(rows.slice(i,i+per).join('   '));L.forEach((s,i)=>txt(s,56,1368+i*66,fit(s,50,968,{font:'Inter',w:600}),{font:'Inter',w:600,a:k*ss(pr(f,RC+16+i*8,RC+28+i*8))}))}
 // end card
 if(f>=EN){const k=ss(pr(f,EN,EN+14));X.fillStyle=`rgba(15,21,32,${.93*k})`;X.fillRect(0,0,W,H);
  ['DID YOU','PICK '+Y.answer+'?'].forEach((t,i)=>{const e=eo(pr(f,EN+4+i*6,EN+18+i*6));txt(t,540,500+i*200+(1-e)*30,200,{al:'center',a:e,col:i?AMB:INK})});
  const e=ss(pr(f,EN+20,EN+32)),src=Y.game?`${Y.game.white} vs ${Y.game.black}, ${Y.game.place} ${Y.game.year}`:`Puzzle rated ${Y.rating}`;txt(src,540,790,fit(src,41,960,{font:'Inter',w:500}),{font:'Inter',w:500,al:'center',a:e});
  const g=eo(pr(f,EN+24,EN+38)),z=lerp(.7,1,g);X.save();X.globalAlpha=clamp(g);X.translate(540,1010);X.scale(z,z);X.drawImage(logo,-115,-115,230,230);X.restore();
  txt('ChessMate AI',540,1225,104,{font:'Bricolage',w:700,al:'center',a:g,ls:-2});
  txt('Play free at your level • 500 to 3000+',540,1300,46,{font:'Inter',w:600,al:'center',a:e});
  txt('App link in the channel description',540,1372,46,{font:'Inter',w:600,al:'center',a:e,col:AMB})}
}

let kept='';const[keep,keepx]=mk(W,H);
window.draw=f=>{
 const c=setCam(f),fl=flat(f);
 key.intensity=lerp(2.05,1.6,fl);rim.intensity=lerp(1.0,0,fl);rim2.intensity=lerp(.8,0,fl);amb.intensity=lerp(.16,2.25,fl);matW.envMapIntensity=matB.envMapIntensity=.15;
 
 const far=c[5];S.fog.near=far+2;S.fog.far=far+lerp(15,40,fl);
 for(const id in P){const p=P[id],s=piece(p,f);let sc=1-fl;p.h.visible=s.vis&&sc>.02;p.h.position.set(s.x,s.y,s.z);p.h.rotation.set(s.rx,0,s.rz);p.h.scale.set(1,Math.max(.02,sc),1);
  if(!Y.replay&&id==KID&&f>=MT+32&&f<RC){const t=pr(f,MT+32,MT+52),a=t*t*FALL.max-(t>=1?.06*Math.sin((f-MT-52)*.5)*Math.exp(-(f-MT-52)/6):0);p.h.rotation.z=-a*FALL.dx;p.h.rotation.x=a*FALL.dz;p.h.position.x+=.3*Math.sin(a)*FALL.dx;p.h.position.z+=.3*Math.sin(a)*FALL.dz;p.h.position.y=.33*Math.sin(a)}
  p.sp.visible=s.vis&&fl>.02;p.sp.material.opacity=ss(fl*1.6-.6);p.sp.position.set(s.x,.02+(p.ev.length?.004:0),s.z);p.sp.renderOrder=2}
 trail.forEach((m,i)=>{const at=kingPath[i][1],nx=i<kingPath.length-1?kingPath[i+1][1]:1e9;let a=0;if(f>=at){const cur=f<nx;a=(cur?.8+.1*Math.sin(f*.35):.45)*ss(pr(f,at-2,at+6))}if(f>=RC)a=i==kingPath.length-1?.85:0;m.visible=!Y.replay&&a>.01;m.material.opacity=a});
 {let b=null;for(const l of landings){const d=f-l.land;if(d>=0&&d<22&&fl<.3)b=[l,d]}ring.visible=!!b;if(b){const[l,d]=b,[x,z]=sq(l.to),k=eo(d/22),q=l.big?3.6:1.15;ring.position.set(x,.03,z);ring.scale.setScalar(.35+k*q);ring.material.opacity=(l.big?.95:.45)*(1-k)}}
 {const u=eo(pr(f,MT,MT+12)),a=BEAM&&f>=MT&&f<RC?1-ss(pr(f,RC-14,RC)):0;beams.forEach((m,i)=>{m.visible=a>0;if(!a)return;const L=BEAM.L*u||.001;m.scale.set(L,i?.8:.7,1);m.rotation.order='YXZ';m.rotation.y=BEAM.r;m.position.set(BEAM.x+Math.cos(BEAM.r)*L/2,i?.03:.55,BEAM.z-Math.sin(BEAM.r)*L/2);m.material.opacity=a*(.7+.15*Math.sin(f*.9))})}
 for(let i=0;i<dN;i++){dp[i*3]=(rnd(i)-.5)*13+Math.sin(f*.008+i)*.5;dp[i*3+1]=((rnd(i+500)*4+f*.004*(1+rnd(i+9)))%4)+.1;dp[i*3+2]=(rnd(i+900)-.5)*13}
 dg.attributes.position.needsUpdate=true;dust.visible=fl<.3;dust.material.opacity=.45*(1-fl);
 // the flat board stands still most of the time: draw it once and reuse the picture
 X.globalAlpha=1;X.globalCompositeOperation='source-over';
 const still=fl===1?[trail.map(m=>m.visible?m.material.opacity.toFixed(3):0),C.position.toArray(),Object.values(P).map(p=>p.sp.visible?[p.sp.position.x.toFixed(3),p.sp.position.z.toFixed(3)]:0)].join():'';
 if(still&&still===kept)X.drawImage(keep,0,0);else{
 R.render(S,C);
 X.globalAlpha=1;X.globalCompositeOperation='source-over';X.drawImage(R.domElement,0,0);
 const cine=1-fl;
 if(cine>.05){ // tilt blur + bloom
  tlx.globalCompositeOperation='source-over';tlx.filter='blur(2.6px)';tlx.drawImage(R.domElement,0,0,270,480);tlx.filter='none';tlx.globalCompositeOperation='destination-in';const g=tlx.createLinearGradient(0,0,0,480);g.addColorStop(0,'#000');g.addColorStop(.24,'rgba(0,0,0,.75)');g.addColorStop(.37,'rgba(0,0,0,0)');g.addColorStop(.7,'rgba(0,0,0,0)');g.addColorStop(.86,'#000');tlx.fillStyle=g;tlx.fillRect(0,0,270,480);X.globalAlpha=cine;X.drawImage(tl,0,0,W,H);X.globalAlpha=1}
 bmx.filter='brightness(.72) contrast(2.6) blur(5px)';bmx.drawImage(R.domElement,0,0,180,320);X.globalCompositeOperation='screen';X.globalAlpha=.4*cine+.02;X.drawImage(bm,0,0,W,H);X.globalAlpha=1;X.globalCompositeOperation='source-over';
 {const g=X.createRadialGradient(540,880,520,540,900,1250);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,`rgba(0,0,0,${lerp(.72,.35,fl)})`);X.fillStyle=g;X.fillRect(0,0,W,H)}
 {const a=Math.max(ss(pr(f,0,1))*0,(1-fl))*.62;const g=X.createLinearGradient(0,120,0,720);g.addColorStop(0,`rgba(6,10,18,${a})`);g.addColorStop(1,'rgba(6,10,18,0)');X.fillStyle=g;X.fillRect(0,0,W,720)}
 for(const[t,p]of[[SL,.75],[MT,.45]]){const d=f-t;if(d>=0&&d<9){X.fillStyle=`rgba(255,236,200,${p*Math.pow(1-d/9,2)})`;X.fillRect(0,0,W,H)}}
 kept=still;if(still)keepx.drawImage(o,0,0)}
 overlay(f);
 X.globalCompositeOperation='overlay';const ox=Math.floor(rnd(f)*540),oy=Math.floor(rnd(f+77)*960);for(const a of[0,1])for(const b of[0,1])X.drawImage(gr,a*1080-ox*2,b*1920-oy*2,1080,1920);X.globalCompositeOperation='source-over';
 return o.toDataURL('image/jpeg',.93)};
{const ff=new FontFace('Bricolage','url(/fonts/bricolage.woff2)',{weight:'200 800'});await ff.load();document.fonts.add(ff)}await document.fonts.load('80px Anton');await document.fonts.load('700 40px Inter');await document.fonts.load('600 40px Inter');await document.fonts.load('500 40px Inter');
window.TOTAL=TOTAL;window.ready=1;
