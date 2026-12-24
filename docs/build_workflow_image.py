"""Generate docs/images/workflow.png — a compact visual overview for README/docs."""
from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parent
OUT = ROOT / "images" / "workflow.png"
W, H = 1600, 900
BG = "#F7F9FC"
NAVY = "#12355B"
TEAL = "#1B7F9E"
INK = "#1F2937"
MUTED = "#64748B"
LINE = "#D8E2EC"
FONT = r"C:\Windows\Fonts\msyh.ttc"
BOLD = r"C:\Windows\Fonts\msyhbd.ttc"


def font(size: int, bold: bool = False):
    return ImageFont.truetype(BOLD if bold else FONT, size)


def rounded(draw, box, fill, outline=None, radius=26, width=2):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)


def center_text(draw, xy, text, fnt, fill):
    box = draw.textbbox((0, 0), text, font=fnt)
    draw.text((xy[0] - (box[2] - box[0]) / 2, xy[1] - (box[3] - box[1]) / 2), text, font=fnt, fill=fill)


def arrow(draw, start, end, fill=TEAL, width=6):
    draw.line([start, end], fill=fill, width=width)
    x, y = end
    direction = 1 if end[0] >= start[0] else -1
    if start[1] == end[1]:
        draw.polygon([(x, y), (x - direction * 18, y - 11), (x - direction * 18, y + 11)], fill=fill)
    else:
        d = 1 if end[1] > start[1] else -1
        draw.polygon([(x, y), (x - 11, y - d * 18), (x + 11, y - d * 18)], fill=fill)


img = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(img)

# Decorative top bar and title
d.rounded_rectangle((0, 0, W, 14), radius=0, fill=TEAL)
d.text((64, 38), "EvidenceLens · 一张图看懂工作流程", font=font(48, True), fill=NAVY)
d.text((67, 108), "先找证据，再下结论  |  默认离线 · 可选联网 · 可选模型", font=font(25), fill=MUTED)

# Top main pipeline
y1, h1 = 190, 178
rounded(d, (62, y1, 392, y1 + h1), NAVY)
d.text((88, y1 + 23), "① 输入材料", font=font(28, True), fill="#FFFFFF")
d.text((88, y1 + 74), "草稿  .md / .txt / .docx", font=font(23), fill="#DCE9F5")
d.text((88, y1 + 114), "论文  PDF / TXT / MD / HTML", font=font(20), fill="#DCE9F5")

arrow(d, (405, y1 + h1 // 2), (455, y1 + h1 // 2))
rounded(d, (468, y1, 888, y1 + h1), TEAL)
d.text((498, y1 + 22), "② 本地规则引擎", font=font(28, True), fill="#FFFFFF")
d.text((498, y1 + 72), "拆句 → 分词 → IDF → 倒排索引", font=font(22), fill="#E8F6FB")
d.text((498, y1 + 111), "主题覆盖 + 否定 / 反义 / 过强线索", font=font(22), fill="#E8F6FB")

arrow(d, (901, y1 + h1 // 2), (951, y1 + h1 // 2))
rounded(d, (964, y1, 1538, y1 + h1), "#FFFFFF", TEAL, width=3)
d.text((998, y1 + 22), "③ 证据报告（Markdown + JSON）", font=font(28, True), fill=NAVY)
d.text((998, y1 + 72), "五类线索 + 原文片段 + 页码 / 来源", font=font(23), fill=INK)
d.text((998, y1 + 112), "支持 · 部分 · 不足 · 冲突 · 过强", font=font(23), fill=TEAL)

# Optional enhancement rail
d.text((64, 410), "可选增强：按需显式开启（联网功能发检索词，模型功能使用 DSH 当前账户）", font=font(25, True), fill=NAVY)

card_w, gap, top = 354, 24, 465
xs = [62 + i * (card_w + gap) for i in range(4)]
cards = [
    ("联网补引用", "#2B6CB0", "缺引用句 → 公开学术库", ["候选文献 + DOI / 链接", "注释参考写法", "同时导出 BibTeX / RIS"]),
    ("模型语义复核", "#6B46C1", "主张 + 候选原文 → 模型", ["支持 / 部分 / 冲突 / 不足", "输出理由 + 引用片段", "片段逐字回查候选原文"]),
    ("举例 / 论据建议", "#B7791F", "规划检索词 → 真实摘要 → 模型", ["给出可参考的例子写法", "为什么能辅助论证 + 来源", "候选不合适建议不硬举例"]),
    ("写作模板 + PPTX", "#2F855A", "30 个 MIT 开源写作 Prompt", ["润色 / 逻辑检查 / 模拟审稿", "文献总结 / 提纲 / Rebuttal", "Markdown 大纲 → 可编辑 .pptx"]),
]
for x, (title, color, line1, lines) in zip(xs, cards):
    rounded(d, (x, top, x + card_w, top + 290), "#FFFFFF", LINE)
    rounded(d, (x, top, x + card_w, top + 14), color)
    d.text((x + 24, top + 30), title, font=font(27, True), fill=color)
    d.text((x + 24, top + 80), line1, font=font(20), fill=INK)
    yy = top + 132
    for line in lines:
        d.ellipse((x + 27, yy + 10, x + 36, yy + 19), fill=color)
        d.text((x + 48, yy), line, font=font(20), fill=INK)
        yy += 45

# Bottom principle band
rounded(d, (62, 789, 1538, 855), NAVY, radius=18)
d.text((88, 805), "共同底线", font=font(23, True), fill="#F2C94C")
d.text((236, 805), "不编造文献与原文 · 不自动改稿 · 不确定就明说 · 最终由作者回原文确认", font=font(24), fill="#FFFFFF")

OUT.parent.mkdir(parents=True, exist_ok=True)
img.save(OUT, optimize=True)
print(OUT)
