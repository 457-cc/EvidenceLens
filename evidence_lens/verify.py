"""Deterministic claim-to-evidence retrieval and conservative status labelling."""

from __future__ import annotations

import math
import re
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterable

from .extraction import ExtractionError, load_sources
from .models import ClaimResult, EvidenceHit, STATUS_META, SourceDocument
from .text import (
    antonym_conflicts_from_triggers,
    antonym_triggers,
    clip_quote,
    compact_terms,
    has_hedge,
    has_negation,
    has_strong_wording,
    idf_table,
    split_sentences,
    tokenize,
)


DEFAULT_THRESHOLDS = {
    "strong_coverage": 0.68,
    "partial_coverage": 0.38,
    "conflict_coverage": 0.55,
    "overstated_coverage": 0.45,
}


class DraftError(ValueError):
    """Raised when reading notes cannot be parsed into claims."""


@dataclass(frozen=True)
class DraftClaim:
    id: str
    text: str
    draft_line: int


def _clean_markdown_line(line: str) -> str:
    line = re.sub(r"^\s*>\s?", "", line)
    line = re.sub(r"^\s*(?:[-*+•]|\d+[.)、])\s+", "", line)
    line = re.sub(r"!\[([^\]]*)\]\([^)]+\)", r"\1", line)
    line = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", line)
    line = re.sub(r"[*_~`]{1,3}", "", line)
    line = re.sub(r"https?://\S+", "", line)
    return re.sub(r"\s+", " ", line).strip()


def load_claims(path: str | Path) -> list[DraftClaim]:
    """Read a notes/draft file as one-claim-per-sentence or bullet."""
    path = Path(path)
    if not path.exists() or not path.is_file():
        raise DraftError(f"找不到待核验草稿：{path}")
    if path.suffix.lower() == ".docx":
        try:
            from .docx_text import read_docx_as_text
            raw = read_docx_as_text(path)
        except Exception as exc:
            raise DraftError(str(exc)) from exc
    else:
        try:
            raw = path.read_text(encoding="utf-8-sig")
        except UnicodeDecodeError:
            try:
                raw = path.read_text(encoding="gb18030")
            except Exception as exc:
                raise DraftError(f"无法解码草稿 {path}：请保存为 UTF-8 或 GB18030") from exc
        except OSError as exc:
            raise DraftError(f"无法读取草稿 {path}：{exc}") from exc
    claims: list[DraftClaim] = []
    in_code = False
    for line_no, original in enumerate(raw.splitlines(), start=1):
        stripped = original.strip()
        if stripped.startswith("```"):
            in_code = not in_code
            continue
        if (
            in_code
            or not stripped
            or stripped.startswith("#")
            or stripped.startswith(">")
            or re.fullmatch(r"[-*_]{3,}", stripped)
        ):
            continue
        cleaned = _clean_markdown_line(original)
        if len(cleaned) < 4:
            continue
        pieces = split_sentences(cleaned)
        if not pieces:
            pieces = [cleaned]
        for piece in pieces:
            claims.append(DraftClaim(id=f"C{len(claims) + 1}", text=piece, draft_line=line_no))
    if not claims:
        raise DraftError("草稿里没有找到可核验的句子。请每个要点单独一行，或写成完整句子。")
    return claims


def _status_for(
    top: EvidenceHit | None,
    all_hits: list[EvidenceHit],
    thresholds: dict[str, float],
) -> str:
    if top is None:
        return "insufficient_evidence"
    # Contradiction is more actionable than a plain low score, but only when topical overlap is
    # substantial AND comparable to the best-matching evidence. Lower-ranked keyword coincidences
    # elsewhere on a page are not allowed to overrule a much stronger topical match.
    near_top = max(0.0, top.topic_coverage - 0.08)
    for hit in all_hits:
        if hit.topic_coverage >= max(thresholds["conflict_coverage"], near_top) and (
            hit.polarity_difference or hit.antonym_conflicts
        ):
            return "possibly_conflicting"
    if any(h.topic_coverage >= thresholds["overstated_coverage"] and h.overstated for h in all_hits):
        return "possibly_overstated"
    if top.topic_coverage >= thresholds["strong_coverage"]:
        return "likely_supported"
    if top.topic_coverage >= thresholds["partial_coverage"]:
        return "partially_supported"
    return "insufficient_evidence"


