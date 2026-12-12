import os
import re
import numpy as np
from typing import List, Dict, Tuple


STT_VAD = os.getenv("STT_VAD", "0") == "1"
STT_LANGUAGE = os.getenv("STT_LANGUAGE", "pl")
STT_BEAM_SIZE = int(os.getenv("STT_BEAM_SIZE", "5"))
STT_TEMPERATURE = float(os.getenv("STT_TEMPERATURE", "0.0"))
STT_INITIAL_PROMPT = os.getenv("STT_INITIAL_PROMPT", "") or None

LIVE_NO_SPEECH_MAX = float(os.getenv("LIVE_NO_SPEECH_MAX", "0.5"))
LIVE_NO_SPEECH_LOGPROB = float(os.getenv("LIVE_NO_SPEECH_LOGPROB", "-0.7"))
LIVE_LOGPROB_MIN = float(os.getenv("LIVE_LOGPROB_MIN", "-1.0"))
LIVE_COMPRESSION_MAX = float(os.getenv("LIVE_COMPRESSION_MAX", "2.4"))
LIVE_HALLUCINATION_RE = re.compile(
    r"^\W*("
    r"dzięk\w* (wam |państwu |bardzo )?za (uwagę|oglądanie|obejrzenie|wysłuchanie|słuchanie|obserw\w*|subskrypcj\w*)"
    r"|napisy\b.*|tłumaczenie\b.*|.*amara\.org.*|.*subskryb\w*.*|.*zasubskrybuj\w*.*"
    r"|do (zobaczenia|usłyszenia)( w| na)? (następn|kolejn)\w*.*"
    r"|zapraszam\w* (na|do) (kolejn|następn)\w*.*"
    r"|koniec|dziękuj[eę]\w*|zapraszam|muzyka|\[?muzyka\]?|♪+"
    r")\W*$",
    re.IGNORECASE,
)

class STTEngine:
    def __init__(self, whisper_model):
        self.whisper_model = whisper_model
        self.sample_rate = 16000

    def transcribe_chunk(self, audio_bytes: bytes) -> Tuple[List[Dict], str]:
        audio = np.frombuffer(audio_bytes, dtype=np.int16).astype(np.float32) / 32768.0
        duration = audio.shape[0] / self.sample_rate
        segments, _ =self.whisper_model.transcribe(
            audio,
            language=STT_LANGUAGE,
            vad_filter = STT_VAD,
            initial_prompt=STT_INITIAL_PROMPT,
            max_new_tokens= int(duration*8) + 20,
            beam_size=STT_BEAM_SIZE,
            word_timestamps=True,
            temperature=STT_TEMPERATURE
        )

        words_data = []
        for segment in segments:
            for word in segment.words:
                words_data.append({
                    "word": word.word.strip(),
                    "start": word.start,
                    "end": word.end,
                })

        full_text = " ".join([w["word"] for w in words_data])
        return words_data, full_text

    def transcribe_live(self, audio_bytes: bytes) -> Tuple[List[Dict], str, List[str]]:
        audio = np.frombuffer(audio_bytes, dtype=np.int16).astype(np.float32) / 32768.0
        segments, _ = self.whisper_model.transcribe(
            audio,
            language=STT_LANGUAGE,
            vad_filter=True,
            initial_prompt=STT_INITIAL_PROMPT,
            beam_size=STT_BEAM_SIZE,
            temperature=[STT_TEMPERATURE, 0.2, 0.4],
            condition_on_previous_text=False,
            word_timestamps=True,
        )

        words_data, dropped = [], []
        for segment in segments:
            text = segment.text.strip()
            reason = ("pusty" if not text
                      else "no_speech" if (segment.no_speech_prob > LIVE_NO_SPEECH_MAX
                                           and segment.avg_logprob < LIVE_NO_SPEECH_LOGPROB)
                      else "logprob" if segment.avg_logprob < LIVE_LOGPROB_MIN
                      else "compression" if segment.compression_ratio > LIVE_COMPRESSION_MAX
                      else "wzorzec" if LIVE_HALLUCINATION_RE.match(text)
                      else None)
            if reason:
                dropped.append(f"{reason}(ns={segment.no_speech_prob:.2f} lp={segment.avg_logprob:.2f} "
                               f"cr={segment.compression_ratio:.2f}) {text[:60]!r}")
                continue
            for word in segment.words or []:
                if word.word.strip():
                    words_data.append({"word": word.word.strip(), "start": word.start, "end": word.end})

        return words_data, " ".join(w["word"] for w in words_data), dropped
