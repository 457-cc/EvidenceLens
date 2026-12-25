# 真实课程论文示例报告

这里是 **EvidenceLens 真实试用**产生的两份离线规则核验报告，不是合成演示数据。两份报告均来自作者本人的课程论文；只公开了报告与机器可读 JSON，**没有把原稿全文、参考文献原文包、个人信息或本地绝对路径放入仓库**。公开前仅脱敏了报告中的原稿绝对路径（替换成原稿文件名），自动状态、覆盖度与引用片段未改动。

## 1. 低照度图像增强课程论文

目录：[low-light-image-enhancement](low-light-image-enhancement/rule-report.md)

- 文献库：7 份本地文件（论文 PDF、OpenAPI 文档、HTML 等）
- 证据句段：2,994
- 待核验句子：94
- 运行模式：`evidence_lens_check` 离线规则基线，无模型 Token
- 规则线索：较可能支持 0；部分相关 2；证据不足 92；可能冲突 0；可能过强 0
- 文件：[Markdown 报告](low-light-image-enhancement/rule-report.md) · [JSON 报告](low-light-image-enhancement/rule-report.json)
- **直接在线看：** [分页阅读 · 第 1 页（C1–C10）](low-light-image-enhancement/pages/page-01.md) · [全部 10 页](low-light-image-enhancement/pages/README.md)

**怎么看这个结果：** 这是一次真实的“低命中”运行。当前的小型本地文献库 + 关键词基线没有为多数句子找到直接证据；`证据不足` 表示“当前文献库或检索规则没有找到足够依据”，不是“这句话是错的”。它说明工具需要人工复核，也提醒我们继续改进同义改写、跨语言、多句综合的召回。

## 2. 安全教育期末论文（复核版本）

目录：[safety-education](safety-education/rule-report.md)

- 文献库：16 份本地材料（政策网页、公开文章、PDF、补充材料等）
- 证据句段：1,208
- 待核验句子：36
- 运行模式：`evidence_lens_check` 离线规则基线，无模型 Token
- 规则线索：较可能支持 1；部分相关 2；证据不足 33；可能冲突 0；可能过强 0
- 文件：[Markdown 报告](safety-education/rule-report.md) · [JSON 报告](safety-education/rule-report.json)
- **直接在线看：** [分页阅读 · 第 1 页（C1–C10）](safety-education/pages/page-01.md) · [全部 4 页](safety-education/pages/README.md)

**怎么看这个结果：** 这份报告包含价值判断、个人经历和论文自述，并不是每句话都应有外部文献证明。因此较高的 `证据不足` 数量本身不等于错误；需要人工区分“可核实事实”“作者观点”“个人叙事”。这正体现了工具是证据助手，而不是事实裁决器。

## 说明

- 两份报告都是 **离线规则版** 的真实结果，未混入模型的语义复核；报告中所有状态与数字均来自当时的 JSON。
- 它们不是正式准确率评测：没有完整人工金标准、没有统计置信区间，不能把其中的比例当作泛化准确率。
- 真实用法的价值在于：它真实暴露了基线在复杂论文、长句、背景知识上的召回局限，以及哪些地方需要人机协作。
- GitHub 对大体积 Markdown 可能不显示内联正文（提示 “we can't show files that are this big right now”）。这是 GitHub 的预览限制，文件没有损坏；在各子目录的 `README.md` 看摘要，点 `rule-report.md` 页面的 **Raw / View raw** 或下载看完整报告。
- **想看完整正文但又不想点 Raw：** 打开上面的“分页阅读”。原始完整报告保留不动，分页只是按原顺序每页取 10 条并加导航/速览，适合 GitHub 直接显示。
