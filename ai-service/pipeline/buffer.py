import io
from proto import audio_pb2_grpc, audio_pb2

class SmartAudioBuffer:
    def __init__(self, vad_model, max_duration=10.0, silence_threshold=0.6, sample_rate=16000):
        self.max_duration = max_duration
        self.silence_threshold = silence_threshold
        self.sample_rate = sample_rate

        if vad_model is None:
            raise ValueError("VAD model must be provided")
        self.vad_model = vad_model

        self.buffer = bytearray()
        self.bytes_per_sec = sample_rate * 2

        self.is_speech_detected=False
        self.silence_frames=0

    def _extract_and_clear(self) -> bytes | None:
        data_to_process =  bytes(self.buffer)
        self.buffer.clear()
        self.is_speech_detected=False
        self.silence_frames=0
        return data_to_process

    def flush(self) -> bytes | None:
        if len(self.buffer) > 0:
            return self._extract_and_clear()
        return None

    async def process_chunk(self, chunk: bytes) -> bytes | None:
        self.buffer.extend(chunk)
        if len(self.buffer) > self.max_duration:
            pass
        return None

