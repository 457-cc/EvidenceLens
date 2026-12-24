from __future__ import annotations

import io
import json
import shutil
import unittest
import uuid
from contextlib import contextmanager, redirect_stdout
from pathlib import Path

from evidence_lens.cli import main as cli_main
from evidence_lens.extraction import ExtractionError, discover_sources, extract_source, load_sources
from evidence_lens.models import EvidenceHit
from evidence_lens.text import (
    antonym_conflicts,
    coverage,
    has_hedge,
    has_negation,
    has_strong_wording,
    idf_table,
    normalize_text,
    split_sentences,
    tokenize,
)
from evidence_lens.verify import DraftError, _status_for, load_claims, verify_claims


ROOT = Path(__file__).resolve().parents[1]
DEMO_DRAFT = ROOT / "examples" / "drafts" / "lost_in_the_middle_claims.md"
DEMO_PAPER = ROOT / "examples" / "sources" / "lost-in-the-middle_2307.03172.pdf"
TMP_ROOT = ROOT / "tests" / ".tmp"
TMP_ROOT.mkdir(parents=True, exist_ok=True)


@contextmanager
def local_tempdir():
    """Keep fixtures in the workspace and avoid Windows' restricted-mode tempfile ACLs."""
    path = TMP_ROOT / ("case_" + uuid.uuid4().hex[:10])
    path.mkdir(parents=True)
    try:
        yield str(path)
    finally:
        shutil.rmtree(path, ignore_errors=True)


class TextTests(unittest.TestCase):
    def test_normalize_joins_wrapped_words_and_chinese_lines(self):
        raw = "abil-\nity to use long contexts\n上下文\n位置影响性能"
        got = normalize_text(raw)
        self.assertIn("ability", got)
        self.assertIn("上下文位置影响性能", got)

    def test_sentence_split_keeps_abbreviation_and_splits_bullets(self):
        raw = "e.g. this stays with its sentence. However this is another one. • Query-aware methods help. • Other methods differ."
        pieces = split_sentences(raw)
        self.assertTrue(pieces[0].startswith("e.g. this"))
        self.assertEqual(len(pieces), 4)

    def test_tokenize_mixed_language_and_stems(self):
        toks = tokenize("Language models improve accuracy；该方法不能提高准确率。")
        self.assertIn("en:model", toks)
        self.assertIn("en:improve", toks)
        self.assertIn("en:accuracy", toks)
        self.assertIn("zh:准确", toks)
        self.assertFalse(any("不" in t or "能" in t for t in toks if t.startswith("zh:")))

    def test_negation_semantics_small_and_cautious(self):
        self.assertTrue(has_negation("The model does not improve accuracy."))
        self.assertTrue(has_negation("该方法不能提高准确率。"))
        self.assertFalse(has_negation("不同模型可以提高准确率。"))
        self.assertFalse(has_negation("Extended-context models are not necessarily better.") is False)

    def test_strong_vs_hedged_wording(self):
        self.assertTrue(has_strong_wording("This always improves performance."))
        self.assertTrue(has_hedge("Using more documents only marginally improves performance."))
        self.assertFalse(has_strong_wording("The method often improves performance."))

    def test_antonym_conflicts(self):
        self.assertTrue(antonym_conflicts("该方法提高了准确率。", "该方法降低了准确率。"))
        self.assertTrue(antonym_conflicts("Performance is higher.", "Performance is lower."))
        self.assertFalse(antonym_conflicts("Performance is higher.", "Performance is higher in some settings."))

    def test_idf_weighted_coverage_penalizes_missing_terms(self):
        docs = [{"en:model", "en:context"}, {"en:model"}, {"en:retriev", "en:augment"}]
        weights, df = idf_table(docs)
        full, matched, missing = coverage({"en:model"}, {"en:model", "en:context"}, weights)
        self.assertEqual(full, 1.0)
        self.assertFalse(missing)
        partial, _, missing = coverage({"en:model", "en:retriev"}, {"en:model"}, weights)
        self.assertGreater(partial, 0)
        self.assertLess(partial, 1)
        self.assertEqual(missing, ["en:retriev"])


