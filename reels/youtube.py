"""YouTube for the chess reels.
    python3 reels/youtube.py connect            sign in once with google.com/device (Connect YouTube workflow)
    python3 reels/youtube.py brand              put the logo banner and the description on the channel
    python3 reels/youtube.py count              how many reels to make today, for the workflow
    python3 reels/youtube.py room               exit code 0 unless YouTube's daily upload limit was reached in the last 12 hours
    python3 reels/youtube.py ready              exit code 0 when a channel is connected
    python3 reels/youtube.py upload out/story.json out/reel.mp4 [private|unlisted|public|now]   public waits for the next free slot, now does not
The sign-in is stored encrypted on the yt-login branch. It is useless without the YT_CLIENT_SECRET repository secret."""
import base64, hashlib, json, os, random, subprocess, sys, tempfile, time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
CFG = json.loads((HERE / "config.json").read_text())
HANDLE, CLIENT = CFG["channel"].strip(), CFG["google_client_id"]
SCOPE = "https://www.googleapis.com/auth/youtube"          # what Google's device sign-in allows; it covers uploads
LOGIN, FILE, LOG = "yt-login", "youtube-login.enc", "reels-log"
DAILY = os.environ.get("DAILY") == "true" or os.environ.get("GITHUB_EVENT_NAME") == "schedule"   # the automatic batch, not a single video by hand
REF = "Puzzle reference: "                                 # finds a reel on the channel again


def stop(msg):
    sys.exit("::error::" + msg)


# ---------- small files on their own branches, so the app and its website are never touched ----------
def git(*a, cwd=None, check=True):
    return subprocess.run(["git", *a], cwd=cwd, check=check, capture_output=True)


def read_branch(branch, name):
    if git("fetch", "-q", "--depth", "1", "origin", branch, check=False).returncode:
        return None
    r = git("show", f"FETCH_HEAD:{name}", check=False)
    return r.stdout if r.returncode == 0 else None


def write_branch(branch, files, message):
    with tempfile.TemporaryDirectory() as d:
        for name, data in files.items():
            Path(d, name).write_bytes(data)
        git("init", "-q", "-b", branch, cwd=d)
        git("add", "-A", cwd=d)
        git("-c", "user.name=github-actions[bot]", "-c", "user.email=41898282+github-actions[bot]@users.noreply.github.com", "commit", "-qm", message, cwd=d)
        if git("push", "-qf", f"https://x-access-token:{os.environ['GH_TOKEN']}@github.com/{os.environ['GITHUB_REPOSITORY']}", branch, cwd=d, check=False).returncode:
            stop(f"Could not save to the {branch} branch")   # never prints the address: it holds a token


def load_log():
    return json.loads(read_branch(LOG, "log.json") or b"[]")


def save_log(log, message, limit=None):
    limit = limit or read_branch(LOG, "limit.txt")
    write_branch(LOG, {"log.json": (json.dumps(log, indent=1, ensure_ascii=False) + "\n").encode(), **({"limit.txt": limit} if limit else {})}, message)


def room(log, limit, now=None):
    """YouTube allows a channel a certain number of uploads in 24 hours and does not say how many.
    After a refusal, one upload becomes possible each time an older one is 24 hours old."""
    if not limit:
        return True
    now, day = now or datetime.now(timezone.utc), timedelta(days=1)
    made = [datetime.fromisoformat(r["made"]) for r in log if r.get("video") and r.get("made")]
    return now - limit >= day or sum(limit-day < t <= now-day for t in made) > sum(t > limit for t in made)


def count(day):
    """How many videos go public on this publishing day, Shorts and longer ones together: a random number
    from per_day, and never the same number two days in a row."""
    n = CFG["per_day"]
    a, b = n if isinstance(n, list) else (n, n)
    a, b = max(1, a), min(12, b)
    last, d = None, min(day, date(2027, 1, 1))
    while True:
        last = random.Random(f"{HANDLE}{d.isoformat()}").choice([x for x in range(a, b+1) if x != last] or [a])
        if d == day:
            return last
        d += timedelta(days=1)


