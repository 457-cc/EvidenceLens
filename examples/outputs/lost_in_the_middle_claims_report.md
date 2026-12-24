# EvidenceLens 证据核验报告

- **待核验草稿：** `C:\Users\Lenovo\Documents\deepseek-harness\default-workspace\evidence-lens\examples\drafts\lost_in_the_middle_claims.md`
- **文献数 / 证据句段：** 1 篇 / 412 段
- **生成时间（UTC）：** 2026-12-20T15:49:29+00:00
- **核验引擎：** `evidence-lens-offline-baseline`（本地离线、零 Token）

> **先读这句：** EvidenceLens 是“回原文找证据”的助手，不是事实裁决器。它按关键词覆盖与少量否定/反义/语气线索排序并标出风险；同义改写、跨语言、多句推理可能漏召回。所有结论都要点开原文核对。

## 一眼看结果

| 主张数 | ● 较可能支持 | ◐ 部分相关 | ○ 证据不足 | ⚠ 可能冲突 | ↕ 可能过强 |
|---:|---:|---:|---:|---:|---:|
| 6 | 2 | 0 | 1 | 1 | 2 |

| 编号 | 线索状态 | 主题覆盖 | 主张 | 最佳证据位置 |
|---|---|---:|---|---|
| C1 | ● 较可能支持 | 94% | Language model performance is often highest when relevant information… | `lost-in-the-middle_2307.03172.pdf` · 第 1 页 · 段 5 |
| C2 | ● 较可能支持 | 77% | Performance on multi-document question answering degrades when the re… | `lost-in-the-middle_2307.03172.pdf` · 第 1 页 · 段 10 |
| C3 | ⚠ 可能冲突 | 100% | Extended-context models are better than their non-extended counterpar… | `lost-in-the-middle_2307.03172.pdf` · 第 6 页 · 段 120 |
| C4 | ↕ 相关，但表述可能过强 | 66% | Increasing the number of retrieved documents always improves reader m… | `lost-in-the-middle_2307.03172.pdf` · 第 10 页 · 段 196 |
| C5 | ○ 证据不足 | 16% | The authors propose a reinforcement learning algorithm that trains a … | — |
| C6 | ↕ 相关，但表述可能过强 | 85% | Query-aware contextualization substantially improves performance on t… | `lost-in-the-middle_2307.03172.pdf` · 第 8 页 · 段 165 |

**状态图例（只表示规则线索，不是置信概率）**

- ● **较可能支持**：关键词覆盖较高，未触发明显反证线索
- ◐ **部分相关，需核对**：找到相关表述，但覆盖不完整或表述有差异
- ○ **证据不足**：当前文献中没有找到足够相关的证据
- ⚠ **可能冲突**：主题相近但否定词或反义表达不一致，需回原文核对
- ↕ **相关，但表述可能过强**：找到相关证据，但原文使用了限定或不确定性措辞

## 逐条证据

### C1 · ● 较可能支持

**主张：** Language model performance is often highest when relevant information occurs at the beginning or end of the input context.

**系统提示：** 找到关键词覆盖较高的证据句，且未触发明显否定/反义/过强措辞线索；仍需回原文确认语义。

<sub>草稿第 5 行 · 最高主题覆盖 94% · 主张含否定线索：否 · 主张含绝对化措辞：否</sub>

**证据候选 1｜主题覆盖 94%**

> In particular, we observe that performance is often highest when relevant information occurs at the beginning or end of the input context, and significantly degrades when models must access relevant information in the middle of long contexts, even for explicitly long-context models.

— `lost-in-the-middle_2307.03172.pdf` · 第 1 页 · 段 5

- **命中主题词：** `highest`、`often`、`beginn`、`occur`、`end`、`relevant`、`information`、`performance`、`input`、`context`
- **尚未覆盖的词：** `language`
- **规则线索：** 以主题词重合为主，未触发规则化反证线索

**证据候选 2｜主题覆盖 88%**

> Furthermore, we observe a distinctive U-shaped performance curve (Figure 1); language model performance is highest when relevant information occurs at the very beginning (primacy bias) or end of its input context (recency bias), and performance significantly degrades when models must access and use information in the middle of their input context (§2.3).

