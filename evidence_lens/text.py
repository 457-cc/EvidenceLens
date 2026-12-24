"""Small, transparent multilingual text utilities used by the baseline verifier."""

from __future__ import annotations

import math
import re
import unicodedata
from collections import Counter
from functools import lru_cache
from typing import Iterable


EN_STOPWORDS = frozenset(
    """
    a about above after again against all also am an and any are aren't as at be because been
    before being below between both but by can could couldn't did didn't do does doesn't doing
    don't down during each few for from further had hadn't has hasn't have haven't having he
    her here hers herself him himself his how i if in into is isn't it its itself just me more
    most mustn't my myself no nor not now of off on once only or other our ours ourselves out
    over own same she should shouldn't so some such than that that's the their theirs them
    themselves then there there's these they this those through to too under until up very was
    wasn't we were weren't what when where which while who whom why with won't would wouldn't
    you your yours yourself yourselves et al et al. paper papers study studies show shows shown
    showing found find finds suggest suggests suggesting propose proposes proposed using used
    use uses based article work works result results however therefore thus via toward towards
    among within may might can also one two three four five six seven eight nine ten
    """.split()
)


# Chinese function characters make character-bigram tokens noisy when they are retained.
# Negation characters are deliberately not treated as stopwords here; negation is detected
# separately and negation-bearing n-grams are removed from topical coverage.
CN_STOP_CHARS = frozenset("的了是在和与及或等中对为将被把从于其此这那也都就而之与以并向由着过将所个")
CN_NEG_CHARS = frozenset("不未无非没否莫勿")


EN_NEGATION_RE = re.compile(
    r"\b(?:not|no|never|without|none|neither|nor|cannot|can't|won't|wouldn't|shouldn't|"
    r"don't|doesn't|didn't|isn't|aren't|wasn't|weren't|hardly|scarcely|barely|"
    r"fail(?:s|ed)?|lacking|lacks|lack|absence|absent|unable|ineffective)\b",
    re.IGNORECASE,
)

CN_NEGATION_RE = re.compile(
    r"(?:并非|并未|并没有|没有|没能|未能|无法|无显著|未显著|不显著|不存在|缺乏|缺少|尚未|"
    r"未发现|未观察到|不能|不会|不可|不再|并不|不是|不足以|不具备|未达到|"
    r"不(?:支持|提高|提升|增加|减少|降低|改善|影响|具有|具备|存在|显著|一定|完全)|"
    r"未(?:能|发现|观察到|见|显著|达到|报告|证实|证明))"
)


STRONG_CN_RE = re.compile(r"(?:总是|始终|必然|绝对|完全|彻底|消除|保证|证明|从未|永远|所有|全部|唯一|一定(?!程度))")
STRONG_EN_RE = re.compile(
    r"\b(?:always|never|completely|entirely|totally|eliminates?|eradicates?|guarantees?|"
    r"proves?|proven|definitively|certainly|undoubtedly|universally|all|substantially|"
    r"dramatically|drastically)\b",
    re.IGNORECASE,
)
HEDGE_CN_RE = re.compile(
    r"(?:可能|或许|通常|一般|往往|大多|多数|部分|一定程度上|倾向|似乎|大致|大约|约|有时|"
    r"可以|能够|有助于|表明|提示|仅|只|略|稍|有限|边际)"
)
HEDGE_EN_RE = re.compile(
    r"\b(?:may|might|could|suggests?|indicates?|likely|potential(?:ly)?|often|typically|"
    r"usually|generally|largely|partially|partly|sometimes|approximately|around|some|can|"
    r"marginally|slightly|somewhat|limited|largely|mostly|minimally|rarely|seldom)\b|only marginally",
    re.IGNORECASE,
)


# Deliberately tiny, auditable antonym lexicon. It does not attempt to model every semantic
# opposition; it only surfaces high-precision leads for a human to inspect in context.
ANTONYM_PAIRS: list[tuple[str, str]] = [
    ("提高", "降低"),
    ("提升", "下降"),
    ("提升", "降低"),
    ("增加", "减少"),
    ("增强", "减弱"),
    ("扩大", "缩小"),
    ("高于", "低于"),
    ("优于", "劣于"),
    ("正面", "负面"),
    ("正相关", "负相关"),
    ("increase", "decrease"),
    ("increased", "decreased"),
    ("increases", "decreases"),
    ("improve", "worsen"),
    ("improves", "worsens"),
    ("improved", "worsened"),
    ("higher", "lower"),
    ("more", "less"),
    ("positive", "negative"),
    ("superior", "inferior"),
    ("outperform", "underperform"),
    ("outperforms", "underperforms"),
    ("gain", "loss"),
    ("gains", "losses"),
    ("supports", "refutes"),
]

