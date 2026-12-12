import pytest

from pipeline.moderation import BielikGuard, ModerationConfig

LABELS = ("vulgar", "hate", "sex", "self-harm")


class FakeBielik:
    def __init__(self, scores: dict[str, dict]):
        self.scores = scores

    def __call__(self, texts, **kwargs):
        texts = [texts] if isinstance(texts, str) else texts
        return [[{"label": l, "score": self.scores.get(t, {}).get(l, 0.0)} for l in LABELS] for t in texts]


def words(text: str) -> list[dict]:
    return [{"word": w, "start": float(i), "end": i + 0.5} for i, w in enumerate(text.split())]


def guard(scores, **config) -> BielikGuard:
    return BielikGuard(FakeBielik(scores), config=ModerationConfig(**config))


def mutes(flags):
    return [(f["text"], f["source"]) for f in flags if f["action"] == "MUTE"]


TEXT = "muszę zajebać snu ty szmato"
SCORES = {
    "muszę zajebać snu ty szmato": {"vulgar": 0.9},
    "zajebać": {"vulgar": 0.92},
    "szmato": {"vulgar": 0.88},
    "snu": {"vulgar": 0.7},
}


def test_lexicon_works_without_segment_gate():
    _, flags = guard({}, mode="bielik", use_lexicon=True).find_flags("muszę zajebać snu", words("muszę zajebać snu"))
    assert mutes(flags) == [("zajebać", "LEXICON")]


def test_bielik_only_misses_when_segment_score_is_low():
    _, flags = guard({"zajebać": {"vulgar": 0.92}}, mode="bielik", use_lexicon=False).find_flags(
        "muszę zajebać snu", words("muszę zajebać snu"))
    assert flags == []


def test_lexicon_takes_precedence_over_model_span():
    _, flags = guard(SCORES, mode="bielik", use_lexicon=True, span_min_score=0.0).find_flags(TEXT, words(TEXT))
    assert mutes(flags) == [("zajebać", "LEXICON"), ("snu", "BIELIK"), ("szmato", "BIELIK")]


def test_span_min_score_filters_weak_model_spans():
    _, flags = guard(SCORES, mode="bielik", use_lexicon=True, span_min_score=0.85).find_flags(TEXT, words(TEXT))
    assert mutes(flags) == [("zajebać", "LEXICON"), ("szmato", "BIELIK")]


def test_none_mode_uses_only_lexicon():
    _, flags = guard(SCORES, mode="none", use_lexicon=True).find_flags(TEXT, words(TEXT))
    assert mutes(flags) == [("zajebać", "LEXICON")]


def test_self_harm_is_flag_only():
    text = "nie chcę już żyć"
    _, flags = guard({text: {"self-harm": 0.9}}, mode="bielik").find_flags(text, words(text))
    assert [(f["category"], f["action"]) for f in flags] == [("self-harm", "FLAG_ONLY")]


def test_process_and_censor_mutes_flagged_words():
    audio = bytearray(b"\x01\x00" * 16000 * 6)
    out, categories, censored = guard(SCORES, mode="bielik", use_lexicon=True, span_min_score=0.85).process_and_censor(
        TEXT, words(TEXT), audio)
    assert censored and categories == ["vulgar"]
    assert out[int(1.25 * 32000)] == 0 and out[int(2.25 * 32000)] == 1


def test_unknown_mode_is_rejected():
    with pytest.raises(ValueError):
        ModerationConfig(mode="regex")
