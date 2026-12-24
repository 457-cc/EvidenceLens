# EvidenceLens 验证记录与已知边界

版本：0.1 · 2026-12-20

> 这是一份诚实的工程记录：包含已验证的结果、迭代中真实出现的误判，以及目前**没有**验证的东西。小型设计演示不等于泛化准确率。

## 1. 当前验证对象

- 引擎：`evidence-lens-offline-baseline`（本地、无模型调用）
- 运行环境：Windows，Python 3.12，pypdf 6.21.4
- 真实文献：arXiv:2307.03172v3，18 页，412 个可索引句段
- DSH 版本：0.3.0-rc.4；host plugin `include:evidence-lens` 已安装并 `active`

## 2. 自动化测试

命令：`python -m unittest discover -s tests -v`

**结果：21 tests passed。** 覆盖：

- 多语言 token：英文词干、中文二元组、否定词移除；
- 文本归一化：PDF 行尾断词、中文换行、标点分句、bullet 分隔；
- 否定/程度/绝对化词、反义冲突的小心匹配；
- IDF 加权覆盖：命中、部分命中、未命中词；
- 输入格式：PDF 页码、Markdown 忽略代码与链接目标、HTML 忽略 script/style、GB18030 文本、隐藏目录忽略、非法扩展拒绝；
- 草稿解析：忽略标题/引用说明、bullet/数字列表/中文句子；
- 状态优先级：支持→过强→冲突→不足；
- 中文合成端到端：支持/过强/冲突/不足；
- 真实论文端到端：6 条主张的状态序列与页码范围；
- PDF 缓存：首次写入，二次命中且句段一致；
- CLI `--machine`：返回 JSON、写出 Markdown/JSON 报告。

另有 `tests/smoke_node.mjs`：通过 DSH 插件的 Node 桥接调用本地 Python，返回 6 条状态并成功写出报告。真实会话中的 `evidence_lens_check` 调用也成功（见 `examples/dsh-tool-run/`）。

## 3. 设计演示结果（不是泛化准确率）

### 3.1 真实论文演示草稿

来源：`examples/drafts/lost_in_the_middle_claims.md`；预期由我们预先设计（部分句子故意写错）。报告：`examples/dsh-tool-run/lost_in_the_middle_claims_report.md`。

| 编号 | 类型 | 期望线索 | 实际结果 | 主题覆盖 | Top 证据页码 |
|---|---|---|---|---:|---|
| C1 | 原文准确转述 | 支持 | ● 较可能支持 | 94% | p.1 |
| C2 | 原文准确转述 | 支持 | ● 较可能支持 | 77% | p.1（其他候选 p.7/p.15） |
| C3 | 去掉 not necessarily | 冲突 | ⚠ 可能冲突 | 100% | p.6（另一候选 p.2） |
| C4 | only marginally → always | 过强 | ↕ 相关但可能过强 | 66% | p.10 |
| C5 | 编造方法 | 不足 | ○ 证据不足 | 16% | 无候选展示 |
| C6 | minimally → substantially | 过强 | ↕ 相关但可能过强 | 85% | p.8 |

汇总：2 支持、0 部分、1 不足、1 冲突、2 过强。**这 6 条是同一作者按规则设计并调试的演示，不可当作独立测试集。**

### 3.2 中文合成演示

来源：`examples/zh-demo/draft.md`，文献是为本项目编写的四句中文学习笔记（非外部论文）。结果：

1. “在线学习算法可以降低通信开销。” → ● 较可能支持（完全措辞匹配）
2. “在线学习算法在非独立同分布数据上完全消除了准确率下降的问题。” → ↕ 表述可能过强/绝对化
3. “在线学习算法不能防止非独立同分布数据上的准确率下降。” → ⚠ 可能冲突（否定倾向不同）
4. “隐私噪声总是彻底保护梯度信息。” → ↕ 相关但可能过强（原文：能够在一定程度上）
5. “量子退火可以把通信延迟降低百分之九十。” → ○ 证据不足

