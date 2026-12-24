"""Build the Chinese project introduction / version history document for EvidenceLens."""

from __future__ import annotations

import sys
from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK, WD_LINE_SPACING
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor


NAVY = "12355B"
TEAL = "1B7F9E"
INK = "1F2937"
MUTED = "64748B"
LIGHT = "E8F1F8"
PALE = "F7F9FC"
GOLD = "F2C94C"
RED = "9B1C1C"
FONT = "Microsoft YaHei"


def rgb(hex_color: str) -> RGBColor:
    return RGBColor.from_string(hex_color)


def set_run_font(run, size=None, color=None, bold=None, name=FONT):
    if size is not None:
        run.font.size = Pt(size)
    if color is not None:
        run.font.color.rgb = rgb(color)
    if bold is not None:
        run.bold = bold
    run.font.name = name
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.rFonts
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.insert(0, rfonts)
    rfonts.set(qn("w:ascii"), name)
    rfonts.set(qn("w:hAnsi"), name)
    rfonts.set(qn("w:eastAsia"), name)


def shade(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), fill)
    shd.set(qn("w:val"), "clear")


def set_cell_margins(cell, top=80, bottom=80, left=100, right=100):
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
    tc_mar = tc_pr.first_child_found_in("w:tcMar")
    if tc_mar is None:
        tc_mar = OxmlElement("w:tcMar")
        tc_pr.append(tc_mar)
    for tag, value in (("w:top", top), ("w:bottom", bottom), ("w:left", left), ("w:right", right)):
        el = tc_mar.find(qn(tag))
        if el is None:
            el = OxmlElement(tag)
            tc_mar.append(el)
        el.set(qn("w:w"), str(value))
        el.set(qn("w:type"), "dxa")


def set_repeat_table_header(row):
    tr_pr = row._tr.get_or_add_trPr()
    tbl_header = OxmlElement("w:tblHeader")
    tbl_header.set(qn("w:val"), "true")
    tr_pr.append(tbl_header)


def set_para_border(paragraph, color, size="8", direction="bottom"):
    p = paragraph._p
    p_pr = p.get_or_add_pPr()
    borders = p_pr.find(qn("w:pBdr"))
    if borders is None:
        borders = OxmlElement("w:pBdr")
        p_pr.append(borders)
    border = OxmlElement(f"w:{direction}")
    border.set(qn("w:val"), "single")
    border.set(qn("w:sz"), size)
    border.set(qn("w:space"), "4")
    border.set(qn("w:color"), color)
    borders.append(border)


def add_field(paragraph, instr):
    run = paragraph.add_run()
    fld_begin = OxmlElement("w:fldChar")
    fld_begin.set(qn("w:fldCharType"), "begin")
    run._r.append(fld_begin)
    run2 = paragraph.add_run()
    instr_el = OxmlElement("w:instrText")
    instr_el.set(qn("xml:space"), "preserve")
    instr_el.text = instr
    run2._r.append(instr_el)
    run3 = paragraph.add_run()
    fld_end = OxmlElement("w:fldChar")
    fld_end.set(qn("w:fldCharType"), "end")
    run3._r.append(fld_end)


def add_page_number_footer(section):
    footer = section.footer
    p = footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    r = p.add_run("EvidenceLens 项目介绍与版本说明  ·  ")
    set_run_font(r, 8.5, MUTED)
    add_field(p, "PAGE")
    r2 = p.add_run(" / ")
    set_run_font(r2, 8.5, MUTED)
    add_field(p, "NUMPAGES")
    for run in p.runs:
        set_run_font(run, 8.5, MUTED)
    header = section.header
    hp = header.paragraphs[0]
    hp.alignment = WD_ALIGN_PARAGRAPH.LEFT
    hr = hp.add_run("EVIDENCELENS  /  先找证据，再下结论")
    set_run_font(hr, 8, MUTED, True)
    set_para_border(hp, "D8E2EC", "4")


def heading(doc, text, level=1):
    p = doc.add_paragraph(style=f"Heading {level}")
    run = p.add_run(text)
    if level == 1:
        set_run_font(run, 18, NAVY, True)
        p.paragraph_format.space_before = Pt(16)
        p.paragraph_format.space_after = Pt(8)
        set_para_border(p, TEAL, "14")
    elif level == 2:
        set_run_font(run, 12.5, TEAL, True)
        p.paragraph_format.space_before = Pt(11)
        p.paragraph_format.space_after = Pt(4)
    else:
        set_run_font(run, 10.5, INK, True)
    p.paragraph_format.keep_with_next = True
    return p


