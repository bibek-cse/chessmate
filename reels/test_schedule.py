import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock

import youtube
from sync_shorts import feed


class ScheduleTest(unittest.TestCase):
    def test_retry(self):
        now = datetime(2027, 1, 1, 4, 17, tzinfo=timezone.utc)
        target = youtube.remaining([], now)
        self.assertTrue(7 <= target <= 12)
        row = dict(video='1', made=now.isoformat(), visibility='public')
        log = [row, row, dict(row, video='p', visibility='private'),
               dict(row, video='old', made=(now-timedelta(days=1)).isoformat())]
        self.assertEqual(youtube.remaining(log, now+timedelta(hours=8)), target-1)
        self.assertEqual(youtube.remaining([dict(row, video=str(i)) for i in range(target)], now), 0)

    def test_reset_and_prebooked_releases(self):
        start = datetime(2027, 1, 2, 0, 30, tzinfo=timezone.utc)
        before = start - timedelta(seconds=1)
        self.assertEqual(youtube.cycle(before), start-timedelta(days=1))
        self.assertEqual(youtube.cycle(start), start)
        row = dict(video='v', made=before.isoformat(), public_at=start.isoformat(), visibility='public')
        self.assertEqual(youtube.remaining([row], before), youtube.remaining([], before))
        self.assertEqual(youtube.remaining([row], start), youtube.remaining([], start)-1)
        self.assertIsNone(youtube.release([], before, scheduled=True))

    def test_automated_days(self):
        import random
        rng = random.Random(42)
        log, targets = [], set()
        for i in range(60):
            start = datetime(2027, 1, 1, 0, 30, tzinfo=timezone.utc)+timedelta(days=i)
            target = youtube.remaining(log, start)
            targets.add(target)
            for j in range(target):
                now = start+timedelta(minutes=15+8*j)
                t = youtube.release(log, now, rng, scheduled=True)
                self.assertTrue(now+timedelta(minutes=30)<t<start+timedelta(days=1))
                self.assertTrue(all(abs(t-youtube.public_time(r))>=timedelta(hours=1) for r in log))
                log.append(dict(video=str(len(log)), public_at=t.isoformat(), visibility='public'))
            self.assertIsNone(youtube.release(log, now, rng, scheduled=True))
        self.assertEqual(targets,set(range(7,13)))

    def test_mixed_schedule(self):
        import random
        rng = random.Random(52)
        log = []
        for i in range(30):
            start = datetime(2027, 1, 1, 0, 30, tzinfo=timezone.utc)+timedelta(days=i)
            jobs = youtube.batch(log, start)
            self.assertIn(sum(j.startswith('lesson-') for j in jobs), (3,4))
            self.assertIn(sum(j.startswith('short-') for j in jobs), range(7,13))
            self.assertEqual(jobs[0], 'lesson-1')
            parent=None
            for j,job in enumerate(jobs):
                kind='lesson' if job.startswith('lesson-') else 'short'
                now=start+timedelta(minutes=20+10*j)
                t=youtube.release(log, now, rng, scheduled=True, kind=kind, after=parent if kind=='short' else None)
                self.assertIsNotNone(t, (i,j,jobs))
                self.assertTrue(now<t<start+timedelta(days=1))
                if kind=='lesson': parent=t
                else: self.assertGreaterEqual(t, parent+timedelta(hours=1))      # a Short never points to a video that is not public yet
                self.assertTrue(all(abs(t-youtube.public_time(r))>=timedelta(hours=1) for r in log))
                log.append(dict(video=str(len(log)),kind=kind,public_at=t.isoformat(),visibility='public'))
            self.assertEqual(youtube.batch(log, now), [])

    def test_channel_shorts(self):
        api = MagicMock()
        owner = dict(id='channel', contentDetails=dict(relatedPlaylists=dict(uploads='playlist')))
        api.channels.return_value.list.return_value.execute.return_value = {'items':[owner]}
        cases = [('public', True, '#shorts', 'PT45S'), ('private', True, '#shorts', 'PT1M'),
                 ('public', False, '#Shorts', 'PT1M'), ('public', True, '', 'PT45S'),
                 ('public', True, '#shorts', 'PT4M'), ('public', True, '', 'PT50S')]
        api.playlistItems.return_value.list.return_value.execute.return_value = {
            'items':[dict(contentDetails=dict(videoId=str(i))) for i in range(len(cases))]}
        api.videos.return_value.list.return_value.execute.return_value = {'items':[
            dict(id=str(i), snippet=dict(channelId='channel', title=title, publishedAt='2027-01-01'),
                 status=dict(privacyStatus=privacy, embeddable=embed, uploadStatus='processed'),
                 contentDetails=dict(duration=duration)) for i,(privacy,embed,title,duration) in enumerate(cases)]}
        self.assertEqual([x['id'] for x in feed(api,[{'video':'5'}])], ['0','5'])
        self.assertEqual(feed(api,[{'video':'0','kind':'lesson'},{'video':'5','kind':'lesson'}]), [])


if __name__ == '__main__':
    unittest.main()
