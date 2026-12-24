"""Shared data structures and user-facing labels."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Any


STATUS_META: dict[str, dict[str, str]] = {
    "likely_supported": {
        "label": "较可能支持",
        "symbol": "●",
        "legend": "关键词覆盖较高，未触发明显反证线索",
    },
    "partially_supported": {
        "label": "部分相关，需核对",
        "symbol": "◐",
        "legend": "找到相关表述，但覆盖不完整或表述有差异",
    },
    "insufficient_evidence": {
        "label": "证据不足",
        "symbol": "○",
        "legend": "当前文献中没有找到足够相关的证据",
    },
    "possibly_conflicting": {
        "label": "可能冲突",
        "symbol": "⚠",
        "legend": "主题相近但否定词或反义表达不一致，需回原文核对",
    },
    "possibly_overstated": {
        "label": "相关，但表述可能过强",
        "symbol": "↕",
        "legend": "找到相关证据，但原文使用了限定或不确定性措辞",
    },
}


@dataclass(frozen=True)
class EvidenceSegment:
    source: str
    page: int | None
    segment: int
    text: str

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class SourceDocument:
    path: str
    format: str
    pages: int | None
    segments: list[EvidenceSegment]
    warnings: list[str] = field(default_factory=list)
    cache_hit: bool = False

    def meta(self) -> dict[str, Any]:
        return {
            "path": self.path,
            "format": self.format,
            "pages": self.pages,
            "segments": len(self.segments),
            "warnings": self.warnings,
            "cache_hit": self.cache_hit,
        }


@dataclass
class EvidenceHit:
    source: str
    page: int | None
    segment: int
    quote: str
    topic_coverage: float
    matched_terms: list[str]
    missing_terms: list[str]
    polarity_difference: bool = False
    antonym_conflicts: list[str] = field(default_factory=list)
    overstated: bool = False
    reasons: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class ClaimResult:
    id: str
    text: str
    draft_line: int
    status: str
    status_label: str
    summary: str
    topic_coverage: float
    claim_has_negation: bool
    claim_has_strong_wording: bool
    missing_terms: list[str]
    evidence: list[EvidenceHit]

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)