def body(doc, text, bold_prefix=None, size=10.5, color=INK, space_after=5, italic=False):
    p = doc.add_paragraph()
    p.paragraph_format.line_spacing = 1.25
    p.paragraph_format.space_after = Pt(space_after)
    if bold_prefix and text.startswith(bold_prefix):
        r1 = p.add_run(bold_prefix)
        set_run_font(r1, size, color, True)
        r2 = p.add_run(text[len(bold_prefix):])
        set_run_font(r2, size, color, False)
        r2.italic = italic
    else:
        r = p.add_run(text)
        set_run_font(r, size, color, False)
        r.italic = italic
    return p


def bullet(doc, text, bold_prefix=None):
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.line_spacing = 1.2
    p.paragraph_format.space_after = Pt(4)
    if bold_prefix and text.startswith(bold_prefix):
        r1 = p.add_run(bold_prefix)
        set_run_font(r1, 10.3, INK, True)
        r2 = p.add_run(text[len(bold_prefix):])
        set_run_font(r2, 10.3, INK)
    else:
        r = p.add_run(text)
        set_run_font(r, 10.3, INK)
    return p


def callout(doc, title, text, fill=LIGHT, accent=TEAL):
    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    table.columns[0].width = Cm(17)
    cell = table.cell(0, 0)
    cell.width = Cm(17)
    shade(cell, fill)
    set_cell_margins(cell, top=130, bottom=130, left=160, right=160)
    tc_pr = cell._tc.get_or_add_tcPr()
    borders = OxmlElement("w:tcBorders")
    for side, sz in (("left", "24"), ("top", "4"), ("bottom", "4"), ("right", "4")):
        el = OxmlElement(f"w:{side}")
        el.set(qn("w:val"), "single")
        el.set(qn("w:sz"), sz)
        el.set(qn("w:color"), accent if side == "left" else "D8E2EC")
        borders.append(el)
    tc_pr.append(borders)
    p = cell.paragraphs[0]
    r = p.add_run(title + "\n")
    set_run_font(r, 9, accent, True)
    p2 = cell.add_paragraph()
    p2.paragraph_format.space_after = Pt(0)
    r2 = p2.add_run(text)
    set_run_font(r2, 10, INK)
    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_after = Pt(0)
    spacer.paragraph_format.line_spacing = Pt(5)
    return table


def add_table(doc, headers, rows, widths, font_size=8.3, header_fill=NAVY, zebra=True, first_col_bold=False):
    table = doc.add_table(rows=1, cols=len(headers))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.style = "Table Grid"
    table.autofit = False
    hdr = table.rows[0]
    set_repeat_table_header(hdr)
    for i, text in enumerate(headers):
        cell = hdr.cells[i]
        cell.width = Cm(widths[i])
        shade(cell, header_fill)
        set_cell_margins(cell, top=80, bottom=80, left=70, right=70)
        cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
        p = cell.paragraphs[0]
        p.paragraph_format.space_after = Pt(0)
        r = p.add_run(str(text))
        set_run_font(r, font_size, "FFFFFF", True)
    for ridx, row in enumerate(rows):
        new_row = table.add_row()
        cant_split = OxmlElement("w:cantSplit")
        new_row._tr.get_or_add_trPr().append(cant_split)
        cells = new_row.cells
        for i, value in enumerate(row):
            cell = cells[i]
            cell.width = Cm(widths[i])
            set_cell_margins(cell, top=65, bottom=65, left=70, right=70)
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
            if zebra and ridx % 2 == 1:
                shade(cell, "F1F5F9")
            lines = str(value).split("\n")
            for j, line in enumerate(lines):
                p = cell.paragraphs[0] if j == 0 else cell.add_paragraph()
                p.paragraph_format.space_after = Pt(0)
                p.paragraph_format.line_spacing = 1.08
                r = p.add_run(line)
                set_run_font(r, font_size, INK, bool(first_col_bold and i == 0) or j == 0 and i == 0)
    doc.add_paragraph().paragraph_format.space_after = Pt(0)
    return table