这张小表也有“照着结果写测试”的风险。它能证明规则在可控条件下按设计工作，不能证明真实用户文稿上的效果。

## 4. 迭代中真实出现的误判与修复

这些是开发中看到的问题，而不是包装出来的“一次成功”。

### 4.1 引用说明被当成待核验主张

- **现象：** 演示草稿里的 `>` 提示行也被拆成 C1/C2，导致总主张数 8 而非 6。
- **原因：** 草稿清洗先剥掉 `>`，后面的忽略规则已来不及看到。
- **修复：** 解析前直接忽略 blockquote 行；新增草稿解析测试。

### 4.2 低排名关键词巧合导致“支持”被误标“冲突”

- **现象：** 第一版把 C1（真实支持、最高覆盖 93.6%）判为可能冲突。
- **原因：** 策略是“任意候选覆盖≥0.55 且否定倾向不同→冲突”；但第 9 页某低排名片段覆盖仅 58.5%，其否定来自与主张无关的从句（not necessarily responsible…）。C2 同样被更低排名片段误伤。
- **修复：** 只有**最高覆盖附近**（与 Top 相差 ≤0.08）且达到冲突阈值的候选才有资格触发冲突，并优先展示真正触发冲突的证据。
- **结果：** C1/C2 恢复支持；C3/C6 的真实否定风险仍保留。
- **仍未解决：** PDF 串句、跨从句的否定作用域。阈值治标，下一步需要句子边界/关系模型。

### 4.3 PDF bullet 没有句号导致多个意思粘在一起

- **现象：** Query-aware 的例子中，PDF 的 `•` 项目符号前后句被并成一条，前面 bullet 的 “without instruction fine-tuning” 被本句的否定检测误吃。
- **修复：** PDF/文本分句前把 `• ▪ ◦ ●` 视作句界。
- **结果：** 句段从 409 增到 412，支持类主张的误报减少。

### 4.4 “一定程度上”被当成绝对化证据

- **现象：** 中文测试中证据句“能够在一定程度上保护…”被 `evidence_strong=True`，导致“过强”线索失效。
- **原因：** 绝对化规则里的“一定”命中了“一定程度”这个限定短语。
- **修复：** `一定` 增加负向前瞻 `(?!程度)`；新增中英过强/限定词测试。
- **结果：** 限定性表述不再被误当成强断言，中文过强提示正常触发。

### 4.5 “完全消除”是冲突还是过强？

- **观察：** 最初合成句“完全消除了准确率下降的问题”被系统标为可能过强，而不是否定冲突。查规则：它没有显式否定 cue；证据的“可能下降”是 hedge，主张的“完全/消除”是强措辞。**过强是合理提示。**
- **处理：** 不为了追求“看起来更会判冲突”强行改算法；另加显式否定句“不能防止…下降”来验证否定冲突路径。测试预期与实际规则语义对齐。

### 4.6 ⚠ 一个尚未解决、非常重要的错误类型：高覆盖但关系错配

在调参时曾使用过这句错误草稿：

> “Query-aware contextualization enables near-perfect performance on the multi-document question answering task.”

论文原意是：query-aware 方法在 **synthetic key-value retrieval** 上接近完美，但对 **multi-document QA** 只是 minimally affects；原句两部分都被 PDF 抽到同一段时，词袋看到 query-aware、near-perfect、performance、multi-document、task 同时出现，曾给出高覆盖的“支持”倾向。

**根因：** 词袋只检查词是否在句中，不能判断“near-perfect”修饰哪个任务。这是纯规则基线的本质限制，靠加一个“but”规则不能普遍解决。

**产品处理：**

- 不把该案例从记录里抹去，不宣称“已经解决语义理解”；
- 界面上永远写“较可能支持/请回原文”，并在每段提示“语义真的一致吗？是否漏了限定条件/比较对象？”；
- 在报告中强化“仍需回原文确认”；
- 下一阶段若获模型支持，把 **claim→evidence 关系判断（支持/反例/无关/不确定）** 放在规则召回之后，做独立盲测对比，目标首先是降低这种危险假阳性，而非追求漂亮 demo。

