"""Original music for a chess reel: a dark, slow, heavy-reverb score written from the reel plan, so every
puzzle gets its own key, chords and melody. Styles: slowed (default), phonk, epic, piano.
A story can also name a track from reels/music (CC BY 4.0): it is slowed down, and its strongest moment lands on the winning move.
    python3 reels/score.py out/story.json out/music.wav"""
import json, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile
Y=json.load(open(sys.argv[1]));TM=Y['t'];LOOP='loop' in TM and Y.get('edit')=='predict';SH=TAIL=0
if LOOP:
    # The Short is a window of a longer piece whose drop is at frame 830: everything is written on that clock, then the window is cut out.
    # The half second after the window is laid under its beginning, so that the last frame runs into the first without a seam.
    SH,TAIL=830-TM['slam'],15
    for k,v in TM.items():TM[k]=[x+SH for x in v] if isinstance(v,list) else v+SH
    TM['total']+=TAIL
    for m in Y['line']+[m for a in Y['alternatives'] for m in a['line']]:m['land']+=SH
SL,R0,MT,RC,EN,TOT=(TM[k] for k in('slam','reply','mate','recap','end','total'))
STYLE=Y.get('music','slowed');SR=44100;N=int(TOT/30*SR);rng=np.random.default_rng(Y['seed']);LANDS=[m['land'] for m in Y['line']]
dry=np.zeros((N,2));wet=np.zeros((N,2))
fr=lambda f:int(f/30*SR)
def put(x,f,g=1,pan=0,send=.3):
    i=fr(f);n=min(len(x),N-i)
    if n<=0:return
    st=np.stack([x[:n]*np.sqrt((1-pan)/2)*1.41,x[:n]*np.sqrt((1+pan)/2)*1.41],1)*g
    dry[i:i+n]+=st;wet[i:i+n]+=st*send
def flt(x,fc,k='low',o=2):return sosfilt(butter(o,np.array(fc)/(SR/2),k,output='sos'),x)
T=lambda s:np.arange(int(s*SR))/SR
hz=lambda m:440*2**((m-69)/12)
def knock(big=0):
    t=T(.35);x=sum(a*np.sin(2*np.pi*f*t)*np.exp(-t*d) for f,a,d in[(210,.9,38),(540,.6,60),(1130,.35,95),(2350,.18,150)])
    return x+flt(rng.normal(size=len(t)),[900,5000],'band')*np.exp(-t*260)*.9
def boom(l=2.2,f0=120,f1=38):
    t=T(l);ph=2*np.pi*np.cumsum(f1+(f0-f1)*np.exp(-t*14))/SR
    return np.tanh(1.8*np.sin(ph)*np.exp(-t*2.1))+flt(rng.normal(size=len(t)),700)*np.exp(-t*9)*.7
def crash(l=2.5):
    t=T(l);return flt(rng.normal(size=len(t)),3500,'high')*np.exp(-t*2.6)*.35
def tick(p=1800):
    t=T(.09);return np.sin(2*np.pi*p*t)*np.exp(-t*75)+.4*np.sin(2*np.pi*p*2.7*t)*np.exp(-t*120)
def piano(m,l=3):
    t=T(l);f=hz(m);x=sum(np.sin(2*np.pi*f*k*np.sqrt(1+.0004*k*k)*t)*np.exp(-t*(1.1+.75*k))/k**1.25 for k in range(1,9))
    return x*np.minimum(1,t/.004)*.5
def pad(ms,l,a=1.,r=1.,fc=900):
    t=T(l);x=np.zeros(len(t))
    for m in ms:
        for d in(-.07,.0,.08):
            f=hz(m+d);x+=((t*f+rng.random())%1*2-1)
    x=flt(x,fc,o=4)/len(ms)/2.;return x*np.clip(t/a,0,1)*np.clip((l-t)/r,0,1)
def stac(m,l=.28,fc=1800):
    t=T(l);x=sum((t*hz(m+d)+rng.random())%1*2-1 for d in(-.08,.0,.07));return flt(x,fc)*np.exp(-t*13)*np.minimum(1,t/.006)*.5
def drum(f=75,d=9):
    t=T(.6);return np.sin(2*np.pi*np.cumsum(f+70*np.exp(-t*30))/SR)*np.exp(-t*d)+flt(rng.normal(size=len(t)),1800)*np.exp(-t*45)*.4