— `lost-in-the-middle_2307.03172.pdf` · 第 2 页 · 段 22

- **命中主题词：** `highest`、`beginn`、`occur`、`end`、`relevant`、`information`、`performance`、`language`、`input`、`context`
- **尚未覆盖的词：** `often`
- **规则线索：** 以主题词重合为主，未触发规则化反证线索

**证据候选 3｜主题覆盖 88%**

> …76.1% Claude-1.3 (100K) 48.2% 76.4% Table 1: Closed-book and oracle accuracy of language models on the multi-document question answering task. shaped performance curve—models are often much better at using relevant information that occurs at the very beginning (primacy bias) and very end of contexts (recency bias), and suffer degraded performance when forced to use information within the middle of its input context.

— `lost-in-the-middle_2307.03172.pdf` · 第 5 页 · 段 109

- **命中主题词：** `often`、`beginn`、`occur`、`end`、`relevant`、`information`、`performance`、`language`、`input`、`context`
- **尚未覆盖的词：** `highest`
- **规则线索：** 以主题词重合为主，未触发规则化反证线索

**回原文核对：** □ 语义真的一致吗？□ 是否漏了限定条件/比较对象？□ 我需要的是这篇文献的直接证据，还是二手评述？

### C2 · ● 较可能支持

**主张：** Performance on multi-document question answering degrades when the relevant document is placed in the middle of the input context.

**系统提示：** 找到关键词覆盖较高的证据句，且未触发明显否定/反义/过强措辞线索；仍需回原文确认语义。

<sub>草稿第 6 行 · 最高主题覆盖 77% · 主张含否定线索：否 · 主张含绝对化措辞：否</sub>

**证据候选 1｜主题覆盖 77%**

> …at using relevant information that occurs at the very beginning (primacy bias) or end of its input context (recency bias), and performance degrades significantly when models must access and use information located in the middle of its input context. relevant documents from a search engine, database query results, etc; Petroni et al., 2020; Ram et al., 2023; Shi et al., 2023; Mallen et al., 2023; Schick et al., 2023,…

— `lost-in-the-middle_2307.03172.pdf` · 第 1 页 · 段 10

- **命中主题词：** `degrade`、`middle`、`question`、`relevant`、`answer`、`performance`、`document`、`input`、`context`
- **尚未覆盖的词：** `plac`、`multi`
- **规则线索：** 以主题词重合为主，未触发规则化反证线索

**证据候选 2｜主题覆盖 77%**

> …20th Position of Document with the Answer 50 60 70 80 90Accuracy 20 T otal Retrieved Documents (~4K tokens, 500 question sample) claude-1.3 claude-1.3-100k gpt-3.5-turbo-0613 gpt-3.5-turbo-16k-0613 mpt-30b-instruct longchat-13b-16k gpt-4-0613 Figure 15: Although GPT-4 has higher absolute performance than other models, its performance still degrades when relevant information occurs in the middle of the input context.

— `lost-in-the-middle_2307.03172.pdf` · 第 15 页 · 段 388

- **命中主题词：** `degrade`、`middle`、`question`、`relevant`、`answer`、`performance`、`document`、`input`、`context`
- **尚未覆盖的词：** `plac`、`multi`
- **规则线索：** 以主题词重合为主，未触发规则化反证线索

**证据候选 3｜主题覆盖 76%**

> Our multi-document question answering and keyvalue retrieval results show that language models struggle to robustly access and use information in long input contexts, since performance degrades significantly when changing the position of relevant information.

— `lost-in-the-middle_2307.03172.pdf` · 第 7 页 · 段 143

- **命中主题词：** `degrade`、`multi`、`question`、`relevant`、`answer`、`performance`、`document`、`input`、`context`
- **尚未覆盖的词：** `plac`、`middle`
- **规则线索：** 以主题词重合为主，未触发规则化反证线索

**回原文核对：** □ 语义真的一致吗？□ 是否漏了限定条件/比较对象？□ 我需要的是这篇文献的直接证据，还是二手评述？

### C3 · ⚠ 可能冲突

**主张：** Extended-context models are better than their non-extended counterparts at using their input context.

