const s=await (await fetch('/story.json')).json(),canvas=document.querySelector('#o');
canvas.width=1920;canvas.height=1080;
const x=canvas.getContext('2d'),gold='#f0be4e',white='#f5f7fc',mint='#59ecda',navy='#141b2a';
const black=s.side==='Black', sprites={},logo=new Image();logo.src='/icons/mark.svg';
await Promise.all([logo.decode(),document.fonts.load('80px Anton'),document.fonts.load('700 40px Inter'),document.fonts.load('500 40px Inter')]);
await Promise.all([...'wb'].flatMap(c=>[...'pnbrqk'].map(async p=>{
 const el=document.createElement('span');el.className='pc '+c+p;document.body.append(el);
 const img=new Image();img.src=getComputedStyle(el).backgroundImage.slice(5,-2);el.remove();await img.decode();sprites[c+p]=img;
})));
function box(a,b,w,h,r,col){x.fillStyle=col;x.beginPath();x.roundRect(a,b,w,h,r);x.fill()}
function text(t,a,b,size,color=white,max=800,face='700 '+size+'px Inter'){
 x.fillStyle=color;x.font=face;x.textBaseline='middle';x.fillText(t,a,b,max);
}
function paragraph(t,y){
 let lines=[],line='';
 x.font='500 43px Inter';
 for(const w of t.split(/\s+/)){
   if(x.measureText(line+' '+w).width>770){lines.push(line);line=''}
   line+=(line?' ':'')+w;
 }
 lines.push(line);
 const step=Math.min(59,405/lines.length);
 lines.forEach((v,i)=>text(v,1060,y+i*step,step*.74,'#dce3ee',770,'500 '+step*.74+'px Inter'));
}
const flip=i=>black?7-i:i;
function draw(f){
 const t=f/s.fps,m=s.slides.findLast(v=>v.start<=t),age=t-m.start,u=age/m.seconds;
 box(0,0,1920,1080,0,navy);
 x.save();x.translate(522,530);
 const scale=m.from?1+.024*Math.exp(-age*3):1;
 x.scale(scale,scale);x.translate(-464,-464);
 x.beginPath();x.roundRect(0,0,928,928,14);x.clip();
 let moving;
 const rows=m.fen.split(' ')[0].split('/');
 for(let j=0;j<8;j++){
   const row=rows[flip(j)].replace(/[1-8]/g,n=>' '.repeat(+n));
   for(let i=0;i<8;i++){
     const a=i*116,b=j*116,d=(i+j)%2,sq='abcdefgh'[flip(i)]+(8-flip(j)),key=row[flip(i)];
     box(a,b,116,116,0,d?'#7088ab':'#dce3ee');
     if([m.from,m.to].includes(sq))box(a,b,116,116,0,'rgba(240,190,78,.57)');
     const ink=d?white:'#566c8e';
     if(!i)text(sq[1],a+5,b+16,22,ink);
     if(j===7)text(sq[0],a+94,b+100,22,ink);
     if(key!==' '){
       const sprite=sprites[(key===key.toUpperCase()?'w':'b')+key.toLowerCase()];
       const travel=sq===m.to?Math.max(0,1-age*3)**2:0;
       const dx=travel?(flip(m.from.charCodeAt(0)-97)-i)*116*travel:0;
       const dy=travel?(flip(8-Number(m.from[1]))-j)*116*travel:0;
       if(travel)moving=[sprite,a+dx,b+dy,116,116];
       else x.drawImage(sprite,a,b,116,116);
     }
   }
 }
 if(moving)x.drawImage(...moving);
 x.restore();
 x.drawImage(logo,1056,75,64,64);text('ChessMate AI',1140,111,42);
 text(s.category.toUpperCase(),1060,214,32,gold);
 text(m.section.toUpperCase(),1060,283,31,mint);
 text(m.title,1060,391+15*Math.exp(-age*7),99,white,764,'99px Anton');
 paragraph(m.text,523);
 if(m.choices){
   m.choices.forEach((v,i)=>{
     const a=1060+i*260,hit=m.answer===i;
     box(a,695,238,110,20,hit?mint:'#2a384e');
     text('ABC'[i],a+22,750,34,hit?navy:gold);
     text(v,a+72,750,42,hit?navy:white,145);
   });
   if(m.answer==null)text('Choose your move   •   '+Math.ceil(m.seconds-age)+'s',1060,877,34,gold);
 }
 box(1060,945,770,9,4,'#344259');box(1060,945,770*u,9,4,mint);
 text(s.side+' to play at the start',1060,995,26,'#a8b4c9');
 const clock=v=>Math.floor(v/60)+':'+String(Math.floor(v%60)).padStart(2,'0');
 text(clock(t)+' / '+clock(s.t.total/s.fps),1610,995,26,'#a8b4c9');
 box(0,1071,1920*f/s.t.total,9,0,gold);
 return canvas.toDataURL('image/jpeg',.93);
}
window.draw=draw;window.ready=true;
