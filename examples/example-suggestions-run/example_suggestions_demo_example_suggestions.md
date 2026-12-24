# EvidenceLens 举例 / 论据建议（v0.4）

- **草稿：** `C:\Users\Lenovo\Documents\deepseek-harness\default-workspace\evidence-lens\examples\drafts\example_suggestions_demo.md`
- **模型：** deepseek-account / deepseek-flash
- **处理主张：** 2 条（最多 2）
- **模型 Token 用量：** 输入 2560，输出 3128（来自你的 DSH 模型账户）

> **先读这句：** 例子与建议句由模型根据联网检索到的论文标题/摘要生成，只代表“可能有助于说明这个观点”的参考线索。真实例子、数字、适用范围必须打开来源链接核对原文；模型建议句只是写作草稿，不得当作已验证事实直接引用。

## 一览

- 有例子建议：1 条
- 不建议硬举例 / 未找到合适例子：1 条

## S1 · 有例子建议

**原句（第 5 行）：** Low-light image enhancement is important for reliable nighttime autonomous driving and video surveillance.

**建议插入位置：** 这句话之后，用“例如，……”补充一个具体例子，再接回你的论证。

### 例子 1｜背景说明｜支撑程度：相关但需核对

**可参考的写法：** 例如，Yang（2024）在夜间道路图像增强研究中指出，该类增强对自动驾驶、交通监控与道路安全分析至关重要，因为其能在低光条件下保障可靠的视觉信息。

**为什么能辅助论证：** 摘要直接说明夜间道路图像增强对自动驾驶、交通监控和可靠视觉信息的重要性，可作为应用背景；但非实验验证。

**真实来源：** Nighttime Road Image Enhancement Using an Enhanced GAN
- 作者 / 年份：Ruoyu Yang，2024
- 来源：International Computer Conference on Wavelet Active Media Technology and Information Processing (ICCWAMTIP)
- DOI：10.1109/iccwamtip64812.2024.10873651
- 链接：https://doi.org/10.1109/iccwamtip64812.2024.10873651
- 模型引用的原文片段：> Image enhancement in nighttime road scenes is critical for applications such as autonomous driving, traffic monitoring, and road safety analysis, as it ensures reliable visual information under low-light conditions.
- 原文片段校验：已在该候选的标题/摘要中逐字找到（忽略空白差异）
- 使用提醒：仅为摘要中的动机陈述，未给出实验或量化可靠性结果；若需实证支撑，需核对全文或另找实验论文。
- 摘要片段：Image enhancement in nighttime road scenes is critical for applications such as autonomous driving, traffic monitoring, and road safety analysis, as it ensures reliable visual information under low-light conditions. This paper proposes a novel method for nighttime image enhancement to address the challenges of image d…

## S2 · 暂不建议硬举例

**原句（第 6 行）：** CLAHE improves local contrast but may also amplify noise in flat regions of low-light images.

**模型建议：** 候选中无直接支持“CLAHE在平坦区域放大噪声”的实验或对比证据：Su（2018）仅支持一般对比度增强会放大噪声，Mohammed（2025）仅提到CLAHE参数导致伪影。建议弱化表述或另找CLAHE平坦区噪声实验，勿用这些候选充当直接例证。

## 方法与边界

1. 检索查询由模型根据待支撑观点提出，随后实际查询 Crossref/OpenAlex/arXiv；候选元数据来自接口，不由模型凭空生成。
2. 只根据可获取的标题/摘要推断是否适合举例，未阅读全文，因此不能保证该例子支持整条观点或适合你的语境。
3. 模型给出的 evidence_excerpt 会检查是否逐字出现在候选摘要/标题中；未通过会被隐藏并标警示。
4. 没有合适例子时会建议不硬举例；不代表该观点错误。
5. 联网与本工具调用模型均在你显式开启本轮操作后发生，会消耗你的 DSH 模型 Token；草稿仅以提炼的句子/模型检索词形式处理，不发送整篇文档给检索接口。

_EvidenceLens 0.4 · 例子只是辅助论证的候选，事实以原文为准。_