_ABBREVIATIONS = (
    "e.g.", "i.e.", "et al.", "vs.", "cf.", "Fig.", "Figs.", "Eq.", "Eqs.",
    "No.", "Sec.", "Dr.", "Mr.", "Mrs.", "Ms.", "Prof.", "approx.", "Ref.", "Refs.",
)

_EN_WORD_RE = re.compile(r"[a-z][a-z0-9]*(?:['’][a-z]+)?|\d+(?:\.\d+)?%?", re.IGNORECASE)
_CJK_RUN_RE = re.compile(r"[\u3400-\u4dbf\u4e00-\u9fff]+")


def normalize_text(text: str) -> str:
    """Normalize PDF/HTML text while joining line-wrap hyphenation."""
    text = unicodedata.normalize("NFKC", text or "")
    text = text.replace("\x00", "").replace("\u00ad", "").replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"(?<=[A-Za-z])[-‐‑]\s*\n\s*(?=[a-z])", "", text)
    # PDF lines inside Chinese sentences should not gain spaces; Latin line wraps should.
    text = re.sub(r"(?<=[\u3400-\u9fff])\s*\n\s*(?=[\u3400-\u9fff])", "", text)
    text = re.sub(r"\s+", " ", text)
    return text.strip()


def split_sentences(text: str) -> list[str]:
    """Split mixed English/Chinese prose without breaking common abbreviations or decimals."""
    protected = normalize_text(text)
    for idx, abbr in enumerate(_ABBREVIATIONS):
        protected = re.sub(re.escape(abbr), abbr[:-1] + chr(0xE000 + idx), protected)
    # Periods in decimals are left alone because they are not followed by whitespace.
    # Bullet glyphs in PDF text often separate sentences without punctuation.
    protected = re.sub(r"[•▪◦●]\s*", "。 ", protected)
    chunks = re.split(r"(?<=[。！？!?])|(?<=[.!?])\s+(?=[A-Z0-9\"“(\[])", protected)
    result: list[str] = []
    for chunk in chunks:
        for idx, _ in enumerate(_ABBREVIATIONS):
            chunk = chunk.replace(chr(0xE000 + idx), ".")
        chunk = re.sub(r"\s+", " ", chunk).strip()
        if len(chunk) >= 12 and re.search(r"[A-Za-z\u3400-\u9fff]", chunk):
            result.append(chunk)
    return result


def _stem_en(word: str) -> str:
    word = word.lower().replace("’", "'")
    if word.endswith("'s"):
        word = word[:-2]
    if len(word) > 4 and word.endswith("ies"):
        word = word[:-3] + "y"
    elif len(word) > 5 and word.endswith("ing"):
        word = word[:-3]
    elif len(word) > 4 and word.endswith("ed"):
        word = word[:-2]
    elif len(word) > 4 and word.endswith("es") and word[-3:] not in {"ses", "xes", "zes", "ches", "shes"}:
        word = word[:-1]
    elif len(word) > 3 and word.endswith("s") and not word.endswith("ss"):
        word = word[:-1]
    return word.strip("'")


def has_negation(text: str) -> bool:
    text = normalize_text(text)
    return bool(EN_NEGATION_RE.search(text) or CN_NEGATION_RE.search(text))


def has_strong_wording(text: str) -> bool:
    text = normalize_text(text)
    return bool(STRONG_EN_RE.search(text) or STRONG_CN_RE.search(text))


def has_hedge(text: str) -> bool:
    text = normalize_text(text)
    return bool(HEDGE_EN_RE.search(text) or HEDGE_CN_RE.search(text))


