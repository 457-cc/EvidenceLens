/**
 * EvidenceLens — DeepSeek Harness host plugin.
 *
 * The plugin is intentionally a thin bridge: it resolves workspace-relative paths,
 * runs the local Python evidence engine, and returns a bounded summary plus report paths.
 * Local verification stays offline; the optional citation-suggestion tool searches public
 * scholarly APIs only when the user enables it.
 */

import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import { existsSync } from 'node:fs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { searchSources } from './online.js';
import {
  buildQuery,
  buildSuggestion,
  extractClaims,
  renderCitationReport,
} from './suggest.js';
import { renderSemanticReport, reviewEvidenceWithModel } from './semantic.js';
import { renderExampleReport, suggestExamples } from './example_suggest.js';
import {
  UPSTREAM as WRITING_UPSTREAM,
  extractTemplateVariables,
  listWritingTemplates,
  loadWritingTemplate,
  renderWritingTemplate,
  runWritingTemplate,
} from './writing_assist.js';
import { runPptxExport } from './pptx_export.js';
import { runDocxText } from './docx_input.js';
import { buildReferenceExports } from './references_export.js';

async function readDraftText(draftPath, pythonPath, signal) {
  if (path.extname(draftPath).toLowerCase() === '.docx') {
    return runDocxText({ docxPath: draftPath, pythonPath, signal });
  }
  return readFile(draftPath, 'utf8');
}

const PLUGIN_ROOT = path.dirname(fileURLToPath(import.meta.url));
const STATUS_SYMBOL = {
  likely_supported: '●',
  partially_supported: '◐',
  insufficient_evidence: '○',
  possibly_conflicting: '⚠',
  possibly_overstated: '↕',
};
const MAX_CAPTURE_BYTES = 4 * 1024 * 1024;

export const name = 'evidence-lens';
// Only the tool registry is a hard dependency. Workspace and model services are
// looked up defensively so the bundle can still load on older/newer DSH builds
// that arrange optional services differently. Local verification/skills then
// degrade gracefully instead of blocking the whole plugin on a version gate.
export const inject = ['tools'];

function getService(ctx, key) {
  try {
    const fromGet = typeof ctx.get === 'function' ? ctx.get(key) : undefined;
    return fromGet ?? ctx[key];
  } catch {
    try { return ctx[key]; } catch { return undefined; }
  }
}

async function resolveWorkspace(ctx, exec) {
  const service = getService(ctx, 'workingDirectory');
  if (service && typeof service.ensure === 'function' && exec.agent !== undefined) {
    try {
      return await service.ensure(exec.agent, exec.signal);
    } catch {
      // Older/newer tool contexts may provide a direct cwd instead.
    }
  }
  return exec.cwd || exec.workspace || process.cwd();
}

/**
 * Find a usable Python without requiring hand-editing a machine-specific path.
 * Priority: explicit config/env -> DSH-bundled Python (ships with pypdf) -> common commands.
 */
export function candidatePythonExecutables(config = {}) {
  const out = [];
  const add = (value) => {
    if (typeof value !== 'string') return;
    const v = value.trim().replace(/^"|"$/g, '');
    if (v && !out.includes(v)) out.push(v);
  };
  add(config.pythonPath);
  add(process.env.DSH_EVIDENCE_LENS_PYTHON);
  add(process.env.DSH_PYTHON);
  add(process.env.DSH_BUNDLED_PYTHON);
  const runtime = path.join(os.homedir(), '.dsh', 'dsh-runtimes', 'dsh-primary-runtime', 'dependencies', 'python');
  if (process.platform === 'win32') {
    add(path.join(runtime, 'python.exe'));
    add('py');
  } else {
    add(path.join(runtime, 'bin', 'python3'));
    add(path.join(runtime, 'bin', 'python'));
  }
  if (process.platform === 'darwin') {
    add('/opt/homebrew/bin/python3');
    add('/usr/local/bin/python3');
  }
  add('python3');
  add('python');
  return out;
}

function pythonWorks(executable) {
  try {
    const probe = spawnSync(executable, ['-c', 'import pypdf'], { encoding: 'utf8', timeout: 5000, windowsHide: true });
    return probe.status === 0;
  } catch {
    return false;
  }
}

export function resolvePythonExecutable(config = {}) {
  const candidates = candidatePythonExecutables(config);
  const explicit = [config.pythonPath, process.env.DSH_EVIDENCE_LENS_PYTHON].filter((v) => typeof v === 'string' && v.trim());
  // Explicit user override is still checked; if it lacks pypdf we fall through to auto-detection.
  for (const candidate of candidates) {
    const exists = candidate.includes(path.sep) || candidate.includes('/') || /^[A-Za-z]:/.test(candidate) ? existsSync(candidate) : true;
    if (exists && pythonWorks(candidate)) return { executable: candidate, verified: true, tried: candidates };
  }
  return { executable: explicit[0]?.trim() || candidates[0] || 'python', verified: false, tried: candidates };
}

async function resolveLlmRoute(ctx, config) {
  const llm = getService(ctx, 'llm');
  if (!llm) return null;
  if (config.llmProvider && config.llmModel) return { provider: config.llmProvider, model: config.llmModel };
  try {
    const defaultModel = getService(ctx, 'agentDefaultModel');
    const selection = defaultModel?.currentSelection?.();
    if (selection?.provider && selection?.model) return { provider: selection.provider, model: selection.model };
  } catch {
    // Fall through to provider discovery.
  }
  const providers = llm.listProviders?.() || [];
  for (const provider of providers) {
    try {
      const models = await llm.listModels(provider.id);
      if (models && models.length) return { provider: provider.id, model: models[0].id };
    } catch {
      // Try the next configured provider.
    }
  }
  return null;
}

