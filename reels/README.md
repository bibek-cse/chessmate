# Daily chess reels

Every day GitHub targets 7 to 12 new puzzle reels (1080 × 1920, about 42–50 seconds each) and posts them to [@ChessMateAI](https://www.youtube.com/@ChessMateAI). It is free: everything runs in GitHub Actions.

The default `"edit": "predict"` introduces the game, shows the full position and presents three choices. The five-second timer runs from 10 to 15 seconds. Both alternatives play from the original position. The rotating piece leads into the answer on the music drop, then the continuation and a wide recap explain the idea.

With `"edit": "quick"`, the first two moves lead into a freeze-frame question and a rotating 3D piece. The solution lands at 7.4 seconds on the Memory Reboot drop. When the preceding game moves are unavailable or unsupported, the edit labels a hypothetical line and resets the board. A short explanation and ChessMate AI invitation close the clip.

Set `"edit": "quiz"` for the original 3D quiz renderer.

## Landscape lessons

The existing scheduled job also renders 2–3 landscape videos per 06:00 IST day. Set `lessons_per_day` independently of the Shorts range. Both formats share one serial queue, public release spacing, channel verification and quota cooldown. The public Shorts feed excludes lessons.

Lessons rotate through openings, tactics, middlegame strategy and endgames. The picker uses unused course positions first, then themed puzzles from the app. Stockfish compares three moves at depth 16. The video uses on-screen explanations, a prediction pause, two alternative lines, a main line and a recap. The supplied Memory Reboot edit crossfades under the lesson.

For a local preview after installing dependencies, run these commands from the repository root.

```sh
mkdir -p out
echo '[]' > out/preview-log.json
node reels/lesson.mjs out/lesson.json out/preview-log.json
python3 reels/lesson_audio.py out/lesson.json out/lesson.wav
node reels/render.mjs out/lesson.json out/lesson.mp4 out/lesson.wav
python3 reels/check.py out/lesson.json out/lesson.mp4
```

## Connect the channel once (5 minutes, on a phone)

1. Open [the Google sign-in client](https://console.cloud.google.com/auth/clients/606702158512-mocj9es3er44cj5s2d661v5erduei0hs.apps.googleusercontent.com?project=chessmate-ai-519420) in the ChessMate AI project. Tap **ⓘ**, then **+ Add secret**, and copy the new `GOCSPX-…` code.
2. [Add a repository secret](https://github.com/bibek-cse/chessmate/settings/secrets/actions/new) named `YT_CLIENT_SECRET` and paste the code there. Never put it in a chat, an issue or a file.
3. Run [Connect YouTube](https://github.com/bibek-cse/chessmate/actions/workflows/connect-youtube.yml). Its log shows a short code. Type it at [google.com/device](https://www.google.com/device), choose **ChessMate AI** and allow. Google may say the app is unverified: tap **Advanced** and continue.

That also puts the banner and the description on the channel. YouTube only lets you change the **profile picture** by hand: use [`brand/profile.png`](brand/profile.png).

From then on it runs by itself. Any other channel is refused.

## Settings (`config.json`)

| Setting | Meaning |
|---|---|
| `per_day` | Reels a day: `[7, 12]` picks a random number between the two each day. 12 is the most |
| `minutes_apart` | The shortest time between two reels |
| `visibility` | `public` (goes live at its scheduled time), `unlisted` or `private` |
| `release_windows_utc` | The publishing day starts at 06:00 IST and ends just before the next 06:00 IST. Scheduled public times count toward that day, including releases queued earlier. Retries fill remaining slots only. |

- **Make one now:** [Chess reel](https://github.com/bibek-cse/chessmate/actions/workflows/reels.yml) → Run workflow. The video is kept on the run's page for 30 days, for example for Instagram.
- **Stop:** open the same page, then ⋯ → Disable workflow.

## Championship challenges

The picker prioritizes unused games from `featured.json`, with an ordinary puzzle between features. Each score ends at the instructional moment. The three last half-moves are the real continuation. The two other choices are hypothetical variations. Use puzzle IDs `istanbul26-rapid-r13` or `istanbul26-blitz-final-g1` for previews. The renderer keeps the king standing and never calls a game continuation a forced mate.

Once the features have run, every third slot checks the public Lichess broadcast feed for a finished game from the last 30 days. It looks for a check followed by a capture, checks the moves with chess.js, asks Stockfish for alternative lines and credits the game. If unavailable, it falls back to the existing puzzle pool. The feed test workflow has no YouTube access.

## Visual rotation

The default `"board": "app"` uses the ChessMate AI blue squares, in-board coordinates and cburnett pieces for prediction and quick edits. Set `"board": "rotate"` to cycle through ten palettes and four piece sets. The legacy 3D quiz uses the rotating designs.

## Music

Scheduled posts include the mixed audio inside the MP4. The mix lowers Memory Reboot during the countdown and restores it for the solution. YouTube's upload API cannot select a Shorts library sound or apply its in-app licensing.

To use the Shorts sound picker, run **Actions → Chess reel → Run workflow → no, export for Shorts Add sound**. Download `reel.mp4` from the run artifact and import it into YouTube Shorts. Tap **Add sound** and search for Memory Reboot or choose a trending track available to your account. The export keeps only the chess effects and does not auto-post. When possible, align the beat with the first move at 27.67 seconds. This manual export does not reserve the puzzle in the automatic upload log.

The default in `config.json` is `"music": "memory-reboot"`. The renderer uses `music/memory-reboot.ogg` at its original speed with timed move effects. The clip starts at 3:39.55 in the supplied ultra-slowed edit, so the beat returns at the first winning move. Use a 50-second stereo clip to cover mates in 2 through 5.

Set `"music": "rotate"` to restore the previous selection. If the clip is missing, the picker also uses this rotation and credits only the selected track.

- **Original music**, written new for each puzzle: `slowed` (deep bass and heavy reverb), `phonk`, `epic` and `piano`.
- **20 licensed tracks** by Kevin MacLeod in `music/`, slowed down. Licence: CC BY 4.0, which allows editing and monetised videos with credit. The credit goes into the description by itself.

Do not add songs from YouTube or from the Shorts sound library here. YouTube licenses those only inside its own app, so a copy in the video file can be claimed or removed. To add a track, use one whose licence allows editing, commercial use and sharing the file, and list it in `music/tracks.json`.

## How it works

| File | Job |
|---|---|
| `pick.mjs` | Picks a mate in 2 to 5 that has not been used. Stockfish confirms the answer mates in exactly that many moves and that the two other options do not win |
| `score.py` | The music, see below |
| `scene.js`, `render.mjs` | Draw the reel in 3D and film it |
| `check.py` | Stops a broken video from being posted |
| `youtube.py` | Sign-in, upload and release time. Never posts a puzzle twice. If YouTube's daily upload limit is reached, the rest of that day is skipped |

The encrypted sign-in is on the `yt-login` branch and the list of posted puzzles on `reels-log`. The app and its website are not touched.

Try it on a computer (Node 22, Python with numpy and scipy, ffmpeg, Chrome): `npm ci --prefix reels`, then `node reels/pick.mjs out/story.json`, `python3 reels/score.py out/story.json out/music.wav`, `node reels/render.mjs out/story.json out/reel.mp4 out/music.wav`.

Puzzles: the app's own set and 5,000 more in `puzzles.json`, all from the Lichess database (CC0). Rotation library: Kevin MacLeod, incompetech.com (CC BY 4.0). Fonts: Anton, Inter and Bricolage Grotesque (OFL). 3D: three.js (MIT).
