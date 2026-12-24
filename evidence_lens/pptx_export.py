"""Markdown slide outline → editable PowerPoint (.pptx) for EvidenceLens.

This is a deterministic renderer, not another model call. It understands the
outline shape produced by research-writing-skill #30 (``Slide N: title`` headers
with bullet lines) and also falls back to ordinary Markdown H1/H2 sections.
"""

from __future__ import annotations

import argparse
import json
import math
import re
from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.util import Inches, Pt


class PptxExportError(ValueError):
    """Raised when Markdown cannot be turned into a usable slide deck."""


SLIDE_HEADER = re.compile(
    r"^\s{0,3}#{1,6}\s*(?:"
    r"Slide\s+\d+(?:\s*[-–—~至]\s*\d+)?"
    r"|第\s*\d+\s*(?:[-–—~至]\s*\d+\s*)?页"
    r"|幻灯片\s*\d+(?:\s*[-–—~至]\s*\d+)?"
    r")\s*[:：.\-–—]?\s*(.*?)\s*$",
    re.IGNORECASE,
)
ANY_HEADING = re.compile(r"^\s{0,3}(#{1,6})\s+(.+?)\s*$")
LIST_LINE = re.compile(r"^(\s*)(?:[-*+•]|\d+[.)、]|[（(]\d+[）)])\s+(.+?)\s*$")

THEMES = {
    "academic-blue": {
        "primary": "12355B", "accent": "1B7F9E", "background": "F7F9FC",
        "text": "1F2937", "muted": "64748B", "light": "E8F1F8",
    },
    "forest": {
        "primary": "174A3B", "accent": "3C8D6B", "background": "F6FAF7",
        "text": "1F2933", "muted": "60726A", "light": "E3F0E9",
    },
    "mono": {
        "primary": "202020", "accent": "666666", "background": "FAFAFA",
        "text": "222222", "muted": "666666", "light": "EEEEEE",
    },
}


def _clean_inline(text: str) -> str:
    text = str(text or "").strip()
    text = re.sub(r"!\[([^\]]*)\]\([^)]+\)", r"\1", text)
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    text = re.sub(r"(\*\*|__)(.*?)\1", r"\2", text)
    text = re.sub(r"`([^`]+)`", r"\1", text)
    text = re.sub(r"(?<!\w)[*_]([^*_]+)[*_](?!\w)", r"\1", text)
    text = re.sub(r"^\[(.*)\]$", r"\1", text)
    return re.sub(r"\s+", " ", text).strip()


def _parse_lines(lines: list[str]) -> list[dict]:
    bullets: list[dict] = []
    for raw in lines:
        line = raw.rstrip()
        if not line.strip():
            continue
        if re.match(r"^\s*(?:---+|\*\*\*+|___+)\s*$", line):
            continue
        if re.match(r"^\s*<!--.*-->\s*$", line):
            continue
        stripped = line.strip()
        if re.fullmatch(r"#{1,6}|[-*_]{3,}", stripped):
            continue
        stripped = re.sub(r"^>\s?", "", stripped)
        match = LIST_LINE.match(line)
        if match:
            indent = len(match.group(1).expandtabs(2))
            text = _clean_inline(match.group(2))
            level = 1 if indent >= 2 else 0
        else:
            text = _clean_inline(stripped)
            level = 1 if line.startswith(("  ", "\t")) else 0
        if not text:
            continue
        bullets.append({"text": text, "level": level})
    return bullets


