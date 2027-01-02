"""Reads Memory Reboot for the daily edit:   python3 reels/edit_beat.py out/story.json [preview.wav]
Writes the height of every visualizer bar and the strength of the bass for each frame into story.json. The film stays silent;
with a second argument the matching piece of the song is written too, to check the cut by ear."""
import json, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.io import wavfile

SR, DROP, BARS = 48000, 27.65, 40          # DROP: seconds into music/memory-reboot.ogg
story = json.loads(Path(sys.argv[1]).read_text()); fps, n = story["fps"], story["t"]["total"]
raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", str(Path(__file__).parent/"music"/"memory-reboot.ogg"), "-ar", str(SR), "-ac", "2", "-f", "f32le", "-"])
song = np.frombuffer(raw, np.float32).reshape(-1, 2); start = round((DROP-story["time"]["drop"])*SR); clip = song[start:start+round(n/fps*SR)]
if start < 0 or len(clip) < n/fps*SR-SR/fps: sys.exit("::error::The song clip is too short for this film")
mono, size = np.pad(clip.mean(1), 2048), 4096
win = np.hanning(size); spec = np.array([np.abs(np.fft.rfft(mono[i:i+size]*win)) for i in (np.arange(n)*SR//fps)])
freq = np.fft.rfftfreq(size, 1/SR); edge = np.geomspace(38, 9000, BARS+1)
band = np.array([spec[:, (freq >= a) & (freq < max(b, a+SR/size))].mean(1) if ((freq >= a) & (freq < max(b, a+SR/size))).any() else spec[:, np.argmin(abs(freq-a))] for a, b in zip(edge, edge[1:])]).T
level = np.log1p(band); level = (level-np.percentile(level, 12, 0))/(np.percentile(level, 97, 0)-np.percentile(level, 12, 0)+1e-6); level = np.clip(level, 0, 1.15)
for i in range(1, n): level[i] = np.maximum(level[i], level[i-1]-.055)            # fast up, slow down
low = spec[:, (freq > 35) & (freq < 110)].mean(1); low = np.clip(low/np.percentile(low, 97), 0, 1)
story["bars"] = (level*99).astype(int).tolist(); story["bass"] = (low*99).astype(int).tolist()
Path(sys.argv[1]).write_text(json.dumps(story))
if len(sys.argv) > 2: wavfile.write(sys.argv[2], SR, (np.clip(clip*.9, -1, 1)*32000).astype(np.int16))
print(f"{n/fps:.1f} s, the drop is at {story['time']['drop']:.2f} s, song from {start/SR:.2f} s of the clip")
