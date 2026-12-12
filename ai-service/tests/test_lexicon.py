import pytest

from pipeline.lexicon import find_spans, is_profane, phonetic

PROFANE = [
    "kurwa", "Kurwa,", "skurwysynu", "wkurwia", "kurewsko",
    "jebany", "zajebać", "Odjebałem", "najebany,", "wyjebane", "Ojeba",
    "pierdolić", "spierdalaj", "wypierdalać", "rozpierdol",
    "chuj", "chuja", "huj", "chujowy", "nachuj",
    "pizda", "pizdy", "wypizdów",
    "cipa", "cipkę", "kutas", "fiut", "dziwka", "gówno", "GÓWNO", "dupa", "dupy,", "dup", "sukinsyn", "cwel",
]

ASR_VARIANTS = [
    "kórwa", "kurfa", "gurwa", "zajepać", "jepany", "bierdolę", "obierdalają", "piertolić", "hój", "gófno",
]

CENSORED = ["k***a", "***", "ch*j", "p**da"]

CLEAN = [
    "pizza", "pistolet", "pistacja", "Prada", "seba", "cię", "kopnie", "dam", "tuba", "tupać", "dubbing",
    "duplikat", "podupadać", "pierwszy", "bierze", "Piotr", "kurtka", "kura", "kurier", "jeden", "jezioro",
    "huta", "chudy", "chmura", "dziwny", "dziwię", "dużo", "psychiatra", "gwiazda", "bluza", "garaż",
    "mordo", "sexy", "u", "wyje", "spierze", "Pupa", "guci", "dreadach", "zjadł",
]


@pytest.mark.parametrize("word", PROFANE + ASR_VARIANTS + CENSORED)
def test_profane(word):
    assert is_profane(word)


@pytest.mark.parametrize("word", CLEAN)
def test_clean(word):
    assert not is_profane(word)


@pytest.mark.parametrize("a,b", [("bierdolę", "pierdolę"), ("kórwa", "kurfa"), ("chuj", "huj"), ("jebać", "jepać")])
def test_phonetic_neutralises_voicing(a, b):
    assert phonetic(a) == phonetic(b)


def test_exact_roots_ignore_voicing():
    assert not is_profane("bizda")
    assert not is_profane("tupa")


def test_find_spans_indices():
    words = [{"word": w, "start": i, "end": i + 1} for i, w in enumerate(["muszę", "zajebać", "snu"])]
    assert find_spans(words) == [(1, 2)]
