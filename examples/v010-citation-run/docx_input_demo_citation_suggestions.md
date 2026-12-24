# EvidenceLens 引用与注释建议

- **草稿：** `C:\Users\Lenovo\Documents\deepseek-harness\default-workspace\evidence-lens\examples\drafts\docx_input_demo.docx`
- **生成时间（UTC）：** 2026-12-23T16:25:18.590Z
- **处理主张：** 1 条（最多 1 条）
- **每句候选文献上限：** 2

> **先读这句：** 下面的候选文献只来自 Crossref / OpenAlex / arXiv 的**主题关键词检索**，表示“可能相关”，不代表该论文真的支持原句。插入前请打开原文确认其结论是否真的支持该句，再决定是否采用。

## 一览

- 有候选文献：1 条
- 未找到候选：0 条（可尝试扩展关键词或提供题目/DOI）

### S1 · 有候选

**原句：** Retrieval-augmented generation combines parametric and non-parametric memory for knowledge-intensive tasks.

**建议插入位置：** 草稿第 2 行，该句句末（或作为对应段落脚注）。

**候选 1（主题重合 88%）**

- **文献：** Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks
- **作者 / 年份：** Anirudh Gannarapu，2026
- **来源：** Mathematics for Applications
- **DOI：** 10.66838/ma.276
- **链接：** https://doi.org/10.66838/ma.276
- **命中主题词：** retrieval、augment、generation、parametric、memory、knowledge、intensive
- **建议注释：** 针对这一表述，可先参考《Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks》（Anirudh Gannarapu，2026），并回原文确认其是否真的支持本句。
- **摘要片段：** Knowledge-intensive natural language processing (NLP) tasks require systems to answer questions, explain facts, verify claims, summarize specialist material, and generate responses that depend on information beyond the immediate input. Larg…

**候选 2（主题重合 88%）**

- **文献：** RAG-DDR: Optimizing Retrieval-Augmented Generation Using Differentiable Data Rewards
- **作者 / 年份：** Xinze Li，2024
- **来源：** arXiv
- **DOI：** 2410.13509
- **链接：** http://arxiv.org/abs/2410.13509v2
- **命中主题词：** retrieval、augment、generation、parametric、memory、knowledge、intensive
- **建议注释：** 针对这一表述，可先参考《RAG-DDR: Optimizing Retrieval-Augmented Generation Using Differentiable Data Rewards》（Xinze Li，2024），并回原文确认其是否真的支持本句。
- **摘要片段：** Retrieval-Augmented Generation (RAG) has proven its effectiveness in mitigating hallucinations in Large Language Models (LLMs) by retrieving knowledge from external resources. To adapt LLMs for the RAG systems, current approaches use instru…

## 方法与边界

1. 检索来源：Crossref、OpenAlex、arXiv 三个公开学术接口；只返回元数据与摘要（若可获取）。
2. 相关度：基于中文二元组与英文词干的主题词重合，并加入轻微的被引次数先验用于排序；这不是语义支持判断，插入前必须核对原文。
3. 联网搜索必须由用户显式开启（online: true）；本工具不会上传整篇未发表草稿，只向检索接口发送从句子提炼出的检索词。
4. 受接口可用性、限流与开放获取范围影响，可能漏掉付费墙内或未被索引的文献；不同来源的被引次数口径也不完全一致。

_EvidenceLens 0.2 · 建议供人工取舍，不替作者作最终引用决定。_