**系统提示：** 找到高度相关表述，但否认/否定倾向不同。请回原文核对否定范围或比较方向。

<sub>草稿第 7 行 · 最高主题覆盖 100% · 主张含否定线索：否 · 主张含绝对化措辞：否</sub>

**证据候选 1｜主题覆盖 100%**

> The relevant key-value pair for answering the query is bolded here within the input context for clarity. indicate that extended-context models are not necessarily better than their non-extended counterparts at using their input context.

— `lost-in-the-middle_2307.03172.pdf` · 第 6 页 · 段 120

- **命中主题词：** `counterpart`、`non`、`extend`、`better`、`input`、`context`、`model`
- **规则线索：** 主张与证据句的否定线索不同，需确认否定范围

**证据候选 2｜主题覆盖 79%**

> Furthermore, we find that models often have identical performance to their extended-context counterparts, indicating that extended-context models are not necessarily better at using their input context (§2.3).

— `lost-in-the-middle_2307.03172.pdf` · 第 2 页 · 段 24

- **命中主题词：** `counterpart`、`extend`、`better`、`input`、`context`、`model`
- **尚未覆盖的词：** `non`
- **规则线索：** 主张与证据句的否定线索不同，需确认否定范围

**证据候选 3｜主题覆盖 64%**

> When the input context fits in the context window of both a model and its extended-context counterpart, we see that performance between them is nearly identical.

— `lost-in-the-middle_2307.03172.pdf` · 第 5 页 · 段 113

- **命中主题词：** `counterpart`、`extend`、`input`、`context`、`model`
- **尚未覆盖的词：** `non`、`better`
- **规则线索：** 以主题词重合为主，未触发规则化反证线索

**回原文核对：** □ 语义真的一致吗？□ 是否漏了限定条件/比较对象？□ 我需要的是这篇文献的直接证据，还是二手评述？

### C4 · ↕ 相关，但表述可能过强

**主张：** Increasing the number of retrieved documents always improves reader model performance.

**系统提示：** 找到相关证据，但主张含绝对化措辞，而证据使用了程度、可能性或限定性表述。

<sub>草稿第 8 行 · 最高主题覆盖 66% · 主张含否定线索：否 · 主张含绝对化措辞：是</sub>

**证据候选 1｜主题覆盖 66%**

> Using more than 20 retrieved documents only marginally improves reader performance ( ∼1.5% for GPT-3.5- Turbo and∼1% for Claude-1.3), while significantly increasing the input context length (and thus latency and cost).

— `lost-in-the-middle_2307.03172.pdf` · 第 10 页 · 段 196

- **命中主题词：** `increas`、`reader`、`improve`、`retriev`、`performance`、`document`
- **尚未覆盖的词：** `alway`、`number`、`model`
- **规则线索：** 主张含绝对化措辞，证据句含限定/程度措辞

**证据候选 2｜主题覆盖 43%**

> We evaluate retriever recall and reader accuracy (whether any of the annotated answers appear in the predicted output) as a function of the number of retrieved documents k.

— `lost-in-the-middle_2307.03172.pdf` · 第 9 页 · 段 190

- **命中主题词：** `reader`、`number`、`retriev`、`document`
- **尚未覆盖的词：** `increas`、`alway`、`improve`、`performance`、`model`
- **规则线索：** 以主题词重合为主，未触发规则化反证线索

**证据候选 3｜主题覆盖 41%**

> 5 10 20 30 40 50 Number of Retrieved Docs 50 60 70 80 90Metric claude-1.3 claude-1.3-100k gpt-3.5-turbo-0613 gpt-3.5-turbo-16k-0613 mpt-30b-instruct longchat-13b-16k contriever recall Figure 11: Retriever recall and model performance as a function of the number of retrieved documents.

— `lost-in-the-middle_2307.03172.pdf` · 第 10 页 · 段 193

- **命中主题词：** `number`、`retriev`、`performance`、`document`、`model`
- **尚未覆盖的词：** `increas`、`alway`、`reader`、`improve`
- **规则线索：** 以主题词重合为主，未触发规则化反证线索