## 5. 其他已知限制（按优先级）

| 限制 | 具体表现 | 影响 | 下一步 |
|---|---|---|---|
| 同义改写/跨语言 | 英文 PDF + 纯中文主张往往低覆盖；如“检索增强生成”vs “retrieval-augmented generation” | 用户可能觉得“漏检” | 术语表、双语 embedding/模型复核；在界面解释原因 |
| 语义关系/否定作用域 | 如上 4.6；多从句 not 未必否定整句 | 危险假阳性或假冲突 | NLI/LLM 关系分类，返回 span 依据，盲测 |
| PDF 版面噪声 | 串句里夹表格轴、页眉、参考文献，如 C2 候选出现图轴文字 | 引用可读性差 | 版面感知分段、去除 figure/refs、只展示高信噪候选 |
| OCR/扫描/公式/图表 | 提取不到文字或公式变 ASCII 乱码 | 这些文献可能不足/误判 | 可选 OCR/公式解析；明确告诉用户失败页 |
| 代词、多句推理 | “该方法提升它”缺少具体对象；“A 提升 B，因此 C 下降”跨句 | 召回低 | 用户把对象写具体；进一步做段落级窗口与多句验证 |
| 阈值是人为启发式 | 覆盖 68/38% 等不是统计概率 | 不同领域校准可能漂移 | 收集真实标注集，按领域校准；显示的是覆盖度不是“准确率” |
| 性能 | 首次解析大 PDF 集较慢；缓存按 mtime/size | 超大量文献可能等待 | 已加默认/工作区共享缓存；下一步并行/进度反馈/增量索引 |

## 6. 下一轮：如何用真实数据证明有用

1. **招募 5 位同学**（至少 3 位近期在写文献综述/开题/组会），使用真实非机密材料。
2. **盲标**：对于每人的草稿选 10 条主张，由本人标注“原文有直接证据/部分/无/冲突”，看不到工具结果；再用独立于规则调整的样本评价。
3. **指标**：Top3 召回、⚠/↕ 标记的 precision、高危假阳性率（实际无依据却显示●）、状态改变行为的比例、用时。
4. **访谈**：不先问“喜不喜欢”，先让 TA 用，记录卡住点与不信任点。
5. **迭代后再测同一任务的新样本**，不只看旧样本成功率。

详细步骤/问题在 [USER_TEST_PLAN.md](USER_TEST_PLAN.md)。**目前状态：待招募真实试用者，未收集外部反馈。**

## 6.1 真实大材料性能回归（2026-12-21）

另一位会话用 `evidence_lens_check` 核验了一篇 94 条主张的课程论文草稿，语料是检索/下载的 4 篇 PDF（共 88 页）与 3 个官方 HTML 文档，共 7 个来源、2,994 个证据句段。**整段任务对话约 13 分钟，但插件工具调用本身只用了 26.29 秒**；其余时间主要是检索与下载可用的原始论文、从 DOCX 整理主张、工具返回后人工核读与写解读。

这个真实大样本暴露了规则引擎的热点：94×2,994 次覆盖计算中，每个候选都重复排序、查找权重，反义词表也对每个候选重复扫描。v0.1.2 做了两项**语义等价**的优化：

1. 倒排表候选召回：只访问与主张共享至少一个主题词的句段；
2. 每主张预计算词项权重，只对命中词打分；反义词只检查与该主张有关的少量方向，且仅在可能达到冲突阈值的候选上触发。

同一语料、同一 top-k、同一缓存的实测：

| 场景 | 优化前 | 优化后 | 变化 |
|---|---:|---:|---:|
| 94 条主张 / 2,994 句段，暖缓存 | 16.24 秒 | **约 0.51–0.55 秒** | **约 30 倍** |
| 同一语料首次冷提取（包含 Python/pypdf 解析） | 26.29 秒（旧版插件实测） | **11.38 秒** | 约 2.3 倍 |
| 原 18 页演示，暖缓存 | 约 0.45 秒 | 约 0.5 秒 | 基本不变（小样本主要是进程启动） |

