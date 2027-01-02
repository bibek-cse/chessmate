# Daily chess reels

Every day GitHub targets 7 to 12 new puzzle reels (1080 × 1920, about 42–50 seconds each) and posts them to [@ChessMateAI](https://www.youtube.com/@ChessMateAI). It is free: everything runs in GitHub Actions.

The default `"edit": "predict"` is 25 to 33 seconds long. It opens on a close-up of the king with two lines of big text, flies back to the whole board and lands the three options, so there is something new to see about every second. The five-second timer runs from 3.5 to 8.5 seconds. Both wrong answers follow, then the answer on the music drop, why it works and the longer video to watch. The last second goes back to the first picture with the words "And that's why…", and the music ends on a whole bar, so a replay runs on without a seam. Longer videos open with the best moment of the game before the title card and end the same way. `check.py` refuses a video whose last picture does not run into its first.

With `"edit": "quick"`, the first two moves lead into a freeze-frame question and a rotating 3D piece. The solution lands at 7.4 seconds on the Memory Reboot drop. When the preceding game moves are unavailable or unsupported, the edit labels a hypothetical line and resets the board. A short explanation and ChessMate AI invitation close the clip.

Set `"edit": "quiz"` for the original 3D quiz renderer.

## Videos and their Shorts

Between 06:00 IST and the next 06:00 IST the job publishes 7–12 videos in all (`per_day`), at random times. The number is random and never the same two days in a row. About one in four is a longer 16:9 video (`longer_share`), the rest are Shorts. **Every Short belongs to one of the videos.** It ends with a card that names the video, and its description links it. A Short is never released before its video is public.

| Longer video | Its Shorts |
|---|---|
| **Game analysis** (`analysis.mjs`): a whole real game with the opening, the mistakes, an evaluation bar, the sacrifice, a 10-second question and what to learn | First the story of the sacrifice (`story.mjs`), then other key moments of the same game |
| **Lesson** (`lesson.mjs`): a tactic, mating pattern, quiet idea, endgame or opening | New positions on the same tactic, or traps from the same opening |

- While viewers choose, each option is an arrow on the board with the letter and colour of its card (`choices.js`), so nobody needs to know square names such as e6.
- `long.mjs` picks the next video. Analyses and lessons take turns (`analysis_share`).
- `child.mjs` picks the next Short. The newest video gets its Shorts first (`shorts_per_video`), then whichever video has the fewest, so old videos keep getting new Shorts.
- Games come from `stories.json` (collected from the public databases at [rozim/ChessData](https://github.com/rozim/ChessData)), and every third analysis looks for a newly played game on Lichess. Each game is analysed once.
- Openings and traps are in `openings.mjs`. Stockfish checks every position again before it is used.
- **Make one now:** Actions → Chess reel → Run workflow. Type `analysis`, `fresh`, `opening`, `italian`, `fork` or `any` under *lesson*, or `any` or a YouTube video id under *short_for*.
- **Sound of story Shorts:** `music/story.m4a` comes from an earlier Short on this channel. `story_audio.py` uses its first 32 seconds, where the music returns to its own beginning. The picture follows its beats (`BEAT` in `story.mjs`). YouTube may recognise the music, so look at the Restrictions column in YouTube Studio now and then.
- **A link that can be tapped:** links in a Shorts description cannot. Open the Short in YouTube Studio and set *Related video*.

## 16:9 lessons

About half of the longer videos are lessons of about 3 to 4 minutes. They use the look of the predict Shorts: the app's blue board and pieces, a moving camera, glowing squares and A/B/C cards.

Each lesson teaches one tactic from `motifs.mjs` and follows the same steps.

1. A position with three moves and a **10-second timer**.
2. Both wrong answers are played out, then the solution move by move, with a 5-second stop in the middle.
3. The idea behind the tactic, three signs to spot it and one tip.
4. A second position with the same tactic as a test, with another 10-second timer.

Lessons rotate through tactics, mating patterns, hidden moves, endgames and openings, and never repeat a position. Stockfish checks that the answer wins and that the two other moves do not. Narration: Diya (Kokoro, voice Emma), taking turns with [your own voice](voice/README.md). Every lesson gets its own title, chapters, tags and thumbnail. YouTube only accepts custom thumbnails after you verify a phone number at [youtube.com/verify](https://www.youtube.com/verify).

- **Make one now:** [Chess reel](https://github.com/bibek-cse/chessmate/actions/workflows/reels.yml) → Run workflow, and type `any` or a tactic such as `fork` under *lesson*.
- **On a computer:** `mkdir -p out && echo '[]' > out/log.json`, then `node reels/lesson.mjs out/story.json out/log.json fork`, `python3 reels/lesson_audio.py out/story.json out/music.wav`, `node reels/render.mjs out/story.json out/lesson.mp4 out/music.wav` and `python3 reels/check.py out/story.json out/lesson.mp4` (needs `pip install kokoro-onnx numpy scipy`).

## Today's Short, for uploading by hand

[Daily edit](https://github.com/bibek-cse/chessmate/actions/workflows/daily-edit.yml) makes one more Short every morning: a puzzle, its answer and an invitation to the channel, in the style of chess edits. **[Open today's page](https://github.com/bibek-cse/chessmate/releases/tag/daily-edit)** to download it and to copy the title and the description. It is never posted by itself.

- The file has no sound, because the song is added in the YouTube app. The picture is cut to Memory Reboot: a bar of hook, two bars to think while the bass is silent, one move on every hit after the drop, and two bars for the channel.
- The prediction bar at the side shows the chance to win at first sight (the engine after one glance, depth 1). At the drop it jumps to the mate in so many moves.
- `edit.mjs` picks a puzzle that was not on the channel yet, `edit_beat.py` reads the beat, `edit-scene.js` draws the film. The colours of the question change from day to day.

## Connect the channel once (5 minutes, on a phone)

1. Open [the Google sign-in client](https://console.cloud.google.com/auth/clients/606702158512-mocj9es3er44cj5s2d661v5erduei0hs.apps.googleusercontent.com?project=chessmate-ai-519420) in the ChessMate AI project. Tap **ⓘ**, then **+ Add secret**, and copy the new `GOCSPX-…` code.
2. [Add a repository secret](https://github.com/bibek-cse/chessmate/settings/secrets/actions/new) named `YT_CLIENT_SECRET` and paste the code there. Never put it in a chat, an issue or a file.
3. Run [Connect YouTube](https://github.com/bibek-cse/chessmate/actions/workflows/connect-youtube.yml). Its log shows a short code. Type it at [google.com/device](https://www.google.com/device), choose **ChessMate AI** and allow. Google may say the app is unverified: tap **Advanced** and continue.

That also puts the banner and the description on the channel. YouTube only lets you change the **profile picture** by hand: use [`brand/profile.png`](brand/profile.png).

From then on it runs by itself. GitHub skips many scheduled runs, so the job asks twice an hour and only fills what is missing from the day's target. To start today's videos at once, choose **daily batch** under Run workflow. Any other channel is refused.

## Settings (`config.json`)

| Setting | Meaning |
|---|---|
| `per_day` | Videos a day, Shorts and longer ones together: `[7, 12]` picks a random number between the two each day, never the same one twice in a row. 12 is the most. `python3 reels/youtube.py count` lists the next two weeks |
| `my_voice` | Your own voice in the longer videos: `mode` is `mix` (turns with Diya), `solo` or `off`. See [voice/README.md](voice/README.md) |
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

**Shorts use more than one track.** Memory Reboot is the default. `"other_music": 0.4` gives two in five Shorts one of the tracks in `music/mix.json` instead, and those take turns: FUNK POWER (energetic), Raya (slow, calm middle, then it comes back), and the sound of two videos by SoloHeroAnimations (heavy) and Kyuto Machi (short and punchy). Each file is an edit: its drop lands on the answer, the camera and the options move on its beat, and the Short ends on a whole bar so that it loops. Story Shorts use only the two full songs. Longer videos always use Memory Reboot. Set 0 to turn this off, or delete a track from `mix.json` if YouTube claims or blocks it. To hear one track, run the workflow by hand and choose it under *music*.

These tracks belong to their artists. YouTube may claim a Short for them, or a creator may ask for it to be removed.

The default in `config.json` is `"music": "memory-reboot"`. It applies to Shorts and lessons. In lessons it plays softly under the narration, and its drop lands on the first answer. The renderer uses `music/memory-reboot.ogg` at its original speed with timed move effects. The clip starts at 3:39.55 in the supplied ultra-slowed edit, so the beat returns at the first winning move. Use a 50-second stereo clip to cover mates in 2 through 5.

YouTube recognises this recording (Content ID). The owner decides what happens to a claimed video: it can stay up, earn money for the owner, or be blocked in some countries. [YouTube blocks claimed Shorts longer than one minute](https://support.google.com/youtube/answer/6013276), so `check.py` refuses reels of 59 seconds or more. Look at the **Restrictions** column in YouTube Studio now and then.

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
