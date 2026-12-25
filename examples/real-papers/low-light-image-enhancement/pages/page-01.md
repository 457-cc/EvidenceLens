# EvidenceLens 证据核验报告 · 第 1 / 10 页

> **低照度图像增强课程论文 · 真实离线规则报告** · 本页 C1–C10（共 94 条，每页展示 10 条）

[← 返回摘要](../README.md) · [完整 Raw 报告](../rule-report.md) · [下一页 →](page-02.md)

> 分页说明：正文的自动状态、主题覆盖度、原文引用与页码保持原报告不变；为便于 GitHub 直接展示，仅按原顺序拆页并添加导航与速览。原报告是离线关键词基线，结果不是事实裁决。

## 全报告一览

- **文献：** 7 篇 / 2994 个证据句段
- **待核验句子：** 94 条
- **生成时间（UTC）：** 2026-12-20T16:30:09+00:00
- **引擎：** `evidence-lens-offline-baseline`（本地离线，模型 Token = 0）

| 自动线索 | 数量 |
|---|---:|
| ● 较可能支持 | 0 |
| ◐ 部分相关 | 2 |
| ○ 证据不足 | 92 |
| ⚠ 可能冲突 | 0 |
| ↕ 可能过强 | 0 |

**阅读提醒：**「证据不足」不代表主张错误，只表示当前本地文献库与关键词规则没有找到足够依据。完整解读请看 [摘要与说明](../README.md)。

## 本页速览 · C1–C10

| 编号 | 线索状态 | 主题覆盖 | 主张（摘要） |
|---|---|---:|---|
| C1 | 证据不足 | 0% | 摘 要:针对低照度图像整体偏暗、暗区细节被压缩且空间照度分布不均匀的问题,提出一种自适应伽马校正与纹理自适应裁剪阈值相结合的低照度图像增强方法。 |
| C2 | 证据不足 | 1% | 该方法首先统计图像全局灰度均值,据此解析计算伽马指数,将平均亮度归一至中间灰度,使全局亮度校正无需人工设定参数;随后将图像划分为8×8子块,逐块统计直方图与灰度标准差,并以块内标准… |
| C3 | 证据不足 | 3% | 在3幅标准灰度图像构造的非均匀低照度输入上,将所提方法与全局直方图均衡化(HE)及固定阈值CLAHE进行对比。 |
| C4 | 证据不足 | 2% | 结果表明:所提方法的平均峰值信噪比为18.24 dB,较HE与CLAHE分别提高2.26 dB和4.24 dB;平均结构相似度为0.740,为三种方法中最高;信息熵为7.39 bi… |
| C5 | 证据不足 | 3% | 所提方法在保持结构保真度的同时明显改善了暗区可见性,计算复杂度为O(N),512×512图像单帧耗时约11.8 ms。 |
| C6 | 证据不足 | 23% | 【Abstract】 A low-illumination image enhancement method combining adaptive gamma correction… |
| C7 | 证据不足 | 25% | The gamma exponent is derived analytically from the global mean gray level, so that the me… |
| C8 | 证据不足 | 27% | The corrected image is then divided into 8×8 tiles; the clip limit of contrast limited ada… |
| C9 | 证据不足 | 25% | The mapping functions of adjacent tiles are finally fused by bilinear interpolation to rem… |
| C10 | 证据不足 | 23% | Experiments on three standard gray-scale images degraded by a reproducible non-uniform low… |

## 逐条证据

### C1 · ○ 证据不足

**主张：** 摘 要:针对低照度图像整体偏暗、暗区细节被压缩且空间照度分布不均匀的问题,提出一种自适应伽马校正与纹理自适应裁剪阈值相结合的低照度图像增强方法。

**系统提示：** 没有找到足够相关的证据句；这不等于主张错误，只代表当前文献库无法支持它。

<sub>草稿第 7 行 · 最高主题覆盖 0% · 主张含否定线索：否 · 主张含绝对化措辞：否</sub>

_未检索到关键词相关的证据句。可尝试补充文献、把代词替换为具体对象，或改写成与原文术语更接近的表述。_

### C2 · ○ 证据不足

**主张：** 该方法首先统计图像全局灰度均值,据此解析计算伽马指数,将平均亮度归一至中间灰度,使全局亮度校正无需人工设定参数;随后将图像划分为8×8子块,逐块统计直方图与灰度标准差,并以块内标准差为依据自适应确定限制对比度自适应直方图均衡化(CLAHE)的裁剪阈值:纹理丰富的块放宽阈值以增强细节,平坦块收紧阈值以抑制噪声放大;最后对相邻块的映射函数进行双线性插值融合,消除块状效应。

**系统提示：** 没有找到足够相关的证据句；这不等于主张错误，只代表当前文献库无法支持它。

<sub>草稿第 9 行 · 最高主题覆盖 1% · 主张含否定线索：否 · 主张含绝对化措辞：是</sub>

_未检索到关键词相关的证据句。可尝试补充文献、把代词替换为具体对象，或改写成与原文术语更接近的表述。_

### C3 · ○ 证据不足

**主张：** 在3幅标准灰度图像构造的非均匀低照度输入上,将所提方法与全局直方图均衡化(HE)及固定阈值CLAHE进行对比。

