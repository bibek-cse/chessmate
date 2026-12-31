"""Publish only public, processed, embeddable ChessMate AI reels."""
import json
from youtube import login, verify, load_log, read_branch, write_branch

BRANCH = "public-shorts"

def feed(api, log):
    verify(api)
    channel = api.channels().list(part="id", mine=True).execute()["items"][0]["id"]
    ids = list(dict.fromkeys(row["video"] for row in reversed(log)))[:100]
    videos = []
    for i in range(0, len(ids), 50):
        result = api.videos().list(part="snippet,status", id=",".join(ids[i:i+50])).execute()
        for video in result.get("items", []):
            s, state = video["snippet"], video["status"]
            if (s["channelId"] == channel and state["privacyStatus"] == "public"
                    and state.get("embeddable") and state.get("uploadStatus") == "processed"):
                videos.append({"id":video["id"], "title":s["title"], "published":s["publishedAt"]})
    return sorted(videos, key=lambda row:row["published"], reverse=True)[:40]

if __name__ == "__main__":
    rows = feed(login(), load_log())
    payload = (json.dumps(rows,ensure_ascii=False,indent=2)+"\n").encode()
    if read_branch(BRANCH,"shorts.json") != payload:
        write_branch(BRANCH, {"shorts.json":payload}, "Sync public ChessMate AI Shorts")
    print("Playable public Shorts:", len(rows))