class ExtractionTests(unittest.TestCase):
    def test_markdown_strips_code_and_link_targets(self):
        with local_tempdir() as td:
            p = Path(td) / "note.md"
            p.write_text("# 标题\n\n正文说RAG降低错误率。[来源](https://example.com)\n```python\nsecret_code_token = 1\n```", encoding="utf-8")
            doc = extract_source(p)
            text = " ".join(s.text for s in doc.segments)
            self.assertIn("RAG降低错误率", text)
            self.assertNotIn("secret_code_token", text)
            self.assertNotIn("example.com", text)

    def test_html_ignores_script_and_style(self):
        with local_tempdir() as td:
            p = Path(td) / "source.html"
            p.write_text("<html><script>bad()</script><style>x{}</style><body><p>检索增强生成可以降低通信开销。</p></body></html>", encoding="utf-8")
            doc = extract_source(p)
            text = " ".join(s.text for s in doc.segments)
            self.assertIn("降低通信开销", text)
            self.assertNotIn("bad()", text)

    def test_gb18030_text_supported(self):
        with local_tempdir() as td:
            p = Path(td) / "legacy.txt"
            p.write_bytes("中文旧编码笔记可以读取。".encode("gb18030"))
            doc = extract_source(p)
            self.assertIn("旧编码", doc.segments[0].text)

    def test_unsupported_file_rejected(self):
        with local_tempdir() as td:
            p = Path(td) / "data.csv"
            p.write_text("a,b\n1,2", encoding="utf-8")
            with self.assertRaises(ExtractionError):
                extract_source(p)

    def test_discovery_skips_hidden_dirs_and_orders_stably(self):
        with local_tempdir() as td:
            root = Path(td)
            (root / "b.txt").write_text("evidence", encoding="utf-8")
            (root / "a.md").write_text("evidence", encoding="utf-8")
            (root / ".hidden").mkdir()
            (root / ".hidden" / "x.txt").write_text("ignored", encoding="utf-8")
            self.assertEqual([p.name for p in discover_sources([root])], ["a.md", "b.txt"])

    def test_pdf_extracts_page_numbers(self):
        doc = extract_source(DEMO_PAPER)
        self.assertEqual(doc.format, "pdf")
        self.assertEqual(doc.pages, 18)
        self.assertGreater(len(doc.segments), 300)
        self.assertIsNotNone(doc.segments[0].page)
        self.assertEqual(doc.segments[0].page, 1)
        joined = " ".join(s.text for s in doc.segments[:20])
        self.assertIn("Lost in the Middle", joined)


class DraftAndStatusTests(unittest.TestCase):
    def test_load_claims_skips_headings_quotes_and_splits_sentences(self):
        with local_tempdir() as td:
            p = Path(td) / "claims.md"
            p.write_text("# 标题\n> 使用说明\n- First claim is here. Second claim is also here.\n2. 第三个中文主张需要核验。", encoding="utf-8")
            claims = load_claims(p)
            self.assertEqual(len(claims), 3)
            self.assertTrue(claims[0].text.startswith("First"))
            self.assertEqual(claims[-1].draft_line, 4)

    def test_empty_draft_rejected(self):
        with local_tempdir() as td:
            p = Path(td) / "empty.md"
            p.write_text("# only heading\n> note\n", encoding="utf-8")
            with self.assertRaises(DraftError):
                load_claims(p)

    def test_status_priority_and_thresholds(self):
        thresholds = {"strong_coverage": 0.68, "partial_coverage": 0.38, "conflict_coverage": 0.55, "overstated_coverage": 0.45}
        support = EvidenceHit("a", 1, 1, "q", 0.9, [], [])
        self.assertEqual(_status_for(support, [support], thresholds), "likely_supported")
        partial = EvidenceHit("a", 1, 1, "q", 0.5, [], [])
        self.assertEqual(_status_for(partial, [partial], thresholds), "partially_supported")
        conflict = EvidenceHit("a", 1, 1, "q", 0.8, [], [], polarity_difference=True)
        self.assertEqual(_status_for(conflict, [conflict], thresholds), "possibly_conflicting")
        over = EvidenceHit("a", 1, 1, "q", 0.6, [], [], overstated=True)
        self.assertEqual(_status_for(over, [over], thresholds), "possibly_overstated")
        self.assertEqual(_status_for(None, [], thresholds), "insufficient_evidence")
        low_conflict = EvidenceHit("a", 1, 1, "q", 0.2, [], [], polarity_difference=True)
        self.assertEqual(_status_for(low_conflict, [low_conflict], thresholds), "insufficient_evidence")