**系统提示：** 没有找到足够相关的证据句；这不等于主张错误，只代表当前文献库无法支持它。

<sub>草稿第 11 行 · 最高主题覆盖 3% · 主张含否定线索：否 · 主张含绝对化措辞：否</sub>

_未检索到关键词相关的证据句。可尝试补充文献、把代词替换为具体对象，或改写成与原文术语更接近的表述。_

### C4 · ○ 证据不足

**主张：** 结果表明:所提方法的平均峰值信噪比为18.24 dB,较HE与CLAHE分别提高2.26 dB和4.24 dB;平均结构相似度为0.740,为三种方法中最高;信息熵为7.39 bit,较HE提高0.68 bit;暗区平均灰度由输入的17.5提升至60.0,较HE与CLAHE分别提高15.6和28.0个灰度级;平均梯度为17.41,较HE低4.8%,但HE的梯度增益中包含大量噪声放大成分。

**系统提示：** 没有找到足够相关的证据句；这不等于主张错误，只代表当前文献库无法支持它。

<sub>草稿第 13 行 · 最高主题覆盖 2% · 主张含否定线索：否 · 主张含绝对化措辞：否</sub>

_未检索到关键词相关的证据句。可尝试补充文献、把代词替换为具体对象，或改写成与原文术语更接近的表述。_

### C5 · ○ 证据不足

**主张：** 所提方法在保持结构保真度的同时明显改善了暗区可见性,计算复杂度为O(N),512×512图像单帧耗时约11.8 ms。

**系统提示：** 没有找到足够相关的证据句；这不等于主张错误，只代表当前文献库无法支持它。

<sub>草稿第 15 行 · 最高主题覆盖 3% · 主张含否定线索：否 · 主张含绝对化措辞：否</sub>

_未检索到关键词相关的证据句。可尝试补充文献、把代词替换为具体对象，或改写成与原文术语更接近的表述。_

### C6 · ○ 证据不足

**主张：** 【Abstract】 A low-illumination image enhancement method combining adaptive gamma correction with a texture-adaptive clip limit is proposed for images that are globally dark, whose shadow details are compressed and whose illumination is spatially non-uniform.

**系统提示：** 没有找到足够相关的证据句；这不等于主张错误，只代表当前文献库无法支持它。

<sub>草稿第 19 行 · 最高主题覆盖 23% · 主张含否定线索：否 · 主张含绝对化措辞：否</sub>

_未检索到关键词相关的证据句。可尝试补充文献、把代词替换为具体对象，或改写成与原文术语更接近的表述。_

### C7 · ○ 证据不足

**主张：** The gamma exponent is derived analytically from the global mean gray level, so that the mean brightness is normalized to the middle gray without manual parameter tuning.

**系统提示：** 没有找到足够相关的证据句；这不等于主张错误，只代表当前文献库无法支持它。

<sub>草稿第 21 行 · 最高主题覆盖 25% · 主张含否定线索：是 · 主张含绝对化措辞：否</sub>

_未检索到关键词相关的证据句。可尝试补充文献、把代词替换为具体对象，或改写成与原文术语更接近的表述。_

### C8 · ○ 证据不足

**主张：** The corrected image is then divided into 8×8 tiles; the clip limit of contrast limited adaptive histogram equalization (CLAHE) is determined tile by tile from the intra-tile standard deviation, being relaxed in textured tiles to preserve detail and tightened in flat tiles to suppress noise amplification.

**系统提示：** 没有找到足够相关的证据句；这不等于主张错误，只代表当前文献库无法支持它。

<sub>草稿第 23 行 · 最高主题覆盖 27% · 主张含否定线索：否 · 主张含绝对化措辞：否</sub>

_未检索到关键词相关的证据句。可尝试补充文献、把代词替换为具体对象，或改写成与原文术语更接近的表述。_

### C9 · ○ 证据不足

**主张：** The mapping functions of adjacent tiles are finally fused by bilinear interpolation to remove blocking artifacts.

**系统提示：** 没有找到足够相关的证据句；这不等于主张错误，只代表当前文献库无法支持它。

<sub>草稿第 25 行 · 最高主题覆盖 25% · 主张含否定线索：否 · 主张含绝对化措辞：否</sub>

_未检索到关键词相关的证据句。可尝试补充文献、把代词替换为具体对象，或改写成与原文术语更接近的表述。_

### C10 · ○ 证据不足

**主张：** Experiments on three standard gray-scale images degraded by a reproducible non-uniform low-illumination model show that the proposed method achieves an average peak signal-to-noise ratio of 18.24 dB, which is 2.26 dB and 4.24 dB higher than that of global histogram equalization (HE) and fixed-limit CLAHE, respectively, together with the highest average structural similarity of 0.740.

**系统提示：** 没有找到足够相关的证据句；这不等于主张错误，只代表当前文献库无法支持它。

<sub>草稿第 27 行 · 最高主题覆盖 23% · 主张含否定线索：否 · 主张含绝对化措辞：否</sub>

_未检索到关键词相关的证据句。可尝试补充文献、把代词替换为具体对象，或改写成与原文术语更接近的表述。_

---

[← 返回摘要](../README.md) · [完整 Raw 报告](../rule-report.md) · [下一页 →](page-02.md) · 第 1 / 10 页

_方法与边界见完整报告或最后一页。_
