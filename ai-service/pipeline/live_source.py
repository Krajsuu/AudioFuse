import asyncio
import http.client
import ipaddress
import logging
import os
import socket
import urllib.error
import urllib.parse
import urllib.request

import numpy as np
from scipy import signal

logger = logging.getLogger(__name__)

LIVE_MAX_SECONDS = int(os.getenv("LIVE_MAX_SECONDS", "1800"))
LIVE_MAX_SESSIONS = int(os.getenv("LIVE_MAX_SESSIONS", "2"))
LIVE_FIRST_AUDIO_TIMEOUT = float(os.getenv("LIVE_FIRST_AUDIO_TIMEOUT", "20"))
LIVE_STALL_TIMEOUT = float(os.getenv("LIVE_STALL_TIMEOUT", "20"))
LIVE_ALLOW_PRIVATE = os.getenv("LIVE_ALLOW_PRIVATE", "0") == "1"
FFMPEG_BIN = os.getenv("FFMPEG_BIN", "ffmpeg")

SAMPLE_RATE = 16000
BYTES_PER_SECOND = SAMPLE_RATE * 2
OUT_SAMPLE_RATE = int(os.getenv("LIVE_OUTPUT_RATE", "48000"))
OUT_CHANNELS = int(os.getenv("LIVE_OUTPUT_CHANNELS", "2"))
if OUT_SAMPLE_RATE % SAMPLE_RATE or OUT_CHANNELS not in (1, 2):
    raise ValueError("LIVE_OUTPUT_RATE musi być wielokrotnością 16000, LIVE_OUTPUT_CHANNELS = 1 albo 2")
DECIMATION = OUT_SAMPLE_RATE // SAMPLE_RATE
OUT_FRAME_BYTES = OUT_CHANNELS * 2
OUT_BYTES_PER_SECOND = OUT_SAMPLE_RATE * OUT_FRAME_BYTES
CHUNK_BYTES = OUT_BYTES_PER_SECOND // 10
PROTOCOL_WHITELIST = "http,https,tls,tcp,hls,crypto"
MAX_REDIRECTS = 5
PREFLIGHT_TIMEOUT = 8
USER_AGENT = "AudioFuse/1.0 (live moderation)"


class SourceRejected(ValueError):
    pass


class SourceUnavailable(RuntimeError):
    pass


