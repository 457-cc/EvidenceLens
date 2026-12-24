"""Tests for direct .docx draft support."""

from __future__ import annotations

import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path

from docx import Document

from evidence_lens.docx_text import DocxTextError, main, read_docx_as_text
from evidence_lens.verify import DraftError, load_claims


class DocxDraftTests(unittest.TestCase):
    def _make_docx(self, folder: str) -> Path:
        path = Path(folder) / "论文草稿.docx"
        doc = Document()
        doc.add_heading("这是一篇不应被核验的论文标题", level=1)
        doc.add_paragraph("第一句是可核验的论文主张内容。第二句也是可核验的论文主张内容。")
        doc.add_paragraph("")  # empty paragraph ignored
        doc.add_paragraph("第三句是另一个要点。")
        table = doc.add_table(rows=1, cols=2)
        table.cell(0, 0).text = "指标"
        table.cell(0, 1).text = "PSNR 越高代表图像质量越好"
        doc.save(path)
        return path

    def test_extract_paragraphs_tables_and_heading_markers(self):
        with tempfile.TemporaryDirectory() as td:
            path = self._make_docx(td)
            text = read_docx_as_text(path)
            self.assertIn("# 这是一篇不应被核验的论文标题", text)
            self.assertIn("第一句是可核验的论文主张内容。第二句也是可核验的论文主张内容。", text)
            self.assertIn("指标 | PSNR 越高代表图像质量越好", text)

    def test_load_claims_accepts_docx_and_skips_heading(self):
        with tempfile.TemporaryDirectory() as td:
            path = self._make_docx(td)
            claims = load_claims(path)
            texts = [c.text for c in claims]
            self.assertFalse(any("不应被核验" in t for t in texts))
            self.assertIn("第一句是可核验的论文主张内容。", texts)
            self.assertIn("第二句也是可核验的论文主张内容。", texts)
            self.assertIn("第三句是另一个要点。", texts)
            self.assertTrue(any("PSNR" in t for t in texts))
            self.assertTrue(all(c.draft_line >= 1 for c in claims))

    def test_invalid_docx_gets_clear_error(self):
        with tempfile.TemporaryDirectory() as td:
            fake = Path(td) / "fake.docx"
            fake.write_text("not a zip", encoding="utf-8")
            with self.assertRaises(DocxTextError):
                read_docx_as_text(fake)
            with self.assertRaises(DraftError):
                load_claims(fake)

    def test_docx_cli_emits_machine_json(self):
        with tempfile.TemporaryDirectory() as td:
            path = self._make_docx(td)
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                code = main(["--input", str(path)])
            self.assertEqual(code, 0)
            payload = json.loads(out.getvalue())
            self.assertTrue(payload["ok"])
            self.assertGreater(payload["characters"], 20)


if __name__ == "__main__":
    unittest.main()
