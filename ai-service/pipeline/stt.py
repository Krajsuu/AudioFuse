import os
import numpy as np
from typing import List, Dict, Tuple


STT_VAD = os.getenv("STT_VAD", "0") == "1"
STT_LANGUAGE = os.getenv("STT_LANGUAGE", "pl")
STT_BEAM_SIZE = int(os.getenv("STT_BEAM_SIZE", "5"))
STT_TEMPERATURE = float(os.getenv("STT_TEMPERATURE", "0.0"))
STT_INITIAL_PROMPT = os.getenv("STT_INITIAL_PROMPT", "") or None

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
