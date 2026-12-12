import numpy as np
from scipy import signal
import asyncio
import torch

class SmartAudioBuffer:
    def __init__(self, vad_model, vad_utils, max_duration=10.0, silence_threshold=0.6, sample_rate=16000):
        self.silence_threshold = silence_threshold
        self.sample_rate = sample_rate

        if vad_model is None or vad_utils is None:
            raise ValueError("VAD model must be provided")
        self.vad_model = vad_model
        self.get_speech_timestamps = vad_utils[0]

        self.buffer = bytearray()
        self.bytes_per_sample = 2
        self.max_bytes = int(max_duration * sample_rate * self.bytes_per_sample)
        self.min_check_bytes = int(1.0 * sample_rate * self.bytes_per_sample)
        self.sos = signal.butter(5, [100, 7900], btype='band', fs=self.sample_rate, output='sos')

        self.is_speech_detected=False

    def enhance_sentence(self, audio_bytes: bytes) -> bytes:
        if not audio_bytes:
            return audio_bytes
        audio = np.frombuffer(audio_bytes, dtype=np.int16).astype(np.float32) / 32768.0
        audio = signal.sosfilt(self.sos, audio)
        audio = audio / (np.max(np.abs(audio)) + 1e-9)
        audio_int16 = (audio * 32767).astype(np.int16)
        return audio_int16.tobytes()

    def _extract_and_clear(self, cut_index: int) -> bytes | None:
        data_to_process = bytes(self.buffer[:cut_index])
        del self.buffer[:cut_index]
        return data_to_process

    def flush(self) -> bytes | None:
        if len(self.buffer) > 0:
            return self._extract_and_clear(len(self.buffer))
        return None

    async def process_chunk(self, chunk: bytes) -> bytes | None:
        self.buffer.extend(chunk)
        current_len = len(self.buffer)
        if current_len > self.max_bytes:
            return self._extract_and_clear(current_len)
        if current_len < self.min_check_bytes:
            return None

        buffer_copy = bytes(self.buffer)
        cut_point_bytes = await asyncio.to_thread(self._find_cut_point, buffer_copy)
        if cut_point_bytes:
            return self._extract_and_clear(cut_point_bytes)
        return None

    def _quietest_cut(self, search_s: float, frame_s: float = 0.03) -> int:
        audio = np.frombuffer(bytes(self.buffer[:self.max_bytes]), np.int16).astype(np.float32)
        frame = int(frame_s * self.sample_rate)
        lo = max(frame, len(audio) - int(search_s * self.sample_rate))
        frames = audio[lo:len(audio) - len(audio[lo:]) % frame].reshape(-1, frame)
        if not len(frames):
            return self.max_bytes
        best = int(np.argmin((frames ** 2).mean(axis=1)))
        cut = (lo + best * frame + frame // 2) * self.bytes_per_sample
        return cut - (cut % 2)

    async def process_chunk_soft(self, chunk: bytes, search_s: float = 2.0) -> bytes | None:
        self.buffer.extend(chunk)
        if len(self.buffer) > self.max_bytes:
            return self._extract_and_clear(await asyncio.to_thread(self._quietest_cut, search_s))
        if len(self.buffer) < self.min_check_bytes:
            return None
        cut_point_bytes = await asyncio.to_thread(self._find_cut_point, bytes(self.buffer))
        if cut_point_bytes:
            return self._extract_and_clear(cut_point_bytes)
        return None

    def _find_cut_point(self, audio_bytes: bytes) -> int | None:
        audio_np = np.frombuffer(audio_bytes, np.int16).astype(np.float32) / 32768.0
        audio_tensor = torch.from_numpy(audio_np)
        buffer_duration_ns = len(audio_np) / self.sample_rate

        speech_timestamps = self.get_speech_timestamps(
            audio_tensor,
            self.vad_model,
            sampling_rate=self.sample_rate,
            return_seconds=True
        )
        if speech_timestamps:
            last_speech_end = speech_timestamps[-1]["end"]
            if buffer_duration_ns - last_speech_end > self.silence_threshold:
                cut_sec = min(last_speech_end + 0.2, buffer_duration_ns)
                cut_bytes = int(cut_sec * self.bytes_per_sample * self.sample_rate)
                return cut_bytes - (cut_bytes % 2)
        return None