def parse_markdown_to_slides(markdown: str, title: str | None = None) -> tuple[list[dict], str]:
    """Return (slides, trailing_notes).

    A slide is {title, bullets:[{text, level}]}. Trailing non-slide sections
    (e.g. 💡 演讲建议) become speaker notes, not visible slides.
    """
    lines = str(markdown or "").replace("\r\n", "\n").replace("\r", "\n").split("\n")
    explicit = any(SLIDE_HEADER.match(line) for line in lines)
    slides: list[dict] = []
    notes_lines: list[str] = []
    if explicit:
        current: dict | None = None
        in_notes = False
        for line in lines:
            m = SLIDE_HEADER.match(line)
            if m:
                current = {"title": _clean_inline(m.group(1)) or f"Slide {len(slides) + 1}", "lines": []}
                slides.append(current)
                in_notes = False
                continue
            heading = ANY_HEADING.match(line)
            if heading and re.search(r"建议|备注|演讲|speaker|note", heading.group(2), re.I):
                in_notes = True
                current = None
                notes_lines.append(line)
                continue
            if current is not None and not in_notes:
                current["lines"].append(line)
            elif in_notes:
                notes_lines.append(line)
    else:
        current = None
        for line in lines:
            heading = ANY_HEADING.match(line)
            if heading and len(heading.group(1)) <= 4:
                current = {"title": _clean_inline(heading.group(2)), "lines": []}
                slides.append(current)
            elif current is not None:
                current["lines"].append(line)
            elif line.strip() and not re.fullmatch(r"#{1,6}|[-*_\s]+", line.strip()):
                # Preamble before the first heading is a title slide.
                if not slides or slides[0]["title"] != "Untitled":
                    slides.insert(0, {"title": "Untitled", "lines": []})
                slides[0]["lines"].append(line)
        if not slides:
            bullets = _parse_lines(lines)
            if bullets:
                slides = [{"title": title or "Presentation", "lines": lines}]

    parsed: list[dict] = []
    for slide in slides:
        bullets = _parse_lines(slide["lines"])
        parsed.append({"title": slide["title"], "bullets": bullets})

    # Remove leading deck-title duplicates from content preamble if necessary.
    if title:
        if not parsed:
            parsed.append({"title": title, "bullets": []})
        else:
            parsed[0]["title"] = title
    if not parsed:
        raise PptxExportError("Markdown 中没有找到可用的幻灯片标题或大纲内容。请使用 `## Slide 1: 标题` + `- 要点`。")
    return parsed, "\n".join(notes_lines).strip()


def _split_long_slides(slides: list[dict]) -> list[dict]:
    """Pack dense outlines onto readable slides without dropping content."""
    out: list[dict] = []
    for idx, slide in enumerate(slides):
        bullets = slide["bullets"]
        if idx == 0 and len(bullets) <= 6:
            out.append(slide)
            continue
        total_weight = sum(len(b["text"]) + (b["level"] + 1) * 12 for b in bullets)
        if idx != 0 and len(bullets) <= 7 and total_weight <= 780:
            out.append(slide)
            continue
        # Balance dense slides evenly instead of leaving a one-line orphan page.
        n_chunks = max(1, math.ceil(len(bullets) / 7), math.ceil(total_weight / 780))
        target_count = math.ceil(len(bullets) / n_chunks)
        target_weight = total_weight / n_chunks
        chunks: list[list[dict]] = []
        current: list[dict] = []
        chars = 0
        for bullet in bullets:
            weight = len(bullet["text"]) + (bullet["level"] + 1) * 12
            if current and (len(current) >= target_count or (chars + weight > target_weight * 1.2 and len(chunks) < n_chunks - 1)):
                chunks.append(current)
                current = []
                chars = 0
            current.append(bullet)
            chars += weight
        if current:
            chunks.append(current)
        for j, chunk in enumerate(chunks):
            out.append({"title": slide["title"] + ("（续）" if j else ""), "bullets": chunk})
    return out


def _rgb(hex_color: str) -> RGBColor:
    return RGBColor.from_string(hex_color)


def _set_font(run, size: float, color: str, bold: bool = False, font: str = "Microsoft YaHei") -> None:
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.name = font
    run.font.color.rgb = _rgb(color)
    rpr = run._r.get_or_add_rPr()
    ea = rpr.find(qn("a:ea"))
    if ea is None:
        ea = rpr.makeelement(qn("a:ea"), {})
        rpr.append(ea)
    ea.set("typeface", font)


