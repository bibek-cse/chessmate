"""Narration, timing, music and effects of a 16:9 lesson.
    python3 reels/lesson_audio.py out/story.json out/music.wav
Speaks every line of the plan, writes the timing and the chapters back into story.json, then mixes voice, music and effects.
Diya's voice is Kokoro (Apache 2.0). The model is downloaded once; set KOKORO_DIR to keep it somewhere else.
With the VOICE_REFERENCE secret, the owner's own voice takes turns with hers (voice/own.py).
Music follows "music" in config.json: memory-reboot uses the supplied clip, anything else the original score below."""
import json, os, subprocess, sys, urllib.request
from pathlib import Path
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, resample_poly, sosfilt
from voice import own as mine          # takes the sample out of the environment

HERE, SR = Path(__file__).resolve().parent, 48000
VOICE, SPEED = "bf_emma", .93
MODEL = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/"
T = lambda s: np.arange(int(s*SR))/SR
hz = lambda m: 440*2**((m-69)/12)
flt = lambda x, fc, k="low", o=2: sosfilt(butter(o, np.array(fc)/(SR/2), k, output="sos"), x)


def narrator():
    from kokoro_onnx import Kokoro
    home = Path(os.environ.get("KOKORO_DIR") or Path.home()/".cache"/"kokoro")
    home.mkdir(parents=True, exist_ok=True)
    for name, size in (("kokoro-v1.0.onnx", 3e8), ("voices-v1.0.bin", 2e7)):
        f = home/name
        if not f.exists() or f.stat().st_size < size:
            urllib.request.urlretrieve(MODEL+name, str(f)+".part")
            os.replace(str(f)+".part", f)
    k, said = Kokoro(str(home/"kokoro-v1.0.onnx"), str(home/"voices-v1.0.bin")), {}

    def say(text):
        if text not in said:
            a, sr = k.create(text, voice=VOICE, speed=SPEED, lang="en-gb")
            loud = np.where(abs(a) > .008)[0]
            if not len(loud):
                sys.exit("::error::The narrator said nothing for: " + text)
            said[text] = resample_poly(a[max(0, loud[0]-700):loud[-1]+2200], SR, sr)
        return said[text]
    return say


def timing(story, say, own=()):
    """Each line starts when the one before has been spoken. own: {event number: sound} of the lines the owner reads."""
    t, voices = (.15 if story["events"][0].get("p", {}).get("hook") else .4), []
    for i, e in enumerate(story["events"]):
        t += e.pop("lead", 0) or 0
        e["t"] = round(t, 3)
        if "count" in e:
            t += e["count"] + .3
        elif "wait" in e:                                  # a quick move without words
            t += e["wait"]
        else:
            a, wait = own[i] if i in own else say(e["say"]), .25 if "mv" in e else .05
            voices.append((t+wait, a, i))
            t += wait + len(a)/SR + .3
        t += e.pop("after", 0) or 0
    story["loops"] = bool(story["events"][-1].get("loop"))
    story["t"]["total"] = round((t+.3)*story["fps"])
    return voices


def score(n):
    """Original slow bed: soft chords, a deep bass and a few piano notes."""
    rng, out = np.random.default_rng(7), np.zeros((n, 2))

    def put(x, t, g, pan=0):
        i = int(t*SR); m = min(len(x), n-i)
        if m > 0:
            out[i:i+m] += np.stack([x[:m]*(1-pan*.5), x[:m]*(1+pan*.5)], 1)*g
    chords, bar, t, i = [(45, [57, 60, 64, 71]), (41, [53, 57, 60, 67]), (48, [55, 60, 64, 67]), (43, [55, 59, 62, 69])], 6.4, 0, 0
    while t*SR < n:
        b, c = chords[i % 4]; q = T(bar+2.2)
        pad = flt(sum((q*hz(m+d)+rng.random()) % 1*2-1 for m in [b+12]+c[:3] for d in (-.06, 0, .07)), 620, o=4)/12
        put(pad*np.clip(q/2.2, 0, 1)*np.clip((bar+2.2-q)/2.2, 0, 1), t, .5)
        q = T(bar); put(np.sin(2*np.pi*hz(b-12 if b > 43 else b)*q)*np.clip(q/.6, 0, 1)*np.clip((bar-q)/.8, 0, 1), t, .2)
        for k, m in enumerate([c[0], c[2], c[3], c[1]]):
            put(piano(m+12, 5), t+k*bar/4, .2, rng.uniform(-.5, .5))
        t += bar; i += 1
    return out + reverb(out, 3.2, 2.2)*.9


def piano(m, l):
    t, f = T(l), hz(m)
    return sum(np.sin(2*np.pi*f*k*t)*np.exp(-t*(.8+.7*k))/k**1.5 for k in range(1, 7))*np.minimum(1, t/.008)*.4


def reverb(x, l, d):
    r, rng = T(l), np.random.default_rng(3)
    ir = np.stack([flt(rng.normal(size=len(r))*np.exp(-r*d), 3200) for _ in (0, 1)], 1); ir /= np.sqrt((ir**2).sum(0))
    return np.stack([fftconvolve(x[:, c], ir[:, c])[:len(x)] for c in (0, 1)], 1)


def clip_bed(clip, n, reveal):
    """Loop the supplied clip with crossfades so that its drop (27.67 s in) lands on the first answer."""
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", str(clip), "-ar", str(SR), "-ac", "2", "-f", "f32le", "-"])
    bed, fade = np.frombuffer(raw, np.float32).reshape(-1, 2).astype(float), 2*SR
    bed[:fade] *= np.linspace(0, 1, fade)[:, None]; bed[-fade:] *= np.linspace(1, 0, fade)[:, None]
    step = len(bed)-fade; skip = int((830/30-reveal)*SR) % step + step
    mix = np.zeros((n+skip, 2))
    for i in range(0, len(mix), step):
        part = mix[i:i+len(bed)]; part += bed[:len(part)]
    return mix[skip:]


