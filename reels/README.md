# Daily chess reels

Every day GitHub makes one new puzzle reel (1080 × 1920, about 45 seconds) and posts it to [@ChessMateAI](https://www.youtube.com/@ChessMateAI). It is free: everything runs in GitHub Actions.

**The reel:** a 3D hook, three options with a 5-second countdown, why the two wrong moves fail, the winning move, the forced mate, the idea on a flat board, and the end card.

## Connect the channel once (5 minutes, on a phone)

1. Open [the Google sign-in client](https://console.cloud.google.com/auth/clients/132252089383-r4mkhojv866gf6mrf7kmcsansl30d5hd.apps.googleusercontent.com?project=newsinshorts-518403) (the same one NewsInShorts uses). Tap **ⓘ**, then **+ Add secret**, and copy the new `GOCSPX-…` code.
2. [Add a repository secret](https://github.com/bibek-cse/chessmate/settings/secrets/actions/new) named `YT_CLIENT_SECRET` and paste the code there. Never put it in a chat, an issue or a file.
3. Run [Connect YouTube](https://github.com/bibek-cse/chessmate/actions/workflows/connect-youtube.yml). Its log shows a short code. Type it at [google.com/device](https://www.google.com/device), choose **ChessMate AI** and allow. Google may say the app is unverified: tap **Advanced** and continue.

That also puts the banner and the description on the channel. YouTube only lets you change the **profile picture** by hand: use [`brand/profile.png`](brand/profile.png).

From then on it runs by itself. Any other channel is refused.

## Settings (`config.json`)

| Setting | Meaning |
|---|---|
| `per_day` | Reels a day, 1 to 5 |
| `visibility` | `public` (goes live at a peak time), `unlisted` or `private` |
| `release_windows_utc` | When reels go public. A random minute is picked, so the time changes every day. The default windows are 6 to 9 pm in India, 10 pm to 1 am in India (evening in Europe), and evening in the US |

- **Make one now:** [Chess reel](https://github.com/bibek-cse/chessmate/actions/workflows/reels.yml) → Run workflow. The video is kept on the run's page for 30 days, for example for Instagram.
- **Stop:** open the same page, then ⋯ → Disable workflow.

## How it works

| File | Job |
|---|---|
| `pick.mjs` | Picks a mate in 2 to 5 that has not been used. Stockfish confirms the answer mates in exactly that many moves and that the two other options do not win |
| `score.py` | Writes original music for that puzzle: its own key, chords and melody. No existing songs |
| `scene.js`, `render.mjs` | Draw the reel in 3D and film it |
| `check.py` | Stops a broken video from being posted |
| `youtube.py` | Sign-in, upload and release time. Never posts a puzzle twice |

The encrypted sign-in is on the `yt-login` branch and the list of posted puzzles on `reels-log`. The app and its website are not touched.

Try it on a computer (Node 22, Python with numpy and scipy, ffmpeg, Chrome): `npm ci --prefix reels`, then `node reels/pick.mjs out/story.json`, `python3 reels/score.py out/story.json out/music.wav`, `node reels/render.mjs out/story.json out/reel.mp4 out/music.wav`.

Puzzles: Lichess database (CC0). Fonts: Anton, Inter and Bricolage Grotesque (OFL). 3D: three.js (MIT).
