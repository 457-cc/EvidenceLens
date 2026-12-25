 # EvidenceLens · 先找证据，再下结论

> 一个面向科研阅读与写作的 **论文证据核验与论证辅助工具**。把学习笔记、组会纪要或论文草稿里的主张逐条对照本地文献库，给出**原文引用、页码、覆盖度与风险线索**；v0.2 起可显式开启联网，为缺少引用的句子给出**插入位置、候选文献与注释文案**；v0.3 起可选复用你已在 DeepSeek Harness 中配置的模型做**语义复核**；v0.4 起还可分析“**这里可以举什么例子来辅助证明这个观点**”，联网找真实论文摘要并给出参考写法、来源与片段校验。
>
> 交付形态：**DeepSeek Harness Host 插件 + 可独立运行的 Python 引擎**。本地规则核验默认离线、零模型 Token；联网补引用和模型语义复核都必须显式开启。它们是透明可审计的辅助线索，不是自动事实裁决器。
>
> v0.5 起附带 **通用 Markdown Skill / Prompt 模板**，便于在其他 AI 工具（Claude Code、OpenCode、ChatGPT、Cursor、Cherry Studio 等）中复用同一套证据优先工作流；详见 [docs/PORTABLE_SKILLS.md](docs/PORTABLE_SKILLS.md)。
>
> v0.6 起集成 MIT 开源项目 **[alfonso0512/research-writing-skill](https://github.com/alfonso0512/research-writing-skill)** 的 30 个科研写作 Prompt 模板（翻译润色、逻辑检查、模拟审稿、文献综述、研究空白、大纲、摘要、引言、方法、Rebuttal、基金申请、学术报告等），新增工具 `evidence_lens_research_writing`；上游原文与 MIT 许可证完整保留在 `skills/research-writing/`。
>
> v0.8 起取消 DSH 版本号硬门槛：不再用 `engines.dsh` 拒绝其他版本；模型和工作目录服务改为可选探测。没有模型服务的旧/新 DSH 仍可加载插件并使用本地规则核验、联网补引用、查看写作模板；具体模型功能是否可用取决于该版本是否提供兼容的模型服务。
>
> v0.9 新增 **`evidence_lens_export_pptx`**：把 Markdown 幻灯片大纲（包括 research-writing #30 学术演讲 PPT 的生成结果）变成真正可编辑的 `.pptx` 文件。渲染是确定性的本地排版，不调用模型、不联网、不耗 Token；需要 Python 的 `python-pptx`。
>
> v0.10 补上两个基础易用功能：**联网补引用候选自动导出 BibTeX / RIS**（可导入 Zotero、LaTeX、EndNote；仍标注为候选待核对），以及**草稿直接读取 `.docx`**（本地核验、联网补引用、举例建议都支持；只读正文段落和表格，不读图片/文本框/修订）。

## 立即查看 / 下载

- [项目网站（GitHub Pages）](https://457-cc.github.io/EvidenceLens/) · [一段式项目介绍](docs/INTRO.md)
- [真实课程论文示例报告（两份，已脱敏）](examples/real-papers/README.md)
- [项目介绍与版本说明（PDF，含功能、版本更迭、Token 说明）](release/EvidenceLens-项目介绍与版本说明.pdf)
- [演示 PPT（10 页，可编辑）](release/EvidenceLens-v0.9-demo.pptx)
- [最新安装包 EvidenceLens-v0.10.0.zip](release/EvidenceLens-v0.10.0.zip)
- [安装速查](INSTALL.md) · [评测与边界记录](docs/EVALUATION.md)

## 效果预览

### 工作流程一张图

![EvidenceLens 工作流程：输入草稿与论文 → 本地规则引擎 → 证据报告；可选联网补引用、模型语义复核、举例建议、写作模板与 PPTX](docs/images/workflow.png)

### 实际生成的可编辑演示 PPT（节选）

下面的图片是把项目介绍大纲用 `evidence_lens_export_pptx` 生成 `.pptx` 后渲染出来的真实页面，不是设计稿：

| 封面 | 五种能力与边界 |
|---|---|
| ![封面](docs/images/demo-slide-01-cover.png) | ![五种能力与边界](docs/images/demo-slide-04-capabilities.png) |

| 真实运行过的例子 | 下一步与边界 |
|---|---|
| ![真实运行过的例子](docs/images/demo-slide-07-examples.png) | ![下一步](docs/images/demo-slide-10-next-steps.png) |

完整 10 页演示文件：[release/EvidenceLens-v0.9-demo.pptx](release/EvidenceLens-v0.9-demo.pptx)。图片由项目自身文档生成脚本和 LibreOffice 渲染得到；工作流程图可用 `python docs/build_workflow_image.py` 重新生成。

## 1. 为什么做它

读论文时很容易写下这样的笔记：

- “扩展上下文模型一定比普通模型更会用上下文。”
- “召回越多文档，回答一定越好。”

这些句子可能把原文的 **“not necessarily”** 丢了，把 **“only marginally improves”** 写成了“显著提升”，甚至把 A 任务的结论安到 B 任务上。真正危险的往往不是完全空白，而是**看起来很像原文、但限定条件被删掉**。

通用聊天模型可以帮忙总结，但它又可能给出一个看似合理、实际上原文没有的引用。EvidenceLens 反过来做一件窄而实的事：

1. 你的主张是什么？
2. 本地哪篇文献、哪一页、哪一句最相关？
3. 关键词覆盖多少？有没有否定、反义或过强措辞的风险？
4. 请回原文核对。

## 2. 当前版本能做什么

- **多格式本地载入**：PDF（逐页提取）、TXT、Markdown、HTML；默认缓存 PDF 文本，重复运行或换草稿不重复解析。
- **中英混合检索**：中文按连续汉字二元组、英文按轻量词干；用当前文献库的 IDF 加权衡量主张词项覆盖度。
- **证据引用**：返回候选原文、文件名、PDF 页码/句段号、命中主题词和尚未覆盖的词。
- **五类保守线索**：
  - ● 较可能支持
  - ◐ 部分相关，需核对
  - ○ 证据不足
  - ⚠ 可能冲突（否定倾向差异 / 少量反义表达）
  - ↕ 相关，但表述可能过强（绝对化措辞 vs 原文限定词）
- **双格式报告**：人读的 Markdown + 可继续分析/做回归测试的 JSON。
- **DSH 工具 `evidence_lens_check`**：本地证据核验，在 DeepSeek Harness 会话中直接让 Agent 调用。
- **DSH 工具 `evidence_lens_suggest_citations`（v0.2）**：联网补引用与注释建议，输出“建议插在哪句话后、可参考哪篇、命中哪些主题词、可直接改写的注释文案”。**必须显式传 `online: true` 才会联网。**
- **可选模型语义复核（v0.3）**：`evidence_lens_check` 传 `semantic: true` 后，用你已在 DeepSeek Harness 配置的当前模型（通过 DSH `ctx.llm`，无需另填 API Key）判断规则召回的证据是支持、部分支持、相反、不足还是不确定；会消耗该模型账户 Token，默认关闭，规则报告始终保留。
- **DSH 工具 `evidence_lens_suggest_examples`（v0.4）**：读草稿 → 让模型提出“找例子”的检索词 → 联网查询真实论文摘要 → 模型判断哪里适合举例、举哪篇论文里的例子/应用案例/对比例子，并生成可参考的论文表述、为什么能辅助论证、来源与原文摘录。需显式 `online: true`，会消耗模型 Token；不建议硬举例时会明说。
- **DSH 工具 `evidence_lens_research_writing`（v0.6）**：内置上游 30 个写作 Prompt 模板；`list` 列出模板、`show` 查看/渲染模板（都不耗 Token），`apply` 用你 DSH 当前模型执行模板（耗 Token、用户提供文本发给模型）。加了一层科研诚信护栏，不编造数据/引用、不帮助不端。
- **DSH 工具 `evidence_lens_export_pptx`（v0.9）**：把 Markdown 大纲转换成可编辑 PowerPoint（标题、要点、页码、演讲者备注，自动处理长页与字号）；不耗模型 Token。支持 academic-blue / forest / mono 三个基础主题。
- **BibTeX / RIS 候选导出（v0.10）**：`evidence_lens_suggest_citations` 生成引用建议时，同时写 `<草稿名>_references.bib` 和 `.ris`，去重同一 DOI/标题，保留完整作者列表（若接口提供），导师/自己可导入文献管理软件；每条记录 `note` 明写“候选文献，核对原文后再引用”。
- **Word `.docx` 草稿输入（v0.10）**：草稿路径可直接给 `.docx`；`python-docx` 读取正文段落和简单表格，标题样式会跳过；扫描图片、文本框、脚注、修订记录暂不读取。
- **本地核验零 Token、零上传**：`evidence_lens_check` 不调用任何模型，不上传论文，所有计算在本地。联网建议只把从句子提炼出的检索词发给公开学术接口，不发送整篇草稿。

## 3. 真实论文演示：一页看懂价值

演示语料是公开论文 *Lost in the Middle: How Language Models Use Long Contexts*（Liu et al., arXiv:2307.03172v3）的 PDF。演示草稿中故意混入了写成“过度肯定”“反向结论”“编造方法”的学生笔记，**它们是测试主张，不是对论文的准确总结**。

运行：[完整 Markdown 报告](examples/dsh-tool-run/lost_in_the_middle_claims_report.md) · [JSON 报告](examples/dsh-tool-run/lost_in_the_middle_claims_report.json)

| 编号 | 演示主张（简写） | EvidenceLens 线索 | 系统找到的证据方向 |
|---|---|---|---|
| C1 | 相关信息在开头或结尾时模型表现往往最好 | ● 较可能支持 · 94% | 第 1 页原文明确写出 performance is often highest…beginning or end |
| C2 | 相关信息放在文档中间时表现下降 | ● 较可能支持 · 77% | 第 7 页结论：performance degrades…middle of long contexts |
| C3 | 扩展上下文模型比普通模型更会用上下文 | ⚠ 可能冲突 · 100% | 第 2/6 页原文：are **not necessarily** better… |
| C4 | 增加检索文档数**总是**提升 reader 表现 | ↕ 可能过强 · 66% | 第 10 页：more than 20 documents **only marginally improves**… |
| C5 | 作者用强化学习训练新检索器并消除幻觉 | ○ 证据不足 · 16% | 没有找到对应方法；只有零散 reinforcement learning 词项 |
| C6 | Query-aware contextualization **大幅**提升多文档问答 | ↕ 可能过强 · 85% | 第 8 页：minimally affects…；slightly improves… |

另一个纯中文合成示例（5 条主张，含真实测量/夸大/反义/否定/无关）：[中文报告](examples/zh-demo/outputs/draft_report.md)。它使用**专为本项目编写的中文演示材料**，不代表外部论文。

**读报告时请记住：这里的标签是“线索”不是“判决”。** 例如 C3 的原文被 PDF 换行拆开，并且否定的作用范围需要点回原文确认；C6 的高覆盖也部分来自句子里同时出现两个任务名称，机器并不真正理解“修饰关系”。这些边界在 [EVALUATION.md](docs/EVALUATION.md) 里如实记录。

## 4. 在 DeepSeek Harness 中使用

插件已在本机当前 Desktop profile 安装并激活，工具名 `evidence_lens_check`。直接对 Agent 说：

> 用 EvidenceLens 核验 `evidence-lens/examples/drafts/lost_in_the_middle_claims.md`，文献在 `evidence-lens/examples/sources`，报告写到 `evidence-lens/examples/dsh-tool-run`。

或直接调用工具：

```json
{
  "draft_path": "evidence-lens/examples/drafts/lost_in_the_middle_claims.md",
  "sources": ["evidence-lens/examples/sources"],
  "output_dir": "evidence-lens/examples/dsh-tool-run",
  "top_k": 3
}
```

**输出**：工具返回每条主张的状态、覆盖度与报告绝对路径；Markdown/JSON 写入 `output_dir`。输入/输出路径相对当前 Session 工作区。默认输出目录为 `evidence-reports/<草稿名>/`。

可选模型语义复核（直接使用你 DSH 里已经配置好的模型，不需要额外 API Key）：

```json
{
  "draft_path": "evidence-lens/examples/drafts/lost_in_the_middle_claims.md",
  "sources": ["evidence-lens/examples/sources"],
  "output_dir": "evidence-lens/examples/semantic-trial",
  "top_k": 2,
  "semantic": true,
  "semantic_max_claims": 3
}
```

- **默认 `semantic: false`**：只跑规则，零模型 Token。
- **`semantic: true`**：把有证据候选的主张（默认最多 8 条，可设 1–20）连同规则召回的 Top 原文交给 DSH 当前账户模型，要求只依据这些候选输出严格 JSON（支持/部分支持/相反/不足/不确定 + 理由 + 原文引用 + 置信）。
- 模型给出的 `supporting_quote` 会在**候选原文中做规范化空白后的逐字校验**；对不上会标记“引用未在候选原文中匹配”，不会当成已核实引文。
- 单独写 `*_semantic_review.md` / `.json`；原规则报告不变，作为对照。模型失败不会丢失规则结果。
- 本次真实联调用的是你 DSH 账户现有的 **`deepseek-account / deepseek-flash`** 路由（不是外部 API Key），3 条主张消耗输入 1115 / 输出 542 Token。可通过插件配置 `llmProvider` / `llmModel` 指定其他已配置模型。

### 4.1 v0.2 联网补引用与注释建议

当草稿里有些句子还没有引用，可以显式让 Agent 调用 `evidence_lens_suggest_citations`：

> 我同意联网，用 `evidence_lens_suggest_citations` 看看 `我的草稿.md` 里哪些句子适合补引用，先处理前 3 句，每句给我 3 个候选。

工具参数示例：

```json
{
  "draft_path": "evidence-lens/examples/drafts/citation_suggestions_demo.md",
  "online": true,
  "max_claims": 3,
  "max_sources_per_claim": 3,
  "output_dir": "evidence-lens/examples/citation-suggestions-output"
}
```

它会：

1. 从草稿提取待检查句子，并把每句改写成一组检索词；可用 `query_hints` 加领域词（如 `"low-light image enhancement"`）收紧范围。
2. 并行查询 **Crossref、OpenAlex、arXiv** 三个公开学术来源（不需要 API Key），汇总标题、作者/年份、期刊或预印本来源、DOI/链接、摘要（若可获取）与被引次数参考。
3. 按“主题词重合 + 轻微被引次数先验”排序，给出每句的**建议插入位置（草稿行号、句末/脚注）**、候选文献和一段**可直接改写的注释文案**。
4. 写出 `*_citation_suggestions.md` 与 `.json`，在工具消息里只展示前 12 句的摘要。

真实联网演示（3 条未写引用的英文句子）：[引用与注释建议报告](examples/citation-suggestions-output/citation_suggestions_demo_citation_suggestions.md) · [JSON](examples/citation-suggestions-output/citation_suggestions_demo_citation_suggestions.json)。演示中：

- CLAHE 那句的第一候选是 2025 年 IEEE Access 的 CLAHE 改进论文；
- RAG 那句命中 Patrick Lewis 等 2020 年原始论文 *Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks*（OpenAlex 被引 34,000+，仅作排序参考）；
- 长上下文那句命中 *Lost in the Middle: How Language Models Use Long Contexts*（TACL，被引 8,000+）。

**必须记住：这些只是“可能相关”的候选，不是“这篇论文支持这句话”的证据。** 关键词重合可能把同一技术的不同应用混进来，而且中文句子检索英文库可能召回不足。看到候选后请打开 DOI/arXiv 链接，确认原文结论和插入位置后再引用。该工具不会自动改写你的原文，只给建议。

**v0.10 新增导出文件：** 除 `*_citation_suggestions.md/.json` 外，同目录还会生成：

```text
<草稿名>_references.bib   # BibTeX，可导入 Zotero / LaTeX
<草稿名>_references.ris   # RIS，可导入 EndNote / Zotero
```

同一 DOI 或规范化标题的候选会合并，记录关联的 `S1/S2…` 草稿句编号；如果接口给了完整作者列表会全部写入，否则只写接口实际返回的第一作者。`note`/`N1` 始终带“候选文献，引用前核对原文”的警示。没找到候选时会写出明确的空导出提示，不会伪造文献条目。**导入文献管理器不代表已经确认可以引用，仍需人工核对后使用。**

### 4.2 v0.4 举例 / 论据建议

当你希望工具不只找引用，而是告诉你“**这个地方可以举个什么例子来辅助证明观点**”时，显式调用 `evidence_lens_suggest_examples`：

```json
{
  "draft_path": "evidence-lens/examples/drafts/example_suggestions_demo.md",
  "online": true,
  "max_claims": 2,
  "max_sources_per_claim": 4,
  "query_hints": ["low-light image enhancement"],
  "output_dir": "evidence-lens/examples/example-suggestions-run"
}
```

它是两阶段流程：

1. **模型读观点、策划检索**：为每条待支撑句生成 1–2 条面向“具体例子”的学术查询（实验、应用案例、对比、反例等），然后真实查询 Crossref/OpenAlex/arXiv。
2. **模型只看候选提建议**：只把检索到的真实论文元数据与摘要给模型。它必须从候选 `index` 选择来源，输出：
   - 这里是否适合举例，或建议“不必硬举例/候选都不合适”；
   - 例子类型（实证/应用/对比/反例/背景）与支撑程度；
   - 可直接参考的论文写法（示例性草稿，不是已验证事实）；
   - 为什么能辅助论证、使用提醒；
   - 一段必须在候选标题/摘要中逐字存在的原文片段，插件会自动校验；不通过则隐藏该片段并警示。

**真实运行示例（2 条观点，DSH 当前账户 `deepseek-account / deepseek-flash`，输入 2560 / 输出 3128 Token）：**

- S1“低照度图像增强对夜间自动驾驶、视频监控很重要” → 建议引用的例子：Ruoyu Yang 2024《Nighttime Road Image Enhancement Using an Enhanced GAN》摘要指出夜间道路增强对自动驾驶、交通监控至关重要；原文摘录逐字校验通过。模型同时提醒：这是摘要中的动机陈述，不是实验量化结果，视频监控部分需另找证据。
- S2“CLAHE 改善局部对比但可能放大平坦区噪声” → **模型不建议硬举例**：候选里没有直接支持该具体主张的实验；推荐的候选只能佐证一般对比度增强的噪声问题，硬拿来当例子会不严谨。

完整结果：[举例/论据建议报告](examples/example-suggestions-run/example_suggestions_demo_example_suggestions.md) · [JSON](examples/example-suggestions-run/example_suggestions_demo_example_suggestions.json)

**边界：** 这只是基于公开论文标题/摘要的论据线索，不是阅读全文后的结论。模型可能误选例子、过度解读摘要或生成不够准确的参考句；引用前请打开 DOI/链接核对全文与适用条件。它不会自动把例子写进论文。模型参数不够时可能输出为空；本项目把超时/解析失败视为错误而不是假装成功。

### 4.3 在其他 AI 工具中使用：Markdown Skill / Prompt 模板

v0.5 增加了可移植的 [skills/evidence-lens/SKILL.md](skills/evidence-lens/SKILL.md)，写法兼容主流 AI 工具的“技能/规则/自定义指令/附加 Markdown”使用方式：

- **OpenCode / Claude Code / Cursor / VS Code Agent**：可读取 SKILL.md，并允许在终端调用本地引擎；联网补引用还提供了不依赖 DSH 的 Node CLI：
  ```powershell
  node bin/evidence-lens-suggest.mjs --draft "<草稿.md>" --online --max-claims 3 --max-sources 3 --out-dir "<目录>"
  ```
- **ChatGPT / Claude / Cherry Studio / 任何支持 Markdown 的 AI**：把 SKILL.md 粘贴/附加为指令或知识文件即可进入“提示词辅助模式”，帮助拆句、提出核查问题、整理已粘贴的原文。
- **必须分清**：模型语义复核与举例建议的完整两阶段编排需要 LLM 接口，目前绑定 DSH `ctx.llm`；其他工具若没有等价模型/代码执行能力，只能做提示词层面的辅助，不能假装运行了插件或已检索到真实论文。第三方工具内尚未逐一实机验证，详见 [PORTABLE_SKILLS.md](docs/PORTABLE_SKILLS.md)。

### 4.4 v0.6 开源集成：research-writing-skill 的 30 个科研写作 Prompt

上游 [alfonso0512/research-writing-skill](https://github.com/alfonso0512/research-writing-skill)（MIT，v3.0.0，commit `71ccc6a…`）原样放入 [skills/research-writing/](skills/research-writing/SKILL.md)；我们新增 [writing_assist.js](writing_assist.js) 作为适配层，并注册工具 `evidence_lens_research_writing`：

```json
{ "action": "list" }
```

→ 列出 30 个模板（#1 中译英、#6 英文润色、#9 逻辑检查、#16 模拟审稿人、#18 文献总结、#19 文献对比、#20 研究空白、#21 大纲、#26 Rebuttal、#28 基金申请、#30 学术演讲等）。

```json
{ "action": "show", "prompt_id": 9, "variables": { "PAPER_CONTENT": "论文文本", "REVIEW_CRITERIA": "逻辑严谨性" } }
```

→ 只返回上游模板渲染结果，**不调用模型、不耗 Token**；可看到它需要哪些变量。

```json
{ "action": "apply", "prompt_id": 9, "variables": { "PAPER_CONTENT": "…", "REVIEW_CRITERIA": "…" }, "max_output_tokens": 4000 }
```

→ 才调用 DSH 当前模型执行该模板，并保存整份结果到 `evidence-reports/writing/`（或 `output_path`）。

**真实联调：** 用 #9 逻辑检查审阅“本文方法在三幅测试图像上提高 PSNR/SSIM，因此适用于所有夜间自动驾驶场景”，模型（`deepseek-account / deepseek-flash`）输出完整评审：指出以偏概全、PSNR/SSIM 与自动驾驶任务级可用性的因果断裂、缺少比较基准等，并给出带 `[需补充真实数据/引用]` 占位的改写草稿；输入 146 / 输出 3248 Token。示例见 [logic-check-demo.md](examples/writing-assistant-run/logic-check-demo.md)。

**边界：** 上游模板是通用写作 Prompt，生成的文字是建议/草稿，不核验事实，也不保证完整；我们的护栏明确要求不得编造数据/引用或帮助规避检测。部分模板需要长输出，若达到 token 上限会提示可能截断并建议增大 `max_output_tokens` 或缩短输入。集成不等于我们为所有上游建议背书。

### 4.5 v0.9：Markdown 大纲 → 可编辑 PPTX

现在不是只给“PPT 文字稿”，而是可以真正生成 `.pptx`：

1. 先用 research-writing #30 产生学术汇报大纲，保存到 `evidence-reports/writing/30-*.md`；
2. 再调用 `evidence_lens_export_pptx`：

```json
{
  "markdown_path": "evidence-lens/examples/pptx-export-run/demo-outline.md",
  "output_path": "evidence-lens/examples/pptx-export-run/EvidenceLens-v0.9-demo.pptx",
  "theme": "academic-blue"
}
```

也支持直接把大纲文本放在 `markdown` 参数里（会同时保存一份 `.md` 源稿）。输出默认到 `evidence-reports/pptx/<文件名>.pptx`。

**渲染器做什么：**

- 识别 `#### Slide N: 标题` / `第 N 页` 等显式页标题，也支持普通 Markdown H1/H2 章节；
- 把 bullet、编号列表、嵌套缩进转成原生可编辑文本框和要点段落；
- 16:9 宽屏；自动跳过过密页的拆分（均衡分页，不丢内容），按内容长度调字号；
- 把文末“演讲建议/备注”部分写进最后一张的演讲者备注（不占屏幕要点）；正文里的 `口播` 目前仍作为普通要点展示，可在 PPT 中自行移到备注；
- 生成标题页、内容页、页码、页脚，支持 academic-blue / forest / mono；
- **确定性本地渲染，不调用模型、不联网、不耗 Token**。

**实测：** 先调用 #30 生成了 4000 Token 上限触发截断的原始大纲（工具如实提示 finish_reason=max-tokens，说明模型草稿可能需要补全）；随后用整理好的完整大纲生成 **10 页演示 PPT**，经 LibreOffice 渲染检查了标题页、内容页、备注页的文字布局。交付的示例：[EvidenceLens-v0.9-demo.pptx](examples/pptx-export-run/EvidenceLens-v0.9-demo.pptx) · [Markdown 大纲](examples/pptx-export-run/demo-outline.md)。

**边界：** 生成的是“可编辑的文字版式”，不是自动设计大师：不会自动生成架构图、复杂图表、公式或配图，也不会替换模型大纲里的 `[需补充]` 占位内容。PowerPoint/WPS 的字体与行距可能有差异，请在目标软件打开检查文字溢出并自行调整。需要 Python 依赖 `python-pptx>=1.0`（安装脚本会检查/安装）。

### 4.6 v0.10：BibTeX/RIS 导出 + `.docx` 草稿直接读取

**A. 文献管理器导出**

- 联网补引用时自动额外写 `*_references.bib` 与 `*_references.ris`；推荐把 BibTeX 导入 Zotero、EndNote、JabRef，或放进 LaTeX 项目。
- 每条带 `note`/`N1` 提示“EvidenceLens candidate，引用前核对原文”；字段来自 Crossref/OpenAlex/arXiv 元数据；完整作者列表只要接口返回就会保留。
- 同一 DOI / 标题去重；引用键自动生成（如 `lewis2020retrieval`），冲突自动加后缀；BibTeX 特殊字符 (`& % # _ { }`) 会转义。
- 实测：用 `.docx` 演示草稿联网找到 2 篇候选，自动生成 BibTeX/RIS；其中 arXiv 记录的完整作者列表与 `10.48550/arXiv.…` DOI 正确写入（见 `examples/v010-citation-run/`）。

**B. `.docx` 草稿输入**

```json
{
  "draft_path": "evidence-lens/examples/drafts/docx_input_demo.docx",
  "sources": ["evidence-lens/examples/sources"]
}
```

- `evidence_lens_check`（Python）和 `evidence_lens_suggest_citations`、`evidence_lens_suggest_examples`（JS→Python桥）都接受 `.docx`；
- python-docx 读正文段落 + 简单表格；Word 标题样式自动转成 Markdown 标题并被跳过，不把论文标题当成待核验主张；
- 扫描图片/文本框/脚注/批注/修订记录不读；应让 Word 里是真正可选择的文字；
- 旧的 `.doc` 和加密/损坏文件不在支持内，会给出明确错误；需要 `python-docx>=1.1`（DSH自带，安装脚本会检查）。

**实测：** `docx_input_demo.docx` 被拆成 3 条主张；本地核验输出 1 条“较可能支持”、2 条“证据不足”；同一个 `.docx` 又成功用于联网补引用并导出两篇候选的 `.bib/.ris`。

### 装到另一台机器

1. **解压**压缩包到任意目录。
2. Windows 双击 `install-windows.cmd`；macOS/Linux 运行 `sh install-macos-linux.sh`。脚本会自动寻找 DSH 自带 Python（通常已有 pypdf）或系统 Python；只有缺少 pypdf 时才尝试 `pip install -r requirements.txt`。
3. 在 DSH 的 **Plugins / 插件** 页面选择 Add plugin / 添加插件，选解压后的 `evidence-lens` 目录。
4. 新会话里让 Agent 调用 `evidence_lens_research_writing` 的 `action=list`（30 个模板，不耗 Token）即可验证加载。

> **v0.7 起不需要再手改 `cordis.patch.yml` 的 Python 路径。** 插件会依次尝试可选的 config/env → DSH 自带 Python → `python3/python`（Windows 还试 `py`），并检查能否 `import pypdf`。遇到非标准安装可用 `DSH_EVIDENCE_LENS_PYTHON` 环境变量指定。没有 npm 依赖、没有 npm install script、不需要构建；安装脚本只是帮你检查 Python/pypdf，不会偷偷改 DSH 的 profile。详见 [INSTALL.md](INSTALL.md)。
>
> **v0.8 宽兼容说明：** 打包不再声明 `engines.dsh`，所以安装检查不会因版本号不同拒绝。插件只硬依赖工具注册服务；工作目录和模型服务采用能力探测。若某个 DSH 版本改了底层接口，仍可能只能使用部分功能或需要适配——我们不能声称对所有历史/未来版本都经过实测。详见 [INSTALL.md](INSTALL.md) 的“不同版本 DSH”章节。

## 5. 独立命令行使用

```powershell
cd evidence-lens
python -m pip install -r requirements.txt

# 真实英文论文演示
python -m evidence_lens.cli `
  --draft examples/drafts/lost_in_the_middle_claims.md `
  --sources examples/sources `
  --out-dir examples/outputs `
  --top-k 3

# 中文演示
python -m evidence_lens.cli `
  --draft examples/zh-demo/draft.md `
  --sources examples/zh-demo/sources `
  --out-dir examples/zh-demo/outputs
```

也可以 `python -m pip install -e .` 后使用命令 `evidence-lens`。默认把 PDF 提取缓存写到 `<out-dir>/.cache`，可用 `--cache-dir <dir>` 指定；`--machine` 输出机器可读摘要（DSH 插件用的就是它）。DSH 插件把缓存固定在工作区根目录的 `.evidence-lens-cache/`，所以**即使换一份草稿或换一个输出目录，同一篇 PDF 的解析结果也能复用**；缓存键包含文件大小、修改时间与解析器版本，修改 PDF 后会自动失效。

### 草稿怎么写

- `.md` / `.txt` 均可，UTF-8 优先，GB18030 文本也可读。
- `#` 开头的标题、`>` 开头的说明文字、代码块被忽略。
- 每个 bullet 或完整句子视为一条主张；一个 bullet 中有多个句子会按句拆分。
- 建议把代词换成具体对象，例如不要只写 “This method improves it”，而是写出方法/指标名称。
- 文献可以是多个文件或目录；目录内支持的格式自动发现，隐藏目录忽略。

## 6. 它如何得到结果

```text
draft.md / .txt
      │  标题/引用说明忽略，按句提取主张
      ▼
PDF / TXT / MD / HTML ──► normalize ──► page-aware sentence segments
      │                                  │
      │                                  ├─ 中文汉字二元组 / 英文轻量词干
      │                                  └─ 文献库内 IDF
      ▼
每个主张 × 每个证据句段：IDF 加权主题覆盖
      │
      ├─ 高覆盖 + 无风险线索        → 较可能支持
      ├─ 中覆盖                    → 部分相关
      ├─ 覆盖不足                  → 证据不足
      ├─ 高覆盖 + 否定/反义不一致  → 可能冲突
      └─ 相关 + 绝对措辞对限定词   → 表述可能过强
      ▼
Markdown（人读）+ JSON（机器/测试）报告；每条带引用、页码、命中/缺失词
```

**当前阈值**（可在 `evidence_lens.verify.DEFAULT_THRESHOLDS` 调整）：强支持 ≥ 0.68；部分相关 ≥ 0.38；冲突线索要求覆盖 ≥ 0.55 且与最佳匹配相差不超过 0.08；过强措辞线索要求覆盖 ≥ 0.45。**这些不是概率置信度。**

## 7. 验证与已知边界

- **测试**：31 个 Python 自动化测试（规则21 + PPTX导出6 + DOCX输入4）+ 40 个 Node 测试（联网/建议 9 + 语义复核 6 + 举例 7 + 通用 Skill/CLI 3 + 写作模板 5 + 安装/宽兼容 5 + BibTeX/RIS 5）全部通过。v0.10 新测试覆盖 DOCX 段落/表格/标题跳过/损坏文件报错/CLI，以及 BibTeX/RIS 去重、特殊字符转义、完整作者、note 警示与空导出。
- **插件联调**：DSH Host 插件已安装为 `include:evidence-lens`，v0.4 已重新加载；本地离线核验、联网补引用、语义复核、举例建议均已真实调用成功。举例建议实测 2 条观点使用 `deepseek-account / deepseek-flash`：1 条给出应用/背景例子（原文摘录逐字校验通过），1 条建议暂不硬举例；消耗输入 2560 / 输出 3128 Token。报告在 `examples/example-suggestions-run/`。
- **Node 冒烟**：`tests/smoke_node.mjs` 通过插件桥接调用 Python，返回 6 条状态与报告路径。
- **v0.2 联网冒烟**：`node tests/smoke_suggest.mjs` 实际联网处理 3 句草稿，3 句均有候选（单次约 20–26 秒，受公开接口响应速度影响）；在线耗时属于正常现象，本地核验仍约 0.5 秒。
- **性能实测（v0.1.2）**：真实 94 条主张 × 2,994 句段的课程论文核验，暖缓存从 16.24 秒降到 **约 0.5 秒**（约 30×）；首次冷解析 88 页 PDF + HTML 约 11 秒。小演示暖缓存约 0.4–0.5 秒。优化前后 94 条结果的状态与覆盖度逐条一致；测量明细见 [EVALUATION.md §6.1](docs/EVALUATION.md#61-真实大材料性能回归2026-12-21)。
- **v0.7 安装实测**：`install-windows.cmd --no-pause` 在本机成功自动选用 DSH 自带 Python（`C:\Users\Lenovo\.dsh\dsh-runtimes\...\python.exe`）并确认 pypdf 可导入；删除配置写死路径后重新加载插件，`evidence_lens_check` 仍可自动检测并成功运行。
- **v0.9 PPTX 实测**：`evidence_lens_export_pptx` 将 10 页 Markdown 大纲渲染为 51 KB 的可编辑 `.pptx`；`python-pptx` 重新读取确认 10 张幻灯片、16:9；LibreOffice 渲染检查了多页视觉布局，修正了标题页装饰线压字与密集页“孤行续页”的问题。
- **没有夸大的准确率**：目前是 6 条英文真实论文主张 + 5 条中文合成主张的**设计演示**，不是独立盲测集，不能给出泛化的 precision/recall。我们还没有同学试用数据。
- **明确短板**：同义改写、跨语言证据、代词指代、多句综合、事实修饰关系、公式/图表/扫描 PDF。尤其在原测试中，把 “Query-aware … near-perfect on multi-document QA” 写错时，词袋覆盖可能给出危险的高支持；这是未来引入模型语义判定要解决的首要问题。详见 [docs/EVALUATION.md](docs/EVALUATION.md)。

```powershell
python -m unittest discover -s tests -v
node tests/smoke_node.mjs   # 需 Python 路径；本机可用 EVIDENCE_LENS_PYTHON 指定
```

## 8. 项目结构与产品文档

```text
evidence-lens/
├─ index.js                 # DSH Host 插件：本地核验 + 联网补引用 + 举例建议
├─ online.js                # Crossref/OpenAlex/arXiv 查询、元数据解析、去重
├─ suggest.js               # 草稿抽取、检索词、关键词+引用先验排序、注释文案与报告
├─ semantic.js              # v0.3：经 DSH ctx.llm 的语义复核、引用校验与模型报告
├─ example_suggest.js       # v0.4：模型策划检索、联网找候选摘要、例子建议与校验
├─ skills/evidence-lens/SKILL.md  # v0.5：通用 Markdown Skill / Prompt 模板
├─ bin/evidence-lens-suggest.mjs  # v0.5：非 DSH 环境的联网补引用 CLI
├─ writing_assist.js        # v0.6：接入 MIT research-writing-skill 的适配与模型执行
├─ pptx_export.js           # v0.9：Node→Python 的 PPTX 导出桥接
├─ docx_input.js            # v0.10：Node→Python 的 Word 草稿读取桥接
├─ references_export.js     # v0.10：候选参考文献 BibTeX/RIS 导出
├─ skills/research-writing/ # v0.6：上游30个Prompt、原 LICENSE、README 与脚本（未修改）
├─ cordis.patch.yml         # 本地插件行、Python 路径配置
├─ package.json             # DSH bundle manifest；engines.dsh ^0.3.0-rc.4
├─ icon.svg / locale/       # 原创图标、英中文插件元数据
├─ evidence_lens/           # 可独立运行的 Python 引擎
│  ├─ text.py               # 中英 token、否定/反义/措辞线索
│  ├─ extraction.py         # PDF/文本/HTML/Markdown 与缓存
│  ├─ verify.py             # 检索、覆盖、状态规则
│  ├─ report.py / cli.py    # 双格式报告与命令行
│  ├─ pptx_export.py        # v0.9：Markdown 大纲解析与原生可编辑 PPTX 渲染
│  ├─ docx_text.py          # v0.10：docx 正文段落/表格 → 文本
├─ tests/                   # 31 个 Python 测试 + 40 个 Node 测试 + 冒烟脚本
├─ examples/                # 本地证据、中文合成、联网补引用、语义复核、举例建议与报告
└─ docs/
   ├─ PRODUCT.md            # 用户、场景、价值、范围、指标、路线图
   ├─ EVALUATION.md         # 回归集、失败复盘、边界与下一轮验证
   ├─ DEMO.md               # 3 分钟演示视频脚本、面试讲解
   ├─ USER_TEST_PLAN.md     # 5 人试用计划、反馈表与邀请文案
   ├─ PORTABLE_SKILLS.md    # v0.5：其他 AI 工具的通用 Skill/Prompt 使用说明与边界
   └─ SUBMISSION.md         # 给 HR 的作品说明与报备草稿
```

**产品视角先读**：[PRODUCT.md](docs/PRODUCT.md) 说明为什么选这个切口、为谁做、成功怎么衡量；[EVALUATION.md](docs/EVALUATION.md) 记录我们怎样从误判里收紧规则；[DEMO.md](docs/DEMO.md) 给出演示路径。

## 9. 下一步 7 天计划（建议）

当前已完成可运行基线与 DSH 联调。接下来价值最高的不是堆功能，而是**拿去给真实同学用**：

1. **第 1–2 天：试用与访谈**（见 USER_TEST_PLAN）——观察他们是否看懂标签、是否愿意点引用、哪些字段没用。
2. **第 3–4 天：语义复核与举例建议的真实评估**——规则、模型语义复核、举例建议均已可运行；下一阶段重点是用独立标注/用户盲测检验模型是否真的降低危险假阳性、“例子建议”是否真的帮助论证，而不是堆更多功能。
3. **第 5 天：输入体验**——批量粘贴多句、Zotero/文件夹入口、术语表与中英映射，降低“必须先手动拆 claims”的门槛。
4. **第 6 天：结果体验**——把报告变成可勾选的核对清单与“修订建议”，支持一键导出综述证据表。
5. **第 7 天：稳定性与提交**——错误恢复、演示录屏、版本封版、独立盲测报告与下一步决策。

## 10. 许可与第三方材料

- 本项目原创代码与文档：MIT，见 [LICENSE](LICENSE)。
- `examples/sources/lost-in-the-middle_2307.03172.pdf` 是 arXiv 公开论文，版权归原作者，按 arXiv 非排他分发许可提供，仅作本地演示/评测；不属于本项目 MIT 范围。来源：https://arxiv.org/abs/2307.03172 。如公开发布代码，请按 arXiv 条款确认是否随库分发或改为提供下载脚本。
- `pypdf` 为第三方 PDF 文本提取库，遵循其自身 BSD 许可。

---

**EvidenceLens 0.10 · 先找证据，再下结论。** 支持 Word 草稿、带页码的本地证据核验、联网补引用并导出 BibTeX/RIS、可选模型复核、举例建议、开源写作模板和可编辑 PPTX；工具负责找线索、帮表达，事实与引用仍由你亲自核对原文。
