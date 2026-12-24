# EvidenceLens 模型语义复核（v0.3）

- **复核模型：** deepseek-account / deepseek-flash
- **模型判定条数：** 1
- **Token 用量：** 输入 161，输出 83（来自你已在 DSH 配置的模型账户）

> 模型只看到了“主张 + 规则召回的候选原文”。它的判断用于辅助复核，不是事实裁决；请重点检查模型给出的判定理由和它引用的原文片段。

## C1 · 模型判断：支持

**主张：** Language model performance is often highest when relevant information occurs at the beginning or end of the input context.

**规则线索：** 较可能支持（94%）

**模型理由：** 候选证据原文与该主张表述完全一致，明确指出相关信息位于上下文开头或结尾时性能往往最高。

**模型引用：** > performance is often highest when relevant information occurs at the beginning or end of the input context

**引用是否在候选原文中找到：** 是（规范化空白后逐字匹配）
**模型自报置信：** high

---

_模型可能出错；规则结果与原报告仍保留，供对照。_