def longer(total):
    """About one in four is a longer video. The rest are its Shorts."""
    return max(1, int(total*CFG["longer_share"] + .5))


def minutes(value):
    h, m = map(int, value.split(":"))
    return 60*h + m


def cycle(now):
    """Start of the publishing day in UTC. 00:30 UTC is 06:00 IST."""
    offset = timedelta(minutes=minutes(CFG["release_windows_utc"][0][0]))
    return (now.astimezone(timezone.utc)-offset).replace(hour=0, minute=0, second=0, microsecond=0)+offset


def public_time(row):
    value = row.get("public_at") or (row.get("made") if row.get("visibility") == "public" else None)
    return datetime.fromisoformat(value) if value else None


def remaining(log, now=None, kind="short"):
    start = cycle(now or datetime.now(timezone.utc))
    total = count(start.date())
    target = longer(total) if kind == "lesson" else total - longer(total)
    done = {row["video"] for row in log if row.get("video") and row.get("kind", "short") == kind
            and (t := public_time(row)) and start <= t < start + timedelta(days=1)}
    return max(0, target - len(done))


def batch(log, now=None):
    """One serial queue so both formats share the same upload log and cooldown."""
    now = now or datetime.now(timezone.utc)
    shorts, lessons = (remaining(log, now, k) for k in ("short", "lesson"))
    jobs = [f"short-{i+1}" for i in range(shorts)]          # each video comes first, then the Shorts that point to it
    for i in reversed(range(lessons)):
        jobs.insert(i*shorts//lessons, f"lesson-{i+1}")
    return jobs


# ---------- sign-in ----------
def box(secret):
    from cryptography.fernet import Fernet
    return Fernet(base64.urlsafe_b64encode(hashlib.sha256(("chessmate|" + secret).encode()).digest()))


def client_secret():
    s = os.environ.get("YT_CLIENT_SECRET", "").strip().strip("\"'").strip()
    return s or stop("Add the YT_CLIENT_SECRET repository secret first (reels/README.md)")


def check_secret(secret):
    """Asks Google whether the secret belongs to this client, before anybody types a code. Says what is wrong, never the value."""
    import requests
    if ".apps.googleusercontent.com" in secret:
        stop("YT_CLIENT_SECRET holds the client ID. It needs the client secret, which starts with GOCSPX-")
    if "*" in secret or "\u2022" in secret:
        stop("YT_CLIENT_SECRET holds the hidden version with dots or stars. Add a new secret in Google and use its copy button")
    if not secret.startswith("GOCSPX-"):
        stop("YT_CLIENT_SECRET is not a Google client secret. It has to start with GOCSPX-")
    if len(secret) != 35 or any(c.isspace() for c in secret):
        stop(f"YT_CLIENT_SECRET starts correctly but has {len(secret)} characters instead of 35, so the copy is incomplete or has extra text")
    r = requests.post("https://oauth2.googleapis.com/token", timeout=30, data=dict(client_id=CLIENT, client_secret=secret, device_code="check", grant_type="urn:ietf:params:oauth:grant-type:device_code")).json()
    if r.get("error") == "invalid_client":
        stop("YT_CLIENT_SECRET looks right but belongs to another Google client, or was deleted or switched off. Use the client linked in reels/README.md, step 1")


def service(refresh, secret):
    from google.oauth2.credentials import Credentials
    from googleapiclient.discovery import build
    return build("youtube", "v3", cache_discovery=False, credentials=Credentials(
        None, refresh_token=refresh, token_uri="https://oauth2.googleapis.com/token", client_id=CLIENT, client_secret=secret, scopes=[SCOPE]))


def verify(api):
    """Refuses every channel except the one in config.json."""
    if not HANDLE.startswith("@"):
        stop("Set the channel in reels/config.json first, for example \"@yourchannel\"")
    ids = lambda **q: {c["id"] for c in api.channels().list(part="id", **q).execute().get("items", [])}
    want = ids(forHandle=HANDLE)
    if len(want) != 1 or want != ids(mine=True):
        stop(f"That sign-in is not {HANDLE}. Run Connect YouTube again and choose {HANDLE}.")


def connect():
    import requests
    secret = client_secret()
    if not HANDLE.startswith("@"):
        stop("Set the channel in reels/config.json first, for example \"@yourchannel\"")
    check_secret(secret)
    r = requests.post("https://oauth2.googleapis.com/device/code", data=dict(client_id=CLIENT, scope=SCOPE), timeout=30)
    if r.status_code != 200:
        stop(f"Google refused the sign-in request ({r.status_code})")
    d = r.json()
    line = f"Open {d.get('verification_url', 'https://www.google.com/device')} and type the code  {d['user_code']}  then choose {HANDLE} and allow."
    print("\n" + "=" * 70 + f"\n{line}\n" + "=" * 70 + "\n", flush=True)
    write_branch(LOGIN, {"CODE.txt": (line + "\n").encode()}, "Waiting for YouTube sign-in")
    end, wait = time.time() + min(int(d.get("expires_in", 1800)), 1500), int(d.get("interval", 5))
    while time.time() < end:
        time.sleep(wait)
        t = requests.post("https://oauth2.googleapis.com/token", timeout=30, data=dict(client_id=CLIENT, client_secret=secret, device_code=d["device_code"], grant_type="urn:ietf:params:oauth:grant-type:device_code")).json()
        if "refresh_token" in t:
            break
        if t.get("error") == "slow_down":
            wait += 5
        elif t.get("error") != "authorization_pending":
            write_branch(LOGIN, {"CODE.txt": b"Sign-in failed. Run Connect YouTube again.\n"}, "YouTube sign-in failed")
            stop(f"Sign-in failed: {t.get('error')}")
    else:
        write_branch(LOGIN, {"CODE.txt": b"The code expired. Run Connect YouTube again.\n"}, "YouTube sign-in expired")
        stop("The code expired before it was used. Run the workflow again.")
    verify(service(t["refresh_token"], secret))
    write_branch(LOGIN, {FILE: box(secret).encrypt(t["refresh_token"].encode()), "CODE.txt": f"Connected to {HANDLE}.\n".encode()}, "YouTube connected")
    print(f"Connected to {HANDLE}. The daily reel can start.")


def login():
    secret, blob = client_secret(), read_branch(LOGIN, FILE)
    if not blob:
        stop("Run the Connect YouTube workflow first (reels/README.md)")
    return service(box(secret).decrypt(blob).decode(), secret)


ABOUT = """Can you find the move in five seconds? Pick A, B or C, then watch the position unfold. Learn why a tempting move fails and how a grandmaster spots a tactic.

Play along with daily checkmate puzzles and positions from World Rapid and Blitz games. Subscribe for the next challenge.

Train free in the ChessMate AI app
https://bibek-cse.github.io/chessmate/

Get puzzles at your level, from 500 to 3000+, and practise the tactics you miss."""

KEYWORDS = '"ChessMate AI" "chess puzzles" "chess tactics" checkmate "mate in 2" "mate in 3" "guess the move" "rapid chess" "blitz chess" "chess shorts" "chess training"'

def brand():
    """Refresh the banner, app description and relevant channel keywords. YouTube has no way to set the profile picture here."""
    from googleapiclient.http import MediaFileUpload
    api = login()
    verify(api)
    url = api.channelBanners().insert(media_body=MediaFileUpload(str(HERE / "brand" / "banner.png"), mimetype="image/png")).execute()["url"]
    c = api.channels().list(part="brandingSettings", mine=True).execute()["items"][0]
    b = c.get("brandingSettings", {})
    ch = b.setdefault("channel", {})
    ch["description"] = ABOUT
    ch["keywords"] = KEYWORDS
    b["image"] = {"bannerExternalUrl": url}
    api.channels().update(part="brandingSettings", body={"id": c["id"], "brandingSettings": b}).execute()
    print("The channel has its banner and description.")


# ---------- upload ----------
def release(log, now=None, rnd=random, scheduled=False, kind="short", after=None):
    """Spread remaining releases across available slots without crowding the next reset.
    after: when the video a Short points to goes public. The Short never comes out before it."""
    now = (now or datetime.now(timezone.utc)).astimezone(timezone.utc)
    apart = timedelta(minutes=CFG["minutes_apart"])
    taken = sorted(t for row in log if (t := public_time(row)) and t > now-apart)
    start = cycle(now)
    for day in range(1 if scheduled else 8):
        base = start + timedelta(days=day)
        need = remaining(log, base, kind)
        if scheduled and not need:
            return None
        if scheduled:
            need += remaining(log, base, "short" if kind == "lesson" else "lesson")
        midnight = base.replace(hour=0, minute=0)
        earliest = now + timedelta(minutes=30)
        slots = []
        for a, b in CFG["release_windows_utc"]:
            for m in range(minutes(a), minutes(b)+1):
                t = midnight + timedelta(minutes=m)
                if t <= earliest or (after and t < after+apart) or (slots and t-slots[-1] < apart):
                    continue
                if all(abs(t-x) >= apart for x in taken):
                    slots.append(t)
        if slots:
            if not scheduled:
                return rnd.choice(slots)
            # Any minute in the first share of the free time, so that the rest of today's videos still fit behind it.
            last = slots[max(1, len(slots)//need)-1]
            if len(slots) < need+3:                        # a tight day keeps to the full slots
                return slots[0] if kind == "lesson" else last
            free = (slots[0]+timedelta(minutes=m) for m in range(int((last-slots[0]).total_seconds())//60+1))
            return rnd.choice([t for t in free if all(abs(t-x) >= apart for x in taken)])
    if scheduled:
        return None
    stop("No available release slot")


def body(story, visibility, when=None):
    yt = story["yt"]
    if len(yt["title"]) > 100 or any(c in yt["title"] + yt["description"] for c in "<>"):
        stop("The title or description needs a look")
    status = {"privacyStatus": visibility, "selfDeclaredMadeForKids": False}
    if story.get("own_voice"):                             # a cloned voice is declared, as on NewsInShorts
        status["containsSyntheticMedia"] = True
    if when:
        status.update(privacyStatus="private", publishAt=when.strftime("%Y-%m-%dT%H:%M:%SZ"))
    return {"snippet": {"title": yt["title"], "description": yt["description"], "tags": yt["tags"], "categoryId": "20", "defaultLanguage": "en", "defaultAudioLanguage": "en"}, "status": status}


def on_channel(api, pid):
    """The video id if this puzzle is already up, so a retried run never posts twice."""
    up = api.channels().list(part="contentDetails", mine=True).execute()["items"][0]["contentDetails"]["relatedPlaylists"]["uploads"]
    try:
        items = api.playlistItems().list(part="snippet", playlistId=up, maxResults=50).execute().get("items", [])
    except Exception as e:                                 # a brand-new channel has no uploads list yet
        if getattr(getattr(e, "resp", None), "status", 0) != 404:
            raise
        return None
    return next((i["snippet"]["resourceId"]["videoId"] for i in items if (REF + pid) in i["snippet"]["description"].splitlines()), None)


def thumbnail(api, vid, picture):
    """Lessons come with their own picture. YouTube only accepts it on channels with a verified phone number, so a refusal never stops the video."""
    from googleapiclient.http import MediaFileUpload
    if not picture.exists():
        return
    try:
        api.thumbnails().set(videoId=vid, media_body=MediaFileUpload(str(picture), mimetype="image/jpeg")).execute(num_retries=3)
        print("Thumbnail set.")
    except Exception as e:
        print(f"::warning::YouTube did not take the thumbnail ({getattr(getattr(e, 'resp', None), 'status', type(e).__name__)}). Verify the channel's phone number at youtube.com/verify to allow custom thumbnails.")


def upload(story_file, video, visibility=""):
    from googleapiclient.http import MediaFileUpload
    story, visibility = json.loads(Path(story_file).read_text()), visibility or CFG["visibility"]
    if story.get("music") == "shorts-app":
        stop("Effects-only export: choose Add sound in the YouTube Shorts app before posting.")
    at_once = visibility == "now"
    visibility = "public" if at_once else visibility
    if visibility not in ("private", "unlisted", "public"):
        stop("Visibility must be private, unlisted, public or now")
    scheduled = DAILY
    raw = read_branch(LOG, "log.json")
    if scheduled and not raw:
        stop("Upload history unavailable. Refusing a duplicate upload.")
    api, log = login(), json.loads(raw or b"[]")
    verify(api)
    vid, when = on_channel(api, story["id"]), None
    if vid:
        print("Already on the channel:", vid)
    else:
        parent = next((r for r in log if r.get("video") and r["video"] == (story.get("next") or {}).get("video")), None)
        when = release(log, scheduled=scheduled, kind=story.get("kind","short"), after=parent and public_time(parent)) if visibility == "public" and not at_once else None
        if scheduled and visibility == "public" and not when:
            print("No further releases available in this publishing day.")
            return
        try:
            vid = api.videos().insert(part="snippet,status", body=body(story, visibility, when), notifySubscribers=visibility == "public",
                                      media_body=MediaFileUpload(video, mimetype="video/mp4", resumable=True)).execute(num_retries=3)["id"]
        except Exception as e:
            if "uploadLimitExceeded" in str(e) or "quotaExceeded" in str(e):
                save_log(log, "YouTube's daily upload limit was reached", datetime.now(timezone.utc).isoformat(timespec="seconds").encode())
                print("::warning::YouTube's daily upload limit for the channel is reached. The rest follows as soon as YouTube takes uploads again.")
                return
            raise
    if story.get("kind") == "lesson":
        thumbnail(api, vid, Path(video).with_suffix(".jpg"))
    if all(x["id"] != story["id"] for x in log):
        log.append({"kind": story.get("kind","short"), "edit": story.get("edit"), "topic": story.get("topic"), **({"parent": story["next"]["video"]} if story.get("next") else {}), **({"name": story["name"], "record": story["record"]} if story.get("edit") == "analysis" else {}), "id": story["id"], "title": story["yt"]["title"], "video": vid, "visibility": visibility, "music": story.get("music"), "look": story.get("look"), "pieceSet": story.get("pieceSet"), "made": datetime.now(timezone.utc).isoformat(timespec="seconds"), **({"public_at": when.isoformat(timespec="seconds")} if when else {})})
        save_log(log, "Reel " + story["id"])
    url = "https://youtube.com/watch?v=" if story.get("kind") == "lesson" else "https://youtube.com/shorts/"
    done = url + vid + (f" goes public at {when:%d %b %H:%M} UTC" if when else f" ({visibility})")
    print(done)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        Path(os.environ["GITHUB_STEP_SUMMARY"]).write_text(f"## {story['yt']['title']}\n\n{done}\n")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "connect":
        connect()
    elif cmd == "brand":
        brand()
    elif cmd == "ready":
        sys.exit(0 if HANDLE.startswith("@") and os.environ.get("YT_CLIENT_SECRET", "").strip() and read_branch(LOGIN, FILE) else 1)
    elif cmd == "remaining":
        raw = read_branch(LOG, "log.json")
        if not raw:
            stop("Upload history unavailable. Refusing to schedule a duplicate batch.")
        print(json.dumps(batch(json.loads(raw))))
    elif cmd == "count":
        today = cycle(datetime.now(timezone.utc)).date()
        for d in (today+timedelta(days=i) for i in range(14)):
            print(d, count(d), "videos:", longer(count(d)), "longer and", count(d)-longer(count(d)), "Shorts")
    elif cmd == "room":
        limit = read_branch(LOG, "limit.txt")
        sys.exit(0 if room(load_log(), limit and datetime.fromisoformat(limit.decode().strip())) else 1)
    elif cmd == "log":
        raw = read_branch(LOG, "log.json")
        if not raw and DAILY:
            stop("Upload history unavailable")
        rows = json.loads(raw or b"[]")
        print(json.dumps(rows if "all" in sys.argv[2:] else [r for r in rows if r.get("kind") != "lesson"]))
    elif cmd == "upload":
        upload(*sys.argv[2:5])
    else:
        sys.exit(__doc__)
