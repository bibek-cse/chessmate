"""The page with today's Short for uploading by hand: title, description and the steps.   python3 reels/edit_notes.py out/story.json file.mp4 > notes.md"""
import json, os, sys
s, name = json.load(open(sys.argv[1])), sys.argv[2]; T = s["time"]; url = f"https://github.com/{os.environ.get('GITHUB_REPOSITORY', 'bibek-cse/chessmate')}/releases/download/daily-edit/{name}"
print(f"""## [⬇️ Download today's Short]({url})

{T['end']:.0f} seconds, no sound in the file. {s['sideName']} to move, mate in {s['n']}: {s['solution']}

**Title**
```
{s['yt']['title']}
```
**Description**
```
{s['yt']['description']}
```
**Upload in the YouTube app**

1. Tap **+**, choose the video, then **Add sound** and search for *Memory Reboot* (the slowed version).
2. Move the start of the song so that the big drop comes at **{T['drop']:.1f} seconds**, when the first piece lands. The bass stops {T['drop']-T['ask']:.1f} seconds before the drop, exactly when the whole board appears.
3. Paste the title and the description and post it.

A new one replaces this page every morning. The files of the last seven days stay below.""")