def _add_rect(slide, left, top, width, height, fill: str, shape=MSO_SHAPE.RECTANGLE):
    box = slide.shapes.add_shape(shape, left, top, width, height)
    box.fill.solid()
    box.fill.fore_color.rgb = _rgb(fill)
    box.line.fill.background()
    return box


def _set_bullet(paragraph, level: int, color: str) -> None:
    p_pr = paragraph._p.get_or_add_pPr()
    p_pr.set("marL", str(int(Inches(0.34 + 0.32 * level))))
    p_pr.set("indent", str(-int(Inches(0.24))))
    for tag in ("a:buNone", "a:buChar", "a:buAutoNum"):
        for old in p_pr.findall(qn(tag)):
            p_pr.remove(old)
    bu_font = p_pr.makeelement(qn("a:buFont"), {"typeface": "Arial"})
    p_pr.append(bu_font)
    bu_char = p_pr.makeelement(qn("a:buChar"), {"char": "•" if level == 0 else "–"})
    p_pr.append(bu_char)


def _text_box(slide, left, top, width, height, text: str, size: float, color: str, bold: bool = False, align=PP_ALIGN.LEFT):
    shape = slide.shapes.add_textbox(left, top, width, height)
    tf = shape.text_frame
    tf.clear()
    tf.word_wrap = True
    tf.margin_left = Inches(0.05)
    tf.margin_right = Inches(0.05)
    tf.margin_top = Inches(0.03)
    tf.margin_bottom = Inches(0.03)
    p = tf.paragraphs[0]
    p.alignment = align
    run = p.add_run()
    run.text = text
    _set_font(run, size, color, bold)
    return shape


def _render_title_slide(prs, slide_data: dict, theme: dict, idx: int):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    slide.background.fill.solid()
    slide.background.fill.fore_color.rgb = _rgb(theme["primary"])
    _add_rect(slide, 0, 0, Inches(0.22), prs.slide_height, theme["accent"])
    _add_rect(slide, Inches(1.0), Inches(3.12), Inches(1.1), Inches(0.07), "F2C94C")
    _text_box(slide, Inches(0.95), Inches(1.25), Inches(11.45), Inches(1.8), slide_data["title"], 38, "FFFFFF", True)
    if slide_data["bullets"]:
        shape = slide.shapes.add_textbox(Inches(0.98), Inches(3.48), Inches(11.1), Inches(2.15))
        tf = shape.text_frame
        tf.clear()
        tf.word_wrap = True
        title_sub_size = 19 if len(slide_data["bullets"]) <= 4 else 17
        for j, b in enumerate(slide_data["bullets"][:6]):
            p = tf.paragraphs[0] if j == 0 else tf.add_paragraph()
            run = p.add_run()
            run.text = b["text"]
            _set_font(run, title_sub_size, "DCE9F5", False)
            p.space_after = Pt(3)
    _text_box(slide, Inches(0.98), Inches(6.92), Inches(8.0), Inches(0.3), "EvidenceLens · Research Writing", 10.5, "B7CEE4")
    return slide


