import re
import unicodedata

_LETTERS_RE = re.compile(r"[^a-ząćęłńóśźż]")
_CENSORED_RE = re.compile(r"\*{2,}|\w\*+\w?|\*+\w", re.UNICODE)

_DIGRAPHS = (("ch", "h"), ("rz", "ż"))
_PHONETIC = str.maketrans({
    "b": "p", "d": "t", "g": "k", "w": "f",
    "z": "s", "ź": "s", "ż": "s", "ś": "s",
    "ó": "u", "ą": "o", "ę": "e", "ć": "c", "ń": "n",
})

PHONETIC_ROOTS = ("kurw", "kurew", "jeb", "pierd", "chuj", "kutas", "fiut", "dziwk", "gówn", "sukinsyn")
EXACT_ROOTS = ("pizd", "cip", "dup", "cwel")
PREFIXES = ("", "o", "od", "ob", "z", "s", "ze", "za", "wy", "w", "we", "na", "po", "prze", "przy",
            "roz", "do", "u", "pod", "nad", "ode")
EXCEPTIONS = ("dupl", "podupad")


def plain(word: str) -> str:
    return _LETTERS_RE.sub("", unicodedata.normalize("NFC", word.lower()))


def phonetic(word: str) -> str:
    key = plain(word)
    for src, dst in _DIGRAPHS:
        key = key.replace(src, dst)
    return key.translate(_PHONETIC)


def _stems(key_fn, roots) -> tuple[str, ...]:
    return tuple(sorted({key_fn(p) + key_fn(r) for p in PREFIXES for r in roots}, key=len))


_PHONETIC_STEMS = _stems(phonetic, PHONETIC_ROOTS)
_EXACT_STEMS = _stems(plain, EXACT_ROOTS)


def is_profane(word: str) -> bool:
    if _CENSORED_RE.search(word):
        return True
    p = plain(word)
    if not p or p.startswith(EXCEPTIONS):
        return False
    return p.startswith(_EXACT_STEMS) or phonetic(word).startswith(_PHONETIC_STEMS)


def find_spans(words_data: list[dict]) -> list[tuple[int, int]]:
    return [(i, i + 1) for i, w in enumerate(words_data) if is_profane(w["word"])]