对优化前后 94 条主张逐条比较 `id/status/topic_coverage`：**0 条差异**。21 个自动化测试仍通过。冷启动的剩余大头是 pypdf 首次解析 88 页 PDF（尤其是 23 MB 的综述）；热运行已降到半秒级，因此保持默认工作区缓存比继续微优化更划算。

## 7. 报告这段评估应该怎么说

可如实说：

> “我做了一个可运行并已在 DSH 现场调通的离线基线。用一篇真实 arXiv 论文的 18 页/412 个句段做设计演示，6 条故意混合的支持、反向、夸大、编造主张被分别给出对应线索；21 个测试覆盖中英文和边界。过程中踩到关键词高分但关系错配的假阳性，我没有把它藏起来，而是明确写进评估并作为下一步模型语义复核的重点。当前还没有外部用户盲测，所以我不宣称泛化准确率。”

不能声称：

- “准确率 90%+”（没有独立标注集）
- “已经有同学试用并好评”（尚未发生）
- “完全消除幻觉”（工具本身不做事实裁决）
- “已接入 DeepSeek Token 做语义验证”（Token 尚未提供/未调用模型）

## 8. v0.2 联网补引用功能的验证（2026-12-22）

### 8.1 自动化测试

- Python 既有：21 tests passed（本地离线核验不受 v0.2 影响）。
- Node 新增：`node --test tests/suggest.test.mjs` → **9 tests passed**。覆盖：
  - 草稿抽取：忽略标题/引用/html代码，按中英文句子/bullet 拆分；
  - 检索词构建：`query_hints`、去引用标记、去停用词、保留 CLAHE/RAG 等缩略词；
  - 相关性打分与排序：共享主题词候选得分更高；排序稳定；
  - Crossref/OpenAlex/arXiv 元数据解析（作者/年份/DOI/摘要去标签/摘要倒排索引重建/Atom XML）；
  - 跨来源去重（同题不同来源保留被引数更高记录）、单一来源失败时其余仍返回；
  - 建议报告包含“可能相关/打开原文确认/未找到候选”的诚实文案。

### 8.2 真实网络冒烟

命令：`node tests/smoke_suggest.mjs`（实际请求 Crossref + OpenAlex + arXiv；不需要 API Key）。

输入 `examples/drafts/citation_suggestions_demo.md` 的 3 条无引用英文句子：

| 句子主题 | 最终第一候选（真实联网结果） | 观察 |
|---|---|---|
| CLAHE 改善局部对比、限制低照度噪声 | *Contrast Limited Adaptive Local Histogram Equalization Method for Poor Contrast Image Enhancement*（IEEE Access 2025，OpenAlex 被引参考 125） | 主题相关；同一技术用于人脸/医学/中子成像的候选也会因关键词重合出现，需人工确认是否支持具体主张 |
| RAG 参数/非参数记忆 | *Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks*（Patrick Lewis 等，2020；OpenAlex 被引 34,635） | 命中原始论文；需点开核对原文 |
| 相关信息在长上下文开头/结尾时表现最好 | *Lost in the Middle: How Language Models Use Long Contexts*（Nelson F. Liu 等，TACL 2024；被引 8,650） | 命中目标论文 |

完整结果：[citation_suggestions_demo_citation_suggestions.md](../examples/citation-suggestions-output/citation_suggestions_demo_citation_suggestions.md)。

耗时：3 句实测约 **20–26 秒**（三个公开接口并行；受网络/限流影响）。它明显慢于本地核验（约 0.5 秒），所以产品上把“本地核验”和“联网建议”分成两个工具，并给联网结果明确免责声明。

### 8.3 开发中观察到的联网层问题与修复

