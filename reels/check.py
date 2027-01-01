"""Refuses to pass on a broken reel: right size, length and sound, and no black or frozen picture."""
import json, re, subprocess, sys
story, video = json.load(open(sys.argv[1])), sys.argv[2]
info = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", video], check=True, capture_output=True, text=True).stdout)
v = next(s for s in info["streams"] if s["codec_type"] == "video"); a = next((s for s in info["streams"] if s["codec_type"] == "audio"), None)
want = story["t"]["total"] / story.get("fps",30); bad = []
if (v["width"], v["height"]) != ((1920,1080) if story.get("kind")=="lesson" else (1080,1920)): bad.append("size")
if abs(float(info["format"]["duration"]) - want) > .3 or int(v["nb_frames"]) != story["t"]["total"]: bad.append("length")
if not a: bad.append("no sound")
# Shorts over a minute are blocked by YouTube when the music is claimed, so a reel must stay below that.
if story.get("kind")!="lesson" and want >= 59: bad.append("longer than a minute")
if story.get("kind")!="lesson" and not story.get("replay") and story.get("edit") in ("story","predict") and not story.get("next"): print("::warning::This Short does not point to a longer video")
freeze_limit = 9 if story.get("kind")=="lesson" else 4
log = subprocess.run(["ffmpeg", "-hide_banner", "-i", video, "-vf", f"scale=270:-2,blackdetect=d=0.3:pix_th=0.05,freezedetect=n=0.0003:d={freeze_limit}", "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True).stderr
if "black_start" in log: bad.append("black picture")
if story.get("kind")=="lesson":
    if len(story.get("events", []))<20 or not 120 < want < 420: bad.append("missing lesson")
if story.get("edit")=="story" and len(story.get("forward", []))<5: bad.append("missing story")
if "freeze_start" in log: bad.append("frozen picture")
loud = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", log)[-1]) if a else -99
if not -19 < loud < -9: bad.append(f"loudness {loud}")
print(f"{want:.1f}s, {loud} LUFS:", "OK" if not bad else "PROBLEM: " + ", ".join(bad)); sys.exit(bool(bad))