def cover(doc):
    for _ in range(4):
        p = doc.add_paragraph()
        p.paragraph_format.line_spacing = Pt(8)
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(4)
    r = p.add_run("EVIDENCELENS")
    set_run_font(r, 38, NAVY, True)
    p2 = doc.add_paragraph()
    p2.paragraph_format.space_after = Pt(14)
    r2 = p2.add_run("科研写作证据核验与论证辅助插件")
    set_run_font(r2, 21, TEAL, True)
    p3 = doc.add_paragraph()
    p3.paragraph_format.space_before = Pt(18)
    p3.paragraph_format.space_after = Pt(20)
    r3 = p3.add_run("先找证据，再下结论。")
    set_run_font(r3, 17, NAVY, False)
    set_para_border(p3, GOLD, "20", "bottom")
    for text, size, color, bold in [
        ("项目介绍 · 主要功能 · 版本迭代 · Token 消耗", 12, INK, True),
        ("", 8, MUTED, False),
        ("版本  v0.10.0", 12, NAVY, True),
        ("文档更新  2026-12-24", 10.5, MUTED, False),
        ("作者  宋文超", 10.5, MUTED, False),
    ]:
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(7)
        r = p.add_run(text)
        if text:
            set_run_font(r, size, color, bold)
    for _ in range(4):
        p = doc.add_paragraph()
        p.paragraph_format.line_spacing = Pt(8)
    t = doc.add_table(rows=1, cols=1)
    t.alignment = WD_TABLE_ALIGNMENT.LEFT
    c = t.cell(0, 0)
    c.width = Cm(17)
    shade(c, NAVY)
    set_cell_margins(c, top=170, bottom=170, left=180, right=180)
    p = c.paragraphs[0]
    r = p.add_run("从草稿到证据，从证据到表达。")
    set_run_font(r, 12, "FFFFFF", True)
    doc.add_page_break()