def tokenize(text: str) -> set[str]:
    """Return informative English word stems and Chinese character bigrams."""
    text = normalize_text(text).casefold()
    # Remove detected negation phrases/words before topical tokenization.
    topical = EN_NEGATION_RE.sub(" ", text)
    topical = CN_NEGATION_RE.sub(" ", topical)
    tokens: set[str] = set()
    for match in _EN_WORD_RE.finditer(topical):
        raw = match.group(0).lower()
        if raw in EN_STOPWORDS:
            continue
        if raw.isalpha() and len(raw) < 3:
            continue
        if raw.endswith("%") and len(raw) <= 2:
            continue
        stem = _stem_en(raw)
        if stem and stem not in EN_STOPWORDS and len(stem) >= 2:
            tokens.add("en:" + stem)
    for run in _CJK_RUN_RE.findall(topical):
        for i in range(len(run) - 1):
            gram = run[i : i + 2]
            if gram[0] in CN_STOP_CHARS or gram[1] in CN_STOP_CHARS:
                continue
            if any(ch in CN_NEG_CHARS for ch in gram):
                continue
            tokens.add("zh:" + gram)
    return tokens


def display_term(token: str) -> str:
    """Hide internal namespace prefixes in reports."""
    return token.split(":", 1)[-1]


@lru_cache(maxsize=None)
def _word_pattern(word: str) -> re.Pattern[str]:
    return re.compile(r"\b" + re.escape(word) + r"\b")


def _contains(text: str, word: str) -> bool:
    if word.isascii() and word.isalpha():
        return _word_pattern(word).search(text) is not None
    return word in text


def antonym_triggers(claim: str) -> list[tuple[str, str]]:
    """Find claim-side antonyms once per claim instead of rescanning all pairs per candidate."""
    claim_l = normalize_text(claim).casefold()
    triggers: list[tuple[str, str]] = []
    for left, right in ANTONYM_PAIRS:
        for own, opposite in ((left, right), (right, left)):
            if _contains(claim_l, own) and not _contains(claim_l, opposite):
                triggers.append((own, opposite))
    return triggers


def antonym_conflicts_from_triggers(triggers: list[tuple[str, str]], evidence: str) -> list[str]:
    """Check only the opposite terms relevant to the current claim."""
    if not triggers:
        return []
    evid_l = normalize_text(evidence).casefold()
    found: list[str] = []
    for own, opposite in triggers:
        if _contains(evid_l, opposite) and not _contains(evid_l, own):
            label = f"{own} ↔ {opposite}"
            if label not in found:
                found.append(label)
    return found


def antonym_conflicts(claim: str, evidence: str) -> list[str]:
    return antonym_conflicts_from_triggers(antonym_triggers(claim), evidence)


def idf_table(token_sets: list[set[str]]) -> tuple[dict[str, float], dict[str, int]]:
    """Return smoothed inverse-document-frequency weights and document frequency."""
    df: Counter[str] = Counter()
    for tokens in token_sets:
        df.update(tokens)
    n = len(token_sets)
    weights = {term: math.log((n + 1) / (freq + 0.5)) + 1.0 for term, freq in df.items()}
    return weights, dict(df)


def coverage(claim_tokens: set[str], evidence_tokens: set[str], weights: dict[str, float]) -> tuple[float, list[str], list[str]]:
    """IDF-weighted share of claim terms present in one evidence segment."""
    if not claim_tokens:
        return 0.0, [], []

    fallback = weights.get("\0unseen", math.log(101 / 0.5) + 1.0)
    claim_weights = {term: weights.get(term, fallback) for term in claim_tokens}
    matched_set = claim_tokens & evidence_tokens
    if not matched_set:
        return 0.0, [], []
    total = sum(claim_weights.values())
    matched = sorted(matched_set, key=lambda t: (-claim_weights[t], t))
    missing_set = claim_tokens - matched_set
    missing = sorted(missing_set, key=lambda t: (-claim_weights[t], t)) if missing_set else []
    score = sum(claim_weights[t] for t in matched) / total if total else 0.0
    return score, matched, missing


def compact_terms(terms: Iterable[str], limit: int = 8) -> list[str]:
    return [display_term(t) for t in list(terms)[:limit]]


def clip_quote(text: str, max_chars: int = 420, focus_terms: Iterable[str] | None = None) -> str:
    """Keep the most relevant window of a long PDF sentence."""
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) <= max_chars:
        return text
    center = 0
    lowered = text.casefold()
    for term in (focus_terms or []):
        visible = display_term(term)
        idx = lowered.find(visible)
        if idx >= 0:
            center = idx
            break
    start = max(0, center - max_chars // 3)
    end = min(len(text), start + max_chars)
    start = max(0, end - max_chars)
    prefix = "…" if start > 0 else ""
    suffix = "…" if end < len(text) else ""
    return prefix + text[start:end].strip() + suffix