def riser(l):
    t=T(l);u=t/l;x=rng.normal(size=len(t));a=flt(x,[500,1600],'band');b=flt(x,[2000,7000],'band');s=np.sin(2*np.pi*np.cumsum(110*2**(u*2.2))/SR)*.35
    return (a*(1-u)+b*u+s)*u**2.4
def whoosh(l=.5):
    t=T(l);return flt(rng.normal(size=len(t)),[400,3000],'band')*np.sin(np.pi*t/l)**2
if Y.get('edit') == 'quick':
    # Align the supplied clip's drop with the actual first move in the short cut.
    if STYLE == 'memory-reboot':
        audio = Path(__file__).parent / 'music' / 'memory-reboot.ogg'
        data = subprocess.run(['ffmpeg','-v','error','-i',str(audio),'-ar',str(SR),'-ac','2','-f','f32le','-'],check=True,capture_output=True).stdout
        start = fr(830-SL)
        bed = np.frombuffer(data,np.float32).reshape(-1,2)[start:start+N].astype(float)
        if len(bed)!=N or not bed.any(): raise ValueError('Missing music for quick edit')
        level=np.interp(np.arange(N)/SR*30,[0,4,94,104,142,165,SL-8,SL,MT,TOT],[0,1,1,.54,.54,1,.52,1,.95,.8])
        dry += bed * (.125/np.sqrt(np.mean(bed**2))) * level[:,None]
    elif STYLE!='shorts-app':
        raise ValueError('Unknown short soundtrack')
    for i,m in enumerate(Y['lead']['line']+Y['line']):
        f=m['land']
        put(whoosh(.29),f-9,.185)
        put(knock(),f,.62 if m['cap'] else .43)
        if m['cap']: put(boom(.45,115,55),f,.135)
    put(whoosh(.44),92,.31)
    put(tick(1120),105,.11)
    put(whoosh(.68),SL-20,.45)
    for f in [SL,MT]:
        put(boom(1.15,156,42),f,.37)
        put(crash(.65),f,.36)
    dry[-SR//2:] *= np.linspace(1,0,SR//2)[:,None]
    wavfile.write(sys.argv[2],SR,(np.tanh(1.25*dry)*30500).astype(np.int16))
    sys.exit(0)

KEY=int(rng.choice([-5,-4,-3,-3,-2]));hz=lambda m:440*2**((m-69+KEY)/12)   # every reel has its own low key
def saw(ph,dt):
    p=ph%1;y=2*p-1;a=p<dt;t=np.where(a,p/dt,0);y-=np.where(a,2*t-t*t-1,0);b=p>1-dt;t=np.where(b,(p-1)/dt,0);y-=np.where(b,t*t+2*t+1,0);return y
tt=np.arange(N)/SR
wow=2**((7*np.sin(2*np.pi*.31*tt)+4*np.sin(2*np.pi*.83*tt+1))/1200) # tape wobble
def sup(m,f0,f1,voices=7,det=14,a=.05,r=.5):
    i=fr(f0);n=min(int((f1-f0)/30*SR+r*SR),N-i);o=np.zeros((n,2));w=wow[i:i+n]
    for k in range(voices):
        c=(k/(voices-1)*2-1);f=hz(m)*2**(c*det/1200)*w/SR;s=saw(np.cumsum(f)+rng.random(),f);p=c*.85*(-1)**k
        o[:,0]+=s*np.sqrt((1-p)/2);o[:,1]+=s*np.sqrt((1+p)/2)
    t=np.arange(n)/SR;e=np.clip(t/a,0,1)*np.clip((n/SR-t)/r,0,1);return i,o*e[:,None]/voices
def add(buf,i,x,g=1):n=min(len(x),N-i);buf[i:i+n]+=x[:n]*g
def curve(pts):fs,vs=zip(*pts);return np.interp(tt*30,fs,vs)
pads=np.zeros((N,2));lead=np.zeros((N,2));bass=np.zeros(N);bell=np.zeros((N,2));dr=np.zeros((N,2));drw=np.zeros((N,2))
Dm,Bb,Gm,Am,A7,DF,C=[50,57,60,64,65],[46,53,57,62,65],[43,50,58,62,69],[45,52,60,64,67],[45,52,61,64,67],[41,53,57,60,64],[48,55,60,64,67]
PROG=[[Dm,Bb,Gm,Am],[Dm,Gm,Bb,C],[Dm,DF,Gm,Bb],[Dm,Bb,DF,C]][rng.integers(4)]
CH=[(0,Dm)]+[(f,PROG[(k+1)%4]) for k,f in enumerate((100,180,260,340,420,500,580,660))]+[(740,A7),(SL,Dm)]
CH+=[(f,A7 if f+80>=MT else PROG[(k+1)%4]) for k,f in enumerate(range(R0,MT,80))]
CH+=[(MT,Dm)]+[(f,PROG[(k+1)%4]) for k,f in enumerate(range(MT+80,EN-20,80))]+[(EN,Dm),(TOT,None)]
chord=lambda f:[c for g,c in CH if g<=f and c][-1]
def tone(f,near,step=0):                       # a chord note close to the last one, so the line can be sung
    c=sorted({12*o+n%12 for n in chord(f)[1:] for o in(5,6,7)});c=[n for n in c if 65<=n<=84];k=int(np.argmin([abs(n-near) for n in c]));return c[min(len(c)-1,max(0,k+step))]
for (f,c),(e,_) in zip(CH,CH[1:]):
    if f==740:e=812
    for m in c:add(pads,*sup(m,f,e,a=.03 if f in(SL,MT) else .12,r=.05 if f==740 else .45))
    # bass: sub + saturated octave so phone speakers carry it
    root=c[0]-12 if c[0]>=41 else c[0]
    i=fr(f);n=min(int((e-f)/30*SR),N-i);t=np.arange(n)/SR;ph=2*np.pi*np.cumsum(hz(root)*wow[i:i+n]*(1+.5*np.exp(-t*22)))/SR
    b=np.tanh(2.4*np.sin(ph))*.55+.35*np.tanh(3*np.sin(2*ph))+.18*np.sin(3*ph)
    bass[i:i+n]+=b*np.minimum(1,t/.012)*np.clip((n/SR-t)/.06,0,1)*np.exp(-t*.12)
# melody (original)
ML=[(SL,69,70)];last=69
for f in [*range(R0,MT-79,80),MT,*range(MT+80,EN-20,80)]:
    up=f+80==MT                                # the bar before the mate holds one note and stops
    a=tone(f,last,int(rng.integers(0,3)) if f==MT else int(rng.integers(-1,2)));ML.append((f,a,36 if up else 55));last=a
    if not up:last=tone(f+55,last,int(rng.choice([-1,1])));ML.append((f+55,last,25))
ML.append((EN,69,85))
for f,m,l in ML:
    add(lead,*sup(m-12,f,f+l,7,13,.05,.6),1);add(lead,*sup(m,f,f+l,5,9,.09,.6),.42)
def glass(m,l=3.5):
    t=T(l);f=hz(m);return (np.sin(2*np.pi*f*t+1.6*np.exp(-t*5)*np.sin(2*np.pi*2*f*t))*np.exp(-t*1.7)+.25*np.sin(2*np.pi*3.01*f*t)*np.exp(-t*6))*np.minimum(1,t/.005)
BL=[(0,69,1.)];last=69
for f in range(40,700,40):last=tone(f,last,int(rng.integers(-1,2)));BL.append((f,last,.75))
BL+=[(f,tone(f,74,k),1.) for k,f in enumerate((180,220,260)) if f not in range(40,700,40)]+[(706,76,1.2),(740,73,.8),(780,76,.8),(MT,86,.8),(MT+80,81,.7),(EN+2,74,.9),(EN+26,69,.8),(EN+50,65,.7)]
for f,m,g in BL:
    x=glass(m);p=rng.uniform(-.5,.5);add(bell,fr(f),np.stack([x*np.sqrt((1-p)/2),x*np.sqrt((1+p)/2)],1),g)
# drums, half-time
def kick():
    t=T(1.2);return np.tanh(2.2*np.sin(2*np.pi*np.cumsum(36+105*np.exp(-t*26))/SR)*np.exp(-t*3.6))+.18*flt(rng.normal(size=len(t)),3000)*np.exp(-t*120)
def clap():
    t=T(.5);x=rng.normal(size=len(t));e=sum(np.where(t>=d,np.exp(-(t-d)*k),0) for d,k in((0,160),(.012,160),(.026,17)));return flt(x,[700,5200],'band')*e*.9
def hat(d=70):t=T(.12);return flt(rng.normal(size=len(t)),7500,'high')*np.exp(-t*d)
duck=np.ones(N)
def K(f,g=1,d=.72):
    x=kick()*g;i=fr(f);add(dr,i,np.stack([x,x],1));n=min(int(.55*SR),N-i);u=np.arange(n)/n;duck[i:i+n]=np.minimum(duck[i:i+n],1-d*g*(1-u)**1.8)
def Cl(f,g=.6):x=clap();x=np.stack([x,x],1);add(dr,fr(f),x,g);add(drw,fr(f),x,g*.8)
for f in(20,100,140):K(f,.45,.4)
for f in(180,220,260):K(f,.6)
for f in(300,330,360,390,420):K(f,.5,.5)
for f in(460,500,540,580,620,660):K(f,.6)
for f in(520,600,680):Cl(f,.25)
K(SL,1);K(SL+40,.7)
for b in range(R0,MT-79,80):
    hush=b+80==MT
    K(b);K(b+40,.6 if hush else .85)
    if not hush:Cl(b+40,.55);[add(dr,fr(b+q),np.stack([hat(60)]*2,1),.09) for q in(20,60)]
for b in range(MT,EN-40,80):
    K(b,1 if b==MT else .7);K(b+40,.75);Cl(b+40,.45);[add(dr,fr(b+q),np.stack([hat(60)]*2,1),.07) for q in(20,60)]
K(EN+2,.9)
# what makes each style different: extra instruments, and how loud the usual ones are
ex=np.zeros((N,2));LV=dict(pads=1,lead=1,bell=1,bass=1,drums=1)
def E(x,f,g=1,pan=0):add(ex,fr(f),np.stack([x*np.sqrt((1-pan)/2)*1.4,x*np.sqrt((1+pan)/2)*1.4],1),g)
def scale(f,k):c=sorted({12*o+n%12 for n in chord(f) for o in(5,6)});return c[k%len(c)]
def bars():                                    # the beat after the first move: (bar, is it the quiet one before the mate)
    yield from((b,b+80==MT) for b in range(R0,MT-79,80));yield from((b,False) for b in range(MT,EN-40,80))
if STYLE=='phonk':
    LV.update(lead=.28,pads=.8,bell=.5,bass=1.15,drums=1.12)
    def cow(m,l=.42):
        t=T(l);f=hz(m)*2;x=np.sign(np.sin(2*np.pi*f*t))+np.sign(np.sin(2*np.pi*f*1.482*t));return flt(x,[500,4200],'band')*np.exp(-t*9)*np.minimum(1,t/.002)
    riff=[(0,0),(3,2),(6,1),(10,3),(12,2),(14,1)] if rng.random()<.5 else [(0,3),(2,2),(6,0),(8,1),(11,2),(14,3)]
    for b,hush in bars():
        for st,k in riff:
            if not(hush and st>7):E(cow(scale(b,k+2)),b+st*5,.34,(-1)**k*.25)
        if not hush:
            for q in range(0,80,5):E(hat(95 if q%20 else 45),b+q,.10 if q%10 else .16,.2)
            K(b+30,.7);K(b+70,.55);Cl(b+20,.4);Cl(b+60,.45)
    for f in range(180,690,40):E(cow(scale(f,(f//40)%4),.3),f+20,.1,.3)
elif STYLE=='epic':
    LV.update(lead=.85,bell=.6,drums=.85)
    for b,hush in bars():
        for j in range(16):
            if not(hush and j>7):E(stac(scale(b,[0,2,1,3,2,4,1,3][j%8]),.3,2200),b+j*5,.5 if j%4==0 else .3,(-1)**j*.4)
        for q,g in((0,1),(15,.5),(30,.7),(40,.9),(60,.7),(70,.5)):
            if not(hush and q>30):E(drum(62 if q%40==0 else 84,7),b+q,.55*g)
    for f in range(460,690,10):E(stac(scale(f,(f//10)%4)-12,.22,900),f,.16,.2)
    for f in range(700,812,10):E(drum(58,10),f,.12+.3*(f-700)/112)
elif STYLE=='piano':
    LV.update(lead=.25,bell=0,drums=.5,pads=.75,bass=.8)
    for f,m,g in BL:E(piano(m,4),f,.62*g,rng.uniform(-.3,.3));E(piano(m-12,4),f,.3*g)
    for f,m,l in ML:E(piano(m,4.5),f,.95);E(piano(m-12,4.5),f,.55)
    for b,hush in bars():
        for j,k in enumerate([0,2,4,2,3,2,4,2]):
            if not(hush and j>3):E(piano(scale(b,k)-12*(k==0),3),b+j*10,.4,(-1)**j*.35)
# moving low-pass via filter-bank crossfade
FC=[260,600,1300,2800,6500]
pos=curve([(0,.3),(178,.7),(450,.8),(688,.8),(692,1.9),(812,3.1),(SL-1,3.1),(SL,3.8),(MT-62,3.4),(MT-36,1.1),(MT-1,2.3),(MT,3.8),(RC,3.0),(EN,1.9),(TOT,.4)])
def bank(x):
    o=np.zeros_like(x)
    for k,fc in enumerate(FC):o+=sosfilt(butter(3,fc/(SR/2),output='sos'),x,axis=0)*np.clip(1-abs(pos-k),0,1)[:,None]
    return o
gate=curve([(0,1),(811,1),(816,0),(SL-1,0),(SL-.5,1),(TOT,1)])
Pg=curve([(0,.5),(700,.5),(812,.85),(SL-1,1),(SL,1.15),(R0,.95),(MT-46,.95),(MT-34,.5),(MT-1,.6),(MT,1.15),(RC,1),(EN,.9),(TOT,.75)])
Bg=curve([(0,.3),(170,.45),(700,.5),(SL-1,.6),(SL,1),(MT-48,.95),(MT-36,.25),(MT-1,.25),(MT,1),(EN,.7),(TOT,.45)])
pads=bank(pads)*(Pg*duck*gate)[:,None];lead=sosfilt(butter(2,2300/(SR/2),output='sos'),lead,axis=0)*(.35+.65*duck)[:,None]
low=lambda x,f:sosfilt(butter(2,f/(SR/2),'high',output='sos'),x,axis=0)
thin=curve([(689,0),(692,1),(SL-1,1),(SL,0)])[:,None];pads=low(pads,130)*(1-thin)+low(pads,320)*thin*1.25;lead=low(lead,180)
bass=flt(bass,420)*Bg*duck*gate;bell*=gate[:,None]
cr=np.zeros(N);idx=rng.integers(0,N,420);cr[idx]=rng.normal(size=420);cr=flt(cr,[1200,6000],'band')*.5+flt(rng.normal(size=N),[300,2500],'band')*.004
# long hall
n=int(8*SR);env=np.exp(-np.arange(n)/SR*.85)*np.clip(np.arange(n)/(.03*SR),0,1);ir=np.stack([flt(rng.normal(size=n),[140,2400],'band')*env for _ in(0,1)],1);ir/=np.sqrt((ir**2).sum(0))
ex*=gate[:,None];pads*=LV['pads'];lead*=LV['lead'];bell*=LV['bell'];bass*=LV['bass'];dr*=LV['drums']
send=pads*.35+lead*1.5+bell*.9+drw*.5+ex*(.75 if STYLE=='piano' else .22)
rv=np.stack([fftconvolve(send[:,c],ir[:,c])[:N] for c in(0,1)],1)*(.3+.7*duck)[:,None]
MIX=dict(pads=pads*.62,lead=lead*1.25,bell=bell*.34,bass=np.stack([bass*curve([(0,1.15),(689,1.15),(691,0),(SL-.5,0),(SL,1.2),(TOT,1.1)])]*2,1)*.92,drums=dr*.95,verb=rv*curve([(0,.24),(700,.24),(812,.32),(SL-1,.3),(SL,.55),(EN,.5),(TOT,.4)])[:,None],dust=np.stack([cr]*2,1),extra=ex*.8)
music=sum(MIX.values())
LIB=json.load(open(Path(__file__).parent/'music'/'tracks.json'));OTHER=next((t for t in json.load(open(Path(__file__).parent/'music'/'mix.json'))['tracks'] if t['id']==STYLE),None)
TR=next((t for t in LIB['tracks'] if t['title']==STYLE),None)
if OTHER:
    # One of the other tracks for Shorts: its own drop lands on the answer, at frame 830 of this clock.
    raw = subprocess.run(['ffmpeg','-v','error','-i',str(Path(__file__).parent/'music'/OTHER['file']),'-ar',str(SR),'-ac','2','-f','f32le','-'],check=True,capture_output=True).stdout
    src = np.frombuffer(raw,np.float32).reshape(-1,2).astype(float);a = int(round(OTHER['drop']*SR))-fr(830);bed = np.zeros((N,2));o = max(0,-a);part = src[max(0,a):][:N-o];bed[o:o+len(part)] = part
    if o > fr(SH) or o+len(part) < N: raise ValueError('The track is too short for this Short')
    bed *= curve([(0,1),(TM['countdown']-12,1),(TM['countdown'],OTHER['duck']),(TM['lock'],OTHER['duck']),(TM['lock']+16,1),(SL-12,1),(SL-3,.66),(SL,1),(MT-12,1),(MT,.75),(MT+12,1),(TOT,1)])[:,None]
    music = bed*(.8*np.sqrt(np.mean(music[fr(SH):]**2)/np.mean(bed[fr(SH):]**2)))
elif STYLE == 'memory-reboot':
    # The source already has reverb and a drop at frame 830. Preserve its tempo.
    clip = Path(__file__).parent / 'music' / 'memory-reboot.ogg'
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(clip), '-ar', str(SR),
                          '-ac', '2', '-f', 'f32le', '-'], check=True, capture_output=True).stdout
    bed = np.frombuffer(raw, np.float32).reshape(-1, 2)[:N].astype(float)
    if len(bed) != N or not bed.any():
        raise ValueError('Memory Reboot clip is silent or too short')
    bed[:SR//4] *= np.linspace(0, 1, SR//4)[:, None]
    # Leave room for countdown ticks, then bring the beat back for the solution.
    c0,c1=(TM['countdown'],TM['lock']) if LOOP else (300,450)
    bed *= curve([(0,1),(c0-12,1),(c0,.58),(c1,.58),(c1+16,1),
                  (SL-12,1),(SL-3,.66),(SL,1),(MT-12,1),(MT,.7),(MT+12,1),(TOT,1)])[:,None]
    music = bed * (0.8 * np.sqrt(np.mean(music**2) / np.mean(bed**2)))
elif TR:
    raw=subprocess.run(['ffmpeg','-v','error','-i',str(Path(__file__).parent/'music'/TR['file']),'-af',f"aresample={SR},asetrate={int(SR*TR['speed'])},aresample={SR}",'-ac','2','-f','f32le','-'],check=True,capture_output=True).stdout
    x=np.frombuffer(raw,np.float32).reshape(-1,2).astype(float);h=SR//20;e=np.array([np.sqrt((x[i:i+h]**2).mean()) for i in range(0,len(x)-h,h)])+1e-4
    # its strongest moment: loud afterwards, calmer before, starting on a hit, with enough music on both sides
    a,b=int(SL/30*20),len(e)-int((TOT-SL)/30*20)-2
    if b<=a+20:a=min(a,max(80,b-20))
    L=np.log(e);hit=np.maximum(np.diff(L,prepend=L[0]),0)
    sc=[(L[i:i+120].mean()-.55*L[max(0,i-80):i].mean()+.35*hit[i]+.12*hit[max(0,i-1)],i) for i in range(a,max(b,a+1))]
    d=max(sc)[1]*h;st=d-fr(SL);seg=np.zeros((N,2));s0=max(0,st);o0=max(0,-st);m=min(len(x)-s0,N-o0);seg[o0:o0+m]=x[s0:s0+m]
    if o0:seg[o0:o0+SR]*=np.linspace(0,1,SR)[:,None]
    if o0+m<N:seg[o0+m-SR:o0+m]*=np.linspace(1,0,SR)[:,None]
    print(f"{TR['title']}: drop at {d/SR:.1f}s, starts at {st/SR:.1f}s, ends at {(o0+m)/SR:.1f} of {N/SR:.1f}s")
    FC=[300,800,1900,5200,15000];pos=np.minimum(4,curve([(0,1.1),(178,1.5),(688,1.6),(692,2.4),(812,3.4),(SL-1,3.4),(SL,4),(MT-50,4),(MT-32,1.2),(MT-1,2.4),(MT,4),(EN,3.4),(TOT,1)]))
    seg=bank(seg);seg=seg*(1-thin)+low(seg,320)*thin;sub=sosfilt(butter(2,130/(SR/2),output='sos'),seg,axis=0)
    seg=(seg+sub*.7*(1-thin))*(gate*curve([(0,.8),(700,.8),(812,1),(SL,1.1),(MT-50,1),(MT-32,.6),(MT-1,.65),(MT,1.12),(EN,.9),(TOT,.7)]))[:,None]
    hall=np.stack([fftconvolve(seg[:,c],ir[:,c])[:N] for c in(0,1)],1);hall*=.32*np.sqrt((seg**2).mean()/(hall**2).mean())
    ref=lambda y:np.sqrt((y[fr(SL):fr(EN)]**2).mean());y=seg+hall;music=y*(ref(music)/ref(y))
# ---- effects only
dry[:]=0;wet[:]=0
if LOOP:                                       # the hook: two hits, then the camera flies back and the options land
    put(boom(1.1,150,42),SH+12,.8,0,.4);put(knock(),SH+12,.9);put(crash(.9),SH+12,.3)
    put(whoosh(.5),TM['out']-11,.55);put(boom(.8,130,45),TM['out'],.6,0,.4)
    for f in TM['choices']:put(knock(),f,.75);put(boom(.4,120,60),f,.25)
    put(riser(.75),TM['total']-TAIL-23,.35);put(whoosh(.45),TM['loop']-4,.3)
else:
    put(whoosh(1.4),102,.35)
    for f in(180,220,260):put(whoosh(.3),f-5,.16);put(tick(1500),f,.2,0,.4)
LK=TM['lock'] if LOOP else 450
for i,f in enumerate(range(LK-150,LK,30)):put(tick(1300+130*i),f,.4+.06*i,0,.35);put(tick(1000),f+15,.14,0,.3)
t=T(.7);put(np.sin(2*np.pi*880*t)*np.exp(-t*5)+.5*np.sin(2*np.pi*1760*t)*np.exp(-t*7),LK,.26,0,.6)
TRY=[m['land'] for a in Y['alternatives'] for m in a['line']] if LOOP else [486,520,610,644]
for f in((TRY[1]+10,TRY[3]+10) if LOOP else (536,660)):t=T(.45);put(np.tanh(2*np.sin(2*np.pi*98*t)+1.2*np.sin(2*np.pi*103.8*t))*np.exp(-t*5),f,.3)
put(whoosh(.9),SL-46 if LOOP else 724,.3);put(riser(1.4) if LOOP else riser((819-700)/30),SL-43 if LOOP else 700,.6,0,.35)
for f in TRY+LANDS[1:-1]:put(knock(),f-.5,.8 if f>SL else .5,rng.uniform(-.2,.2),.3)
put(boom(3,150,34),SL,.9,0,.5);put(crash(),SL,.75,0,.5);put(knock(),SL,1.1)
put(riser(1.2),MT-36,.4);put(knock(),MT,1.1);put(boom(3.4,160,32),MT,.85,0,.5);put(crash(3),MT,.7,0,.6);put(knock(),MT+51,.9,.2);put(knock(),MT+56,.35,.25)
put(whoosh(.5),RC-6,.25);put(tick(1500),RC+12,.2,0,.4)
fx=dry+np.stack([fftconvolve(wet[:,c],ir[:,c])[:N] for c in(0,1)],1)*.4
def fin(x,name,drive):
    x=sosfilt(butter(2,27/(SR/2),'high',output='sos'),x,axis=0);x=np.tanh(x*drive/np.percentile(abs(x),99.8))
    if LOOP:
        n=int(round((TOT-TAIL-SH)/30*SR));x=x[fr(SH):];k=min(len(x)-n,int(TAIL/30*SR));r=np.linspace(0,1,k)[:,None];y=x[:n].copy();y[:k]=y[:k]*np.sqrt(r)+x[n:n+k]*np.sqrt(1-r);x=y
    else:x[-int(.7*SR):]*=np.linspace(1,0,int(.7*SR))[:,None]**1.5
    wavfile.write(name,SR,(x/abs(x).max()*.95*32767).astype(np.int16))
fin(fx if STYLE == 'shorts-app' else music + fx*.6, sys.argv[2], .95)