def _summary_for(status: str, top: EvidenceHit | None) -> str:
    if top is None:
        return "没有找到足够相关的证据句；这不等于主张错误，只代表当前文献库无法支持它。"
    if status == "possibly_conflicting":
        reason = []
        if top.polarity_difference:
            reason.append("否认/否定倾向不同")
        if top.antonym_conflicts:
            reason.append("出现反义表达 " + "、".join(top.antonym_conflicts))
        return "找到高度相关表述，但" + "；".join(reason) + "。请回原文核对否定范围或比较方向。"
    if status == "possibly_overstated":
        return "找到相关证据，但主张含绝对化措辞，而证据使用了程度、可能性或限定性表述。"
    if status == "likely_supported":
        return "找到关键词覆盖较高的证据句，且未触发明显否定/反义/过强措辞线索；仍需回原文确认语义。"
    if status == "partially_supported":
        return "找到相关证据，但仍有重要关键词缺失或表述不完全一致，建议人工核对上下文。"
    return "只找到零散关键词重合，尚不足以形成可用证据；建议补充文献或改写检索表述。"


def verify_claims(
    draft_path: str | Path,
    source_inputs: Iterable[str | Path],
    *,
    top_k: int = 3,
    thresholds: dict[str, float] | None = None,
    cache_dir: str | Path | None = None,
) -> dict:
    """Run the offline baseline and return a JSON-serializable verification report."""
    if top_k < 1 or top_k > 20:
        raise ValueError("top_k must be between 1 and 20")
    limits = dict(DEFAULT_THRESHOLDS)
    if thresholds:
        limits.update(thresholds)
    claims = load_claims(draft_path)
    documents: list[SourceDocument] = load_sources(source_inputs, cache_dir=cache_dir)

    flat: list[tuple[SourceDocument, EvidenceSegment]] = []
    token_sets: list[set[str]] = []
    for doc in documents:
        for segment in doc.segments:
            flat.append((doc, segment))
            token_sets.append(tokenize(segment.text))
    if not flat or not any(token_sets):
        raise ExtractionError("文献中未提取到可索引的词汇。")
    weights, _ = idf_table(token_sets)
    weights["\0unseen"] = math.log((len(token_sets) + 1) / 0.5) + 1.0
    evidence_tokens = token_sets
    # Inverted index: a claim only needs to visit segments sharing at least one topic token.
    postings: dict[str, list[int]] = defaultdict(list)
    for segment_index, tokens in enumerate(evidence_tokens):
        for term in tokens:
            postings[term].append(segment_index)
    evidence_neg = [has_negation(seg.text) for _, seg in flat]
    evidence_hedge = [has_hedge(seg.text) for _, seg in flat]
    evidence_strong = [has_strong_wording(seg.text) for _, seg in flat]

    results: list[ClaimResult] = []
    for claim in claims:
        claim_tokens = tokenize(claim.text)
        claim_neg = has_negation(claim.text)
        claim_strong = has_strong_wording(claim.text)
        fallback = weights["\0unseen"]
        claim_weights = {term: weights.get(term, fallback) for term in claim_tokens}
        total_weight = sum(claim_weights.values())
        triggers = antonym_triggers(claim.text)
        candidate_indices: set[int] = set()
        for term in claim_tokens:
            candidate_indices.update(postings.get(term, ()))
        hits: list[EvidenceHit] = []
        for index in candidate_indices:
            doc, segment = flat[index]
            matched_set = claim_tokens & evidence_tokens[index]
            if not matched_set:
                continue
            matched = sorted(matched_set, key=lambda t: (-claim_weights[t], t))
            missing_set = claim_tokens - matched_set
            missing = sorted(missing_set, key=lambda t: (-claim_weights[t], t)) if missing_set else []
            cov = sum(claim_weights[t] for t in matched) / total_weight if total_weight else 0.0
            polarity_difference = bool(claim_neg != evidence_neg[index])
            antonyms = (
                antonym_conflicts_from_triggers(triggers, segment.text)
                if cov >= limits["conflict_coverage"]
                else []
            )
            overstated = bool(
                claim_strong
                and cov >= limits["overstated_coverage"]
                and evidence_hedge[index]
                and not evidence_strong[index]
            )
            reasons: list[str] = []
            if polarity_difference:
                reasons.append("主张与证据句的否定线索不同，需确认否定范围")
            if antonyms:
                reasons.append("可能的方向/反义冲突：" + "、".join(antonyms))
            if overstated:
                reasons.append("主张含绝对化措辞，证据句含限定/程度措辞")
            if not reasons:
                reasons.append("以主题词重合为主，未触发规则化反证线索")
            hits.append(
                EvidenceHit(
                    source=doc.path,
                    page=segment.page,
                    segment=segment.segment,
                    quote=clip_quote(segment.text, focus_terms=matched),
                    topic_coverage=round(cov, 4),
                    matched_terms=compact_terms(matched, 10),
                    missing_terms=compact_terms(missing, 8),
                    polarity_difference=polarity_difference,
                    antonym_conflicts=antonyms,
                    overstated=overstated,
                    reasons=reasons,
                )
            )
        hits.sort(key=lambda h: (-h.topic_coverage, h.source, h.page or 0, h.segment))
        top = hits[0] if hits else None
        status = _status_for(top, hits, limits)
        # If a slightly lower-ranked hit triggered conflict/overstatement, bring the decisive
        # evidence into the returned set without changing the top coverage number.
        selected = [] if status == "insufficient_evidence" else hits[:top_k]
        if status == "possibly_conflicting":
            decisive = next(
                h for h in hits
                if h.topic_coverage >= max(limits["conflict_coverage"], top.topic_coverage - 0.08)
                and (h.polarity_difference or h.antonym_conflicts)
            )
            if decisive not in selected:
                selected = [decisive] + selected[: max(0, top_k - 1)]
        elif status == "possibly_overstated":
            decisive = next(h for h in hits if h.topic_coverage >= limits["overstated_coverage"] and h.overstated)
            if decisive not in selected:
                selected = [decisive] + selected[: max(0, top_k - 1)]
        results.append(
            ClaimResult(
                id=claim.id,
                text=claim.text,
                draft_line=claim.draft_line,
                status=status,
                status_label=STATUS_META[status]["label"],
                summary=_summary_for(status, selected[0] if selected else None),
                topic_coverage=top.topic_coverage if top else 0.0,
                claim_has_negation=claim_neg,
                claim_has_strong_wording=claim_strong,
                missing_terms=top.missing_terms if top else [],
                evidence=selected,
            )
        )

    summary = {status: sum(1 for r in results if r.status == status) for status in STATUS_META}
    return {
        "schema_version": "0.1",
        "engine": "evidence-lens-offline-baseline",
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "draft": str(Path(draft_path).resolve()),
        "thresholds": limits,
        "top_k": top_k,
        "sources": [doc.meta() for doc in documents],
        "summary": {"total_claims": len(results), "segments": len(flat), "statuses": summary},
        "claims": [r.to_dict() for r in results],
        "limitations": [
            "本报告是离线关键词与启发式线索基线，不是事实裁决，也不能证明主张为真。",
            "中文按字符二元组、英文按词干匹配；同义改写、跨语言主张和需要多句推理的结论容易漏召回。",
            "否定词与反义词表是高精度启发式，会受否定范围、转折和上下文影响，必须回原文核对。",
            "检索范围仅限提供的本地文件；证据不足不等于主张错误。",
        ],
    }
