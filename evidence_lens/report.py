"""Human-readable Markdown and machine-readable JSON reports."""

from __future__ import annotations

import json
import re
from pathlib import Path

from .models import STATUS_META


LEGEND_ORDER = [
    "likely_supported",
    "partially_supported",
    "insufficient_evidence",
    "possibly_conflicting",
    "possibly_overstated",
]


def _cell(text: str, limit: int = 70) -> str:
    flat = re.sub(r"\s+", " ", text).replace("|", "\\|").strip()
    return flat if len(flat) <= limit else flat[: limit - 1] + "…"


def _where(hit: dict) -> str:
    if hit.get("page") is not None:
        return f"第 {hit['page']} 页 · 段 {hit['segment']}"
    return f"段 {hit['segment']}"


def render_markdown(report: dict) -> str:
    counts = report["summary"]["statuses"]
    lines: list[str] = []
    lines.append("# EvidenceLens 证据核验报告")
    lines.append("")
    lines.append(f"- **待核验草稿：** `{report['draft']}`")
    lines.append(f"- **文献数 / 证据句段：** {len(report['sources'])} 篇 / {report['summary']['segments']} 段")
    lines.append(f"- **生成时间（UTC）：** {report['generated_at']}")
    lines.append(f"- **核验引擎：** `{report['engine']}`（本地离线、零 Token）")
    lines.append("")
    lines.append("> **先读这句：** EvidenceLens 是“回原文找证据”的助手，不是事实裁决器。它按关键词覆盖与少量否定/反义/语气线索排序并标出风险；同义改写、跨语言、多句推理可能漏召回。所有结论都要点开原文核对。")
    lines.append("")
    lines.append("## 一眼看结果")
    lines.append("")
    lines.append("| 主张数 | ● 较可能支持 | ◐ 部分相关 | ○ 证据不足 | ⚠ 可能冲突 | ↕ 可能过强 |")
    lines.append("|---:|---:|---:|---:|---:|---:|")
    lines.append(
        "| {total} | {likely_supported} | {partially_supported} | {insufficient_evidence} | {possibly_conflicting} | {possibly_overstated} |".format(
            total=report["summary"]["total_claims"], **counts
        )
    )
    lines.append("")
    lines.append("| 编号 | 线索状态 | 主题覆盖 | 主张 | 最佳证据位置 |")
    lines.append("|---|---|---:|---|---|")
    for claim in report["claims"]:
        meta = STATUS_META[claim["status"]]
        best = claim["evidence"][0] if claim["evidence"] else None
        where = f"`{best['source']}` · {_where(best)}" if best else "—"
        lines.append(
            f"| {claim['id']} | {meta['symbol']} {claim['status_label']} | {claim['topic_coverage'] * 100:.0f}% | {_cell(claim['text'])} | {where} |"
        )
    lines.append("")
    lines.append("**状态图例（只表示规则线索，不是置信概率）**")
    lines.append("")
    for key in LEGEND_ORDER:
        lines.append(f"- {STATUS_META[key]['symbol']} **{STATUS_META[key]['label']}**：{STATUS_META[key]['legend']}")
    lines.append("")
    lines.append("## 逐条证据")
    lines.append("")
    for claim in report["claims"]:
        meta = STATUS_META[claim["status"]]
        lines.append(f"### {claim['id']} · {meta['symbol']} {claim['status_label']}")
        lines.append("")
        lines.append(f"**主张：** {claim['text']}")
        lines.append("")
        lines.append(f"**系统提示：** {claim['summary']}")
        lines.append("")
        lines.append(
            f"<sub>草稿第 {claim['draft_line']} 行 · 最高主题覆盖 {claim['topic_coverage'] * 100:.0f}% · "
            f"主张含否定线索：{'是' if claim['claim_has_negation'] else '否'} · "
            f"主张含绝对化措辞：{'是' if claim['claim_has_strong_wording'] else '否'}</sub>"
        )
        lines.append("")
        if not claim["evidence"]:
            lines.append("_未检索到关键词相关的证据句。可尝试补充文献、把代词替换为具体对象，或改写成与原文术语更接近的表述。_")
            lines.append("")
            continue
        for rank, hit in enumerate(claim["evidence"], start=1):
            lines.append(f"**证据候选 {rank}｜主题覆盖 {hit['topic_coverage'] * 100:.0f}%**")
            lines.append("")
            lines.append(f"> {hit['quote']}")
            lines.append("")
            lines.append(f"— `{hit['source']}` · {_where(hit)}")
            lines.append("")
            if hit["matched_terms"]:
                lines.append("- **命中主题词：** " + "、".join(f"`{t}`" for t in hit["matched_terms"]))
            if hit["missing_terms"]:
                lines.append("- **尚未覆盖的词：** " + "、".join(f"`{t}`" for t in hit["missing_terms"]))
            lines.append("- **规则线索：** " + "；".join(hit["reasons"]))
            lines.append("")
        lines.append("**回原文核对：** □ 语义真的一致吗？□ 是否漏了限定条件/比较对象？□ 我需要的是这篇文献的直接证据，还是二手评述？")
        lines.append("")
    lines.append("## 方法与边界")
    lines.append("")
    lines.append("1. **载入：** PDF 按页提取（pypdf），TXT/Markdown/HTML 按段提取；只在本地处理，不上传、不调用模型。")
    lines.append("2. **召回：** 中文按连续汉字二元组、英文按轻量词干；用文献内部的 IDF 加权计算主张词项被候选句覆盖的比例。")
    lines.append("3. **风险线索：** 否定倾向差异、少量反义表达、绝对化措辞对限定词。每条线索都只是提示，必须回原文看上下文。")
    lines.append(f"4. **当前阈值：** 强支持 ≥ {report['thresholds']['strong_coverage']:.0%}；部分相关 ≥ {report['thresholds']['partial_coverage']:.0%}；冲突线索需 ≥ {report['thresholds']['conflict_coverage']:.0%} 主题覆盖；过强表述线索需 ≥ {report['thresholds']['overstated_coverage']:.0%}。阈值是产品启发式，不是统计置信度。")
    lines.append("5. **已知短板：** 同义改写、跨语言证据、代词指代、多句综合、图表/公式/扫描 PDF 均可能漏召回；不要用“证据不足”直接判定主张错误。")
    lines.append("")
    lines.append("---")
    lines.append("")
    lines.append("_EvidenceLens 0.1 · 先找证据，再下结论。_")
    lines.append("")
    return "\n".join(lines)


def write_report(report: dict, out_dir: str | Path, draft_path: str | Path) -> tuple[Path, Path]:
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    stem = Path(draft_path).stem
    md_path = out_dir / f"{stem}_report.md"
    json_path = out_dir / f"{stem}_report.json"
    md_path.write_text(render_markdown(report), encoding="utf-8")
    json_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    return md_path, json_path
