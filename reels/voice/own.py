"""The owner's own voice in the longer videos, taking turns with Diya. How it is set up: reels/voice/README.md.

The cloning model lives in its own Python environment and gets nothing but the sentences and the sample: no upload keys
and no tokens. Every line comes back watermarked and checked. A line that fails a check is read by Diya."""
import json, os, subprocess, tempfile
from pathlib import Path
import numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly

HERE, SR = Path(__file__).resolve().parent, 48000
CFG = json.loads((HERE.parent/"config.json").read_text())["my_voice"]


def unpack(text):
    """(sample, problem). The secret is "NIS1:<length>:<sample>", so a paste that was cut short is noticed at once."""
    text = "".join(text.split())
    if not text.startswith("NIS1:"):
        return text, ""
    _, size, sample = (text.split(":", 2)+["", ""])[:3]
    if size.isdigit() and len(sample) == int(size):
        return sample, ""
    return "", f"The VOICE_REFERENCE secret holds {len(sample)} of {size or '?'} characters. Copy the whole text again and replace the secret."


SAMPLE, PROBLEM = unpack(os.environ.pop("VOICE_REFERENCE", ""))      # taken out at once, so no program started later can see it


def python():
    return Path(os.environ.get("CLONE_PYTHON") or Path.home()/"voice-env"/"bin"/"python")


def mine(events, mode):
    """Which events he reads. In a mix the speaker changes with every chapter. He opens the video, and he has the last two
    lines: the goodbye, and the line that leads back into his first one when the video plays again."""
    said = [i for i, e in enumerate(events) if "say" in e]
    if mode == "solo":
        return said
    if mode != "mix":
        return []
    turn, out = 0, set(said[-2:])
    for i, e in enumerate(events):
        turn += i > 0 and "ch" in e
        if "say" in e and turn % 2 == 0:
            out.add(i)
    return sorted(out)


def clean():
    """All the model gets to see of the environment."""
    return {k: os.environ[k] for k in ("PATH", "HOME", "LANG", "HF_HOME", "SSL_CERT_FILE", "HTTPS_PROXY") if k in os.environ}


def clone(lines):
    """{line: sound at 48 kHz} for the sentences that came out well."""
    with tempfile.TemporaryDirectory() as tmp:
        order = dict(reference=SAMPLE, out=tmp, minutes=CFG["minutes"], likeness=CFG["likeness"], heard={"en": CFG["heard"]},
                     lines=[dict(id=i, text=t, lang="en", speed=CFG["speed"]) for i, t in enumerate(lines)])
        p = subprocess.run([str(python()), "-I", str(HERE/"clone.py")], input=json.dumps(order), text=True, env=clean(), cwd=tmp,
                           stdout=subprocess.PIPE, timeout=CFG["minutes"]*60+900)
        report, out = Path(tmp)/"report.json", {}
        if p.returncode or not report.exists():
            raise RuntimeError("The cloning model stopped")
        for r in json.loads(report.read_text()):
            print(f"My voice, line {r['id']+1}: {'ok' if r['ok'] else 'left to Diya'} (like him {r['likeness']:.2f}, heard {r['heard']:.2f}, {r['tries']} tries, {r['took']:.0f} s)", flush=True)
            if r["ok"]:
                rate, a = wavfile.read(Path(tmp)/f"{r['id']}.wav")
                loud = np.where(abs(a) > .008)[0]
                if len(loud):
                    out[lines[r["id"]]] = resample_poly(a[max(0, loud[0]-700):loud[-1]+2200], SR, rate)
        return out


def cast(story):
    """{event number: sound} for what he reads. Empty when it is switched off or anything goes wrong: then Diya reads everything."""
    if PROBLEM:
        print("::error::"+PROBLEM)
    if not SAMPLE or CFG["mode"] == "off":
        return {}
    try:
        ev = story["events"]; turns = mine(ev, CFG["mode"])
        made = clone(list(dict.fromkeys(ev[i]["say"] for i in turns)))
        return {i: made[ev[i]["say"]] for i in turns if ev[i]["say"] in made}
    except Exception as e:
        print("::warning::My voice was not used:", type(e).__name__, str(e)[:160])
        return {}


def level(a):
    """Loudness of the spoken parts only."""
    f = np.sqrt((a[:len(a)//960*960].reshape(-1, 960)**2).mean(1)) if len(a) >= 960 else np.zeros(1)
    f = f[f > .01]
    return float(np.sqrt((f**2).mean())) if len(f) else 0.


def match(voices, own):
    """Both speakers equally loud. voices: [(time, sound, event number)]."""
    hers = [level(a) for _, a, i in voices if i not in own]
    want = float(np.median(hers)) if hers else 0
    return [(t, a*(want/level(a)) if want and i in own and level(a) else a, i) for t, a, i in voices]


def credit(own, total):
    """The names in "Voice by ..." for what was really used."""
    return "Diya" if not own else CFG["credit"] if len(own) == total else "Diya and "+CFG["credit"]
