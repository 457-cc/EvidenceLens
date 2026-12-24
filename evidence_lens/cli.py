"""Command-line entry point used both standalone and by the DeepSeek Harness wrapper."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from .extraction import ExtractionError
from .report import write_report
from .verify import DraftError, verify_claims


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="evidence-lens",
        description="EvidenceLens：把阅读笔记/草稿中的主张逐条对照本地论文，给出处、覆盖度与风险线索。",
    )
    parser.add_argument("--draft", required=True, help="待核验的 .md/.txt 草稿；标题/空行忽略，每个句子或 bullet 视为一条主张")
    parser.add_argument("--sources", nargs="+", action="extend", required=True, help="一个或多个本地 PDF/TXT/Markdown/HTML 文件或目录")
    parser.add_argument("--out-dir", default="evidence-reports", help="报告输出目录（默认 ./evidence-reports）")
    parser.add_argument("--top-k", type=int, default=3, help="每条主张最多展示多少条证据候选（1–20，默认 3）")
    parser.add_argument("--cache-dir", default=None, help="可选：PDF 提取缓存目录；默认使用 <out-dir>/.cache，按文件大小/修改时间复用")
    parser.add_argument("--machine", action="store_true", help="只输出机器可读 JSON 摘要（供插件调用）")
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = _parser()
    args = parser.parse_args(argv)
    try:
        report = verify_claims(
            args.draft,
            args.sources,
            top_k=args.top_k,
            cache_dir=args.cache_dir or str(Path(args.out_dir) / ".cache"),
        )
        md_path, json_path = write_report(report, args.out_dir, args.draft)
    except (DraftError, ExtractionError, ValueError, OSError) as exc:
        if args.machine:
            print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False))
        else:
            print(f"EvidenceLens: {exc}", file=sys.stderr)
        return 2
    machine = {
        "ok": True,
        "report_md": str(md_path.resolve()),
        "report_json": str(json_path.resolve()),
        "summary": report["summary"],
        "claims": [
            {
                "id": c["id"],
                "status": c["status"],
                "status_label": c["status_label"],
                "topic_coverage": c["topic_coverage"],
                "text": c["text"],
                "summary": c["summary"],
                "evidence": c["evidence"],
            }
            for c in report["claims"]
        ],
        "sources": report["sources"],
    }
    if args.machine:
        print(json.dumps(machine, ensure_ascii=False))
        return 0
    s = report["summary"]
    print("EvidenceLens · 证据核验完成")
    print(f"  草稿：{report['draft']}")
    print(f"  文献：{len(report['sources'])} 篇 / {s['segments']} 个证据句段")
    print("  结果：" + "  ".join(f"{c['id']}={c['status_label']}" for c in report["claims"]))
    print(f"  Markdown 报告：{md_path.resolve()}")
    print(f"  JSON 报告：{json_path.resolve()}")
    print("  提醒：这是帮助回原文找证据的线索，不是事实裁决。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
