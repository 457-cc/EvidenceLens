"""Small dependency-light bridge for reading Word (.docx) draft paragraphs.

Only paragraph/table text is extracted. Images, charts, comments, tracked
changes and text boxes are not interpreted. Headings/subtitles are prefixed
with Markdown markers so evidence-lens skips them as claims.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path


class DocxTextError(ValueError):
    pass


def read_docx_as_text(path: str | Path) -> str:
    p = Path(path)
    if p.suffix.lower() != ".docx":
        raise DocxTextError(f"只支持 .docx 草稿：{p.name}")
    if not p.exists() or not p.is_file():
        raise DocxTextError(f"找不到 Word 草稿：{p}")
    try:
        from docx import Document
    except Exception as exc:  # pragma: no cover - optional dependency error path
        raise DocxTextError("读取 .docx 需要 python-docx：请运行 python -m pip install -r requirements.txt") from exc
    try:
        document = Document(str(p))
    except Exception as exc:
        raise DocxTextError(f"无法读取 {p.name}：请确认它是有效的 .docx（不是改后缀的 .doc）；{exc}") from exc

    lines: list[str] = []
    for paragraph in document.paragraphs:
        text = paragraph.text.strip()
        if not text:
            continue
        style = (getattr(getattr(paragraph, "style", None), "name", "") or "").strip()
        low = style.lower()
        if low.startswith(("heading", "title")) or style.startswith("标题"):
            # Markdown headings are ignored by both the Python and Node claim extractors.
            lines.append("# " + text)
        elif low.startswith("subtitle") or style.startswith("副标题"):
            lines.append("> " + text)
        else:
            lines.append(text)

    # Include simple table rows too; they may contain student-written claims or notes.
    for table in document.tables:
        for row in table.rows:
            cells: list[str] = []
            seen_cells: set[str] = set()
            for cell in row.cells:
                try:
                    value = cell.text.strip()
                except Exception:
                    value = ""
                if value and value not in seen_cells:  # merged cells may repeat
                    cells.append(value)
                    seen_cells.add(value)
            if cells:
                lines.append(" | ".join(cells))

    # Text boxes are not exposed by python-docx's high-level API; warn indirectly
    # by keeping extraction documented as paragraphs + tables only.
    if not lines:
        raise DocxTextError(f"没有从 {p.name} 的正文段落或表格读到文字。")
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="evidence-lens-docx")
    parser.add_argument("--input", required=True)
    args = parser.parse_args(argv)
    try:
        text = read_docx_as_text(args.input)
        print(json.dumps({"ok": True, "text": text, "characters": len(text)}, ensure_ascii=False))
        return 0
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False))
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