function throwIfAborted(signal) {
  if (signal && signal.aborted) throw signal.reason ?? new Error('EvidenceLens 任务已取消。');
}

function requestSignal(signal, timeoutMs = 20000) {
  if (typeof AbortSignal.any === 'function') {
    return AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]);
  }
  return signal;
}

/**
 * Read a draft and produce keyword-based citation/annotation suggestions by
 * querying public scholarly sources. Network is opt-in and returns metadata only.
 */
export async function runCitationSuggestions({
  draftPath,
  hints = [],
  maxClaims,
  maxSources,
  outDir,
  signal,
  fetchImpl = globalThis.fetch,
  pythonPath = 'python',
}) {
  throwIfAborted(signal);
  const draftText = await readDraftText(draftPath, pythonPath, signal);
  const claims = extractClaims(draftText).slice(0, maxClaims);
  const suggestions = [];
  for (const claim of claims) {
    throwIfAborted(signal);
    const query = buildQuery(claim.text, hints);
    const candidates = await searchSources(query, {
      max: maxSources,
      fetchImpl,
      signal: requestSignal(signal),
    });
    const suggestion = buildSuggestion(claim, candidates, { max: maxSources });
    suggestion.query = query;
    suggestions.push(suggestion);
  }
  throwIfAborted(signal);

  const withSuggestions = suggestions.filter((s) => s.status === 'suggestions').length;
  const report = {
    schema_version: '0.2',
    generated_at: new Date().toISOString(),
    draft: draftPath,
    limit_claims: maxClaims,
    limit_sources: maxSources,
    online: true,
    sources_searched: ['Crossref', 'OpenAlex', 'arXiv'],
    summary: {
      total_claims: suggestions.length,
      with_suggestions: withSuggestions,
      no_candidates: suggestions.length - withSuggestions,
    },
    suggestions,
  };

  await mkdir(outDir, { recursive: true });
  const stem = path.basename(draftPath, path.extname(draftPath));
  const reportMd = path.join(outDir, `${stem}_citation_suggestions.md`);
  const reportJson = path.join(outDir, `${stem}_citation_suggestions.json`);
  await writeFile(reportMd, renderCitationReport(report), 'utf8');
  await writeFile(reportJson, JSON.stringify(report, null, 2), 'utf8');
  const refs = buildReferenceExports(report);
  const bibtexPath = path.join(outDir, `${stem}_references.bib`);
  const risPath = path.join(outDir, `${stem}_references.ris`);
  await writeFile(bibtexPath, refs.bibtex, 'utf8');
  await writeFile(risPath, refs.ris, 'utf8');

  return {
    ok: true,
    report_md: reportMd,
    report_json: reportJson,
    bibtex_path: bibtexPath,
    ris_path: risPath,
    references_count: refs.count,
    summary: report.summary,
    suggestions: suggestions.map((s) => ({
      claim_id: s.claim_id,
      draft_line: s.draft_line,
      status: s.status,
      claim_text: s.claim_text,
      top_title: s.candidates[0]?.title || '',
      candidate_count: s.candidates.length,
    })),
  };
}

function buildArguments({ draftPath, sourcePaths, outDir, cacheDir, topK }) {
  return [
    '-m',
    'evidence_lens.cli',
    '--draft',
    draftPath,
    '--sources',
    ...sourcePaths,
    '--out-dir',
    outDir,
    '--cache-dir',
    cacheDir,
    '--top-k',
    String(topK),
    '--machine',
  ];
}

/**
 * Run the verified local Python CLI and return its machine-readable summary.
 * Exported separately so it can be smoke-tested without booting the Harness.
 */
export function runEvidenceLens({ draftPath, sourcePaths, outDir, cacheDir, topK, pythonPath, signal }) {
  return new Promise((resolve, reject) => {
    const args = buildArguments({ draftPath, sourcePaths, outDir, cacheDir, topK });
    let child;
    try {
      child = spawn(pythonPath, args, {
        cwd: PLUGIN_ROOT,
        env: {
          ...process.env,
          PYTHONPATH: PLUGIN_ROOT,
          PYTHONIOENCODING: 'utf-8',
          PYTHONUTF8: '1',
        },
        windowsHide: true,
        signal,
      });
    } catch (error) {
      reject(new Error(`无法启动 EvidenceLens 的 Python 引擎：${error.message}`));
      return;
    }
    let stdout = '';
    let stderr = '';
    let captured = 0;
    let overflow = false;
    let settled = false;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      captured += Buffer.byteLength(chunk, 'utf8');
      if (captured > MAX_CAPTURE_BYTES) {
        overflow = true;
        child.kill();
        return;
      }
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      if (Buffer.byteLength(stderr, 'utf8') < MAX_CAPTURE_BYTES) stderr += chunk;
    });
    child.on('error', (error) => {
      if (error?.name === 'AbortError') {
        fail(error);
      } else if (error?.code === 'ENOENT') {
        fail(new Error(`找不到 Python 引擎 "${pythonPath}"。请在 EvidenceLens 插件配置中把 pythonPath 设为 Python 3.10+，并安装 pypdf。`));
      } else {
        fail(new Error(`EvidenceLens Python 引擎启动失败：${error.message}`));
      }
    });
    child.on('close', (code) => {
      if (settled) return;
      if (overflow) {
        fail(new Error('EvidenceLens 输出超过 4 MiB 上限，已停止本次核验。请减少单次文献数量。'));
        return;
      }
      let payload;
      try {
        payload = JSON.parse(stdout.trim());
      } catch {
        fail(new Error(`EvidenceLens 返回了无法解析的输出（退出码 ${code}）。${stderr.trim().slice(0, 600) || stdout.trim().slice(0, 600)}`));
        return;
      }
      if (code !== 0 || !payload?.ok) {
        fail(new Error(payload?.error || stderr.trim().slice(0, 1200) || `EvidenceLens 核验失败（退出码 ${code}）。`));
        return;
      }
      settled = true;
      resolve(payload);
    });
  });
}