1. **查询过长过泛**：第一版直接把整句当查询，且停用词过多，长上下文句子第一候选是无关的 Knowledge Graph QA 论文。修复：提取英文内容词/中文短句、停用词扩充、保留 CLAHE/RAG 缩写、上限 12 词；复查命中 Lost in the Middle。
2. **同题跨来源重复**：RAG 原题在 Crossref/OpenAlex 出现不同作者版本。修复：按规范化标题去重；同题保留被引次数更高的记录；排序加入轻微被引先验。复查 RAG 第一候选恢复为 Patrick Lewis 2020 原始论文。
3. **上游响应慢/失败**：8 秒超时曾让部分来源被中止，仅剩 arXiv。将每句请求的超时调到 20 秒；`Promise.allSettled` 保证单个来源失败不拖垮整体。
4. **仍待改进**：关键词匹配会召回同技术不同应用的论文（例如 CLAHE 用于人脸识别的论文词面重合高于低照度增强论文），且 arXiv 未提供被引数导致先验不完整。因此不把“候选=支持”，下一步应加入语义复核（如 token 支持）并在真实用户标注上评估 precision/recall。

### 8.4 当前不能声称

- 不能声称“联网建议准确率 XX%”——目前只有 3 句真实网络演示和 9 个 mock/解析测试，没有独立标注集或用户盲测。
- 不能声称“已接入国产模型 Token 做语义支持判断”——v0.2 仍是关键词+元数据基线，未调用任何 LLM。
- 不能声称“不会漏掉相关文献”——公开接口只覆盖索引到的元数据/摘要，付费墙全文与未被索引文献会漏。

## 9. v0.3 直接复用 DSH 账户模型的实测（2026-12-22）

### 9.1 自动化测试

- Python 既有 21 tests passed。
- Node 总计 **15 tests passed**：`suggest.test.mjs` 9 个 + `semantic.test.mjs` 6 个。语义层测试覆盖：只把有证据候选送模型、prompt 只包含主张与候选原文、Markdown 代码围栏 JSON 容错、verdict 白名单、引用是否逐字出现在候选中的校验、流式 text/usage/finish 汇总、DSH `llm.stream` 调用契约、报告含模型名/用量/免责声明。

### 9.2 真实 DSH 模型联调

调用：`evidence_lens_check(... semantic: true, semantic_max_claims: 3, top_k: 2)`，复用用户已在 DeepSeek Harness 登录/配置的模型路由，无额外 API Key。

- 路由解析：`deepseek-account / deepseek-flash`
- 规则先给出 6 条本地线索；其中 3 条有证据候选被送模型复核（C4–C6 超过 `semantic_max_claims=3`，本次未送）。
- Token 用量：输入 **1115**、输出 **542**（使用该 DSH 模型账户额度）。
- 输出：
  - C1 规则“较可能支持” → 模型 `supported`（high）：两条原文都直接陈述开头/结尾表现往往最高；
  - C2 规则“较可能支持” → 模型 `partial`（medium）：证据支持中间位置下降，但所选引用没有明确限定 multi-document QA 任务范围。**模型指出了规则没区分出的范围缺失**；
  - C3 规则“可能冲突” → 模型 `contradicts`（high）：原文 not necessarily better 与主张方向相反。
- 三份模型给出的引用片段均通过“候选原文规范化后逐字包含”校验。
- 结果：[semantic review markdown](../examples/semantic-trial/lost_in_the_middle_claims_semantic_review.md) · [规则报告](../examples/semantic-trial/lost_in_the_middle_claims_report.md)。

### 9.3 局限与下一步

- 本次只验证了 3 条设计演示主张；小样本不能证明模型语义复核普遍降低错误。尤其 C2 的 `partial` 是否比规则“支持”更好，需要人工金标准/用户盲评来判断，不能因为模型和规则不同就认定模型正确。
- 模型只看到规则 Top 候选；如果规则漏召回真正证据，模型也无从修正。跨语言、长段落、多来源合并仍是下一阶段。
- 模型自报置信不是校准概率，不能直接当准确率；只作排序/复核线索。
- Token 成本（3 条约 1657 tokens）随 claim 数、候选引用长度变化；`semantic_max_claims` 可限流。默认 `semantic:false` 保持零 Token。
- 模型失败会返回 `semantic.status=failed` 与原因，规则报告仍可用。若要在其他模型路由上复核，可在插件配置指定 `llmProvider` / `llmModel`（必须是你 DSH 已配置且可用的模型）。

