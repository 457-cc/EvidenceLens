"""Tests for deterministic Markdown outline → editable PPTX export."""

from __future__ import annotations

import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path

from pptx import Presentation

from evidence_lens.pptx_export import (
    PptxExportError,
    build_pptx,
    main,
    parse_markdown_to_slides,
)


SAMPLE = """# 学术汇报草稿

#### Slide 1: 低照度图像增强方法研究
- 汇报人：宋文超
- 单位：长春理工大学
- 组会 / 2026-12

#### Slide 2: Outline
1. Background & Motivation
2. Problem Statement
3. Proposed Method
4. Experiments
5. Conclusion

#### Slide 3-4: Background & Motivation
- **核心问题**: 夜间图像常含噪声、细节缺失
  - 低照度场景
- **关键图**: 夜间道路对比图

#### Slide 5: Conclusion
- **总结**: CLAHE 可改善局部对比
- **未来工作**: 更多场景验证

### 💡 演讲建议
- **时间分配**: 背景 2 分钟，方法 5 分钟
- **可能问题**: 为什么选 CLAHE？
"""


def _all_text(slide) -> str:
    chunks = []
    for shape in slide.shapes:
        if getattr(shape, "has_text_frame", False) and shape.has_text_frame:
            chunks.append(shape.text)
    return "\n".join(chunks)


class PptxExportTests(unittest.TestCase):
    def test_parse_explicit_slide_headers_and_trailing_notes(self):
        slides, notes = parse_markdown_to_slides(SAMPLE)
        self.assertEqual(len(slides), 4)
        self.assertEqual(slides[0]["title"], "低照度图像增强方法研究")
        self.assertEqual(slides[0]["bullets"][0]["text"], "汇报人：宋文超")
        self.assertEqual(slides[2]["title"], "Background & Motivation")
        self.assertTrue(any(b["level"] == 1 for b in slides[2]["bullets"]))
        self.assertEqual(slides[3]["title"], "Conclusion")
        self.assertIn("时间分配", notes)
        self.assertNotIn("幻灯片", notes)
        self.assertNotIn("学术汇报草稿", notes)

    def test_parse_generic_markdown_headings_as_fallback(self):
        md = "# 标题\n副标题\n\n## 背景\n- 第一点\n- 第二点\n\n## 结论\n- 完成\n"
        slides, _ = parse_markdown_to_slides(md)
        self.assertEqual([s["title"] for s in slides], ["标题", "背景", "结论"])
        self.assertEqual(slides[0]["bullets"][0]["text"], "副标题")

    def test_empty_markdown_raises_helpful_error(self):
        with self.assertRaises(PptxExportError):
            parse_markdown_to_slides("\n\n#\n")

    def test_build_pptx_creates_editable_wide_deck_with_notes(self):
        with tempfile.TemporaryDirectory() as td:
            out = Path(td) / "talk.pptx"
            result = build_pptx(SAMPLE, out, title="低照度图像增强研究汇报", theme="academic-blue")
            self.assertTrue(result["ok"])
            self.assertEqual(result["slides"], 4)
            self.assertTrue(out.exists())
            self.assertGreater(out.stat().st_size, 10_000)
            prs = Presentation(str(out))
            self.assertEqual(len(prs.slides), 4)
            self.assertAlmostEqual(prs.slide_width / prs.slide_height, 16 / 9, places=3)
            self.assertIn("低照度图像增强研究汇报", _all_text(prs.slides[0]))
            self.assertIn("Outline", _all_text(prs.slides[1]))
            self.assertIn("Background & Motivation", _all_text(prs.slides[2]))
            self.assertIn("低照度场景", _all_text(prs.slides[2]))
            notes = prs.slides[-1].notes_slide.notes_text_frame.text
            self.assertIn("时间分配", notes)
            self.assertIn("为什么选 CLAHE", notes)

    def test_dense_slide_is_split_without_losing_content(self):
        bullets = "\n".join(f"- 第 {i} 条要点：" + "这是需要保留的说明内容。" * 6 for i in range(1, 13))
        md = f"## Slide 1: 密集内容\n{bullets}\n"
        with tempfile.TemporaryDirectory() as td:
            result = build_pptx(md, Path(td) / "dense.pptx")
            self.assertGreater(result["slides"], 1)
            prs = Presentation(str(Path(td) / "dense.pptx"))
            combined = "\n".join(_all_text(s) for s in prs.slides)
            for i in range(1, 13):
                self.assertIn(f"第 {i} 条要点", combined)
            self.assertTrue(any("（续）" in t for t in result["slide_titles"]))

    def test_cli_returns_json_with_pptx_path(self):
        with tempfile.TemporaryDirectory() as td:
            source = Path(td) / "outline.md"
            source.write_text(SAMPLE, encoding="utf-8")
            out = Path(td) / "result.pptx"
            stream = io.StringIO()
            with contextlib.redirect_stdout(stream):
                code = main(["--input", str(source), "--output", str(out), "--theme", "forest"])
            self.assertEqual(code, 0)
            payload = json.loads(stream.getvalue())
            self.assertTrue(payload["ok"])
            self.assertTrue(Path(payload["pptx_path"]).exists())
            self.assertEqual(payload["theme"], "forest")


if __name__ == "__main__":
    unittest.main()
