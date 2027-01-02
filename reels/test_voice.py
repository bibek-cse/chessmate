"""python3 reels/test_voice.py   Who speaks when, and what happens when the cloned voice is missing or fails. No model is needed."""
import contextlib, importlib.util, io, os, subprocess, sys, unittest
from pathlib import Path
from unittest import mock
import numpy as np
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from voice import own
import lesson_audio, youtube

EVENTS = [dict(ch="a", say="1"), dict(say="2"), dict(ch="b", say="3"), dict(count=5), dict(say="4"), dict(ch="c", say="5"), dict(ch="d", say="6"), dict(say="7"), dict(say="8")]
tone = lambda g: np.sin(np.arange(48000)/20)*g


class Voices(unittest.TestCase):
    def test_turns(self):
        self.assertEqual(own.mine(EVENTS, "mix"), [0, 1, 5, 7, 8])      # chapters a and c, then the last two lines
        self.assertEqual(own.mine(EVENTS, "solo"), [0, 1, 2, 4, 5, 6, 7, 8])
        self.assertEqual(own.mine(EVENTS, "off"), [])

    def test_secret(self):
        self.assertEqual(own.unpack("NIS1:4:ab\ncd "), ("abcd", ""))
        for cut in ("NIS1:4:ab", "NIS1:4", "NIS1:", "NIS1:4:abcdabcd"):
            self.assertEqual(own.unpack(cut)[0], ""); self.assertIn("characters", own.unpack(cut)[1])
        code = "import os; from voice import own; print(own.SAMPLE, 'VOICE_REFERENCE' in os.environ)"
        out = subprocess.run([sys.executable, "-c", code], cwd=HERE, env=dict(os.environ, VOICE_REFERENCE="abc"), capture_output=True, text=True).stdout
        self.assertEqual(out.split(), ["abc", "False"])

    def test_keys_stay_out_of_the_model(self):
        seen = {}
        def run(*a, **k): seen.update(k["env"]); return mock.Mock(returncode=1)
        with mock.patch.dict(os.environ, GH_TOKEN="x", YT_CLIENT_SECRET="y"), mock.patch.object(own.subprocess, "run", run), self.assertRaises(RuntimeError):
            own.clone(["Hello."])
        self.assertTrue(seen); self.assertFalse({"GH_TOKEN", "YT_CLIENT_SECRET", "VOICE_REFERENCE"} & set(seen))

    def test_diya_steps_in(self):
        story = dict(events=EVENTS)
        self.assertEqual(own.cast(story), {})                            # no sample
        with mock.patch.object(own, "SAMPLE", "abc"):
            with mock.patch.object(own, "clone", side_effect=RuntimeError), contextlib.redirect_stdout(io.StringIO()): self.assertEqual(own.cast(story), {})
            with mock.patch.object(own, "clone", lambda lines: {t: tone(.1) for t in lines if t != "5"}): self.assertEqual(sorted(own.cast(story)), [0, 1, 7, 8])

    def test_timing_loudness_and_credit(self):
        story, mine = dict(events=[dict(e) for e in EVENTS], fps=30, t={}), {0: tone(.02), 1: tone(.9)}
        voices = own.match(lesson_audio.timing(story, lambda text: tone(.2), mine), mine)
        levels = [own.level(a) for _, a, _ in voices]
        self.assertEqual(len(voices), 8); self.assertLess(max(levels)-min(levels), .001)
        self.assertEqual([own.credit(mine, 8), own.credit({}, 8), own.credit(mine, 2)], ["Diya and ChessMate AI", "Diya", "ChessMate AI"])

    def test_declared_on_youtube(self):
        yt = dict(title="t", description="d", tags=[])
        self.assertTrue(youtube.body(dict(yt=yt, own_voice=3), "public")["status"]["containsSyntheticMedia"])
        self.assertNotIn("containsSyntheticMedia", youtube.body(dict(yt=yt, own_voice=0), "public")["status"])

    @unittest.skipUnless(importlib.util.find_spec("num2words"), "needs num2words")
    def test_squares(self):
        from voice import spell
        self.assertEqual(spell.words("Knight to e5, check. Rook on A7."), "Knight to E five, check. Rook on A seven.")
        self.assertEqual(spell.letters("Queen to c5"), spell.letters("queen to C5"))


if __name__ == "__main__":
    unittest.main()