def _render_content_slide(prs, slide_data: dict, theme: dict, idx: int, total: int, notes: str = ""):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    slide.background.fill.solid()
    slide.background.fill.fore_color.rgb = _rgb(theme["background"])
    _add_rect(slide, 0, 0, prs.slide_width, Inches(0.12), theme["accent"])
    _add_rect(slide, Inches(0.62), Inches(0.48), Inches(0.09), Inches(0.68), theme["accent"])
    title_size = 29 if len(slide_data["title"]) <= 30 else 25
    _text_box(slide, Inches(0.86), Inches(0.36), Inches(11.7), Inches(0.86), slide_data["title"], title_size, theme["primary"], True)
    _add_rect(slide, Inches(0.88), Inches(1.29), Inches(11.55), Inches(0.025), theme["accent"])

    bullets = slide_data["bullets"]
    body_chars = sum(len(b["text"]) for b in bullets)
    size = 22
    if body_chars > 420 or len(bullets) > 6:
        size = 20
    if body_chars > 620 or len(bullets) > 8:
        size = 18
    box = slide.shapes.add_textbox(Inches(0.82), Inches(1.52), Inches(11.65), Inches(5.2))
    tf = box.text_frame
    tf.clear()
    tf.word_wrap = True
    tf.vertical_anchor = MSO_ANCHOR.TOP
    if not bullets:
        tf.paragraphs[0].add_run().text = "（本页无正文；请补充要点或图示）"
        for run in tf.paragraphs[0].runs:
            _set_font(run, 20, theme["muted"])
    for j, b in enumerate(bullets):
        p = tf.paragraphs[0] if j == 0 else tf.add_paragraph()
        p.level = min(1, b["level"])
        p.space_after = Pt(10 if b["level"] == 0 else 6)
        p.line_spacing = 1.12
        _set_bullet(p, b["level"], theme["accent"])
        run = p.add_run()
        run.text = b["text"]
        _set_font(run, size if b["level"] == 0 else max(16, size - 2), theme["text"], False)
    _text_box(slide, Inches(11.55), Inches(7.01), Inches(1.2), Inches(0.25), f"{idx + 1} / {total}", 9.5, theme["muted"], align=PP_ALIGN.RIGHT)
    _text_box(slide, Inches(0.82), Inches(7.01), Inches(6.0), Inches(0.25), "EvidenceLens · 学术汇报", 9.5, theme["muted"])
    if notes:
        tf_notes = slide.notes_slide.notes_text_frame
        tf_notes.text = notes
    return slide


def build_pptx(markdown: str, output_path: str | Path, *, title: str | None = None, theme: str = "academic-blue") -> dict:
    theme = theme if theme in THEMES else "academic-blue"
    parsed, notes = parse_markdown_to_slides(markdown, title=title)
    deck = _split_long_slides(parsed)
    palette = THEMES[theme]
    prs = Presentation()
    prs.slide_width = Inches(40 / 3)
    prs.slide_height = Inches(7.5)
    # Clear the default template's single unused slide? Presentation() starts with zero slides.
    total = len(deck)
    for i, slide_data in enumerate(deck):
        if i == 0:
            _render_title_slide(prs, slide_data, palette, i)
        else:
            _render_content_slide(prs, slide_data, palette, i, total, notes if i == total - 1 else "")
    if total == 1 and notes:
        prs.slides[0].notes_slide.notes_text_frame.text = notes
    out = Path(output_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    prs.core_properties.title = deck[0]["title"]
    prs.core_properties.author = "EvidenceLens"
    prs.core_properties.subject = "Research presentation generated from a Markdown outline"
    try:
        prs.save(str(out))
    except PermissionError as exc:
        raise PptxExportError(f"无法写入 {out}：文件可能正被 PowerPoint/WPS 打开。请关闭后重试。") from exc
    return {
        "ok": True,
        "pptx_path": str(out.resolve()),
        "slides": total,
        "slide_titles": [s["title"] for s in deck],
        "theme": theme,
        "notes_chars": len(notes),
    }


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="evidence-lens-pptx", description="EvidenceLens Markdown 大纲 → 可编辑 PPTX")
    parser.add_argument("--input", required=True, help="Markdown 大纲路径")
    parser.add_argument("--output", required=True, help="输出 .pptx 路径")
    parser.add_argument("--title", default=None, help="可选：覆盖第一页标题")
    parser.add_argument("--theme", default="academic-blue", choices=sorted(THEMES))
    return parser


def main(argv: list[str] | None = None) -> int:
    args = _parser().parse_args(argv)
    try:
        source = Path(args.input)
        if not source.exists() or not source.is_file():
            raise PptxExportError(f"找不到 Markdown 大纲：{source}")
        markdown = source.read_text(encoding="utf-8-sig")
        result = build_pptx(markdown, args.output, title=args.title, theme=args.theme)
        print(json.dumps(result, ensure_ascii=False))
        return 0
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False))
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
