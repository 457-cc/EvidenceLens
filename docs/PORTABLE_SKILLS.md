# EvidenceLens 在其他 AI 工具中使用（通用 Markdown Skill）

> 目标：让同样一套 EvidenceLens 工作方式不只用于 DeepSeek Harness，也能以 **Markdown Skill / Prompt 模板** 的形式被 Claude Code、OpenCode、ChatGPT、Cursor、Cherry Studio 等工具使用。
>
> **边界先说明：** 这是通用的 Prompt/Skill 说明，不是把 Python/Node 插件二进制“安装进”所有 AI 工具。不同工具能力不同：有终端/文件的工具才能真正调用本地引擎；纯聊天工具只能进入“提示词辅助模式”，不能自动读本地 PDF 或保证真实联网检索。我们没有在这些第三方产品内逐一做端到端实测。

## 文件

- [skills/evidence-lens/SKILL.md](../skills/evidence-lens/SKILL.md)：完整通用 Skill/Prompt 模板，包含四种模式、诚实引用红线、环境适配与统一输出格式。
- [skills/research-writing/SKILL.md](../skills/research-writing/SKILL.md)：v0.6 内置的 MIT 开源 alfonso0512/research-writing-skill（30 个论文写作 Prompt，上游原样保留）；可在支持 Skill 的工具中与 EvidenceLens 搭配：先用它润色/逻辑检查/模拟审稿，再用 EvidenceLens 查证据与来源。许可证见同目录 LICENSE 与根 THIRD_PARTY_NOTICES.md。
- [bin/evidence-lens-suggest.mjs](../bin/evidence-lens-suggest.mjs)：非 DSH 环境（Node 18+）的联网补引用 CLI。
- `python -m evidence_lens.cli ...`：本地离线证据核验 CLI（Python 3.10+，需要 pypdf）。

## 按工具怎么放

| 工具 | 使用方式 | 能做什么 |
|---|---|---|
| **OpenCode / Claude Code** | 将 `skills/evidence-lens/SKILL.md` 放到工具的 skills/rules 目录，或让 Agent 直接读取该文件；允许它执行终端命令 | Prompt 工作流 + 可调用本地 Python 证据核验与 Node 联网补引用 CLI；语义复核/举例建议需要该工具自己的模型或 DSH 桥接 |
| **Claude / Anthropic 网页/桌面** | 把 SKILL.md 作为项目说明/自定义指令，或上传为 Markdown 文件 | 提示词辅助模式。若产品内置文件/搜索工具可按其权限使用；否则请用户粘贴摘录，不伪造文献 |
| **ChatGPT / GPT-4** | 粘贴到 Custom Instructions / Project instructions，或作为文件知识 | 同上；没有代码执行/联网时明确进入提示词模式 |
| **Cursor / VS Code Agent** | 将 SKILL.md 作为规则/指令文件加入项目，或让 Agent 读取；在集成终端运行 CLI | 可调用本地脚本；编辑器内文件修改需用户自行确认，EvidenceLens 不会自动改原稿 |
| **Cherry Studio** | 作为助手系统提示词/知识文件 | 纯 Prompt 辅助；能否实际联网取决于所选模型/工具配置 |
| **任何支持 Markdown 的 AI** | 把 SKILL.md 全文粘贴或附加给模型 | 提示词模式：帮助拆句、写核查问题、整理已有原文；不能假装运行过引擎 |

> 各工具加载 skills/rules 的具体目录会随版本变化，本文件不硬编码第三方路径；在对应工具的“skills/自定义指令/规则”功能中导入该 Markdown 即可。

## 四种模式是否可用

| 模式 | DSH 插件 | 有终端的外部 AI 工具 | 纯 Prompt 聊天工具 |
|---|---|---|---|
| 本地证据核验（规则） | ✅ `evidence_lens_check` | ✅ `python -m evidence_lens.cli` | ⚠️ 只能按用户提供的原文做推理；不能读本地文件 |
| 联网补引用/注释 | ✅ `evidence_lens_suggest_citations` | ✅ `node bin/evidence-lens-suggest.mjs --online ...` | ⚠️ 仅在工具自身可联网时检索；否则不能伪造检索结果 |
| 模型语义复核 | ✅ `semantic:true` 用 DSH 当前模型 | ⚠️ 需要该工具自己的模型调用桥接 | ⚠️ 仅凭提示词判断，不是本地插件运行结果 |
| 举例/论据建议 | ✅ `evidence_lens_suggest_examples` | ⚠️ 需要可调用模型 + 检索，当前完整两阶段编排绑定 DSH `ctx.llm` | ⚠️ 只能给“怎么找例子”的提示，不能假称已找到真实来源 |

## 示例：有终端的 Claude Code / OpenCode 工作流

在含 EvidenceLens 代码的工作区，让 Agent：

1. 读取 `skills/evidence-lens/SKILL.md`；
2. 用户显式同意联网后，调用：
   ```powershell
   node bin/evidence-lens-suggest.mjs --draft path/to/draft.md --online --max-claims 3 --max-sources 3 --out-dir path/to/out
   ```
3. 读取生成的 Markdown 报告，只向用户转述报告里真实存在的结果；逐条附来源、说明“可能相关但需核对原文”。

本地核验：

```powershell
python -m evidence_lens.cli --draft path/to/draft.md --sources path/to/papers --out-dir path/to/out
```

## 提示词模式能做什么

即使工具不能跑代码/联网，SKILL.md 仍能约束模型：

- 把用户提供的段落拆成一句一条的待查主张；
- 对每句说明“需要哪类证据/检索问题/可能夸大的词”；
- 根据用户自己粘贴的论文原文做引用对齐与风险提示；
- 写寻找例子的检索方向（明确标注未检索，不能造真实文献）。

适合没有开发环境的同学：在 ChatGPT/Claude/Cherry Studio 里上传 SKILL.md，再粘贴自己的草稿一段试用。

## 已验证 / 未验证

- 已验证：SKILL.md 存在且结构检查通过；本地 Python CLI 与 Node 测试通过；`bin/evidence-lens-suggest.mjs --help` 可用。
- 未验证：在 Claude Code、OpenCode、ChatGPT、Cursor、Cherry Studio 等第三方应用中的实际加载与端到端体验（当前环境未安装/未登录这些应用）。
