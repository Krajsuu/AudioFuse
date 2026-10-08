import logging
import os
import re
import time

import ollama

logger = logging.getLogger(__name__)

OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen2.5:3b")
OLLAMA_HOST = os.getenv("OLLAMA_HOST", "http://localhost:11434")

SYSTEM_PROMPT = (
    "Jesteś filtrem treści do cenzurowania nagrań audio. Dostajesz transkrypcję wypowiedzi. "
    "Znajdź w niej wszystkie wulgaryzmy, obelgi, mowę nienawiści oraz treści o charakterze "
    "seksualnym lub dotyczące samookaleczenia. Zwróć WYŁĄCZNIE listę dokładnych fragmentów "
    "tekstu do ocenzurowania (pojedyncze słowa albo krótkie ciągi słów, np. złożone "
    "przekleństwo), każdy w nowej linii, dokładnie tak jak występują w tekście źródłowym. "
    "Jeśli tekst nie zawiera nic nieodpowiedniego, odpowiedz jednym słowem: BRAK. "
    "Nie dodawaj żadnych komentarzy, wyjaśnień ani numeracji."
)

_WORD_CLEAN_RE = re.compile(r"[^\wąćęłńóśźż]", re.UNICODE)


class BielikGuard:
    def __init__(self, bielik_pipeline, banned_words=None, ollama_model: str = OLLAMA_MODEL):
        self.thresholds = {
            "vulgar": 0.6,
            "hate": 0.75,
            "self-harm": 0.55,
            "sex": 0.65,
        }
        self.bielik_pipeline = bielik_pipeline
        self.static_banned_words = [w.lower() for w in (banned_words or [])]
        self.ollama_client = ollama.Client(host=OLLAMA_HOST)
        self.ollama_model = ollama_model

    def _get_banned_words(self, full_text: str) -> list[str]:
        """Pyta lekki LLM (Qwen przez Ollamę) o dokładne frazy do ocenzurowania w danym tekście."""
        t0 = time.perf_counter()
        try:
            response = self.ollama_client.chat(
                model=self.ollama_model,
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": f"Wejście: {full_text}\nWyjście:"},
                ],
                options={
                    "temperature": 0.0,
                    "top_k": 1,
                    "top_p": 0.1,
                    "num_predict": 150,
                },
                keep_alive="30m"
            )
            raw = response["message"]["content"].strip()
        except Exception as e:
            logger.error(f"[Ollama] Błąd wywołania modelu {self.ollama_model}: {e}")
            return list(self.static_banned_words)
        finally:
            logger.info(f"[LATENCY] Ollama ({self.ollama_model}): {time.perf_counter() - t0:.2f}s")

        if not raw or raw.strip().upper() == "BRAK":
            return list(self.static_banned_words)

        phrases = []
        for line in raw.splitlines():
            line = line.strip(" -*•\t").lower()
            line = re.sub(r"^\d+[.)]\s*", "", line)
            if line:
                phrases.append(line)

        if phrases:
            logger.warning(f"[Ollama] Wykryte frazy do ocenzurowania: {phrases}")

        return phrases + self.static_banned_words

    def process_and_censor(self, full_text: str, words_data: list, audio_bytes: bytearray) -> tuple[bytearray, list[str]]:
        t0 = time.perf_counter()
        guard_results = self.bielik_pipeline(full_text)
        flagged_categories = []
        logger.info(f"[LATENCY] Bielik-Guard: {time.perf_counter() - t0:.2f}s")
        if isinstance(guard_results[0], list):
            guard_results = guard_results[0]

        is_unsafe = False
        for result in guard_results:
            label = result["label"]
            score = result["score"]

            if label in self.thresholds and score > self.thresholds[label]:
                flagged_categories.append(label)
                logger.warning(f"Zablokowano: {label} (Score: {score:.3f}) | Tekst: {full_text}")
                is_unsafe = True

        if not is_unsafe:
            return audio_bytes, []

        banned_phrases = self._get_banned_words(full_text)
        if not banned_phrases:
            return audio_bytes, flagged_categories



        normalized_words = [self._normalize(w["word"]) for w in words_data]

        for phrase in banned_phrases:
            phrase_words = [self._normalize(p) for p in phrase.split()]
            phrase_words = [p for p in phrase_words if p]
            if not phrase_words:
                continue

            span_len = len(phrase_words)
            for i in range(len(normalized_words) - span_len + 1):
                window = normalized_words[i:i + span_len]
                is_match = window == phrase_words or (
                    span_len == 1 and window[0] and phrase_words[0] in window[0]
                )
                if is_match:
                    start_sec = words_data[i]["start"]
                    end_sec = words_data[i + span_len - 1]["end"]
                    self._mute_range(audio_bytes, start_sec, end_sec)

        return audio_bytes, flagged_categories

    @staticmethod
    def _normalize(word: str) -> str:
        return _WORD_CLEAN_RE.sub("", word.lower())

    @staticmethod
    def _mute_range(audio_bytes: bytearray, start_sec: float, end_sec: float):
        start_byte = int(start_sec * 32000)
        end_byte = int(end_sec * 32000)

        start_byte -= start_byte % 2
        end_byte -= end_byte % 2

        for i in range(start_byte, min(end_byte, len(audio_bytes))):
            audio_bytes[i] = 0
