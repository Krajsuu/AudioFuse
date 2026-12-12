import unittest
from unittest import mock

from pipeline import live_source
from pipeline.live_source import SourceRejected, validate_url, _playlist_uris


def fake_dns(*ips):
    return lambda host, port, type=0: [(2, 1, 6, "", (ip, port)) for ip in ips]


class ValidateUrlTest(unittest.TestCase):
    def test_rejects_non_http_schemes(self):
        for url in ("file:///etc/passwd", "ftp://example.com/a.mp3", "rtmp://x/y", "gopher://a", "", "example.com/a"):
            with self.assertRaises(SourceRejected, msg=url):
                validate_url(url)

    def test_rejects_private_and_special_addresses(self):
        for url in ("http://127.0.0.1:8080/x", "http://10.1.2.3/stream", "http://169.254.169.254/latest/meta-data",
                    "http://192.168.0.10/", "http://172.16.5.5/", "http://[::1]/", "http://0.0.0.0/",
                    "http://224.0.0.1/", "http://100.64.0.1/", "http://[::ffff:127.0.0.1]/", "http://localhost/"):
            with self.assertRaises(SourceRejected, msg=url):
                validate_url(url)

    def test_rejects_host_resolving_to_private_address(self):
        with mock.patch("socket.getaddrinfo", fake_dns("93.184.216.34", "10.0.0.5")):
            with self.assertRaises(SourceRejected):
                validate_url("https://rebind.example/stream.m3u8")

    def test_accepts_public_address(self):
        with mock.patch("socket.getaddrinfo", fake_dns("93.184.216.34")):
            parts = validate_url("https://radio.example/live.aac")
        self.assertEqual(parts.hostname, "radio.example")

    def test_rejects_credentials_in_url(self):
        with mock.patch("socket.getaddrinfo", fake_dns("93.184.216.34")):
            with self.assertRaises(SourceRejected):
                validate_url("http://user:pass@radio.example/")

    def test_playlist_uris_resolved_against_base(self):
        text = "#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI=\"https://keys.example/k\"\n#EXTINF:10,\nmedia_1.aac\nhttp://10.0.0.1/evil.aac\n"
        uris = _playlist_uris("https://radio.example/live/chunklist.m3u8", text)
        self.assertEqual(uris, ["https://keys.example/k", "https://radio.example/live/media_1.aac", "http://10.0.0.1/evil.aac"])

    def test_ffmpeg_command_has_protocol_whitelist(self):
        cmd = live_source.ffmpeg_command("https://radio.example/a")
        self.assertIn("-protocol_whitelist", cmd)
        self.assertEqual(cmd[cmd.index("-protocol_whitelist") + 1], "http,https,tls,tcp,hls,crypto")
        self.assertIn("-re", cmd)


if __name__ == "__main__":
    unittest.main()
