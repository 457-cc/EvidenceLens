# EvidenceLens 模型语义复核（v0.3）

- **复核模型：** deepseek-account / deepseek-flash
- **模型判定条数：** 3
- **Token 用量：** 输入 1115，输出 542（来自你已在 DSH 配置的模型账户）

> 模型只看到了“主张 + 规则召回的候选原文”。它的判断用于辅助复核，不是事实裁决；请重点检查模型给出的判定理由和它引用的原文片段。

## C1 · 模型判断：支持

**主张：** Language model performance is often highest when relevant information occurs at the beginning or end of the input context.

**规则线索：** 较可能支持（94%）

**模型理由：** 两条原文均明确陈述：相关信息位于输入上下文开头或末尾时表现往往最高，与主张一致。

**模型引用：** > performance is often highest when relevant information occurs at the beginning or end of the input context

**引用是否在候选原文中找到：** 是（规范化空白后逐字匹配）
**模型自报置信：** high

## C2 · 模型判断：部分支持

**主张：** Performance on multi-document question answering degrades when the relevant document is placed in the middle of the input context.

**规则线索：** 较可能支持（77%）

**模型理由：** 证据支持“相关信息位于中部时性能下降”，但引用未明确限定为多文档问答任务，任务范围缺失。

**模型引用：** > its performance still degrades when relevant information occurs in the middle of the input context.

**引用是否在候选原文中找到：** 是（规范化空白后逐字匹配）
**模型自报置信：** medium

## C3 · 模型判断：相反/冲突

**主张：** Extended-context models are better than their non-extended counterparts at using their input context.

**规则线索：** 可能冲突（100%）

**模型理由：** 原文称扩展上下文模型在使用输入上下文方面不必然优于非扩展版本，方向与主张相反。

**模型引用：** > extended-context models are not necessarily better than their non-extended counterparts at using their input context.

**引用是否在候选原文中找到：** 是（规范化空白后逐字匹配）
**模型自报置信：** high

---

_模型可能出错；规则结果与原报告仍保留，供对照。_