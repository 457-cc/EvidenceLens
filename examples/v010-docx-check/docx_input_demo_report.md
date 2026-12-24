# EvidenceLens 证据核验报告

- **待核验草稿：** `C:\Users\Lenovo\Documents\deepseek-harness\default-workspace\evidence-lens\examples\drafts\docx_input_demo.docx`
- **文献数 / 证据句段：** 1 篇 / 412 段
- **生成时间（UTC）：** 2026-12-23T16:24:10+00:00
- **核验引擎：** `evidence-lens-offline-baseline`（本地离线、零 Token）

> **先读这句：** EvidenceLens 是“回原文找证据”的助手，不是事实裁决器。它按关键词覆盖与少量否定/反义/语气线索排序并标出风险；同义改写、跨语言、多句推理可能漏召回。所有结论都要点开原文核对。

## 一眼看结果

| 主张数 | ● 较可能支持 | ◐ 部分相关 | ○ 证据不足 | ⚠ 可能冲突 | ↕ 可能过强 |
|---:|---:|---:|---:|---:|---:|
| 3 | 1 | 0 | 2 | 0 | 0 |

| 编号 | 线索状态 | 主题覆盖 | 主张 | 最佳证据位置 |
|---|---|---:|---|---|
| C1 | ○ 证据不足 | 32% | Retrieval-augmented generation combines parametric and non-parametric… | — |
| C2 | ● 较可能支持 | 94% | Language model performance is often highest when relevant information… | `lost-in-the-middle_2307.03172.pdf` · 第 1 页 · 段 5 |
| C3 | ○ 证据不足 | 5% | 这是一段不会被纳入默认演示的中文句子;本文件只用于测试 Word 草稿直接读取。 | — |

**状态图例（只表示规则线索，不是置信概率）**

- ● **较可能支持**：关键词覆盖较高，未触发明显反证线索
- ◐ **部分相关，需核对**：找到相关表述，但覆盖不完整或表述有差异
- ○ **证据不足**：当前文献中没有找到足够相关的证据
- ⚠ **可能冲突**：主题相近但否定词或反义表达不一致，需回原文核对
- ↕ **相关，但表述可能过强**：找到相关证据，但原文使用了限定或不确定性措辞

## 逐条证据

### C1 · ○ 证据不足

**主张：** Retrieval-augmented generation combines parametric and non-parametric memory for knowledge-intensive tasks.

**系统提示：** 没有找到足够相关的证据句；这不等于主张错误，只代表当前文献库无法支持它。

<sub>草稿第 2 行 · 最高主题覆盖 32% · 主张含否定线索：否 · 主张含绝对化措辞：否</sub>

_未检索到关键词相关的证据句。可尝试补充文献、把代词替换为具体对象，或改写成与原文术语更接近的表述。_

### C2 · ● 较可能支持

**主张：** Language model performance is often highest when relevant information occurs at the beginning or end of the input context.

**系统提示：** 找到关键词覆盖较高的证据句，且未触发明显否定/反义/过强措辞线索；仍需回原文确认语义。

<sub>草稿第 3 行 · 最高主题覆盖 94% · 主张含否定线索：否 · 主张含绝对化措辞：否</sub>

**证据候选 1｜主题覆盖 94%**

> In particular, we observe that performance is often highest when relevant information occurs at the beginning or end of the input context, and significantly degrades when models must access relevant information in the middle of long contexts, even for explicitly long-context models.

— `lost-in-the-middle_2307.03172.pdf` · 第 1 页 · 段 5

- **命中主题词：** `highest`、`often`、`beginn`、`occur`、`end`、`relevant`、`information`、`performance`、`input`、`context`
- **尚未覆盖的词：** `language`
- **规则线索：** 以主题词重合为主，未触发规则化反证线索

**回原文核对：** □ 语义真的一致吗？□ 是否漏了限定条件/比较对象？□ 我需要的是这篇文献的直接证据，还是二手评述？

### C3 · ○ 证据不足

**主张：** 这是一段不会被纳入默认演示的中文句子;本文件只用于测试 Word 草稿直接读取。

**系统提示：** 没有找到足够相关的证据句；这不等于主张错误，只代表当前文献库无法支持它。

<sub>草稿第 4 行 · 最高主题覆盖 5% · 主张含否定线索：是 · 主张含绝对化措辞：否</sub>

_未检索到关键词相关的证据句。可尝试补充文献、把代词替换为具体对象，或改写成与原文术语更接近的表述。_

## 方法与边界

1. **载入：** PDF 按页提取（pypdf），TXT/Markdown/HTML 按段提取；只在本地处理，不上传、不调用模型。
2. **召回：** 中文按连续汉字二元组、英文按轻量词干；用文献内部的 IDF 加权计算主张词项被候选句覆盖的比例。
3. **风险线索：** 否定倾向差异、少量反义表达、绝对化措辞对限定词。每条线索都只是提示，必须回原文看上下文。
4. **当前阈值：** 强支持 ≥ 68%；部分相关 ≥ 38%；冲突线索需 ≥ 55% 主题覆盖；过强表述线索需 ≥ 45%。阈值是产品启发式，不是统计置信度。
5. **已知短板：** 同义改写、跨语言证据、代词指代、多句综合、图表/公式/扫描 PDF 均可能漏召回；不要用“证据不足”直接判定主张错误。

---

_EvidenceLens 0.1 · 先找证据，再下结论。_
