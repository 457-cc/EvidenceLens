"""Load local reading materials into page-aware evidence segments."""

from __future__ import annotations

import hashlib
import html
import json
import re
from dataclasses import dataclass
from html.parser import HTMLParser
from pathlib import Path
from typing import Iterable

from .models import EvidenceSegment, SourceDocument
from .text import normalize_text, split_sentences


SUPPORTED_EXTENSIONS = {".pdf", ".txt", ".md", ".markdown", ".html", ".htm"}
CACHE_VERSION = 2


class ExtractionError(RuntimeError):
    """Raised when a local source cannot be read as evidence."""


class _HTMLText(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []
        self._ignored_depth = 0

    def handle_starttag(self, tag: str, attrs) -> None:  # noqa: ANN001
        if tag.lower() in {"script", "style", "noscript", "svg"}:
            self._ignored_depth += 1
        elif tag.lower() in {"p", "div", "section", "article", "li", "br", "h1", "h2", "h3", "h4", "tr", "td"}:
            self.parts.append("\n")

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() in {"script", "style", "noscript", "svg"} and self._ignored_depth:
            self._ignored_depth -= 1
        elif tag.lower() in {"p", "div", "section", "article", "li", "h1", "h2", "h3", "h4", "tr", "td"}:
            self.parts.append("\n")

    def handle_data(self, data: str) -> None:
        if not self._ignored_depth:
            self.parts.append(data)

    def text(self) -> str:
        return "".join(self.parts)


def _plain_text(raw: str) -> str:
    text = raw.replace("\ufeff", "")
    return normalize_text(text)


def _markdown_text(raw: str) -> str:
    raw = raw.replace("\r\n", "\n").replace("\r", "\n")
    raw = re.sub(r"```.*?```", " ", raw, flags=re.DOTALL)
    raw = re.sub(r"`([^`]+)`", r"\1", raw)
    raw = re.sub(r"!\[([^\]]*)\]\([^)]+\)", r"\1", raw)
    raw = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", raw)
    raw = re.sub(r"^\s{0,3}#{1,6}\s*", "", raw, flags=re.MULTILINE)
    raw = re.sub(r"^\s*>\s?", "", raw, flags=re.MULTILINE)
    raw = re.sub(r"[*_~]{1,3}", "", raw)
    raw = re.sub(r"https?://\S+", " ", raw)
    return _plain_text(raw)


def _html_text(raw: str) -> str:
    parser = _HTMLText()
    parser.feed(raw)
    parser.close()
    return _plain_text(html.unescape(parser.text()))


def _read_pdf_pages(path: Path) -> tuple[list[tuple[int, str]], list[str]]:
    try:
        from pypdf import PdfReader
    except ImportError as exc:  # pragma: no cover - exercised only when dependency is absent
        raise ExtractionError(
            "读取 PDF 需要 pypdf。请先运行 `python -m pip install -r requirements.txt`。"
        ) from exc
    try:
        reader = PdfReader(str(path), strict=False)
        if reader.is_encrypted:
            try:
                decrypted = reader.decrypt("")
            except Exception as exc:  # pypdf raises several backend-specific errors
                decrypted = 0
            if not decrypted:
                raise ExtractionError(f"PDF 已加密，无法读取文字：{path}")
        pages: list[tuple[int, str]] = []
        warnings: list[str] = []
        for number, page in enumerate(reader.pages, start=1):
            try:
                raw = page.extract_text() or ""
            except Exception as exc:  # keep other pages usable when one page is pathological
                raw = ""
                warnings.append(f"第 {number} 页提取失败：{type(exc).__name__}: {exc}")
            cleaned = normalize_text(raw)
            if not cleaned:
                warnings.append(f"第 {number} 页未提取到文字，可能是扫描图片或版面异常")
            pages.append((number, cleaned))
        return pages, warnings
    except ExtractionError:
        raise
    except Exception as exc:
        raise ExtractionError(f"无法打开 PDF {path.name}：{type(exc).__name__}: {exc}") from exc


@dataclass
class _PageText:
    page: int | None
    text: str


def _read_pages(path: Path, fmt: str) -> tuple[list[_PageText], int | None, list[str]]:
    if fmt == "pdf":
        raw_pages, warnings = _read_pdf_pages(path)
        return [_PageText(number, text) for number, text in raw_pages], len(raw_pages), warnings
    try:
        raw = path.read_text(encoding="utf-8-sig")
    except UnicodeDecodeError:
        try:
            raw = path.read_text(encoding="gb18030")
        except Exception as exc:
            raise ExtractionError(f"无法以 UTF-8/GB18030 解码文本文件：{path}") from exc
    except OSError as exc:
        raise ExtractionError(f"无法读取文件 {path}：{exc}") from exc
    if fmt in {"md", "markdown"}:
        cleaned = _markdown_text(raw)
    elif fmt == "html":
        cleaned = _html_text(raw)
    else:
        cleaned = _plain_text(raw)
    return [_PageText(None, cleaned)], None, []


def _cache_file(cache_dir: Path, path: Path, fmt: str) -> Path:
    stat = path.stat()
    key_material = f"v{CACHE_VERSION}|{path.resolve()}|{stat.st_size}|{stat.st_mtime_ns}|{fmt}".encode("utf-8")
    digest = hashlib.sha256(key_material).hexdigest()[:24]
    return cache_dir / f"{digest}.json"


def _load_cached(cache_file: Path, path: Path, fmt: str) -> SourceDocument | None:
    if not cache_file.exists():
        return None
    try:
        data = json.loads(cache_file.read_text(encoding="utf-8"))
        if data.get("cache_version") != CACHE_VERSION:
            return None
        stat = path.stat()
        if data.get("size") != stat.st_size or data.get("mtime_ns") != stat.st_mtime_ns:
            return None
        segments = [EvidenceSegment(**item) for item in data.get("segments", [])]
        return SourceDocument(
            path=data["relative"],
            format=data["format"],
            pages=data.get("pages"),
            segments=segments,
            warnings=list(data.get("warnings", [])),
            cache_hit=True,
        )
    except (OSError, ValueError, TypeError, KeyError):
        return None


def extract_source(path: str | Path, display_path: str | None = None, cache_dir: str | Path | None = None) -> SourceDocument:
    """Extract one supported local file; optionally cache normalized segments by mtime/size."""
    path = Path(path)
    if not path.exists() or not path.is_file():
        raise ExtractionError(f"找不到文献文件：{path}")
    fmt = path.suffix.lower().lstrip(".")
    if path.suffix.lower() not in SUPPORTED_EXTENSIONS:
        raise ExtractionError(
            f"暂不支持 {path.suffix or '无扩展名'}：{path.name}。支持 PDF / TXT / Markdown / HTML。"
        )
    display = (display_path or path.name).replace("\\", "/")
    cache_file: Path | None = None
    if cache_dir is not None:
        cache_file = _cache_file(Path(cache_dir), path, fmt)
        cached = _load_cached(cache_file, path, fmt)
        if cached is not None:
            cached.path = display
            return cached

    pages, page_count, warnings = _read_pages(path, fmt)
    segments: list[EvidenceSegment] = []
    seen: set[tuple[int | None, str]] = set()
    for page in pages:
        if not page.text:
            continue
        for sentence in split_sentences(page.text):
            key = (page.page, sentence)
            if key in seen:
                continue
            seen.add(key)
            segments.append(
                EvidenceSegment(source=display, page=page.page, segment=len(segments) + 1, text=sentence)
            )
    if not segments:
        detail = "；".join(warnings[:3]) if warnings else "文件中没有可读文字"
        raise ExtractionError(f"没有从 {path.name} 提取到可用于核验的句子：{detail}")
    document = SourceDocument(
        path=display,
        format=fmt,
        pages=page_count,
        segments=segments,
        warnings=warnings,
        cache_hit=False,
    )
    if cache_file is not None:
        try:
            cache_dir_path = Path(cache_dir)
            cache_dir_path.mkdir(parents=True, exist_ok=True)
            stat = path.stat()
            obj = {
                "cache_version": CACHE_VERSION,
                "relative": display,
                "format": fmt,
                "pages": page_count,
                "size": stat.st_size,
                "mtime_ns": stat.st_mtime_ns,
                "warnings": warnings,
                "segments": [s.__dict__ for s in segments],
            }
            cache_file.write_text(json.dumps(obj, ensure_ascii=False), encoding="utf-8")
        except OSError:
            pass
    return document


def discover_sources(inputs: Iterable[str | Path]) -> list[Path]:
    """Expand files/directories, skipping hidden output/cache directories, in stable order."""
    found: list[Path] = []
    seen: set[Path] = set()
    for raw in inputs:
        given = Path(raw)
        if not given.exists():
            raise ExtractionError(f"文献路径不存在：{given}")
        if given.is_file():
            candidates = [given]
        else:
            candidates = sorted(
                (
                    p for p in given.rglob("*")
                    if p.is_file()
                    and p.suffix.lower() in SUPPORTED_EXTENSIONS
                    and not any(part.startswith(".") for part in p.relative_to(given).parts)
                ),
                key=lambda p: str(p).casefold(),
            )
        for candidate in candidates:
            resolved = candidate.resolve()
            if resolved in seen:
                continue
            seen.add(resolved)
            found.append(candidate)
    return found


def load_sources(inputs: Iterable[str | Path], cache_dir: str | Path | None = None) -> list[SourceDocument]:
    """Discover, extract, and return all usable sources."""
    files = discover_sources(inputs)
    if not files:
        raise ExtractionError("没有找到支持的文件。请检查路径，或放入 PDF / TXT / Markdown / HTML。")
    documents: list[SourceDocument] = []
    errors: list[str] = []
    # For a single directory input, use its relative path in citations; otherwise basename.
    input_paths = [Path(x) for x in inputs]
    for file in files:
        display: str | None = None
        for base in input_paths:
            if base.is_dir():
                try:
                    display = file.resolve().relative_to(base.resolve()).as_posix()
                    break
                except ValueError:
                    pass
        if display is None:
            display = file.name
        try:
            documents.append(extract_source(file, display, cache_dir=cache_dir))
        except ExtractionError as exc:
            errors.append(str(exc))
    if not documents:
        raise ExtractionError("所有文献都读取失败：" + "；".join(errors))
    # Attach non-fatal per-file failures to the first doc so the report can surface them.
    if errors and documents:
        documents[0].warnings.extend(f"未载入：{e}" for e in errors)
    return documents
