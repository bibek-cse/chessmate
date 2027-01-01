import unittest
from datetime import date, datetime, timedelta, timezone
from unittest.mock import MagicMock

import youtube
from sync_shorts import feed


class ScheduleTest(unittest.TestCase):
    def test_daily_number(self):
        days = [date(2027, 1, 1)+timedelta(days=i) for i in range(365)]
        n = [youtube.count(d) for d in days]
        self.assertEqual(set(n), set(range(7, 13)))
        self.assertTrue(all(a != b for a, b in zip(n, n[1:])))
        self.assertTrue(all(40 < n.count(x) < 85 for x in range(7, 13)))       # every number gets its turn
        self.assertEqual({youtube.longer(x) for x in n}, {2, 3})

    def test_retry(self):
        now = datetime(2027, 1, 1, 4, 17, tzinfo=timezone.utc)
        both = lambda log, t: len(youtube.batch(log, t))
        target = both([], now)
        self.assertEqual(target, youtube.count(date(2027, 1, 1)))
        row = dict(video='1', made=now.isoformat(), visibility='public')
        log = [row, row, dict(row, video='p', visibility='private'),
               dict(row, video='old', made=(now-timedelta(days=1)).isoformat())]
        self.assertEqual(both(log, now+timedelta(hours=8)), target-1)
        full = [dict(row, video=str(i), kind='lesson' if i < youtube.longer(target) else 'short') for i in range(target)]
        self.assertEqual(both(full, now), 0)

    def test_reset_and_prebooked_releases(self):
        start = datetime(2027, 1, 2, 0, 30, tzinfo=timezone.utc)          # 06:00 IST
        before = start - timedelta(seconds=1)
        self.assertEqual(youtube.cycle(before), start-timedelta(days=1))
        self.assertEqual(youtube.cycle(start), start)
        row = dict(video='v', made=before.isoformat(), public_at=start.isoformat(), visibility='public')
        self.assertEqual(youtube.remaining([row], before), youtube.remaining([], before))
        self.assertEqual(youtube.remaining([row], start), youtube.remaining([], start)-1)
        self.assertIsNone(youtube.release([], before, scheduled=True))

    def test_upload_limit(self):
        t = datetime(2027, 1, 1, 17, 36, tzinfo=timezone.utc)
        h = lambda x: t+timedelta(hours=x)
        log = [dict(video=str(i), made=h(x).isoformat()) for i, x in enumerate((-30, -20, -1))]
        self.assertTrue(youtube.room(log, None, h(1)))
        self.assertFalse(youtube.room(log, t, h(3)))
        self.assertTrue(youtube.room(log, t, h(4.1)))                                        # the one from 20 hours before has expired
        self.assertFalse(youtube.room(log+[dict(video='n', made=h(4.2).isoformat())], t, h(5)))   # and its place is used again
        self.assertTrue(youtube.room(log, t, h(24)))

    def test_days(self):
        import random
        rng = random.Random(52)
        log, minutes = [], set()
        for i in range(120):
            start = datetime(2027, 1, 1, 0, 30, tzinfo=timezone.utc)+timedelta(days=i)
            jobs = youtube.batch(log, start)
            self.assertEqual(len(jobs), youtube.count(start.date()))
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
                minutes.add(t.minute)
                log.append(dict(video=str(len(log)),kind=kind,public_at=t.isoformat(),visibility='public'))
            self.assertEqual(youtube.batch(log, now), [])
        self.assertGreater(len(minutes), 50)                                     # random minutes, not every hour on the dot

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
