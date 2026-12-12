import logging
import os
import re
import time
from dataclasses import dataclass

import ollama

from pipeline import lexicon

logger = logging.getLogger(__name__)

OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen2.5:3b")
OLLAMA_HOST = os.getenv("OLLAMA_HOST", "http://localhost:11434")
MODERATION_MODES = ("bielik", "llm", "hybrid", "none")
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


@dataclass(frozen=True)
class ModerationConfig:
    mode: str = os.getenv("MODERATION_MODE") or "bielik"
    use_lexicon: bool = (os.getenv("MODERATION_LEXICON") or "1") == "1"
    span_min_score: float = float(os.getenv("MODERATION_SPAN_MIN_SCORE") or "0.85")

    def __post_init__(self):
        if self.mode not in MODERATION_MODES:
            raise ValueError(f"Nieznany tryb moderacji: {self.mode}")

    @property
    def name(self) -> str:
        return f"{self.mode}{'+lexicon' if self.use_lexicon else ''}"


class BielikGuard:
    def __init__(self, bielik_pipeline, banned_words=None, ollama_model: str = OLLAMA_MODEL,
                 config: ModerationConfig | None = None):
        self.config = config or ModerationConfig()
        self.thresholds = {
            "vulgar": 0.6,
            "hate": 0.75,
            "self-harm": 0.55,
            "sex": 0.65,
        }
        self.word_labels = ("vulgar", "hate", "sex")
        self.bielik_pipeline = bielik_pipeline
        self.static_banned_words = [w.lower() for w in (banned_words or [])]
        self.ollama_client = ollama.Client(host=OLLAMA_HOST)
        self.ollama_model = ollama_model
        logger.info(f"[Moderacja] Konfiguracja: {self.config}")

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
        mode = self.config.mode
        spans = []
        if mode in ("bielik", "hybrid"):
            t0 = time.perf_counter()
            spans.extend(self._find_flagged_spans(normalized_words))
            logger.info(f"[LATENCY] Bielik-okna: {time.perf_counter() - t0:.2f}s")
        if mode in ("llm", "hybrid"):
            llm_spans = self._match_phrases(self._get_banned_words(full_text), normalized_words)
            if mode == "hybrid":
                llm_spans = self._verify_spans(llm_spans, normalized_words)
            spans.extend(llm_spans)
        return list(dict.fromkeys(spans))

    def _model_flags(self, full_text: str, words_data: list, normalized_words: list[str],
                     taken: list[tuple[int, int]]) -> list[dict]:
        spans = [(s, e) for s, e in self._find_spans(full_text, normalized_words)
                 if not any(ts < e and s < te for ts, te in taken)]
        if not spans:
            return []
        span_scores = self._score_texts([" ".join(normalized_words[s:e]) for s, e in spans])
        source = "LLM" if self.config.mode == "llm" else "BIELIK"
        flags = []
        for (start, end), sc in zip(spans, span_scores):
            category, score = max(((label, sc.get(label, 0)) for label in self.word_labels), key=lambda x: x[1])
            if source == "BIELIK" and score < self.config.span_min_score:
                continue
            flags.append(self._mute_flag(words_data, start, end, category, score, source))
        return flags

    @staticmethod
    def _mute_flag(words_data: list, start: int, end: int, category: str, score: float, source: str) -> dict:
        return {
            "startS": words_data[start]["start"],
            "endS": words_data[end - 1]["end"],
            "text": " ".join(w["word"] for w in words_data[start:end]),
            "category": category,
            "score": round(float(score), 4),
            "source": source,
            "action": "MUTE",
        }

    def find_flags(self, full_text: str, words_data: list) -> tuple[dict, list[dict]]:
        if not full_text.strip():
            return {}, []
        scores = self._score_texts([full_text.lower()])[0]
        if not words_data:
            return scores, []
        unsafe = [label for label, threshold in self.thresholds.items() if scores.get(label, 0) > threshold]

        lexicon_spans = lexicon.find_spans(words_data) if self.config.use_lexicon else []
        flags = [self._mute_flag(words_data, s, e, "vulgar", 1.0, "LEXICON") for s, e in lexicon_spans]
        if self.config.mode != "none" and any(label in self.word_labels for label in unsafe):
            normalized_words = [self._normalize(w["word"]) for w in words_data]
            flags += self._model_flags(full_text, words_data, normalized_words, lexicon_spans)

        muted_categories = {f["category"] for f in flags}
        for label in unsafe:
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

    def process_and_censor(self, full_text: str, words_data: list, audio_bytes: bytearray) -> tuple[bytearray, list[str], bool]:
        t0 = time.perf_counter()
        _, flags = self.find_flags(full_text, words_data)
        logger.info(f"[LATENCY] Moderacja ({self.config.name}): {time.perf_counter() - t0:.2f}s")
        muted = [f for f in flags if f["action"] == "MUTE"]
        if muted:
            logger.warning(f"[{self.config.name}] Wyciszone fragmenty: {[(f['text'], f['source']) for f in muted]}")
        for f in muted:
            self._mute_range(audio_bytes, f["startS"], f["endS"])
        return audio_bytes, list(dict.fromkeys(f["category"] for f in flags)), bool(muted)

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
