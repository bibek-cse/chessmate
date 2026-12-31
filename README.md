<div align="center">

<img src="icons/crown.svg" width="92" alt="ChessMate AI crown logo">

# ChessMate AI

**Chess puzzles that fit you.** The AI coach finds your weak spots and picks every next puzzle and game, from 500 to 3000+.

[![Open the app](https://img.shields.io/badge/OPEN%20THE%20APP-F0BE4E?style=for-the-badge&labelColor=202A3B)](https://bibek-cse.github.io/chessmate/)

![Free](https://img.shields.io/badge/free-no%20ads-F0BE4E?style=flat-square&labelColor=202A3B)
![Offline](https://img.shields.io/badge/works-offline-7088AB?style=flat-square&labelColor=202A3B)
![Engine](https://img.shields.io/badge/engine-Stockfish%2019-7088AB?style=flat-square&labelColor=202A3B)
![Private](https://img.shields.io/badge/account-not%20needed-7088AB?style=flat-square&labelColor=202A3B)

</div>

<table align="center"><tr>
<td align="center"><img src="docs/screen-home.png" width="230" alt="Home with the next puzzle on the board"><br><sub><b>Puzzles</b>: the next one, picked for you</sub></td>
<td align="center"><img src="docs/screen-puzzle.png" width="230" alt="Puzzle with the coach's explanation"><br><sub>Every miss is <b>explained</b> from engine facts</sub></td>
<td align="center"><img src="docs/screen-play.png" width="230" alt="Play: opening, middlegame, endgame"><br><sub><b>Play</b>: opening, middlegame, endgame</sub></td>
</tr></table>

<div align="center">

### 📱 Scan to play

<img src="docs/qr.png" width="200" alt="QR code for https://bibek-cse.github.io/chessmate/">

**[bibek-cse.github.io/chessmate](https://bibek-cse.github.io/chessmate/)** · no store, no sign-up

</div>

---

## 🎬 A new puzzle reel every day

Follow [**@ChessMateAI on YouTube**](https://www.youtube.com/@ChessMateAI): pick A, B or C before the timer ends, then watch the mate. This repository makes and posts the reels by itself, see [reels/README.md](reels/README.md).

## 🧠 The coach (agentic, on your device)

The coach is a loop: **watch → learn → plan → act → watch again**.

1. **It learns you.** Every attempt updates a small Bayesian model with 14 skills (forks, quiet moves, defence, long calculation, "resisting the obvious move"…). Before each puzzle it predicts your chance of solving it.
2. **It picks hard combinations for *you*.** Choose *Comfortable* (~75%), *Hard* (~55%) or *Very hard* (~35%). It searches 7,415 rated Lichess puzzles (400–3000+, stored in the app) plus the ones it downloads.
3. **Stockfish measures the difficulty.** For every built-in puzzle the engine recorded how deep it must search before it finds the solution, and whether a tempting first move is a trap.
4. **It is always on.** There is nothing to start: press Solve and it picks the next puzzle, switching between your weakest skill and a hard combination. After a miss you get the same idea in an easier position, and the missed puzzle returns after 1, 3, 7, 16 and 35 days. Two misses in a row: easier puzzles and a lesson. Three clean solves: harder ones. Every ten puzzles it suggests a game.
5. **It uses your own games.** Your worst mistakes from the Play section become puzzles, if there was one clearly best move.

**Ask about a position** (More → Ask) uses tools: check the threat, check a move, show the idea, show the best lines, make it harder or easier.

### Phone AI (optional)

You can switch on a small language model that runs in the browser: Chrome's built-in model on desktop, or a downloaded Qwen model through WebGPU ([WebLLM](https://github.com/mlc-ai/web-llm)). It words the explanations, and answers free questions by calling the tools above.

Small models invent chess moves, so the app shows AI text **only if every move in it also appears in the engine's facts**. Otherwise you get the checked explanation. Nothing is sent to a server.

## 🎯 On-board coach (like chess.com)

- **Move icons on the board:** each move gets a badge on its square:
  - <b>!!</b> Brilliant (a good sacrifice) · <b>!</b> Great (the only good move) · <b>★</b> Best · 👍 Excellent · ✓ Good · 📖 Book (a known opening line)
  - <b>?!</b> Inaccuracy · <b>?</b> Mistake · <b>??</b> Blunder
- **Safe-square guide:** tap a piece and its target squares turn **green** (safe), **amber** (risky) or **red** (loses material or the game), based on a Stockfish check of every legal move. Your pieces that can be won get a red outline.
- **Clock:** play it out with 3+2, 5+3 or 10+5, or with no clock. The engine has to manage its time too.
- **Undo** takes back your last move together with the engine's reply.
- **Built for phones:** pieces glide between squares, follow your finger when you drag, and each move gives a short vibration and click sound.

## ⚡ Two sections

| | |
|---|---|
| ♞ **Puzzles** | The next puzzle for your level, by difficulty and theme, and missed puzzles. Tap your rating for your progress, then tap a skill to train it. |
| ⚔ **Play** | **Opening:** 45 main lines, as White or Black. **Middlegame:** real positions near your rating, by type (attack, defend, equal, win a won game). **Endgame:** pawns, rooks, bishops, knights, queens. The app recommends the part you play least accurately. The opponent has its own strength in each part and gets stronger when you win. Lessons and master games are here too. |

## 📈 The stage ladder

| Stage | Name | Rating | Typical puzzles |
|:-:|---|---|---|
| 1 | Pawn | 500–899 | Hanging pieces, mate in 1, simple forks |
| 2 | Knight | 900–1299 | Pins, skewers, mate in 2 |
| 3 | Bishop | 1300–1699 | Discovered attacks, deflection, basic endgames |
| 4 | Rook | 1700–2099 | Quiet moves, sacrifices, rook endgames |
| 5 | Queen | 2100–2499 | Long calculation, defence, zugzwang |
| 6 | King · GM | 2500+ | Master-game combinations, deep lines |

Your rating moves after every rated puzzle, so you climb or drop stages automatically. It is a *puzzle* rating: it is not the same as a FIDE or online game rating.

## 📲 Install in 30 seconds

| Android (Chrome) | iPhone / iPad (Safari) | Desktop |
|---|---|---|
| Scan the QR code | Scan the QR code | Open the link |
| Settings → **Install ChessMate AI** | Share → **Add to Home Screen** | Install icon in the address bar |
| Works offline after the first visit | Same | Same |

## 🔌 Online + offline

| Works offline | Needs internet (then cached) |
|---|---|
| The coach, 7,415 built-in puzzles, all three Play parts, lessons, classic games, the phone AI once downloaded, Stockfish on your phone, your progress | New puzzles, elite events, Chess.com GM games, Lichess cloud analysis |

By default, analysis asks the **Lichess cloud** first (it costs your phone almost nothing). If the position isn't in the cloud, Stockfish runs **on the phone** instead. You can choose *Auto / Cloud / Phone* in Settings.

## 🛠 Run or host it yourself

```bash
git clone https://github.com/bibek-cse/chessmate.git
cd chessmate
python3 -m http.server 8080        # open http://localhost:8080
```

No build step and no framework. Run the checks with `node --test tests/*.test.mjs`. To host it free, see **[GITHUB_UPLOAD.md](GITHUB_UPLOAD.md)**.

<details><summary><b>Files</b></summary>

| Path | What it does |
|---|---|
| `js/app.js` | The two sections, puzzle flow, games, settings |
| `js/coach.js` | The agent: skill model, puzzle choice, spaced repetition, question loop |
| `js/gameplay.js` | Opening / middlegame / endgame positions, accuracy per part, adaptive opponent |
| `js/llm.js`, `js/llm-worker.js`, `vendor/web-llm.js` | Optional on-device language model (WebLLM 0.2.89, Apache-2.0) |
| `data/pack.json`, `tools/build-pack.mjs` | 7,415 rated puzzles with engine measurements, and the script that builds them |
| `js/puzzles.js` | Lichess + Chess.com fetch, offline queue, stages, rating |
| `js/lessons.js` | The textbook (17 engine-checked lessons) |
| `js/classics.js` | 6 classic games (each checked move by move) |
| `js/engine.js` | Lichess cloud eval → Stockfish on the phone |
| `js/util.js`, `js/game.js` | Move icons (brilliant … blunder), safety checks, game analysis, PGN |
| `js/book.js` | Offline opening book (45 main lines) for 📖 book moves |
| `js/board.js`, `js/chess.js` | Animated touch board: drag, badges, guide colours; chess rules |
| `engine/` | Stockfish 19 lite (WebAssembly) |
| `js/version.js` | App version and the offline file list (change the version on every update) |
| `sw.js`, `manifest.webmanifest` | Offline cache, install |
| `css/app.css`, `js/icons.js`, `fonts/` | Look: colours, icons, Bricolage Grotesque and Instrument Sans (OFL) |
| `tests/` | Automatic checks |

</details>

<details><summary><b>Good to know</b></summary>

- The app cannot promise a title. Reaching master level also takes serious games, opening work and usually a human coach.
- Chess.com puzzles have no rating, so they are unrated practice.
- Lichess allows one request at a time. If it says "slow down", the app waits a minute.
- Stockfish runs in its *lite* build so phones stay cool. It is still far stronger than any human.
- Progress is stored only on your device. There are no accounts and no tracking. Use Settings → **Back up** before you change phones.

</details>

## 🙏 Credits

Puzzles: [Lichess database](https://database.lichess.org/#puzzles) (CC0; the built-in selection was sampled by [statico/chess-puzzles](https://github.com/statico/chess-puzzles)) and the [Chess.com public API](https://www.chess.com/news/view/published-data-api) · Engine: [Stockfish](https://github.com/official-stockfish/Stockfish) (GPLv3) via [stockfish.js](https://github.com/nmrugg/stockfish.js) · Rules: [chess.js](https://github.com/jhlywa/chess.js) (BSD-2) · Pieces: cburnett (CC BY-SA 3.0). Lessons were written for this app. Classic game scores are public domain.

<div align="center"><br><img src="icons/crown.svg" width="34" alt=""><br><b>Made by <a href="https://github.com/bibek-cse">Bibek</a></b>. If a puzzle beat you, ⭐ the repo and try again.</div>