## 10. v0.4 举例/论据建议的实测（2026-12-22）

### 10.1 自动化测试

- Python：21 tests passed。
- Node：**22 tests passed**（suggest 9 + semantic 6 + example_suggest 7）。
- 新增 example_suggest 测试覆盖：模型查询规划解析与缺失回退、候选元数据由插件解析而非模型填写、source_index 越界丢弃、原文摘录逐字校验（伪造摘录被清空并标未验证）、类型/支撑度白名单、模型明确不建议硬举例、无候选时跳过第二阶段模型调用、两阶段 Token 汇总、报告含来源/参考写法/免责声明。

### 10.2 真实两阶段联调

一次真实调用：`evidence_lens_suggest_examples(draft_path=…/example_suggestions_demo.md, online=true, max_claims=2, max_sources_per_claim=4)`，模型路由 `deepseek-account / deepseek-flash`。

- Token：输入 **2560**、输出 **3128**（2 条观点，两阶段模型调用；来自用户 DSH 账户）。
- S1（低照度增强对夜间自动驾驶/视频监控很重要）→ 给出 **1 条应用/背景例子**：Ruoyu Yang 2024 *Nighttime Road Image Enhancement Using an Enhanced GAN*，DOI 10.1109/iccwamtip64812.2024.10873651。模型给出的摘要原文片段通过逐字校验；模型提醒这只是摘要中的动机陈述，不含量化实验，视频监控部分需另找证据。报告把类型标为 background、支撑度 related。
- S2（CLAHE 改善局部对比但可能放大平坦区噪声）→ 模型判断 **暂不建议硬举例**：候选里没有直接支持“CLAHE 在平坦区域放大噪声”的实验，建议不要拿仅支持“一般对比度增强会放大噪声”的论文冒充直接例证。
- 最终报告：[example_suggestions_demo_example_suggestions.md](../examples/example-suggestions-run/example_suggestions_demo_example_suggestions.md)。

### 10.3 开发中发现的问题与修复

1. **模型输出为空**：第一次查询规划阶段用 `maxTokens=900`，模型返回空文本，解析 JSON 失败。提高到 2000（例子阶段 4200）后同一调用成功；错误消息现在包含 finish/usage/字符数便于诊断。该项说明：不是所有失败都是“没有例子”，工具会把模型失败明确报错，不伪装成功。
2. **摘要带 HTML 标签**：一次开放接口返回的摘要是 `&lt;div&gt;` 转义标签，原清洗先剥标签再解码导致残留在报告。修复为先解码实体再剥标签，并增加测试；重新运行后报告干净。
3. **无需举例时仍显示“建议插入位置”**：第一版渲染固定打印“这句后举例”，与模型“不硬举例”矛盾。修复为只有有例子建议时才显示插入建议；从已有 JSON 重渲染报告检查。
4. **无候选与无需举例是两回事**：无候选时不会调用第二阶段模型“凭空判断”，状态为 `no_candidate_sources`；有候选但模型认为不适合时才是 `no_example_needed_or_none_suitable`。

### 10.4 仍不能声称

- 不能声称例子一定正确或真的能证明整条观点：只基于题名/摘要，未读全文；可能只是背景动机，不是实证。
- 不能声称比人类选的例子更好/准确率多高：目前仅 2 条设计演示，没有用户评测集。
- 不能声称支持普通网页搜索、付费墙全文、图片/表格证据：当前联网来源仍是公开学术元数据/摘要。

## 11. v0.5 通用 Markdown Skill 验证（2026-12-22）

