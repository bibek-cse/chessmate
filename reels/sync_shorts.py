"""Publish only public, processed, embeddable ChessMate AI reels."""
import json, re
from youtube import login, verify, load_log, read_branch, write_branch

BRANCH = "public-shorts"

def feed(api, log):
    verify(api)
    owner = api.channels().list(part="id,contentDetails", mine=True).execute()["items"][0]
    channel = owner["id"]
    uploads = owner["contentDetails"]["relatedPlaylists"]["uploads"]
    recent = api.playlistItems().list(part="contentDetails", playlistId=uploads, maxResults=50).execute()
    lessons = {r["video"] for r in log if r.get("kind") == "lesson"}
    log = [r for r in log if r["video"] not in lessons]
    tracked = {row["video"] for row in log}
    ids = list(dict.fromkeys([x["contentDetails"]["videoId"] for x in recent.get("items", [])]
                            + [row["video"] for row in reversed(log)]))[:100]
    videos = []
    for i in range(0, len(ids), 50):
        result = api.videos().list(part="snippet,status,contentDetails", id=",".join(ids[i:i+50])).execute()
        for video in result.get("items", []):
            if video["id"] in lessons:
                continue
            s, state = video["snippet"], video["status"]
            # Include Shorts uploaded from the YouTube app as well as automated reels.
            if video["id"] not in tracked:
                duration = re.fullmatch(r"PT(?:(\d+)M)?(?:(\d+)S)?", video["contentDetails"]["duration"])
                if not duration or not 0 < int(duration[1] or 0)*60 + int(duration[2] or 0) <= 180:
                    continue
                if not re.search(r"(?i)(?:^|\s)#shorts?\b", s["title"]+" "+s.get("description","")):
                    continue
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