def effects(events, n):
    rng, fx = np.random.default_rng(5), np.zeros((n, 2))

    def put(x, t, g):
        i = max(0, int(t*SR)); m = min(len(x), n-i)
        if m > 0:
            fx[i:i+m] += x[:m, None]*g
    q = T(.25); knock = sum(a*np.sin(2*np.pi*f*q)*np.exp(-q*d) for f, a, d in [(210, .9, 38), (540, .6, 60), (1130, .35, 95)])+flt(rng.normal(size=len(q)), [900, 5000], "band")*np.exp(-q*260)*.9
    q = T(2); boom = np.tanh(1.7*np.sin(2*np.pi*np.cumsum(40+75*np.exp(-q*13))/SR)*np.exp(-q*2.2)); short = boom[:SR//2]*np.linspace(1, 0, SR//2)
    q = T(.1); tick = lambda f: np.sin(2*np.pi*f*q)*np.exp(-q*60)
    land = lambda e: e["t"]+.55
    for e, nx in zip(events, events[1:]+[None]):
        t, s = e["t"], e.get("sfx"); at = land(e) if "mv" in e else t+.05
        if "mv" in e: put(knock, land(e), .55)
        for k in range(e.get("count", 0)):
            hot = k >= e["count"]-3; put(tick(1500 if hot else 1000), t+k, .3 if hot else .2); put(short, t+k, .16)
        if "count" in e: [put(piano(m, 2), t+e["count"], .5) for m in (69, 76)]
        if s == "win": [put(piano(m, 3), at+j*.09, .45) for j, m in enumerate((69, 72, 76, 81))]
        if s in ("big", "mate"): put(boom, at, .5)
        if s == "mate": [put(piano(m, 5), at+j*.05, .4) for j, m in enumerate((57, 64, 69, 72, 76))]
        if s == "whoosh": w = T(.7); put(flt(rng.normal(size=len(w)), [500, 4200], "band")*np.sin(np.pi*w/.7)**3, t-.25, .4)
        if s == "rise":
            w = T(2.2); put((flt(rng.normal(size=len(w)), [900, 7000], "band")*.5+np.sin(2*np.pi*np.cumsum(180+260*(w/2.2)**2)/SR)*.25)*(w/2.2)**2.5, land(nx)-2.2, .5); put(boom, land(nx), .45)
    return fx+reverb(fx, 1.6, 4)*.22


def main(plan, out):
    story = json.loads(Path(plan).read_text()); own = mine.cast(story); voices = mine.match(timing(story, narrator(), own), own); ev = story["events"]
    n = round(story["t"]["total"]/story["fps"]*SR)
    voice = np.zeros(n)
    for t, a, _ in voices:
        i = int(t*SR); voice[i:i+len(a)] += a[:max(0, n-i)]
    clip, want = HERE/"music"/"memory-reboot.ogg", json.loads((HERE/"config.json").read_text())["music"]
    reveal = next(b["t"]+.55 for a, b in zip(ev, ev[1:]) if a.get("hero"))
    if want == "memory-reboot" and clip.exists():
        music, story["music"], credit = clip_bed(clip, n+SR, reveal), want, "Music: Memory Reboot (Ultra slowed & reverb) — edit by 1ofDkindz."
    else:
        music, story["music"], credit = score(n+SR), "original", "Original music by ChessMate AI."
    # The music that would follow the last frame is laid under the first second, so a replay has no seam.
    if story["loops"]:
        r = np.linspace(0, 1, SR)[:, None]; music[:SR] = music[:SR]*np.sqrt(r)+music[n:n+SR]*np.sqrt(1-r)
    music = music[:n]
    voice = flt(voice, 70, "high"); talk = np.clip(sosfilt(butter(1, 3/(SR/2), output="sos"), abs(voice))/.03, 0, 1)
    voice *= .16/np.sqrt(np.mean(voice[abs(voice) > .01]**2)); music *= .075/np.sqrt(np.mean(music**2)); music *= (1-.58*talk)[:, None]
    f = np.ones(n)
    if not story["loops"]:
        f[:SR] = np.linspace(0, 1, SR); f[-2*SR:] = np.linspace(1, 0, 2*SR)
    mix = music*.85*f[:, None]+effects(ev, n)*.55+voice[:, None]
    wavfile.write(out, SR, (np.tanh(mix*.6)*31000).astype(np.int16))
    marks = [(0 if i == 0 else int(e["t"]), e["ch"]) for i, e in enumerate(e for e in ev if "ch" in e)]
    marks = [m for i, m in enumerate(marks) if i == 0 or m[0]-marks[i-1][0] >= 10]      # YouTube ignores chapters under ten seconds
    story["yt"]["description"] = story["yt"]["description"].replace("{chapters}", "\n".join(f"{t//60}:{t%60:02d} {c}" for t, c in marks)).replace("{music}", f"Voice by {mine.credit(own, len(voices))}.\n{credit}")
    story["own_voice"] = len(own)
    Path(plan).write_text(json.dumps(story, ensure_ascii=False, indent=1))
    print(f"{n/SR:.0f} s, {len(voices)} lines, {len(own)} in the owner's voice, music: {story['music']}")


if __name__ == "__main__":
    main(*sys.argv[1:3])
