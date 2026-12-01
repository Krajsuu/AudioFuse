import logging
import os
import re
import time

import ollama

logger = logging.getLogger(__name__)

OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen2.5:3b")
OLLAMA_HOST = os.getenv("OLLAMA_HOST", "http://localhost:11434")
MODERATION_MODE = os.getenv("MODERATION_MODE", "bielik")
MODERATION_MODES = ("bielik", "llm", "hybrid")
MAX_WINDOW_WORDS = int(os.getenv("MAX_WINDOW_WORDS", "3"))
MUTE_PAD_SECONDS = float(os.getenv("MUTE_PAD_SECONDS", "0.12"))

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
    def __init__(self, bielik_pipeline, banned_words=None, ollama_model: str = OLLAMA_MODEL, mode: str = MODERATION_MODE):
        if mode not in MODERATION_MODES:
            raise ValueError(f"Nieznany tryb moderacji: {mode}")
        self.thresholds = {
            "vulgar": 0.6,
            "hate": 0.75,
            "self-harm": 0.55,
            "sex": 0.65,
        }
        self.word_labels = ("vulgar", "hate", "sex")
        self.mode = mode
        self.bielik_pipeline = bielik_pipeline
        self.static_banned_words = [w.lower() for w in (banned_words or [])]
        self.ollama_client = ollama.Client(host=OLLAMA_HOST)
        self.ollama_model = ollama_model
        logger.info(f"[Moderacja] Tryb: {self.mode}")

    def _get_banned_words(self, full_text: str) -> list[str]:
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
                keep_alive=-1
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

    def _score_texts(self, texts: list[str]) -> list[dict]:
        results = self.bielik_pipeline(texts, batch_size=32)
        return [{r["label"]: r["score"] for r in result} for result in results]

    def _is_flagged(self, scores: dict) -> bool:
        return any(scores.get(label, 0) > self.thresholds[label] for label in self.word_labels)

    def _find_flagged_spans(self, normalized_words: list[str]) -> list[tuple[int, int]]:
        indices = [i for i, word in enumerate(normalized_words) if word]
        windows = [(a, a + n) for n in range(1, MAX_WINDOW_WORDS + 1) for a in range(len(indices) - n + 1)]
        if not windows:
            return []

        texts = [" ".join(normalized_words[indices[a]] for a in range(start, end)) for start, end in windows]
        unique_texts = list(dict.fromkeys(texts))
        scores = dict(zip(unique_texts, self._score_texts(unique_texts)))

        spans = []
        for (start, end), text in zip(windows, texts):
            if self._is_flagged(scores[text]) and not any(s >= start and e <= end for s, e in spans):
                spans.append((start, end))
        return [(indices[start], indices[end - 1] + 1) for start, end in spans]

    def _match_phrases(self, phrases: list[str], normalized_words: list[str]) -> list[tuple[int, int]]:
        spans = []
        for phrase in phrases:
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
                    spans.append((i, i + span_len))
        return spans

    def _verify_spans(self, spans: list[tuple[int, int]], normalized_words: list[str]) -> list[tuple[int, int]]:
        if not spans:
            return []
        texts = [" ".join(normalized_words[start:end]) for start, end in spans]
        scores = self._score_texts(texts)
        return [span for span, span_scores in zip(spans, scores) if self._is_flagged(span_scores)]

    def _find_spans(self, full_text: str, normalized_words: list[str]) -> list[tuple[int, int]]:
        spans = []
        if self.mode in ("bielik", "hybrid"):
            t0 = time.perf_counter()
            spans.extend(self._find_flagged_spans(normalized_words))
            logger.info(f"[LATENCY] Bielik-okna: {time.perf_counter() - t0:.2f}s")
        if self.mode in ("llm", "hybrid"):
            llm_spans = self._match_phrases(self._get_banned_words(full_text), normalized_words)
            if self.mode == "hybrid":
                llm_spans = self._verify_spans(llm_spans, normalized_words)
            spans.extend(llm_spans)
        return spans

    def process_and_censor(self, full_text: str, words_data: list, audio_bytes: bytearray) -> tuple[bytearray, list[str], bool]:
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
            return audio_bytes, [], False

        normalized_words = [self._normalize(w["word"]) for w in words_data]
        spans = self._find_spans(full_text, normalized_words)
        if spans:
            logger.warning(f"[{self.mode}] Wyciszone fragmenty: {[' '.join(normalized_words[start:end]) for start, end in spans]}")
        else:
            logger.warning(f"[{self.mode}] Nie znaleziono fragmentów do wyciszenia, mimo wykrycia nieodpowiednich treści.")
            return audio_bytes, flagged_categories, False

        for start, end in spans:
            self._mute_range(audio_bytes, words_data[start]["start"], words_data[end - 1]["end"])

        return audio_bytes, flagged_categories, True

    def find_flags(self, full_text: str, words_data: list) -> tuple[dict, list[dict]]:
        if not full_text.strip():
            return {}, []
        scores = self._score_texts([full_text.lower()])[0]
        unsafe = [label for label, threshold in self.thresholds.items() if scores.get(label, 0) > threshold]
        if not unsafe or not words_data:
            return scores, []

        flags = []
        normalized_words = [self._normalize(w["word"]) for w in words_data]
        spans = self._find_spans(full_text, normalized_words) if any(l in self.word_labels for l in unsafe) else []
        span_texts = [" ".join(w["word"] for w in words_data[start:end]) for start, end in spans]
        span_scores = self._score_texts(span_texts) if span_texts else []
        for (start, end), text, sc in zip(spans, span_texts, span_scores):
            category, score = max(((l, sc.get(l, 0)) for l in self.word_labels), key=lambda x: x[1])
            flags.append({
                "startS": words_data[start]["start"],
                "endS": words_data[end - 1]["end"],
                "text": text,
                "category": category,
                "score": round(float(score), 4),
                "source": "LLM" if self.mode == "llm" else "BIELIK",
                "action": "MUTE",
            })

        muted_categories = {f["category"] for f in flags}
        for label in unsafe:
            # self-harm (poza word_labels) oraz kategorie słowne, dla których nie znaleziono
            # konkretnych słów: oznaczenie całego segmentu do decyzji użytkownika, bez wyciszania
            if label not in self.word_labels or label not in muted_categories:
                flags.append({
                    "startS": words_data[0]["start"],
                    "endS": words_data[-1]["end"],
                    "text": full_text,
                    "category": label,
                    "score": round(float(scores[label]), 4),
                    "source": "BIELIK",
                    "action": "FLAG_ONLY",
                })
        return scores, flags

    @staticmethod
    def _normalize(word: str) -> str:
        return _WORD_CLEAN_RE.sub("", word.lower())

    @staticmethod
    def _mute_range(audio_bytes: bytearray, start_sec: float, end_sec: float):
        start_byte = max(0, int((start_sec - MUTE_PAD_SECONDS) * 32000))
        end_byte = min(len(audio_bytes), int((end_sec + MUTE_PAD_SECONDS) * 32000))

        if end_byte <= start_byte:
            return

        start_byte -= start_byte % 2
        end_byte -= end_byte % 2

        audio_bytes[start_byte:end_byte] = bytes(end_byte - start_byte)
