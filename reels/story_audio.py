"""The sound of a story Short.   python3 reels/story_audio.py out/story.json out/music.wav
Default: the first 32 seconds of music/story.m4a, unchanged. Otherwise one of the tracks in music/mix.json, with its drop on the answer
and a hit for every move. The sound after the cut is laid softly under the first half second, so that the loop has no seam."""
import json, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt
SR, MUSIC = 48000, Path(__file__).parent/"music"
story = json.load(open(sys.argv[1])); B, fps = story["beat"], story["fps"]
n, tail, at = round(story["t"]["total"]/fps*SR), SR//2, lambda f: int(f/fps*SR)


def load(name):
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", str(MUSIC/name), "-ar", str(SR), "-ac", "2", "-f", "f32le", "-"])
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(float)


def hits():
    """The moves, the lost points and the clock. story.m4a already has these hits in the music; other tracks do not."""
    rng, out = np.random.default_rng(story["seed"]), np.zeros((n+tail, 2)); T = lambda s: np.arange(int(s*SR))/SR
    flt = lambda x, f, k="low": sosfilt(butter(2, np.array(f)/(SR/2), k, output="sos"), x)

    def put(x, f, g):
        i = max(0, at(f)); m = min(len(x), len(out)-i); out[i:i+m] += x[:m, None]*g
    t = T(.35); knock = sum(a*np.sin(2*np.pi*f*t)*np.exp(-t*d) for f, a, d in [(210, .9, 38), (540, .6, 60), (1130, .35, 95)])+flt(rng.normal(size=len(t)), [900, 5000], "band")*np.exp(-t*260)*.9
    t = T(1.6); boom = np.tanh(1.8*np.sin(2*np.pi*np.cumsum(40+105*np.exp(-t*14))/SR)*np.exp(-t*2.6))*np.clip((1.6-t)/.2, 0, 1)
    t = T(1); crash = flt(rng.normal(size=len(t)), 3500, "high")*np.exp(-t*5)*.35
    tick = lambda f: np.sin(2*np.pi*f*T(.09))*np.exp(-T(.09)*75)
    def whoosh(s): t = T(s); return flt(rng.normal(size=len(t)), [400, 3000], "band")*np.sin(np.pi*t/s)**2
    def riser(s): t = T(s)/s; return (flt(rng.normal(size=len(t)), [900, 7000], "band")*.6+np.sin(2*np.pi*np.cumsum(110*2**(t*2.2))/SR)*.3)*t**2.4
    for f, g in ((B["land"], .8), (B["take"], .9), (B["won"], .7), (B["drop"], .8), (B["gone"], .9), (B["answer"], 1)):
        put(knock, f, g); put(boom, f, g*.75)
    for f in (B["take"], B["gone"], B["answer"]): put(crash, f, .6)
    for f in B["hits"]: put(knock, f, .6); put(tick(900), f, .4)
    for f in [m["land"] for m in story["forward"] if m.get("key") == 1]+B["next"]: put(knock, f, .65)
    put(whoosh(1.2), B["rewind"]-2, .6); put(whoosh(.6), B["card"]-8, .4); put(whoosh(.5), B["more"]-8, .35); put(whoosh(.6), B["loop"]-6, .4)
    for i, f in enumerate(range(B["ask"], B["lock"], 30)): put(tick(1300+130*i), f, .5+.07*i)
    put(riser(1), B["answer"]-31, .5); put(whoosh(.8), B["answer"]-26, .35)
    return out


if story["music"] == "story":
    x = load("story.m4a")
else:
    track = next(t for t in json.load(open(MUSIC/"mix.json"))["tracks"] if t["id"] == story["music"])
    x = load(track["file"])[round(track["drop"]*SR)-at(B["answer"]):][:n+tail]
    if len(x) == n+tail:
        f = np.arange(n+tail)/SR*fps
        x = x*np.interp(f, [0, B["ask"]-10, B["ask"], B["lock"], B["lock"]+12], [1, 1, track["duck"], track["duck"], 1])[:, None]
        fx = hits(); fx *= .5*abs(x).max()/abs(fx).max(); x = np.tanh((x*.8+fx)*1.1)
if len(x) < n+tail:
    sys.exit("::error::The soundtrack is shorter than the video")
out, r = x[:n].copy(), np.linspace(0, 1, tail)[:, None]
out[:tail] = out[:tail]*np.sqrt(np.minimum(1, r*4)) + x[n:n+tail]*np.sqrt(1-r)*(1-r)
wavfile.write(sys.argv[2], SR, (np.clip(out*.9, -1, 1)*32000).astype(np.int16))
print(f"{n/SR:.1f} s, music: {story['music']}")
