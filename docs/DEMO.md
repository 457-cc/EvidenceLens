# EvidenceLens 演示脚本（约 3 分钟）

目标：让团队在最短时间内看到**真问题、真作品、真实证据、真实边界**。不要从技术栈开头，先让评委/面试官经历一次“我差点把论文写错了”的感觉。

## 录制前准备

- 打开 [真实论文演示报告](../examples/dsh-tool-run/lost_in_the_middle_claims_report.md) 并停在总表。
- 打开 [演示草稿](../examples/drafts/lost_in_the_middle_claims.md)；说明其中 C3–C6 是故意写坏的学生笔记，不是论文总结。
- 打开 DSH 的当前会话，能看到 `evidence_lens_check` 输出（或准备好终端命令）。
- 不要展示个人简历、BOSS 聊天、手机号或任何真实同学论文；演示只使用公开论文与我们自编的中文材料。

## 0–20 秒｜从一个真实糗事/风险切入

口播建议：

> “读论文时我们最常写的不是代码，是会被继续引用的句子。比如我读完 Lost in the Middle，随手记下：扩展上下文模型一定更会用上下文、多召回些文档就一定更好。听起来很顺，但原文恰恰写的是 not necessarily better 和 only marginally improves。**删掉限定词，我就把论文写反了。** 我想做的不是又一个总结器，而是帮我抓到这一下的工具。”

## 20–60 秒｜展示输入与真实论文

- 展示草稿：6 条 bullet。
- 指向文献：`Lost in the Middle` 的 arXiv 公开 PDF，18 页。
- 说明：主张可以是中文/英文；文献可以是 PDF/TXT/Markdown/HTML。这里全部本地处理，不上传。
- 简述执行：在 DSH 中说“用 EvidenceLens 核验这份草稿，文献在这个文件夹”，工具 `evidence_lens_check` 被调用。

## 60–110 秒｜用两条结果制造“有用感”

### 最有价值展示：C4 夸大

- 展示主张：“Increasing retrieved documents **always** improves reader model performance.”
- 标签：↕ 相关，但表述可能过强（主题覆盖 66%）。
- 指原文第 10 页引用：`only marginally improves reader performance (~1.5%...)`。
- 口播：
> “它没有只告诉我‘相关’，而是把绝对词和原文的限定词放在一起。我马上知道应该把 always 改成边际收益很小。这比给我一个 87 分的相关度有用。”

### 第二展示：C3 反向或 C5 编造

- C3 主张 extended-context models are better… → ⚠ 可能冲突 100%，原文 `are not necessarily better`。
- C5 编造一个 reinforcement learning + eliminates hallucination 的方法 → ○ 证据不足，系统不硬凑引用。
- 口播：
> “冲突线索让我点回原文核对 not 的范围；证据不足则是红灯而不是判我错。三种状态的区别，就是这个产品对科研阅读的尊重。”

## 110–160 秒｜展示作品深度：透明、可复现、有证据的迭代

展示报告结构或终端测试：

- 每条都有文件名、页码、句段、命中/缺失词、人工核对清单。
- 输入/输出有 JSON，可做版本化回归测试。
- `python -m unittest discover -s tests -v` → **21 tests passed**。
- DSH 插件是真正注册的 Host plugin `evidence_lens_check`，不是静态截图；已安装并现场跑通。
- 一句话技术选择：
> “初版故意是零 Token、完全离线的透明基线：中文二元组+英文词干、IDF 覆盖、否定/反义/限定词线索。这样没有 API 也能用，每个标签可解释，不会用一个大模型去评审另一个大模型然后说不清为什么。”

## 160–190 秒｜主动说边界与下一步（显示产品判断）

口播建议：

> “我也踩到了一个重要坑：如果把论文的 near-perfect 从 key-value task 安到 multi-doc QA 上，词袋会看到这些词都在同一句里，给出危险高覆盖。所以我没说它已经能理解语义。我的下一步是先找 5 位正在写综述/开题的同学盲用，记录误报和有用比例；如果团队提供国产模型 Token，我就在规则召回之后加一层**可选**的语义关系判断，用盲测证明它是否降低危险假阳性。规则基线保留作零 Token 和可解释兜底。我希望交付的不是一个漂亮 demo，而是一个知道自己在哪会错、并且能被改进的研究助手。”

## 收尾一句话

> “EvidenceLens：先找证据，再下结论。”

## 面试官可能追问（口头版要点）

- **为什么不用现成摘要工具？** 摘要做压缩，我们做回查与限定条件保真；是互补层，不把模型输出当最终证据。
- **为什么先做 DSH 插件？** 用户学习/写作就在 Agent 环境里，工具可直接嵌进去；Host plugin 纯 JS 桥接本地 Python，轻量且离线。以后也可 CLI。
- **为什么不是搜索？** 只在用户可信本地文献里找，保留页码与原文；不联网引入新不确定性。
- **怎么知道覆盖率高就支持？** 现在不能确定；标签故意是“较可能”，只代表词项线索。因此下一步要用人工标注+语义复核，当前绝不宣称泛化准确率。
- **最大的失败是什么？** PDF 串句/关系错配导致的假阳性；EVALUATION 已记录，并影响路线与文案。
- **如果只有 1 天用户测试，做什么？** 5 人真实笔记、盲标一句是否愿意保留工具给的证据，统计时长与误报，而非问“好不好玩”。

## 可复制运行命令

```powershell
cd evidence-lens

# 真实论文演示
python -m evidence_lens.cli --draft examples/drafts/lost_in_the_middle_claims.md --sources examples/sources --out-dir examples/outputs --top-k 3

# 自动测试
python -m unittest discover -s tests -v
```

在 DSH 会话中的调用见 [README](../README.md#4-在-deepseek-harness-中使用)。
