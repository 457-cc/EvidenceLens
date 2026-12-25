"""Create small, GitHub-renderable Markdown pages for the real course-paper reports.

The complete reports under examples/real-papers/*/rule-report.md stay untouched.
Only the existing claim blocks are re-grouped; navigation and a compact per-page
overview are added. Inputs are the already-sanitized repository copies.
"""
from __future__ import annotations

import json
import re
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent / "examples" / "real-papers"
PAGE_SIZE = 10
PAPERS = [
    ("low-light-image-enhancement", "低照度图像增强课程论文"),
    ("safety-education", "安全教育期末论文"),
]


def cell(text: str, limit: int = 92) -> str:
    flat = re.sub(r"\s+", " ", str(text)).replace("|", "\\|").strip()
    return flat if len(flat) <= limit else flat[: limit - 2] + "…"


def nav(page: int, total: int) -> str:
    parts = ["[← 返回摘要](../README.md)", "[完整 Raw 报告](../rule-report.md)"]
    if page > 1:
        parts.insert(1, f"[← 上一页](page-{page - 1:02d}.md)")
    if page < total:
        parts.append(f"[下一页 →](page-{page + 1:02d}.md)")
    return " · ".join(parts)


def build(folder: str, title: str) -> None:
    base = ROOT / folder
    report = json.loads((base / "rule-report.json").read_text(encoding="utf-8"))
    raw = (base / "rule-report.md").read_text(encoding="utf-8")
    lines = raw.splitlines()
    positions = [i for i, line in enumerate(lines) if re.match(r"^### C\d+\s", line)]
    footer_start = next(i for i, line in enumerate(lines) if line.startswith("## 方法与边界"))
    blocks = []
    for j, pos in enumerate(positions):
        end = positions[j + 1] if j + 1 < len(positions) else footer_start
        blocks.append("\n".join(lines[pos:end]).strip())
    footer = "\n".join(lines[footer_start:]).strip()
    claims = report["claims"]
    total = len(claims)
    assert total == len(blocks) == report["summary"]["total_claims"]
    pages = (total + PAGE_SIZE - 1) // PAGE_SIZE
    out_dir = base / "pages"
    out_dir.mkdir(exist_ok=True)
    s = report["summary"]
    statuses = s["statuses"]
    for page in range(1, pages + 1):
        start = (page - 1) * PAGE_SIZE
        chunk_claims = claims[start:start + PAGE_SIZE]
        chunk_blocks = blocks[start:start + PAGE_SIZE]
        c0 = chunk_claims[0]["id"]
        c1 = chunk_claims[-1]["id"]
        L = [f"# EvidenceLens 证据核验报告 · 第 {page} / {pages} 页", ""]
        L.append(f"> **{title} · 真实离线规则报告** · 本页 {c0}–{c1}（共 {total} 条，每页展示 {PAGE_SIZE} 条）")
        L.append("")
        L.append(nav(page, pages))
        L.append("")
        L.append("> 分页说明：正文的自动状态、主题覆盖度、原文引用与页码保持原报告不变；为便于 GitHub 直接展示，仅按原顺序拆页并添加导航与速览。原报告是离线关键词基线，结果不是事实裁决。")
        L.append("")
        if page == 1:
            L.extend([
                "## 全报告一览",
                "",
                f"- **文献：** {len(report['sources'])} 篇 / {s['segments']} 个证据句段",
                f"- **待核验句子：** {total} 条",
                f"- **生成时间（UTC）：** {report['generated_at']}",
                f"- **引擎：** `{report['engine']}`（本地离线，模型 Token = 0）",
                "",
                "| 自动线索 | 数量 |",
                "|---|---:|",
                f"| ● 较可能支持 | {statuses['likely_supported']} |",
                f"| ◐ 部分相关 | {statuses['partially_supported']} |",
                f"| ○ 证据不足 | {statuses['insufficient_evidence']} |",
                f"| ⚠ 可能冲突 | {statuses['possibly_conflicting']} |",
                f"| ↕ 可能过强 | {statuses['possibly_overstated']} |",
                "",
                "**阅读提醒：**「证据不足」不代表主张错误，只表示当前本地文献库与关键词规则没有找到足够依据。完整解读请看 [摘要与说明](../README.md)。",
                "",
            ])
        L.extend([
            f"## 本页速览 · {c0}–{c1}",
            "",
            "| 编号 | 线索状态 | 主题覆盖 | 主张（摘要） |",
            "|---|---|---:|---|",
        ])
        for claim in chunk_claims:
            L.append(f"| {claim['id']} | {claim['status_label']} | {claim['topic_coverage'] * 100:.0f}% | {cell(claim['text'])} |")
        L.extend(["", "## 逐条证据", ""])
        for block in chunk_blocks:
            L.append(block)
            L.append("")
        L.append("---")
        L.append("")
        L.append(nav(page, pages) + f" · 第 {page} / {pages} 页")
        L.append("")
        if page == pages:
            L.append(footer)
            L.append("")
        else:
            L.append("_方法与边界见完整报告或最后一页。_")
            L.append("")
        path = out_dir / f"page-{page:02d}.md"
        path.write_text("\n".join(L), encoding="utf-8", newline="\n")
        print(f"{path.relative_to(ROOT)}  {path.stat().st_size} bytes  {c0}–{c1}")

    # Small index for direct browsing, and a note in the existing summary.
    idx = [f"# {title} · 分页完整报告", "", f"共 {total} 条，每页 {PAGE_SIZE} 条，可直接在 GitHub 网页阅读。", ""]
    for page in range(1, pages + 1):
        a = claims[(page - 1) * PAGE_SIZE]["id"]
        b = claims[min(page * PAGE_SIZE, total) - 1]["id"]
        idx.append(f"- [第 {page} 页 · {a}–{b}](page-{page:02d}.md)")
    idx.extend(["", "[← 返回摘要与解读](../README.md) · [下载完整 Raw 报告](../rule-report.md)", ""])
    (out_dir / "README.md").write_text("\n".join(idx), encoding="utf-8", newline="\n")
    readme = (base / "README.md").read_text(encoding="utf-8")
    link = "[分页直接浏览完整报告（推荐）](pages/README.md)"
    if "分页直接浏览完整报告" not in readme:
        readme = readme.replace("## 文件\n", "## 分页浏览\n\n" + link + "：按原始顺序每页 10 条，GitHub 网页可直接显示。\n\n## 文件\n")
        (base / "README.md").write_text(readme, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    for folder, title in PAPERS:
        build(folder, title)
