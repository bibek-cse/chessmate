import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock

import youtube
from sync_shorts import feed


class ScheduleTest(unittest.TestCase):
    def test_retry(self):
        now = datetime(2027, 1, 1, 4, 17, tzinfo=timezone.utc)
        target = youtube.remaining([], now)
        self.assertTrue(5 <= target <= 10)
        row = dict(video='1', made=now.isoformat(), visibility='public')
        log = [row, row, dict(row, video='p', visibility='private'),
               dict(row, video='old', made=(now-timedelta(days=1)).isoformat())]
        self.assertEqual(youtube.remaining(log, now+timedelta(hours=8)), target-1)
        self.assertEqual(youtube.remaining([dict(row, video=str(i)) for i in range(target)], now), 0)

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


if __name__ == '__main__':
    unittest.main()
