"""Refuses to pass on a broken reel: right size, length and sound, and no black or frozen picture."""
import json, re, subprocess, sys
story, video = json.load(open(sys.argv[1])), sys.argv[2]
info = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", video], check=True, capture_output=True, text=True).stdout)
v = next(s for s in info["streams"] if s["codec_type"] == "video"); a = next((s for s in info["streams"] if s["codec_type"] == "audio"), None)
want = story["t"]["total"] / 30; bad = []
if (v["width"], v["height"]) != (1080, 1920): bad.append("size")
if abs(float(info["format"]["duration"]) - want) > .3 or int(v["nb_frames"]) != story["t"]["total"]: bad.append("length")
if not a: bad.append("no sound")
log = subprocess.run(["ffmpeg", "-hide_banner", "-i", video, "-vf", "scale=270:-2,blackdetect=d=0.3:pix_th=0.05,freezedetect=n=0.0003:d=4", "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True).stderr
if "black_start" in log: bad.append("black picture")
if "freeze_start" in log: bad.append("frozen picture")
loud = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", log)[-1]) if a else -99
if not -19 < loud < -9: bad.append(f"loudness {loud}")
print(f"{want:.1f}s, {loud} LUFS:", "OK" if not bad else "PROBLEM: " + ", ".join(bad)); sys.exit(bool(bad))
