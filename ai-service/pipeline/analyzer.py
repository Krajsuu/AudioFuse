import os
from contextlib import nullcontext
from typing import Callable, ContextManager, Iterator

import av
import numpy as np

from pipeline.stt import STT_BEAM_SIZE, STT_INITIAL_PROMPT, STT_LANGUAGE, STT_TEMPERATURE

FILE_VAD = os.getenv("FILE_VAD", "1") == "1"
FILE_HALLUCINATION_SILENCE = float(os.getenv("FILE_HALLUCINATION_SILENCE", "2.0"))
SAMPLE_RATE = 16000


class FileAnalyzer:
    def __init__(self, whisper_model, model_name: str):
        self.whisper_model = whisper_model
        self.model_name = model_name

    @staticmethod
    def probe(path: str) -> dict:
        with av.open(path) as container:
            stream = next((s for s in container.streams if s.type == "audio"), None)
            if stream is None:
                raise ValueError("Plik nie zawiera ścieżki audio")
            duration = None
            if container.duration is not None:
                duration = container.duration / av.time_base
            elif stream.duration is not None and stream.time_base is not None:
                duration = float(stream.duration * stream.time_base)
            return {
                "durationS": duration,
                "sampleRate": stream.codec_context.sample_rate,
                "channels": stream.codec_context.channels,
            }

    def config(self) -> dict:
        return {
            "model": self.model_name,
            "beamSize": STT_BEAM_SIZE,
            "language": STT_LANGUAGE,
            "temperature": STT_TEMPERATURE,
            "initialPrompt": STT_INITIAL_PROMPT,
            "vad": FILE_VAD,
            "conditionOnPreviousText": False,
            "hallucinationSilenceThreshold": FILE_HALLUCINATION_SILENCE,
        }

    @staticmethod
    def decode(path: str) -> np.ndarray:
        resampler = av.AudioResampler(format="s16", layout="mono", rate=SAMPLE_RATE)
        chunks = []
        with av.open(path) as container:
            stream = next(s for s in container.streams if s.type == "audio")
            for frame in container.decode(stream):
                for out in resampler.resample(frame):
                    chunks.append(out.to_ndarray().reshape(-1))
            for out in resampler.resample(None):
                chunks.append(out.to_ndarray().reshape(-1))
        if not chunks:
            return np.zeros(0, dtype=np.float32)
        return np.concatenate(chunks).astype(np.float32) / 32768.0

    def transcribe(self, path: str, gpu_step: Callable[[], ContextManager] = nullcontext) -> Iterator[dict]:
        # gpu_step: blokada brana osobno na każdy krok modelu (pipeline/gpu.py),
        # żeby między segmentami mógł wejść streaming
        audio = self.decode(path)
        with gpu_step():
            segments, _ = self.whisper_model.transcribe(
                audio,
                language=STT_LANGUAGE,
                beam_size=STT_BEAM_SIZE,
                temperature=[STT_TEMPERATURE, 0.2, 0.4, 0.6],
                initial_prompt=STT_INITIAL_PROMPT,
                vad_filter=FILE_VAD,
                condition_on_previous_text=False,
                hallucination_silence_threshold=FILE_HALLUCINATION_SILENCE,
                word_timestamps=True,
            )
        it = iter(segments)
        while True:
            with gpu_step():
                segment = next(it, None)
            if segment is None:
                break
            words = [
                {"word": w.word.strip(), "start": round(w.start, 3), "end": round(w.end, 3)}
                for w in (segment.words or [])
                if w.word.strip()
            ]
            yield {
                "start": round(segment.start, 3),
                "end": round(segment.end, 3),
                "text": segment.text.strip(),
                "words": words,
            }