export function apply(ctx, config = {}) {
  const pythonSelection = resolvePythonExecutable(config);
  const pythonPath = pythonSelection.executable;
  const configuredTopK = Number(config.topK ?? 3);
  const topK = Number.isInteger(configuredTopK) && configuredTopK >= 1 && configuredTopK <= 10 ? configuredTopK : 3;

  ctx.tools.register({
    name: 'evidence_lens_check',
    description: '对照本地论文/笔记，逐条核验学习草稿或论文写作中的主张：返回原文引用、页码、关键词覆盖度与规则线索（较可能支持/部分相关/证据不足/可能冲突/可能过强），并写出 Markdown 与 JSON 报告。默认本地离线、零模型 Token、不联网；可选传 semantic:true，用你已在 DSH 配置的当前模型对规则召回的候选证据做语义复核（会消耗该模型账户 Token）。无论规则还是模型结果都是需回原文确认的线索，不是事实裁决。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['draft_path', 'sources'],
      properties: {
        draft_path: {
          type: 'string',
          description: '待核验的 .md、.txt 或 .docx 路径，相对于当前工作区；每个 bullet/完整句子视为一条主张，# 标题与 > 引用行会被忽略。docx 只读取正文段落与表格，Word 标题样式会被跳过。',
        },
        sources: {
          type: 'array',
          items: { type: 'string' },
          description: '一个或多个本地文献文件/目录路径（相对当前工作区），支持 PDF、TXT、Markdown、HTML。',
        },
        output_dir: {
          type: 'string',
          description: '可选：报告输出目录，相对于当前工作区；默认 evidence-reports/<草稿文件名>/。',
        },
        top_k: {
          type: 'integer',
          description: '每条主张最多返回几条证据候选，1–10，默认使用插件配置的 topK（3）。',
        },
        semantic: {
          type: 'boolean',
          description: '可选：默认 false。设为 true 时，用你已在 DeepSeek Harness 配置的当前模型对规则召回的证据做语义复核；会消耗该模型账户的 Token。',
        },
        semantic_max_claims: {
          type: 'integer',
          description: '可选：最多把多少条有证据候选的主张送给模型复核，1–20，默认 8。',
        },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['ok', 'report_md', 'report_json', 'summary', 'claims', 'sources'],
        properties: {
          ok: { type: 'boolean' },
          report_md: { type: 'string' },
          report_json: { type: 'string' },
          summary: { type: 'object' },
          claims: { type: 'array', items: { type: 'object' } },
          sources: { type: 'array', items: { type: 'object' } },
          semantic: { type: 'object' },
        },
      },
      render: (_args, value) => {
        const lines = [];
        const s = value.summary;
        const shown = value.claims.slice(0, 12);
        lines.push(`EvidenceLens 离线证据核验完成：${s.total_claims} 条主张，${value.sources.length} 篇文献，${s.segments} 个证据句段。`);
        const counts = Object.entries(s.statuses || {}).filter(([, n]) => n > 0).map(([k, n]) => `${STATUS_SYMBOL[k] || '·'} ${n}`).join('　');
        if (counts) lines.push(`线索分布：${counts}`);
        for (const claim of shown) {
          const symbol = STATUS_SYMBOL[claim.status] || '·';
          const excerpt = claim.text.length > 72 ? claim.text.slice(0, 71) + '…' : claim.text;
          lines.push(`${symbol} ${claim.id}｜${claim.status_label}｜覆盖 ${Math.round(claim.topic_coverage * 100)}%｜${excerpt}`);
        }
        if (value.claims.length > shown.length) {
          lines.push(`… 其余 ${value.claims.length - shown.length} 条未在工具消息中展开，请查看完整报告。`);
        }
        if (value.semantic) {
          const sem = value.semantic;
          if (sem.status === 'completed') {
            const label = { supported: '支持', partial: '部分支持', contradicts: '相反/冲突', insufficient: '依据不足', uncertain: '不确定' };
            lines.push(`模型语义复核（${sem.provider || 'DSH 模型'} / ${sem.model || '当前模型'}）：`);
            for (const r of (sem.reviews || []).slice(0, 12)) {
              lines.push(`  ${r.claim_id}｜${label[r.verdict] || r.verdict}｜${r.explanation || ''}${r.quote_verified ? '' : '（引用片段未在候选原文中逐字匹配）'}`);
            }
            if (sem.usage) lines.push(`  Token 用量：输入 ${sem.usage.inputTokens ?? '—'}，输出 ${sem.usage.outputTokens ?? '—'}`);
            if (sem.report_md) lines.push(`模型复核报告：${sem.report_md}`);
          } else {
            lines.push(`模型语义复核未完成：${sem.error || '未知错误'}。本地规则结果仍然有效。`);
          }
        }
        lines.push(`Markdown 报告：${value.report_md}`);
        lines.push(`JSON 报告：${value.report_json}`);
        lines.push('提醒：这些是回原文找证据的规则线索，不是事实裁决；同义改写、跨语言、多句综合可能漏召回。');
        return [{ type: 'text', text: lines.join('\n') }];
      },
    },
    async execute(args, exec) {
      if (!args || typeof args.draft_path !== 'string' || !Array.isArray(args.sources) || args.sources.length === 0) {
        throw new Error('EvidenceLens 需要 draft_path（字符串）和至少一个 sources 路径。');
      }
      const cwd = await resolveWorkspace(ctx, exec);
      const draftPath = path.resolve(cwd, args.draft_path);
      const sourcePaths = args.sources.map((entry) => {
        if (typeof entry !== 'string' || entry.trim().length === 0) throw new Error('EvidenceLens sources 必须是非空字符串数组。');
        return path.resolve(cwd, entry);
      });
      const stem = path.basename(args.draft_path, path.extname(args.draft_path));
      const outDir = args.output_dir ? path.resolve(cwd, args.output_dir) : path.join(cwd, 'evidence-reports', stem);
      if (args.top_k !== undefined && (!Number.isInteger(args.top_k) || args.top_k < 1 || args.top_k > 10)) {
        throw new Error('EvidenceLens top_k 必须是 1 到 10 的整数。');
      }
      if (args.semantic !== undefined && typeof args.semantic !== 'boolean') {
        throw new Error('EvidenceLens semantic 必须是布尔值。');
      }
      const semanticMaxClaims = args.semantic_max_claims ?? 8;
      if (!Number.isInteger(semanticMaxClaims) || semanticMaxClaims < 1 || semanticMaxClaims > 20) {
        throw new Error('EvidenceLens semantic_max_claims 必须是 1 到 20 的整数。');
      }
      const result = await runEvidenceLens({
        draftPath,
        sourcePaths,
        outDir,
        // Cache parsed PDF pages per workspace, not per report directory. This lets a second
        // draft or a different output_dir reuse the expensive pypdf extraction step.
        cacheDir: path.join(cwd, '.evidence-lens-cache'),
        topK: args.top_k ?? topK,
        pythonPath,
        signal: exec.signal,
      });
      if (args.semantic === true) {
        try {
          const route = await resolveLlmRoute(ctx, config);
          if (!route) throw new Error('当前 DSH 版本没有可用的模型服务，或尚未配置/选择模型；本地规则结果仍然有效。');
          const semantic = await reviewEvidenceWithModel({
            claims: result.claims,
            llm: getService(ctx, 'llm'),
            provider: route.provider,
            model: route.model,
            maxClaims: semanticMaxClaims,
            signal: exec.signal,
          });
          const stem2 = path.basename(result.report_md).replace(/_report\.md$/, '');
          const dir = path.dirname(result.report_json);
          const semJson = path.join(dir, `${stem2}_semantic_review.json`);
          const semMd = path.join(dir, `${stem2}_semantic_review.md`);
          await writeFile(semJson, JSON.stringify({ generated_at: new Date().toISOString(), ...semantic }, null, 2), 'utf8');
          await writeFile(semMd, renderSemanticReport(semantic, result.claims), 'utf8');
          result.semantic = { status: 'completed', ...semantic, report_json: semJson, report_md: semMd };
        } catch (error) {
          result.semantic = { status: 'failed', error: error?.message || String(error) };
        }
      }
      return result;
    },
  });

  ctx.tools.register({
    name: 'evidence_lens_suggest_citations',
    description: '读入本地论文/草稿，联网检索 Crossref、OpenAlex、arXiv 等公开学术来源，为缺少引用的句子建议插入位置、候选文献与可参考的注释文案，并写出 Markdown 与 JSON 建议报告。仅返回文献元数据与摘要（若可获取），不自动判定某篇论文真的支持原句；候选是主题相关线索，插入前必须回原文确认。联网仅在你显式开启时进行，不会上传整篇未发表草稿，只发送从句子提炼出的检索词。',
    timeoutMs: 180000,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['draft_path', 'online'],
      properties: {
        draft_path: {
          type: 'string',
          description: '待分析的论文或草稿 .md / .txt / .docx 路径，相对于当前工作区；每个 bullet/完整句子视为一个待检查位置，# 标题与 > 引用行会被忽略。docx 只读正文段落和表格。',
        },
        query_hints: {
          type: 'array',
          items: { type: 'string' },
          description: '可选：额外的检索主题词，例如研究领域或关键词，会拼到每条句子的检索词前面，帮助收敛结果。',
        },
        max_claims: {
          type: 'integer',
          description: '最多处理多少条主张，1–50，默认 8；草稿很长时建议先少量试跑。',
        },
        max_sources_per_claim: {
          type: 'integer',
          description: '每条主张最多返回几篇候选文献，1–10，默认 5。',
        },
        online: {
          type: 'boolean',
          description: '是否联网检索；必须由用户显式设为 true 才会联网。纯本地核验不改用本工具。',
        },
        output_dir: {
          type: 'string',
          description: '可选：报告输出目录，相对于当前工作区；默认 evidence-reports/<草稿文件名>/。',
        },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['ok', 'report_md', 'report_json', 'summary', 'suggestions'],
        properties: {
          ok: { type: 'boolean' },
          report_md: { type: 'string' },
          report_json: { type: 'string' },
          bibtex_path: { type: 'string' },
          ris_path: { type: 'string' },
          references_count: { type: 'integer' },
          summary: { type: 'object' },
          suggestions: { type: 'array', items: { type: 'object' } },
        },
      },
      render: (_args, value) => {
        const lines = [];
        const s = value.summary;
        lines.push(`EvidenceLens 引用与注释建议完成：处理 ${s.total_claims} 句，${s.with_suggestions} 句有候选文献，${s.no_candidates} 句暂未找到。`);
        for (const sug of value.suggestions.slice(0, 12)) {
          const mark = sug.status === 'suggestions' ? '▸' : '·';
          const excerpt = sug.claim_text.length > 60 ? sug.claim_text.slice(0, 59) + '…' : sug.claim_text;
          const head = sug.status === 'suggestions' ? `候选 ${sug.candidate_count} 篇｜${sug.top_title}` : '未找到候选';
          lines.push(`${mark} ${sug.claim_id}｜第${sug.draft_line}行｜${head}｜${excerpt}`);
        }
        if (value.suggestions.length > 12) {
          lines.push(`… 其余 ${value.suggestions.length - 12} 句请在完整报告中查看。`);
        }
        lines.push(`Markdown 建议：${value.report_md}`);
        lines.push(`JSON 建议：${value.report_json}`);
        if (value.bibtex_path) lines.push(`BibTeX 候选（${value.references_count} 条，可导入 Zotero/LaTeX）：${value.bibtex_path}`);
        if (value.ris_path) lines.push(`RIS 候选（可导入 EndNote/Zotero）：${value.ris_path}`);
        lines.push('提醒：候选来自公开学术接口的主题关键词检索，只表示可能相关，插入前请打开原文确认是否真的支持该句。');
        return [{ type: 'text', text: lines.join('\n') }];
      },
    },
    async execute(args, exec) {
      if (!args || typeof args.draft_path !== 'string' || args.draft_path.trim().length === 0) {
        throw new Error('EvidenceLens 建议工具需要 draft_path（字符串）。');
      }
      if (args.online !== true) {
        throw new Error('联网默认关闭：需要用户显式设置 online: true 才会联网补引用；纯本地核验请改用 evidence_lens_check。');
      }
      const cwd = await resolveWorkspace(ctx, exec);
      const draftPath = path.resolve(cwd, args.draft_path);
      const hints = Array.isArray(args.query_hints) ? args.query_hints.filter((x) => typeof x === 'string' && x.trim()) : [];
      const maxClaims = args.max_claims ?? 8;
      const maxSources = args.max_sources_per_claim ?? 5;
      if (!Number.isInteger(maxClaims) || maxClaims < 1 || maxClaims > 50) {
        throw new Error('EvidenceLens max_claims 必须是 1 到 50 的整数。');
      }
      if (!Number.isInteger(maxSources) || maxSources < 1 || maxSources > 10) {
        throw new Error('EvidenceLens max_sources_per_claim 必须是 1 到 10 的整数。');
      }
      const stem = path.basename(args.draft_path, path.extname(args.draft_path));
      const outDir = args.output_dir ? path.resolve(cwd, args.output_dir) : path.join(cwd, 'evidence-reports', stem);
      return runCitationSuggestions({
        draftPath,
        hints,
        maxClaims,
        maxSources,
        outDir,
        signal: exec.signal,
        pythonPath,
      });
    },
  });

  ctx.tools.register({
    name: 'evidence_lens_suggest_examples',
    description: 'v0.4 举例/论据建议：读论文草稿，用你已在 DSH 配置的模型判断哪些观点适合举例，并让模型生成检索词、联网查询 Crossref/OpenAlex/arXiv 的真实论文标题/摘要，再给出“这里可举什么例子、怎么写成论文表述、为什么能辅助论证、来源链接、原文摘录及校验结果”。需显式 online:true；会消耗你的 DSH 模型 Token。模型只基于检索到的候选摘要提建议，不保证全文支持；事实、数字和引用前必须打开原文核对，不自动修改原稿。',
    timeoutMs: 300000,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['draft_path', 'online'],
      properties: {
        draft_path: {
          type: 'string',
          description: '论文/草稿 .md、.txt 或 .docx 路径（相对当前工作区）；每个 bullet/句子视作待支撑观点，# 标题与 > 引用忽略。docx 只读正文段落和表格。',
        },
        online: {
          type: 'boolean',
          description: '必须显式设为 true：本工具需要用模型生成查询并联网检索论据，会消耗已配置的 DSH 模型 Token。',
        },
        query_hints: {
          type: 'array',
          items: { type: 'string' },
          description: '可选：研究领域/topic 关键词，帮助模型生成更聚焦的论据检索。',
        },
        max_claims: {
          type: 'integer',
          description: '最多分析多少条观点，1–10，默认 3。每条会先让模型出检索词、联网、再让模型筛选例子；建议先用 1–3 条试用。',
        },
        max_sources_per_claim: {
          type: 'integer',
          description: '每条观点最多把多少篇候选文献（按相关性选摘要可用者）交给模型选择例子，1–10，默认 4。',
        },
        output_dir: {
          type: 'string',
          description: '可选：报告目录，相对当前工作区；默认 evidence-reports/<草稿文件名>/。',
        },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['ok', 'report_md', 'report_json', 'summary', 'suggestions', 'model'],
        properties: {
          ok: { type: 'boolean' },
          report_md: { type: 'string' },
          report_json: { type: 'string' },
          summary: { type: 'object' },
          suggestions: { type: 'array', items: { type: 'object' } },
          model: { type: 'object' },
        },
      },
      render: (_args, value) => {
        const lines = [];
        const s = value.summary;
        lines.push(`EvidenceLens 举例/论据建议完成：${s.total_claims} 条观点，${s.with_examples} 条有例子建议，${s.without_examples} 条暂不建议硬举例。`);
        lines.push(`模型：${value.model.provider} / ${value.model.model}｜Token：输入 ${value.model.usage.inputTokens}，输出 ${value.model.usage.outputTokens}`);
        for (const c of value.suggestions.slice(0, 8)) {
          const mark = c.has_examples ? '▸' : '·';
          const excerpt = c.claim_text.length > 52 ? c.claim_text.slice(0, 51) + '…' : c.claim_text;
          const head = c.has_examples ? `例子建议 ${c.example_count} 条｜${c.top_example_title}` : '暂不建议硬举例';
          lines.push(`${mark} ${c.claim_id}｜第${c.draft_line}行｜${head}｜${excerpt}`);
        }
        lines.push(`Markdown 建议：${value.report_md}`);
        lines.push(`JSON 建议：${value.report_json}`);
        lines.push('提醒：例子和参考表述由模型基于联网候选论文的标题/摘要生成；原文片段已做逐字校验不等于全文已核实，使用前请打开来源链接核对。');
        return [{ type: 'text', text: lines.join('\n') }];
      },
    },
    async execute(args, exec) {
      if (!args || typeof args.draft_path !== 'string' || args.draft_path.trim().length === 0) {
        throw new Error('EvidenceLens 举例建议需要 draft_path（字符串）。');
      }
      if (args.online !== true) {
        throw new Error('联网默认关闭：本工具需要显式设置 online: true，并会使用你 DSH 已配置的模型 Token。');
      }
      const maxClaims = args.max_claims ?? 3;
      const maxSources = args.max_sources_per_claim ?? 4;
      if (!Number.isInteger(maxClaims) || maxClaims < 1 || maxClaims > 10) throw new Error('EvidenceLens max_claims 必须是 1 到 10 的整数。');
      if (!Number.isInteger(maxSources) || maxSources < 1 || maxSources > 10) throw new Error('EvidenceLens max_sources_per_claim 必须是 1 到 10 的整数。');
      const cwd = await resolveWorkspace(ctx, exec);
      const draftPath = path.resolve(cwd, args.draft_path);
      const draftText = await readDraftText(draftPath, pythonPath, exec.signal);
      const claims = extractClaims(draftText);
      if (!claims.length) throw new Error('草稿中没有找到可分析的观点。请每个要点单独一行，或写成完整句子。');
      const route = await resolveLlmRoute(ctx, config);
      if (!route) throw new Error('当前 DSH 版本没有可用的模型服务，或尚未配置/选择模型；可先使用本地核验、联网补引用和查看写作模板。');
      const hints = Array.isArray(args.query_hints) ? args.query_hints.filter((x) => typeof x === 'string' && x.trim()) : [];
      const result = await suggestExamples({
        claims, llm: getService(ctx, 'llm'), provider: route.provider, model: route.model,
        hints, maxClaims, maxSources, signal: exec.signal,
      });
      const report = {
        schema_version: '0.4',
        generated_at: new Date().toISOString(),
        draft: draftPath,
        ...result,
      };
      const stem = path.basename(args.draft_path, path.extname(args.draft_path));
      const outDir = args.output_dir ? path.resolve(cwd, args.output_dir) : path.join(cwd, 'evidence-reports', stem);
      await mkdir(outDir, { recursive: true });
      const reportMd = path.join(outDir, `${stem}_example_suggestions.md`);
      const reportJson = path.join(outDir, `${stem}_example_suggestions.json`);
      await writeFile(reportMd, renderExampleReport(report, draftPath), 'utf8');
      await writeFile(reportJson, JSON.stringify(report, null, 2), 'utf8');
      const brief = report.claims.map((c) => ({
        claim_id: c.claim_id,
        draft_line: c.draft_line,
        claim_text: c.claim_text,
        has_examples: c.status === 'examples_suggested',
        status: c.status,
        example_count: c.examples?.length || 0,
        top_example_title: c.examples?.[0]?.source?.title || '',
        advice: c.advice || '',
      }));
      const withExamples = brief.filter((c) => c.has_examples).length;
      return {
        ok: true,
        report_md: reportMd,
        report_json: reportJson,
        summary: { total_claims: brief.length, with_examples: withExamples, without_examples: brief.length - withExamples },
        suggestions: brief,
        model: { provider: route.provider, model: route.model, usage: result.total_usage || { inputTokens: 0, outputTokens: 0 } },
      };
    },
  });

  ctx.tools.register({
    name: 'evidence_lens_research_writing',
    description: 'v0.6：集成 MIT 开源 alfonso0512/research-writing-skill 的 30 个论文写作 Prompt 模板（翻译润色、逻辑检查、模拟审稿、文献综述、研究空白、大纲、摘要、引言、方法、Rebuttal、基金申请、学术报告等）。action=list 列出模板（不耗 Token）；show 查看/渲染模板（不耗 Token/不联网）；apply 用你 DSH 已配置的模型执行模板（会消耗 Token，用户传入文本会发给模型）。添加科研诚信护栏：不得编造数据/引用/结果，不得用于规避检测或学术不端。上游模板原样内置，MIT 署名保留。',
    timeoutMs: 300000,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['action'],
      properties: {
        action: { type: 'string', enum: ['list', 'show', 'apply'], description: 'list=列出30个模板；show=查看/渲染模板（不调模型）；apply=用当前DSH模型执行模板（耗Token）。' },
        prompt_id: { type: 'integer', description: '模板编号 1–30；show/apply 必填。' },
        variables: { type: 'object', description: '模板变量映射，如 {"PAPER_CONTENT":"你的论文文本","REVIEW_CRITERIA":"逻辑严谨性"}；变量名由 show 返回。apply 时必须覆盖所有必填变量。' },
        max_output_tokens: { type: 'integer', description: 'apply 时模型最多输出多少 Token，256–8000，默认 4000。' },
        output_path: { type: 'string', description: 'apply 结果保存路径（相对当前工作区）；默认 evidence-reports/writing/<模板号>-<文件名>.md。' },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['ok', 'action'],
        properties: {
          ok: { type: 'boolean' },
          action: { type: 'string' },
          templates: { type: 'array', items: { type: 'object' } },
          prompt_id: { type: 'integer' },
          title: { type: 'string' },
          variables: { type: 'array', items: { type: 'string' } },
          missing_variables: { type: 'array', items: { type: 'string' } },
          rendered_prompt: { type: 'string' },
          result_markdown: { type: 'string' },
          report_path: { type: 'string' },
          provider: { type: 'string' },
          model: { type: 'string' },
          usage: { type: 'object' },
          finish_reason: { type: 'string' },
          upstream: { type: 'object' },
        },
      },
      render: (_args, value) => {
        const lines = [];
        if (value.action === 'list') {
          lines.push(`EvidenceLens × research-writing-skill：共 ${value.templates.length} 个 Prompt 模板（上游 ${value.upstream?.repository || 'alfonso0512/research-writing-skill'}，MIT）。`);
          for (const t of value.templates) lines.push(`#${t.id} ${t.title}｜${t.stage}｜${t.use}`);
          lines.push('用 action:"show" + prompt_id 查看/渲染模板；action:"apply" 才会调用你的 DSH 模型并消耗 Token。');
        } else if (value.action === 'show') {
          lines.push(`#${value.prompt_id} ${value.title}｜${value.variables.join(', ') || '无变量'}`);
          if (value.missing_variables?.length) lines.push(`尚未提供的变量：${value.missing_variables.join(', ')}。以下为含占位符的模板。`);
          lines.push(value.rendered_prompt || '');
        } else if (value.action === 'apply') {
          lines.push(`research-writing #${value.prompt_id} ${value.title} 已由 ${value.provider} / ${value.model} 生成。`);
          if (value.usage) lines.push(`Token：输入 ${value.usage.inputTokens ?? '—'}，输出 ${value.usage.outputTokens ?? '—'}`);
          lines.push(value.result_markdown || '');
          if (value.report_path) lines.push(`已保存：${value.report_path}`);
          if (value.finish_reason && value.finish_reason !== 'stop') lines.push(`注意：模型输出可能因长度/其他原因中止（finish_reason=${value.finish_reason}）。可增大 max_output_tokens 或缩短输入后重试。`);
          lines.push('提醒：输出是写作建议/草稿，不是事实核验；数据、引用与最终表述由你核对并负责。');
        }
        return [{ type: 'text', text: lines.join('\n') }];
      },
    },
    async execute(args, exec) {
      if (!args || !['list', 'show', 'apply'].includes(args.action)) throw new Error('action 必须是 list、show 或 apply。');
      const action = args.action;
      if (action === 'list') {
        return { ok: true, action, templates: listWritingTemplates(), upstream: WRITING_UPSTREAM };
      }
      const promptId = args.prompt_id;
      if (!Number.isInteger(promptId) || promptId < 1 || promptId > 30) throw new Error('prompt_id 必须是 1 到 30 的整数。');
      if (action === 'show') {
        const { meta, raw } = await loadWritingTemplate(promptId);
        const names = extractTemplateVariables(raw);
        let rendered = raw;
        let missing = [...names];
        if (args.variables && typeof args.variables === 'object') {
          const provided = {};
          for (const [k, v] of Object.entries(args.variables)) if (typeof v === 'string') provided[k] = v;
          missing = names.filter((n) => !provided[n] || !provided[n].trim());
          if (!missing.length) rendered = renderWritingTemplate(raw, provided).text;
        }
        return {
          ok: true, action, prompt_id: promptId, title: meta.title, variables: names,
          missing_variables: missing, rendered_prompt: rendered, upstream: WRITING_UPSTREAM,
        };
      }

      // action === 'apply'
      if (!args.variables || typeof args.variables !== 'object') throw new Error('apply 需要 variables 对象，包含模板要求的全部变量。');
      const variables = {};
      for (const [k, v] of Object.entries(args.variables)) if (typeof v === 'string') variables[k] = v;
      const maxOutputTokens = args.max_output_tokens ?? 4000;
      if (!Number.isInteger(maxOutputTokens) || maxOutputTokens < 256 || maxOutputTokens > 8000) throw new Error('max_output_tokens 必须是 256 到 8000 的整数。');
      const cwd = await resolveWorkspace(ctx, exec);
      const route = await resolveLlmRoute(ctx, config);
      if (!route) throw new Error('当前 DSH 版本没有可用的模型服务，或尚未配置/选择模型；可先使用 list/show 查看写作模板。');
      const result = await runWritingTemplate({
        id: promptId, variables, llm: getService(ctx, 'llm'), provider: route.provider, model: route.model,
        maxOutputTokens, signal: exec.signal,
      });
      const relDefault = path.join('evidence-reports', 'writing', `${String(promptId).padStart(2, '0')}-${result.title.replace(/[^\w\u4e00-\u9fff-]+/g, '_')}.md`);
      const reportPath = args.output_path ? path.resolve(cwd, args.output_path) : path.join(cwd, relDefault);
      await mkdir(path.dirname(reportPath), { recursive: true });
      const fileBody = [
        `# Research Writing Skill #${promptId} · ${result.title}`,
        '',
        `- 模型：${route.provider} / ${route.model}`,
        `- 上游：${WRITING_UPSTREAM.repository} @ ${WRITING_UPSTREAM.commit}（${WRITING_UPSTREAM.license}）`,
        result.usage ? `- Token：输入 ${result.usage.inputTokens ?? '—'}，输出 ${result.usage.outputTokens ?? '—'}` : '- Token：未返回 usage',
        result.finish_reason ? `- 结束原因：${result.finish_reason}${result.finish_reason === 'stop' ? '' : '（可能被截断，可增大 max_output_tokens 重试）'}` : '- 结束原因：未返回',
        '- 提醒：这是写作建议/草稿；事实、数据、引用与最终表述需由作者核对负责。',
        '',
        '---',
        '',
        result.output,
        '',
      ].join('\n');
      await writeFile(reportPath, fileBody, 'utf8');
      return {
        ok: true, action, prompt_id: promptId, title: result.title, variables: result.variables,
        result_markdown: result.output, report_path: reportPath,
        provider: route.provider, model: route.model, usage: result.usage || {}, finish_reason: result.finish_reason || '',
        upstream: WRITING_UPSTREAM,
      };
    },
  });

  ctx.tools.register({
    name: 'evidence_lens_export_pptx',
    description: 'v0.9：把 Markdown 幻灯片大纲（例如 research-writing #30 学术演讲 PPT 的生成结果）转换成真正可编辑的 .pptx 文件。确定性排版渲染，不调用模型、不联网、不耗 Token；支持 Slide N / 第N页 显式标题或普通 Markdown H1/H2 章节，自动分页与字体缩放，演讲建议写入演讲者备注。生成的是基础可编辑排版（标题、要点、页码），不会自动生成复杂图表/配图/公式。',
    timeoutMs: 120000,
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        markdown_path: { type: 'string', description: 'Markdown 大纲文件路径（相对当前工作区）。与 markdown 二选一。' },
        markdown: { type: 'string', description: '直接传入 Markdown 大纲文本。与 markdown_path 二选一；提供本项会自动保存一份 md 源稿。' },
        output_path: { type: 'string', description: '可选：生成的 .pptx 路径（相对当前工作区）；默认 evidence-reports/pptx/<大纲文件名>.pptx。' },
        title: { type: 'string', description: '可选：覆盖第一页标题。' },
        theme: { type: 'string', enum: ['academic-blue', 'forest', 'mono'], description: '可选主题：academic-blue（默认）、forest、mono。' },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['ok', 'pptx_path', 'slides', 'slide_titles', 'theme', 'notes_chars'],
        properties: {
          ok: { type: 'boolean' },
          pptx_path: { type: 'string' },
          slides: { type: 'integer' },
          slide_titles: { type: 'array', items: { type: 'string' } },
          theme: { type: 'string' },
          notes_chars: { type: 'integer' },
          source_markdown: { type: 'string' },
        },
      },
      render: (_args, value) => {
        const lines = [];
        lines.push(`已生成可编辑 PPTX：${value.pptx_path}`);
        lines.push(`共 ${value.slides} 页｜主题 ${value.theme}｜演讲备注 ${value.notes_chars} 字｜渲染不耗模型 Token`);
        value.slide_titles.slice(0, 25).forEach((t, i) => lines.push(`  ${i + 1}. ${t}`));
        if (value.source_markdown) lines.push(`Markdown 源稿：${value.source_markdown}`);
        lines.push('是可编辑的文字版式（标题/要点/页码/备注），不是设计好的复杂图表或自动配图；请用 PowerPoint/WPS/Keynote 打开后检查文字溢出、替换占位内容并保存最终版。');
        return [{ type: 'text', text: lines.join('\n') }];
      },
    },
    async execute(args, exec) {
      if (!args || typeof args !== 'object') throw new Error('需要 Markdown 大纲。');
      const hasPath = typeof args.markdown_path === 'string' && args.markdown_path.trim().length > 0;
      const hasInline = typeof args.markdown === 'string' && args.markdown.trim().length > 0;
      if (hasPath === hasInline) throw new Error('请在 markdown_path（文件）和 markdown（文本）中二选一。');
      if (args.theme !== undefined && !['academic-blue', 'forest', 'mono'].includes(args.theme)) throw new Error('theme 只能是 academic-blue、forest 或 mono。');
      if (args.title !== undefined && typeof args.title !== 'string') throw new Error('title 必须是字符串。');
      const cwd = await resolveWorkspace(ctx, exec);
      const outRoot = path.join(cwd, 'evidence-reports', 'pptx');
      let markdownPath;
      let stem;
      if (hasPath) {
        markdownPath = path.resolve(cwd, args.markdown_path);
        stem = path.basename(args.markdown_path, path.extname(args.markdown_path));
      } else {
        const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
        stem = `slides-${stamp}`;
        await mkdir(outRoot, { recursive: true });
        markdownPath = path.join(outRoot, `${stem}.md`);
        await writeFile(markdownPath, args.markdown, 'utf8');
      }
      const outputPath = args.output_path ? path.resolve(cwd, args.output_path) : path.join(outRoot, `${stem}.pptx`);
      if (!outputPath.toLowerCase().endsWith('.pptx')) throw new Error('output_path 必须以 .pptx 结尾。');
      const result = await runPptxExport({
        markdownPath, outputPath, pythonPath, theme: args.theme || 'academic-blue', title: args.title, signal: exec.signal,
      });
      return { ...result, source_markdown: markdownPath };
    },
  });
}