- Python：21 tests passed。
- Node：**25 tests passed**（suggest 9 + semantic 6 + example_suggest 7 + portable 3）。
- 新增 portable 测试检查：
  - `skills/evidence-lens/SKILL.md` frontmatter `name: evidence-lens`、四种模式、不能编造文献/原文/DOI、纯聊天需承认提示词辅助模式、不能假称运行过引擎；
  - `docs/PORTABLE_SKILLS.md` 列出 Claude Code/OpenCode/ChatGPT/Cursor/Cherry Studio/Markdown，并明确“第三方未逐一实机验证”及能力边界；
  - `bin/evidence-lens-suggest.mjs --help` 可运行；不带 `--online` 的调用返回退出码2并提示联网默认关闭。
- **未验证**：在第三方 AI 产品内导入后的实际体验（当前未安装/未登录那些产品）。交付文档明确区分 DSH 插件、有终端工具和纯 Prompt 工具三类能力，不虚假宣称原生兼容。

## 13. v0.7 安装便利性验证（2026-12-23）

- `cordis.patch.yml` 已删除本机绝对 `pythonPath`；Node 测试确认 patch 不含 `C:/Users/` 或 `pythonPath:` 写死值，并包含 auto-detected 说明。
- 新增 install-windows.cmd / install-macos-linux.sh / INSTALL.md；测试检查脚本优先寻找 `~/.dsh/.../dependencies/python`、检查 pypdf、缺时才 pip install、且不含个人用户名写死。
- Python 自动检测实测在当前机器可找到带 pypdf 的 Python（`resolvePythonExecutable({}).verified === true`）；显式 config/env 仍优先。
- 局限：安装脚本只准备依赖和打印下一步，不会自动改动 DSH profile（遵循 DSH 插件由界面/Plugin Manager 安装的规则）；仍需用户在 DSH 插件页点一次 Add plugin。未在另一台干净电脑/其他操作系统上实测完整安装流程。

## 14. v0.8 跨版本加载（2026-12-23）

- 起因：另一台电脑上 DSH 提示插件不兼容/版本不一样。v0.7 的 `engines.dsh: ^0.3.0-rc.4` 将其他版本拒之门外。
- 修复：移除 `engines.dsh` 和任何 peer 版本要求；`inject` 从 `['tools','workingDirectory','llm']` 缩为 `['tools']`；`llm`、`workingDirectory`、`agentDefaultModel` 用 `ctx.get`/属性可选探测；没有模型服务时语义复核降级保留规则报告，其他工具给出明确错误；workspace 服务不能用时回退 `exec.cwd`/`process.cwd()`。
- 本机验证：v0.8 插件重新加载成功；`evidence_lens_check` 自动找到 Python；加 `semantic:true, top_k:1, semantic_max_claims:1` 真调用 `deepseek-account/deepseek-flash` 成功（输入161/输出83 Token）。说明取消硬依赖后当前版本功能仍正常。
- 自动化：Node 测试从34增至35（新增断言：无 engines/peer、inject 仅 tools、源码无直接 ctx.llm/ctx.workingDirectory.ensure）。
- 未验证/不能保证：尚未拿到另一台电脑的具体 DSH 版本；未在旧版/新版 DSH 逐一安装实测。取消版本号拦截不会自动修复接口不兼容；若其他版本模型服务接口不同，相关模型功能可能不可用，但基础本地规则应仍能加载。**不声称“所有版本完全兼容”。**

## 15. v0.9 Markdown → 可编辑 PPTX 实测（2026-12-24）

