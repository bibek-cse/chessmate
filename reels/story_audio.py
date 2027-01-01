"""The soundtrack of a story Short: the first 32 seconds of music/story.m4a, unchanged, with the sound after the cut laid
softly under the first half second so that the loop has no seam.   python3 reels/story_audio.py out/story.json out/music.wav"""
import json, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.io import wavfile
SR = 48000
story = json.load(open(sys.argv[1])); n = round(story["t"]["total"]/story["fps"]*SR); tail = SR//2
raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", str(Path(__file__).parent/"music"/"story.m4a"), "-ar", str(SR), "-ac", "2", "-f", "f32le", "-"])
x = np.frombuffer(raw, np.float32).reshape(-1, 2).astype(float)
if len(x) < n+tail:
    sys.exit("::error::The soundtrack is shorter than the video")
out, r = x[:n].copy(), np.linspace(0, 1, tail)[:, None]
out[:tail] = out[:tail]*np.sqrt(np.minimum(1, r*4)) + x[n:n+tail]*np.sqrt(1-r)*(1-r)
wavfile.write(sys.argv[2], SR, (np.clip(out*.9, -1, 1)*32000).astype(np.int16))
print(f"{n/SR:.1f} s")