def _ip_is_public(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped is not None:
        ip = ip.ipv4_mapped
    return not (ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_multicast
                or ip.is_reserved or ip.is_unspecified or not ip.is_global)


def validate_url(url: str) -> urllib.parse.SplitResult:
    if not url or len(url) > 2048:
        raise SourceRejected("Podaj adres strumienia (maks. 2048 znaków)")
    parts = urllib.parse.urlsplit(url.strip())
    if parts.scheme not in ("http", "https"):
        raise SourceRejected("Dozwolone są tylko adresy http:// i https://")
    host = parts.hostname
    if not host:
        raise SourceRejected("Adres nie zawiera nazwy hosta")
    if parts.username or parts.password:
        raise SourceRejected("Adres z danymi logowania nie jest obsługiwany")
    try:
        port = parts.port or (443 if parts.scheme == "https" else 80)
    except ValueError:
        raise SourceRejected("Nieprawidłowy port w adresie")

    try:
        infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except socket.gaierror:
        raise SourceRejected(f"Nie można rozwiązać nazwy hosta: {host}")
    addresses = {ipaddress.ip_address(info[4][0].split("%")[0]) for info in infos}
    if not addresses:
        raise SourceRejected(f"Nie można rozwiązać nazwy hosta: {host}")
    if not LIVE_ALLOW_PRIVATE:
        blocked = [str(a) for a in addresses if not _ip_is_public(a)]
        if blocked:
            raise SourceRejected(f"Adres wskazuje na sieć prywatną lub zastrzeżoną ({', '.join(sorted(blocked))})")
    return parts


class _CheckedRedirect(urllib.request.HTTPRedirectHandler):
    max_redirections = MAX_REDIRECTS

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        validate_url(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


_opener = urllib.request.build_opener(_CheckedRedirect())


def _playlist_uris(base_url: str, text: str) -> list[str]:
    uris = []
    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue
        if line.startswith("#"):
            if 'URI="' in line:
                uris.append(line.split('URI="', 1)[1].split('"', 1)[0])
            continue
        uris.append(line)
    return [urllib.parse.urljoin(base_url, u) for u in uris]


def preflight(url: str) -> str:
    validate_url(url)
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Icy-MetaData": "0"})
    try:
        with _opener.open(req, timeout=PREFLIGHT_TIMEOUT) as resp:
            final_url = resp.geturl()
            ctype = (resp.headers.get("Content-Type") or "").lower()
            head = resp.read(4096)
            is_playlist = head.lstrip().startswith(b"#EXTM3U") or "mpegurl" in ctype
            if is_playlist:
                body = head + resp.read(256 * 1024)
    except SourceRejected:
        raise
    except http.client.BadStatusLine as e:
        if str(e).startswith("ICY 200"):
            return url
        raise SourceUnavailable(f"Serwer strumienia zwrócił nieprawidłową odpowiedź: {str(e).strip()[:80]}")
    except urllib.error.HTTPError as e:
        raise SourceUnavailable(f"Serwer strumienia zwrócił błąd HTTP {e.code}")
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        reason = getattr(e, "reason", e)
        raise SourceUnavailable(f"Nie można połączyć się ze strumieniem: {reason}")

    if final_url != url:
        validate_url(final_url)
    if ctype.startswith(("text/html", "application/json", "image/")):
        raise SourceUnavailable(f"Adres nie wskazuje na strumień audio (Content-Type: {ctype})")
    if is_playlist:
        hosts_checked = {urllib.parse.urlsplit(final_url).hostname}
        for uri in _playlist_uris(final_url, body.decode("utf-8", "replace")):
            parts = urllib.parse.urlsplit(uri)
            if parts.hostname in hosts_checked:
                if parts.scheme not in ("http", "https"):
                    raise SourceRejected("Playlista zawiera niedozwolony schemat adresu")
                continue
            validate_url(uri)
            hosts_checked.add(parts.hostname)
    return final_url


def ffmpeg_command(url: str) -> list[str]:
    return [
        FFMPEG_BIN, "-hide_banner", "-loglevel", "error", "-nostdin",
        "-protocol_whitelist", PROTOCOL_WHITELIST,
        "-user_agent", USER_AGENT,
        "-rw_timeout", str(int(LIVE_STALL_TIMEOUT * 1_000_000)),
        "-re",
        "-i", url,
        "-vn", "-sn", "-dn",
        "-ac", str(OUT_CHANNELS), "-ar", str(OUT_SAMPLE_RATE),
        "-f", "s16le", "pipe:1",
    ]


class Downsampler:
    def __init__(self):
        self.sos = signal.butter(8, 7600, btype="low", fs=OUT_SAMPLE_RATE, output="sos")
        self.zi = np.zeros((self.sos.shape[0], 2))
        self.phase = 0

    def process(self, pcm: bytes) -> bytes:
        frames = np.frombuffer(pcm, dtype=np.int16).astype(np.float32).reshape(-1, OUT_CHANNELS).mean(axis=1)
        if DECIMATION > 1:
            frames, self.zi = signal.sosfilt(self.sos, frames, zi=self.zi)
            picked = frames[self.phase::DECIMATION]
            self.phase = (self.phase - len(frames)) % DECIMATION
            frames = picked
        return np.clip(np.round(frames), -32768, 32767).astype(np.int16).tobytes()


def out_bytes_for(analysis_bytes: int) -> int:
    return (analysis_bytes // 2) * DECIMATION * OUT_FRAME_BYTES


def mute_pcm(pcm: bytearray, start_s: float, end_s: float, pad_s: float, fade_s: float = 0.01):
    total = len(pcm) // OUT_FRAME_BYTES
    a = max(0, int((start_s - pad_s) * OUT_SAMPLE_RATE))
    b = min(total, int((end_s + pad_s) * OUT_SAMPLE_RATE))
    if b <= a:
        return
    samples = np.frombuffer(pcm, dtype=np.int16).reshape(-1, OUT_CHANNELS).copy()
    fade = int(fade_s * OUT_SAMPLE_RATE)
    fa = max(0, a - fade)
    if a > fa:
        samples[fa:a] = (samples[fa:a] * np.linspace(1, 0, a - fa)[:, None]).astype(np.int16)
    samples[a:b] = 0
    fb = min(total, b + fade)
    if fb > b:
        samples[b:fb] = (samples[b:fb] * np.linspace(0, 1, fb - b)[:, None]).astype(np.int16)
    pcm[:] = samples.tobytes()


class FfmpegSource:
    def __init__(self, url: str):
        self.url = url
        self.proc: asyncio.subprocess.Process | None = None
        self._stderr_tail = b""
        self._stderr_task: asyncio.Task | None = None

    async def start(self):
        self.proc = await asyncio.create_subprocess_exec(
            *ffmpeg_command(self.url),
            stdin=asyncio.subprocess.DEVNULL,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        self._stderr_task = asyncio.create_task(self._drain_stderr())
        logger.info(f"[live] ffmpeg pid={self.proc.pid} {self.url}")

    async def _drain_stderr(self):
        while True:
            line = await self.proc.stderr.readline()
            if not line:
                return
            self._stderr_tail = (self._stderr_tail + line)[-2000:]
            logger.warning(f"[live] ffmpeg: {line.decode(errors='replace').rstrip()}")

    @property
    def error_text(self) -> str:
        return self._stderr_tail.decode(errors="replace").strip().splitlines()[-1] if self._stderr_tail.strip() else ""

    async def read_chunk(self, timeout: float) -> bytes:
        try:
            return await asyncio.wait_for(self.proc.stdout.readexactly(CHUNK_BYTES), timeout)
        except asyncio.IncompleteReadError as e:
            return e.partial

    async def stop(self):
        if self.proc is None:
            return
        if self.proc.returncode is None:
            try:
                self.proc.kill()
            except ProcessLookupError:
                pass
        try:
            await asyncio.wait_for(self.proc.wait(), 5)
        except asyncio.TimeoutError:
            logger.error(f"[live] ffmpeg pid={self.proc.pid} nie zakończył się po kill")
        if self._stderr_task:
            self._stderr_task.cancel()
        logger.info(f"[live] ffmpeg pid={self.proc.pid} zatrzymany (kod {self.proc.returncode})")
