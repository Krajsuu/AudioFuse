import logging
import os
import re
from contextlib import nullcontext
from typing import Callable, ContextManager, Iterator

import av
import numpy as np
from faster_whisper.vad import VadOptions, get_speech_timestamps

from pipeline.stt import STT_BEAM_SIZE, STT_INITIAL_PROMPT, STT_LANGUAGE, STT_TEMPERATURE

FILE_VAD = os.getenv("FILE_VAD", "1") == "1"
FILE_HALLUCINATION_SILENCE = float(os.getenv("FILE_HALLUCINATION_SILENCE", "2.0"))
FILE_VAD_MIN_SPEECH = float(os.getenv("FILE_VAD_MIN_SPEECH", "0.2"))
FILE_DROP_HALLUCINATIONS = os.getenv("FILE_DROP_HALLUCINATIONS", "1") == "1"
HALLUCINATION_RE = re.compile(
    r"^(dziękuj\w* za (uwagę|oglądanie|obejrzenie)|napisy\b.*|subskrybuj\w*.*|dziękuję)[.!…]*$",
    re.IGNORECASE,
)
SAMPLE_RATE = 16000

logger = logging.getLogger(__name__)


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

    @staticmethod
    def vad_speech_ratio(audio: np.ndarray) -> float:
        if len(audio) == 0:
            return 0.0
        speech = sum(t["end"] - t["start"] for t in get_speech_timestamps(audio, VadOptions()))
        return speech / len(audio)

    def prepare(self, path: str) -> tuple[np.ndarray, dict]:
        audio = self.decode(path)
        use_vad, ratio = FILE_VAD, None
        if FILE_VAD:
            ratio = round(self.vad_speech_ratio(audio), 3)
            if ratio < FILE_VAD_MIN_SPEECH:
                use_vad = False
                logger.info(f"[analysis] VAD wykrył mowę w {ratio:.0%} pliku (< {FILE_VAD_MIN_SPEECH:.0%}), transkrypcja bez VAD")
        return audio, self.config(use_vad, ratio)

    def config(self, vad: bool = FILE_VAD, vad_speech_ratio: float | None = None) -> dict:
        return {
            "model": self.model_name,
            "beamSize": STT_BEAM_SIZE,
            "language": STT_LANGUAGE,
            "temperature": STT_TEMPERATURE,
            "initialPrompt": STT_INITIAL_PROMPT,
            "vad": vad,
            "vadSpeechRatio": vad_speech_ratio,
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

    def transcribe(self, audio: np.ndarray, vad: bool = FILE_VAD,
                   gpu_step: Callable[[], ContextManager] = nullcontext) -> Iterator[dict]:
        with gpu_step():
            segments, _ = self.whisper_model.transcribe(
                audio,
                language=STT_LANGUAGE,
                beam_size=STT_BEAM_SIZE,
                temperature=[STT_TEMPERATURE, 0.2, 0.4, 0.6],
                initial_prompt=STT_INITIAL_PROMPT,
                vad_filter=vad,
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
            text = segment.text.strip()
            if not vad and FILE_DROP_HALLUCINATIONS and HALLUCINATION_RE.match(text):
                logger.info(f"[analysis] pominięto prawdopodobną halucynację {segment.start:.1f}s: {text!r}")
                continue
            words = [
                {"word": w.word.strip(), "start": round(w.start, 3), "end": round(w.end, 3)}
                for w in (segment.words or [])
                if w.word.strip()
            ]
            yield {
                "start": round(segment.start, 3),
                "end": round(segment.end, 3),
                "text": text,
                "words": words,
            }