def build(output: Path):
    doc = Document()
    section = doc.sections[0]
    section.page_width = Cm(21)
    section.page_height = Cm(29.7)
    section.top_margin = Cm(1.8)
    section.bottom_margin = Cm(1.7)
    section.left_margin = Cm(1.9)
    section.right_margin = Cm(1.9)
    section.header_distance = Cm(0.7)
    section.footer_distance = Cm(0.65)
    # Global default font
    normal = doc.styles["Normal"]
    normal.font.name = FONT
    normal.font.size = Pt(10.5)
    normal.font.color.rgb = rgb(INK)
    normal._element.rPr.rFonts.set(qn("w:eastAsia"), FONT)
    for sname in ("Heading 1", "Heading 2", "Heading 3"):
        st = doc.styles[sname]
        st.font.name = FONT
        st._element.rPr.rFonts.set(qn("w:eastAsia"), FONT)
    add_page_number_footer(section)
    cover(doc)

    heading(doc, "01  项目是什么")
    callout(doc, "一句话介绍", "EvidenceLens 是一个装进 DeepSeek Harness 的科研写作小助教：先读你的本地论文和草稿，帮你找依据、补引用、想例子、查表达；所有结论都保留来源与不确定性，最后由作者回原文确认。")
    body(doc, "它面向论文阅读、组会汇报、课程论文与投稿前的自查。核心不是“让 AI 替你写”，而是把写作中的每一步变成可追溯、可核验的线索：先定位原文，再给建议；找不到就承认找不到。")
    heading(doc, "设计原则", 2)
    bullet(doc, "证据优先：本地规则先定位原文；联网只找候选；不清楚的内容不硬编。")
    bullet(doc, "不确定可见：支持程度分为五种线索，不把关键词重合伪装成“事实成立”。")
    bullet(doc, "成本与隐私可控：默认本地离线、零模型 Token；联网和模型复核都要用户显式开启。")
    bullet(doc, "作者保留判断权：只生成建议与报告，不自动修改原稿、不替作者提交论文。")

    heading(doc, "02  主要功能一览")
    rows = [
        ("本地证据核验", "evidence_lens_check", "把 .md/.txt/.docx 草稿逐句对照 PDF/TXT/MD/HTML 论文；给五种规则线索、原文片段、PDF 页码、覆盖度和命中词；输出 Markdown + JSON 报告。", "默认离线、零模型 Token"),
        ("联网补引用与注释", "evidence_lens_suggest_citations", "为缺少引用的句子查 Crossref / OpenAlex / arXiv，给插入位置、候选文献、作者/年份/DOI/链接、命中主题词与注释参考写法。", "显式 online:true；不耗模型 Token；只发检索词"),
        ("BibTeX / RIS 导出", "联网补引用自动生成", "额外输出 *_references.bib 与 *_references.ris；按 DOI/标题去重、保留完整作者列表、转义特殊字符，附“候选待核对”提示。", "不耗模型 Token；可导入 Zotero / LaTeX / EndNote"),
        ("模型语义复核", "evidence_lens_check + semantic:true", "让 DSH 当前模型只看“主张 + 规则召回的候选原文”，输出支持/部分支持/冲突/不足/不确定、理由、引用片段；插件再校验引用是否在候选原文中。", "可选；使用 DSH 账户的 Token；模型失败保留规则结果"),
        ("举例 / 论据建议", "evidence_lens_suggest_examples", "模型先为观点策划检索词，再联网找真实论文摘要，最后只从候选里选择例子；给参考写法、为什么能辅助、来源、原文摘录校验。无合适候选会建议不硬举例。", "显式 online:true；消耗 DSH 模型 Token；只基于摘要"),
        ("科研写作 Prompt 库", "evidence_lens_research_writing", "集成 MIT 开源的 research-writing-skill（30 个模板）：翻译润色、逻辑检查、模拟审稿、文献总结/对比/找空白、大纲、摘要/引言/方法、Rebuttal、基金申请、学术报告等。", "list/show 不耗 Token；apply 才调用 DSH 模型"),
        ("Markdown → 可编辑 PPTX", "evidence_lens_export_pptx", "把 #30 等 Markdown 大纲渲染为原生可编辑 .pptx：16:9、标题/要点/页码/演讲者备注、自动拆长页、三种主题。", "确定性渲染，不耗模型 Token；不含自动图表/配图"),
        ("通用 Skill 与 CLI", "skills + bin + Python CLI", "可移植 Markdown Skill；独立联网补引用 Node CLI；本地规则 Python CLI。其他 AI 工具可复用同一套证据优先工作流。", "纯聊天工具仅提示词辅助，不假称运行本地引擎"),
    ]
    add_table(doc, ["功能", "入口 / 工具", "说明", "成本与边界"], rows, [2.15, 3.55, 7.0, 4.3], font_size=8.0)
    body(doc, "提示：联网功能“不耗模型 Token”指补引用本身只调用公开学术接口；如果开启语义复核或举例建议，则另外使用 DSH 模型额度。", size=9, color=MUTED, italic=True)

    heading(doc, "03  典型使用流程")
    bullet(doc, "第 1 步｜准备材料：你的草稿（.md / .txt / .docx）和手头论文（PDF / TXT / Markdown / HTML）。Word 只读正文段落与表格。")
    bullet(doc, "第 2 步｜本地核验：调用 evidence_lens_check；规则引擎输出五种证据线索、原文引用与页码，不联网、不花 Token。")
    bullet(doc, "第 3 步｜可选模型复核：传 semantic:true，让 DSH 当前模型对候选证据做语义判断；额外生成 *_semantic_review.md/.json。")
    bullet(doc, "第 4 步｜补引用：调用 evidence_lens_suggest_citations（online:true），获得候选文献、插入位置、注释写法，并导出 .bib/.ris。")
    bullet(doc, "第 5 步｜找例子 / 写表达：调用 suggest_examples 或 research_writing 的 #9 逻辑检查、#16 模拟审稿、#30 学术演讲等模板。")
    bullet(doc, "第 6 步｜产出：可读的 Markdown / JSON 报告；必要时用 evidence_lens_export_pptx 导出可编辑演示文稿。")

    heading(doc, "04  版本更迭：每一步新增了什么")
    version_rows = [
        ("v0.1 / v0.1.2\n2026-12-20～21", "本地规则证据核验：草稿拆句、PDF 按页提取、缓存、IDF 主题覆盖、否定/反义/过强线索、报告双格式。v0.1.2 做语义等价性能优化。", "0 / 0 / 0", "本地离线；无模型调用"),
        ("v0.2\n12-22", "联网补引用与注释建议：Crossref / OpenAlex / arXiv 三来源；缺引用定位、候选与注释文案。", "0 / 0 / 0", "仅公开学术接口；不耗模型 Token"),
        ("v0.3\n12-22", "接入 DSH 当前账户模型：semantic:true 语义复核；输出判定、理由、引用片段校验与 Token 用量。", "1115 / 542 / 1657", "3 条主张实测；deepseek-flash"),
        ("v0.4\n12-22～23", "举例 / 论据建议：两阶段模型查询规划 + 真实摘要检索 + 候选内选例子 + 原文摘录校验；可判断“不建议硬举例”。", "2560 / 3128 / 5688", "2 条观点正式示例；另有单条调试 1489 / 1243 / 2732"),
        ("v0.5\n12-23", "通用 Markdown Skill 与独立 Node 联网 CLI：可带给 Claude Code、OpenCode、ChatGPT、Cursor、Cherry Studio 等工具复用。", "0 / 0 / 0", "纯提示词/CLI；未在第三方逐软件实测"),
        ("v0.6\n12-23", "集成 MIT 开源 alfonso0512/research-writing-skill：30 个科研写作 Prompt 模板，list/show/apply；增加科研诚信护栏。", "146 / 3248 / 3394", "#9 逻辑检查完整实测；早期截断试跑 658 / 1800 / 2458 另计"),
        ("v0.7\n12-23", "安装简化：install-windows.cmd / install-macos-linux.sh、INSTALL.md、Python 自动检测（自带运行时→系统 Python），去掉写死路径。", "0 / 0 / 0", "安装脚本只做环境准备"),
        ("v0.8\n12-23", "取消 DSH 版本号硬门槛：移除 engines.dsh；llm / workingDirectory 从硬依赖改为可选探测和降级。", "161 / 83 / 244", "1 条小样本语义复核兼容性测试"),
        ("v0.9\n12-24", "Markdown 大纲 → 真正可编辑 .pptx：python-pptx 确定性渲染、16:9、自动均衡拆长页、标题/要点/页码/备注、三种基础主题。", "728 / 4000 / 4728", "这是 research-writing #30 模型调用（触达输出上限）；PPTX 渲染本身 0 Token"),
        ("v0.10\n12-24", "草稿直接读 .docx（正文段落与表格）；联网补引用自动导出 BibTeX / RIS，DOI 去重、完整作者、note 警示。", "0 / 0 / 0", "Python/pypdf/python-pptx/python-docx + 公开学术接口；未调模型"),
    ]
    add_table(doc, ["版本 / 时间", "新增功能", "模型 Token\n输入 / 输出 / 合计", "说明"], version_rows, [2.35, 7.15, 2.9, 4.6], font_size=7.8)
    callout(doc, "上表怎么读", "Token 数字只统计“插件自己实际调用 DSH 模型、并在报告或工具输出中留下记录”的用量，不包含 AI 助手开发对话、失败的未知调用或不消耗模型的公开接口查询。\n\n只算最终演示：15,711 Token（输入 4,710 / 输出 11,001）。把有记录的调试试跑也加上：20,901 Token（输入 6,857 / 输出 14,044）。", fill=LIGHT, accent=TEAL)

    heading(doc, "05  整体开发协作消耗（补充口径）", 1)
    body(doc, "上面是插件运行成本；整个项目还通过 DeepSeek Harness 与 AI 助手一起开发、测试和修改文档，这部分上下文 Token 远大于插件自身调用。为透明起见，下面单列，不计入插件运行成本。")
    dev_rows = [
        ("主开发会话（从“开始做项目”到本文件生成前）", "301,339,033", "含插件开发、演示、安装、问答及穿插的求职任务"),
        ("初始开发时启动的子代理", "1,223,380", "参与 v0.1 的检索/审查"),
        ("另一个 DSH 会话的实际试用", "16,290,947", "核验课程论文、安全教育论文等"),
        ("插件内部直接模型调用（有记录）", "20,901", "上表各版本的实测合计"),
        ("合计（含穿插的非插件求职任务）", "318,874,261", "约 3.19 亿 Token"),
        ("其中：非插件的求职/简历任务", "39,818,792", "主会话中穿插的求职工作，不属于插件"),
        ("其中：插件相关（开发+试用+直接调用）", "279,055,469", "约 2.79 亿 Token；>98% 为缓存读取"),
    ]
    add_table(doc, ["口径（截至 2026-12-24 00:34）", "Token", "说明"], dev_rows, [6.3, 2.9, 7.8], font_size=8.3)
    body(doc, "为什么整体 Token 很大？Agent 每一轮都会带上很长的系统提示、工具定义和历史上下文，大部分是缓存读取（计费较低）。平台截图曾显示近 30 天总额约 4.29 亿 Token、费用 ¥23.15、1,244 次请求；该总额还包含插件开始前更早的求职工作流，因此不能全部归因于插件。最终费用以平台账单为准。", size=9.2, color=MUTED)

    heading(doc, "06  质量验证与诚实边界")
    bullet(doc, "自动化：31 个 Python 测试 + 40 个 Node 测试全部通过；覆盖规则检索、联网解析/降级、语义复核、例子建议、PPTX 导出、DOCX 输入、BibTeX/RIS、安装与跨版本加载。")
    bullet(doc, "真实跑通：本地核验（Lost in the Middle，6 句/412 证据段）、联网补引用、模型语义复核、举例建议、#9 逻辑检查、#30 学术演讲、10 页可编辑 PPTX、DOCX 核验与引用导出。")
    bullet(doc, "已做：用 LibreOffice 渲染抽查 PPTX 多页版式；修正标题页装饰线压字与长页孤行；验证候选引用原文摘录与候选元数据来自真实接口。")
    bullet(doc, "尚未做：没有正式的大样本准确率评测、没有大规模真实用户研究；不能声称“超过某个模型”或“准确率 XX%”。")
    bullet(doc, "已知限制：本地规则是关键词/启发式，可能漏掉同义改写、跨语言、多句推理；联网候选可能只是关键词相关，甚至只是背景动机；模型可能误解摘要；PPTX 导出是基础版式，不含自动图表/配图；.docx 不读取图片/文本框/修订。")
    callout(doc, "建议对外的诚实说法", "“这是可运行、可演示的 MVP：完整链路已跑通，并有自动化回归与真实样例；但还没有正式准确率评测。下一步将做小样本人工标注，重点看危险假阳性率，而不是报一个笼统的总准确率。”", fill="FFF8E1", accent="B7791F")

    heading(doc, "07  交付物与使用方式")
    bullet(doc, "最新安装包：EvidenceLens-v0.10.0.zip；解压 → Windows 双击 install-windows.cmd / Mac Linux 运行 .sh → DSH Plugins Add plugin 选 evidence-lens 文件夹 → 新会话使用。")
    bullet(doc, "演示 PPT：EvidenceLens-v0.9-demo.pptx（10 页，可编辑）；Markdown 源稿：examples/pptx-export-run/demo-outline.md。")
    bullet(doc, "主要文档：README.md 使用说明、INSTALL.md 安装速查、docs/PRODUCT.md 产品说明、docs/EVALUATION.md 评测记录、THIRD_PARTY_NOTICES.md 开源署名。")
    bullet(doc, "模型功能：使用你自己的 DSH 账户模型；默认关闭；需显式 semantic:true 或 action:apply。调用记录与限制均写入报告。")

    heading(doc, "附录  关键代码与数据位置")
    body(doc, "项目根：C:\\Users\\Lenovo\\Documents\\deepseek-harness\\default-workspace\\evidence-lens", size=9.3, color=INK)
    body(doc, "index.js（DSH入口） · evidence_lens/verify.py（规则） · evidence_lens/extraction.py（PDF与缓存） · evidence_lens/pptx_export.py（PPTX） · semantic.js（模型复核） · example_suggest.js（举例） · references_export.js（BibTeX/RIS） · docx_input.js（Word） · skills/research-writing（MIT开源模板）", size=9.2)
    body(doc, "数据样例：examples/semantic-trial、examples/example-suggestions-run、examples/writing-assistant-run、examples/v010-citation-run、examples/pptx-export-run。", size=9.2, color=MUTED)
    body(doc, "本文件中的 Token 数为本机会话日志/插件报告的可审计快照；平台最终计费与时间窗口以 DeepSeek 平台导出为准。", size=8.8, color=MUTED, italic=True)

    out = Path(output)
    out.parent.mkdir(parents=True, exist_ok=True)
    doc.save(str(out))
    return out


if __name__ == "__main__":
    output = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("EvidenceLens-项目介绍与版本说明.docx")
    build(output)
    print(output.resolve())