class ChineseSyntheticIntegrationTests(unittest.TestCase):
    SOURCE = (
        "在线学习算法可以降低通信开销。\n"
        "然而在非独立同分布数据上，在线学习算法的准确率可能下降。\n"
        "联邦平均通过多轮本地训练与参数聚合，避免原始数据被直接共享。\n"
        "隐私噪声能够在一定程度上保护梯度信息。\n"
    )

    def _run(self, claims: str) -> dict:
        with local_tempdir() as td:
            root = Path(td)
            (root / "sources").mkdir()
            (root / "sources" / "learning.md").write_text(self.SOURCE, encoding="utf-8")
            draft = root / "draft.md"
            draft.write_text(claims, encoding="utf-8")
            return verify_claims(draft, [root / "sources"])

    def test_chinese_supported_conflict_insufficient(self):
        report = self._run(
            "- 在线学习算法可以降低通信开销。\n"
            "- 在线学习算法不能防止非独立同分布数据上的准确率下降。\n"
            "- 量子退火可以把通信延迟降低百分之九十。\n"
        )
        self.assertEqual([c["status"] for c in report["claims"]], ["likely_supported", "possibly_conflicting", "insufficient_evidence"])
        self.assertTrue(report["claims"][0]["evidence"])
        self.assertTrue(report["claims"][0]["evidence"][0]["matched_terms"])
        self.assertEqual(report["claims"][2]["evidence"], [])

    def test_chinese_overstated_detection(self):
        report = self._run("- 隐私噪声总是彻底保护梯度信息。\n")
        self.assertEqual(report["claims"][0]["status"], "possibly_overstated")


class RealPaperIntegrationTests(unittest.TestCase):
    def test_award_winning_demo_expected_statuses(self):
        report = verify_claims(DEMO_DRAFT, [ROOT / "examples" / "sources"])
        statuses = [c["status"] for c in report["claims"]]
        self.assertEqual(
            statuses,
            [
                "likely_supported",
                "likely_supported",
                "possibly_conflicting",
                "possibly_overstated",
                "insufficient_evidence",
                "possibly_overstated",
            ],
        )
        self.assertEqual(report["summary"]["total_claims"], 6)
        self.assertGreater(report["summary"]["segments"], 300)
        # Every returned evidence quote must point to a real PDF page.
        for claim in report["claims"]:
            for hit in claim["evidence"]:
                self.assertEqual(hit["source"], DEMO_PAPER.name)
                self.assertIsInstance(hit["page"], int)
                self.assertGreaterEqual(hit["page"], 1)
                self.assertLessEqual(hit["page"], 18)
                self.assertTrue(hit["quote"])

    def test_cache_round_trip(self):
        with local_tempdir() as td:
            first = extract_source(DEMO_PAPER, cache_dir=td)
            second = extract_source(DEMO_PAPER, cache_dir=td)
            self.assertFalse(first.cache_hit)
            self.assertTrue(second.cache_hit)
            self.assertEqual(len(first.segments), len(second.segments))
            self.assertEqual(first.segments[0].text, second.segments[0].text)

    def test_cli_machine_json_writes_report(self):
        with local_tempdir() as td:
            buffer = io.StringIO()
            with redirect_stdout(buffer):
                code = cli_main([
                    "--draft", str(DEMO_DRAFT),
                    "--sources", str(ROOT / "examples" / "sources"),
                    "--out-dir", td,
                    "--top-k", "2",
                    "--machine",
                ])
            self.assertEqual(code, 0)
            data = json.loads(buffer.getvalue())
            self.assertTrue(data["ok"])
            self.assertEqual(len(data["claims"]), 6)
            self.assertTrue(Path(data["report_md"]).exists())
            self.assertTrue(Path(data["report_json"]).exists())
            self.assertEqual(len(json.loads(Path(data["report_json"]).read_text(encoding="utf-8"))["claims"][0]["evidence"]), 2)


if __name__ == "__main__":
    unittest.main()