- 自动化：新增 `test_pptx_export.py` 6 个测试；Python 全套 **27 tests passed**，Node 仍 **35 tests passed**。测试覆盖显式 Slide 标题、普通 Markdown fallback、嵌套列表、备注、空输入报错、密集页均衡拆分、16:9、生成文件可被 python-pptx 再打开。
- 真实工具链路：`evidence_lens_research_writing(action=apply,prompt_id=30)` 真调用 `deepseek-account/deepseek-flash`，输入728/输出4000 Token、finish_reason=max-tokens。模型输出采用 `#### Slide N` 结构且带不少占位符/口播；导出器成功解析并生成16页可编辑PPTX，渲染检查后发现并修复标题页装饰线压字与过密页拆出单行续页的问题。
- 清理：那份被截断的 model 原始稿不作为示例交付；另外整理了一份准确的10页 `demo-outline.md`，用 `evidence_lens_export_pptx` 真工具生成 `EvidenceLens-v0.9-demo.pptx`（51KB，10页，含备注128字）。
- 视觉检查：用 LibreOffice 渲染查看了标题页、能力页、例子页、边界页、下一步页，未见文字重叠/截断；检查了修复后的平衡分页。不能保证所有 PowerPoint/WPS 字体环境完全相同，用户应打开检查。
- 依赖：DSH 自带 Python 已有 python-pptx 1.0.2；requirements 新增 `python-pptx>=1.0`，安装脚本同时检查 pypdf 与 pptx。依赖缺失时导出工具会报错，本地核验不依赖 python-pptx。
- 局限：仅文字要点版式，不含自动图表/配图/公式；未在 Microsoft PowerPoint 本体逐页检查，只用 LibreOffice 渲染；未对任意模型 Markdown 版式保证解析完美，非标准格式会走普通标题 fallback。

## 16. v0.10 DOCX输入与 BibTeX/RIS 导出验证（2026-12-24）

- 自动化：Python **31 tests passed**（新增 DOCX 4）；Node **40 tests passed**（新增 references_export 5）。测试覆盖 DOCX 标题样式跳过、段落/表格提取、损坏文件报错、机器JSON；BibTeX/RIS 的 DOI 去重、字段转义、完整作者列表、note/N1 警示、空结果。
- 真实 DOCX：生成测试 `.docx`（标题样式 + 普通段落 + 表格），用 `evidence_lens_check` 成功拆出3条主张并生成报告（1较可能支持/2证据不足）；再用 `evidence_lens_suggest_citations` 对同一 `.docx` 真联网、处理1句，生成 `.bib` 与 `.ris`。
- 导出实测：两份文件中同一候选 DOI/标题去重正确；arXiv 完整作者列表写入 BibTeX 的 `author={A and B and ...}` 与 RIS 多行 `AU`；arXiv DOI 规范为 `10.48550/arXiv.2410.13509`；空候选不会伪造条目。
- 注意：元数据来自开放接口，第一条候选的接口作者字段只返回一位时导出也只有一位；这是上游数据完整性问题，不能声称文献条目 100% 完整；用户导入文献管理器后需核对作者/年份/卷页。

## 12. v0.6 开源 research-writing-skill 集成验证（2026-12-23）

- 上游固定为 MIT 项目 `alfonso0512/research-writing-skill` commit `71ccc6a126547304bbb0af122e58becc4cda2a9c`（v3.0.0）。克隆到工作区仅用于读取/复制；实际插件使用内置副本 `skills/research-writing/`，不依赖运行时访问 GitHub。未复制 `.git`、促销二维码 assets、部署说明。
- Node 测试：总数 **30 passed**（新增 writing_assist 5个）：检查30个模板文件均存在且非空、metadata 对应、上游 LICENSE/MIT 署名、变量抽取与含 `$&` 文本安全替换、缺变量报错、#9变量、伪造模型流输出/usage收集、诚信护栏注入。
- 实际工具调用：
  1. `action:list` 返回30模板；
  2. `action:show,prompt_id:9` 渲染模板含用户变量、无模型调用；
  3. `action:apply,prompt_id:9,max_output_tokens:1800` → 模型输出在1800 token处截断，界面/文件新增 finish_reason 提示；
  4. 调高至5000重新执行 → 得到完整评审（输入146/输出3248，`deepseek-account/deepseek-flash`），示例保存于 `examples/writing-assistant-run/logic-check-demo.md`。
- **发现并修复**：默认输出上限2400可能不够长模板，改为4000并在返回/文件中显示 finish_reason，非stop提示可能截断；不建议用户把截断结果当完整评审。
- **边界**：上游是 Prompt 模板库，不是事实核验引擎；模型可能生成不准确建议或占位内容，我们的护栏要求不得编造真实数据/引用。未逐条盲测全部30模板输出质量；本次仅真实执行#9，其他以文件完整/变量渲染测试验证。
