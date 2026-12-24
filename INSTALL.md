# EvidenceLens 安装速查（v0.10）

## 最快路径（DSH Desktop）

1. **解压** `EvidenceLens-v0.10.0.zip`。
2. **Windows** 双击 `install-windows.cmd`（或在该目录双击运行）；Mac/Linux 在终端运行 `sh install-macos-linux.sh`。
   - 脚本会优先找 DeepSeek Harness 自带的 Python（通常已带 pypdf、python-pptx、python-docx），找不到再找系统 `python3/python`；缺依赖才尝试 `pip install -r requirements.txt`。
   - **正常安装不用再手改 `cordis.patch.yml` 的 Python 路径。**
3. 打开 DeepSeek Harness Desktop → **插件 / Plugins** → **Add plugin / 添加插件** → 选解压后的 `evidence-lens` 文件夹。
4. 新开一个会话，让 Agent 做最简单验证（不联网、不耗 Token）：

   > 用 `evidence_lens_research_writing` 的 action=list 看看有哪些模板。

   能看到 30 个模板就说明插件已加载。若想验证 Python 本地核验，可以说：

   > 用 `evidence_lens_check` 核验 `examples/drafts/lost_in_the_middle_claims.md`，文献在 `examples/sources`。

不需要另外 API Key。模型相关功能使用你自己的 DSH 模型账户（会耗 Token）；没登录也能用本地核验、查看模板、联网补引用（Node 内置 fetch）。

## 已有旧版安装？

- 如果是本地目录链接安装，直接替换/解压覆盖原目录，再在 DSH 重启或重新加载插件即可（或让 Agent 对 `include:evidence-lens` 执行 `set_plugin enabled:true` 触发重载）。
- 如果之前手改过 `cordis.patch.yml` 填了绝对 `pythonPath`，可以删掉 `pythonPath` 行使用自动检测；保留也能工作，只是别人电脑上会失效。

## 自动检测的顺序

`config.pythonPath`（可选） → 环境变量 `DSH_EVIDENCE_LENS_PYTHON` / `DSH_PYTHON` / `DSH_BUNDLED_PYTHON` → `%USERPROFILE%\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe`（DSH Desktop 自带）→ `python3` → `python`（Windows 还尝试 `py`）。

## 不同版本 DSH / 显示“不兼容”

- v0.7 及更早的包声明了 `engines.dsh: ^0.3.0-rc.4`，DSH 版本不在 0.3.0-rc.4–0.3.x 会被拒绝。请换成 **v0.8.0**。
- v0.8 已删除 `engines.dsh`，不会再按版本号拒绝；同时不再硬注入 `llm` / `workingDirectory`，改为可选探测和降级。
- **能用的部分：** 本地规则核验、联网补引用、写作模板 `list/show`、通用 Markdown Skill；只要有 Python/pypdf 和 Node 内置 fetch。
- **看版本而定：** `semantic:true`、举例建议 `apply` 等需要 DSH 的模型服务。若该版本没有兼容的 `llm` 接口，会明确报“当前 DSH 版本没有可用的模型服务”，但本地规则结果仍保留。
- **未实测：** 我们只在本机 DSH `0.3.0-rc.4` 上验证了 v0.8；没有对所有旧版/未来版逐一测试，不能承诺每个版本所有功能都一样。若还有问题，请把另一台电脑的 DSH 版本号与报错文字发来。

## 常见问题

- **找不到 Python**：安装 Python 3.10+ 后重新运行脚本；或设置环境变量 `DSH_EVIDENCE_LENS_PYTHON` 为 Python 可执行文件路径。
- **缺少 pypdf、python-pptx 或 python-docx**：在 `evidence-lens` 目录执行 `python -m pip install -r requirements.txt`。
- **生成 PPTX**：先用 `evidence_lens_research_writing` #30 得到 Markdown 大纲，再用 `evidence_lens_export_pptx` 的 `markdown_path` 导出可编辑 `.pptx`；也可直接给它普通 Markdown 标题+要点。需要 `python-pptx>=1.0`，渲染不耗模型 Token，不自动生成配图/复杂图表。
- **直接用 Word 草稿**：`draft_path` 可给 `.docx`（本地核验、联网补引用、举例建议均支持正文段落+表格；不读图片/文本框/修订）。需要 `python-docx>=1.1`。
- **导入文献管理器**：联网补引用完成会额外生成 `*_references.bib` 和 `*_references.ris`，可用 Zotero/EndNote/LaTeX 导入；这些只是候选文献，引用前仍要核对原文。
- **联网工具不工作**：确认网络能访问 `api.crossref.org`、`api.openalex.org`、`export.arxiv.org`；联网需显式 `online:true`。
- **模型工具不能用**：确认 DSH 已登录/配置模型；它走 DSH 自己的账户，不用 `.env` 或 API Key。
- **不想安装 DSH**：可以把 `skills/evidence-lens/SKILL.md` 作为 Markdown Skill 粘到其他 AI；但纯聊天工具只能做提示词辅助，见 `docs/PORTABLE_SKILLS.md`。

**不要修改/发送其他人的安装目录；共享只发 zip 即可。** zip 不含你的模型 Token、浏览器数据或私人资料。
