"""Crossfade the supplied Memory Reboot edit and align its drop with the reveal."""
import json, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.io import wavfile

story=json.loads(Path(sys.argv[1]).read_text())
rate=44100
length=round(rate*story['t']['total']/story['fps'])
clip=Path(__file__).parent/'music'/'memory-reboot.ogg'
raw=subprocess.check_output(['ffmpeg','-v','error','-i',str(clip),'-ar',str(rate),'-ac','2','-f','f32le','-'])
bed=np.frombuffer(raw,np.float32).reshape(-1,2).copy()
fade=2*rate
assert len(bed)>40*rate and bed.any()
bed[:fade]*=np.linspace(0,1,fade)[:,None]
bed[-fade:]*=np.linspace(1,0,fade)[:,None]
step=len(bed)-fade
reveal=next(v['start'] for v in story['slides'] if v['section']=='The reveal')
offset=(round(rate*830/30)-reveal*rate)%step+step
mix=np.zeros((length+offset,2),np.float32)
for i in range(0,len(mix),step):
    part=mix[i:i+len(bed)]
    part+=bed[:len(part)]
mix=mix[offset:]
mix*=.13/np.sqrt(np.mean(mix**2))
for slide in story['slides']:
    i=slide['start']*rate
    if slide['section']=='Your turn':
        mix[i:i+rate*slide['seconds']]*=.72
    if 'from' in slide:
        t=np.arange(rate//5)/rate
        mix[i:i+len(t)]+=(.22*np.exp(-33*t)*np.sin(2*np.pi*310*t))[:,None]
mix[:rate]*=np.linspace(0,1,rate)[:,None]
mix[-fade:]*=np.linspace(1,0,fade)[:,None]
wavfile.write(sys.argv[2],rate,(np.tanh(mix)*32000).astype(np.int16))
