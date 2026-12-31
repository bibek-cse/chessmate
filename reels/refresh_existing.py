"""One-time metadata refresh for the two existing ChessMate AI puzzle videos."""
from youtube import login, load_log, verify, ABOUT, KEYWORDS, REF
import re, time

TARGETS = {"5b6ay", "jXaLQ"}
APP = "Train free in the ChessMate AI app: https://bibek-cse.github.io/chessmate/"

def update(api):
    verify(api)
    channels = api.channels()
    channel = channels.list(part="brandingSettings", mine=True).execute()["items"][0]
    settings = channel["brandingSettings"]
    current = settings["channel"]
    if current.get("description") != ABOUT or current.get("keywords") != KEYWORDS:
        current.update(description=ABOUT, keywords=KEYWORDS)
        channels.update(part="brandingSettings", body={"id":channel["id"],"brandingSettings":settings}).execute()
    check = channels.list(part="brandingSettings", mine=True).execute()["items"][0]
    if check["brandingSettings"]["channel"]["description"].strip() != ABOUT.strip():
        raise RuntimeError("Channel description readback failed")
    print("Verified channel About", flush=True)
    targets = {x["id"]: x["video"] for x in load_log() if x["id"] in TARGETS}
    if set(targets) != TARGETS:
        raise RuntimeError("Missing previous uploads")
    for puzzle, vid in sorted(targets.items()):
        videos = api.videos()
        def read():
            return videos.list(part="snippet,status", id=vid).execute()["items"][0]
        before = read()
        s = before["snippet"]
        desc = s["description"]
        if s["channelId"] != channel["id"] or REF + puzzle not in desc:
            raise RuntimeError("Unexpected channel or puzzle reference")
        match = re.search(r"(White|Black) to move and mate in (\d+)",desc,re.I)
        prompt = f"{match[1].capitalize()} to move · Mate in {match[2]}" if match else "Find the checkmate"
        title = (f"{prompt} | Which move wins? A, B or C" if puzzle == "5b6ay"
                 else f"Mate in 3 | Can you find the first move in 5 seconds?") + " ♟️ #Shorts"
        snippet = {k:s[k] for k in ("categoryId","defaultLanguage","defaultAudioLanguage") if k in s}
        if APP not in desc:
            desc = desc.replace("Answer:", APP+"\nSubscribe to ChessMate AI for daily puzzles.\n\nAnswer:",1) if "Answer:" in desc else desc+"\n\n"+APP
        tags = list(dict.fromkeys(s.get("tags",[]) + ["ChessMate AI","chess training","chess shorts","chess tactics"]))
        snippet.update(title=title,description=desc,tags=tags)
        if any(s.get(k)!=v for k,v in snippet.items()):
            videos.update(part="snippet",body={"id":vid,"snippet":snippet}).execute()
        for delay in (1, 3, 8, 15, 30):
            time.sleep(delay)
            after = read()
            if before["status"]["privacyStatus"] != after["status"]["privacyStatus"]:
                raise RuntimeError("Unexpected visibility change")
            check = after["snippet"]
            if check["title"] == title and APP in check["description"] and set(tags) <= set(check.get("tags", [])):
                break
        else:
            print("Title matches:",check["title"] == title,"app:",APP in check["description"],"tags:",set(tags) <= set(check.get("tags", [])))
            raise RuntimeError("Video metadata readback failed")
        print("Verified metadata for puzzle",puzzle,flush=True)

if __name__ == "__main__":
    update(login())