**回原文核对：** □ 语义真的一致吗？□ 是否漏了限定条件/比较对象？□ 我需要的是这篇文献的直接证据，还是二手评述？

### C5 · ○ 证据不足

**主张：** The authors propose a reinforcement learning algorithm that trains a new retriever from scratch and eliminates hallucination.

**系统提示：** 没有找到足够相关的证据句；这不等于主张错误，只代表当前文献库无法支持它。

<sub>草稿第 9 行 · 最高主题覆盖 16% · 主张含否定线索：否 · 主张含绝对化措辞：是</sub>

_未检索到关键词相关的证据句。可尝试补充文献、把代词替换为具体对象，或改写成与原文术语更接近的表述。_

### C6 · ↕ 相关，但表述可能过强

**主张：** Query-aware contextualization substantially improves performance on the multi-document question answering task.

**系统提示：** 找到相关证据，但主张含绝对化措辞，而证据使用了程度、可能性或限定性表述。

<sub>草稿第 10 行 · 最高主题覆盖 85% · 主张含否定线索：否 · 主张含绝对化措辞：是</sub>

**证据候选 1｜主题覆盖 85%**

> Despite the significant impact on keyvalue retrieval performance, query-aware contextualization minimally affects performance trends in the multi-document question answering task (Figure 9); it slightly improves performance when the relevant information is located at the very beginning of the input context, but slightly decreases performance in other settings.

— `lost-in-the-middle_2307.03172.pdf` · 第 8 页 · 段 165

- **命中主题词：** `improve`、`aware`、`contextualization`、`query`、`multi`、`task`、`question`、`answer`、`performance`、`document`
- **尚未覆盖的词：** `substantially`
- **规则线索：** 主张含绝对化措辞，证据句含限定/程度措辞

**证据候选 2｜主题覆盖 76%**

> …-0613 mpt-30b-instruct longchat-13b-16k Figure 9: Query-aware contextualization (placing the query before and after the documents) does not substantially improve robustness of language models to changing the position of relevant information in multidocument QA; performance slightly increases when relevant information occurs at the very beginning, but otherwise slightly decreases. of the prompt and decoder-only models…

— `lost-in-the-middle_2307.03172.pdf` · 第 8 页 · 段 160

- **命中主题词：** `substantially`、`improve`、`aware`、`contextualization`、`query`、`answer`、`performance`、`document`
- **尚未覆盖的词：** `multi`、`task`、`question`
- **规则线索：** 主张与证据句的否定线索不同，需确认否定范围

**证据候选 3｜主题覆盖 60%**

> 4.2 Effect of Query-Aware Contextualization Our multi-document QA and key-value retrieval experiments place the query (i.e., question to answer or key to retrieve) after the data to process (i.e., the documents or the key-value pairs).

— `lost-in-the-middle_2307.03172.pdf` · 第 7 页 · 段 156

- **命中主题词：** `aware`、`contextualization`、`query`、`multi`、`question`、`answer`、`document`
- **尚未覆盖的词：** `substantially`、`improve`、`task`、`performance`
- **规则线索：** 以主题词重合为主，未触发规则化反证线索

**回原文核对：** □ 语义真的一致吗？□ 是否漏了限定条件/比较对象？□ 我需要的是这篇文献的直接证据，还是二手评述？

## 方法与边界

1. **载入：** PDF 按页提取（pypdf），TXT/Markdown/HTML 按段提取；只在本地处理，不上传、不调用模型。
2. **召回：** 中文按连续汉字二元组、英文按轻量词干；用文献内部的 IDF 加权计算主张词项被候选句覆盖的比例。
3. **风险线索：** 否定倾向差异、少量反义表达、绝对化措辞对限定词。每条线索都只是提示，必须回原文看上下文。
4. **当前阈值：** 强支持 ≥ 68%；部分相关 ≥ 38%；冲突线索需 ≥ 55% 主题覆盖；过强表述线索需 ≥ 45%。阈值是产品启发式，不是统计置信度。
5. **已知短板：** 同义改写、跨语言证据、代词指代、多句综合、图表/公式/扫描 PDF 均可能漏召回；不要用“证据不足”直接判定主张错误。

---

_EvidenceLens 0.1 · 先找证据，再下结论。_
