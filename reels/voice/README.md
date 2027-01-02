# Your own voice in the longer videos

Lessons and game analyses are read by two people: Diya and you. The speaker changes with every chapter. You open the video and say goodbye. Shorts have music and no narration, so nothing changes there.

It is the same clone as in [NewsInShorts](https://github.com/bibek-cse/NewsInShorts/blob/main/docs/MY-VOICE.md): same sample, same model, same checks.

## Switch it on

1. [Add a repository secret](https://github.com/bibek-cse/chessmate/settings/secrets/actions/new). Name: `VOICE_REFERENCE`. Value: the whole text that starts with `NIS1:`, the same as in NewsInShorts.
2. **Listen first.** [Chess reel](https://github.com/bibek-cse/chessmate/actions/workflows/reels.yml) → Run workflow, type `fork` under *lesson* and leave *Post to YouTube* on "no, only make the video". The video is on the run's page.

Without the secret Diya reads everything. To change who speaks, set `mode` under `my_voice` in [config.json](../config.json) to `mix`, `solo` or `off`. To remove the voice, delete the secret.

## How the voice is protected

- This repository is public, so the sample is never in it. It is only in the secret, which GitHub encrypts and never shows again. Anyone with write access could use it, so give that only to people you would trust with your voice.
- The model refuses a sample without a [Perth](https://github.com/resemble-ai/Perth) watermark, and every line it makes carries one. It is still readable in the finished video with the music. In a test with a stand-in voice the marked lines scored 0.48 to 1.00 and Diya's 0 to 0.27.
- Each line also gets an [AudioSeal](https://github.com/facebookresearch/audioseal) mark with this channel's number, `0xC4E5`. That one can only be read in the clean line: the music hides it.
- The model runs in its own environment and gets none of the YouTube or GitHub keys.

A watermark shows that a recording came from here. It does not stop someone from cloning your voice from a published video.

## Good to know

- Each line is compared with the sample, and a speech recogniser writes down what it hears. After three bad tries Diya reads that line. Cloning stops after 40 minutes (`minutes`), and Diya reads the rest.
- The description says "Voice by Diya and ChessMate AI". Your name is not used.
- Videos with your voice are marked as altered or synthetic content on YouTube, as in NewsInShorts.
- The cloning model is [Chatterbox Multilingual V3](https://github.com/resemble-ai/chatterbox) (MIT).
