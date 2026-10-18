import os
import numpy as np
from typing import List, Dict, Tuple

STT_VAD = os.getenv("STT_VAD", "0") == "1"

class STTEngine:
    def __init__(self, whisper_model):
        self.whisper_model = whisper_model
        self.sample_rate = 16000

    def transcribe_chunk(self, audio_bytes: bytes) -> Tuple[List[Dict], str]:
        audio = np.frombuffer(audio_bytes, dtype=np.int16).astype(np.float32) / 32768.0
        duration = audio.shape[0] / self.sample_rate
        segments, _ =self.whisper_model.transcribe(
            audio,
            language="pl",
            vad_filter = STT_VAD,
            initial_prompt="skurwysynie",
            max_new_tokens= int(duration*8) + 20,
            beam_size=8,
            word_timestamps=True,
            temperature=0.0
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
