/**
 * v0.4: Argument-support example suggestions.
 *
 * Flow: model reads claims -> proposes targeted scholarly queries -> public
 * sources return candidate papers/abstracts -> model MAY suggest concrete
 * examples only from those candidates. All source metadata is resolved by us
 * from the candidate index, never copied from model output.
 */

import { normalizeTitle, searchSources } from './online.js';
import { buildQuery, scoreCandidate } from './suggest.js';
import { collectModelStream, extractModelJson } from './semantic.js';

const ALLOWED_TYPES = new Set(['empirical', 'application', 'comparison', 'counterexample', 'background', 'none']);
const ALLOWED_STRENGTH = new Set(['direct', 'related', 'background', 'uncertain']);

export const SEARCH_SYSTEM_PROMPT = [
  '你是科研论证与文献检索助手。',
  '对每条待支撑的观点，生成 1–2 条用于公开学术库检索的查询词，目标是找到能提供具体例子的论文：真实实验、应用案例、对比结果或反例。',
  '查询词优先用英文专业关键词，不要写完整长句；不要编造文献、作者或数据。',
  '只输出合法 JSON，不要 Markdown 围栏：',
  '{"searches":[{"claim_id":"S1","queries":["query one","query two"],"evidence_needed":"一句话说明这里需要什么样的例子"}]}。',
].join('\n');

export const EXAMPLE_SYSTEM_PROMPT = [
  '你是严谨的科研论证助手。用户会给你待支撑的观点，以及从公开学术库检索到的候选论文（可能只有标题和摘要）。',
  '请判断：在这个观点旁边举一个具体例子是否真的有助于支撑论证。不要为了举例而举例。',
  '你只能使用候选中提供的论文；不得引用候选之外的记忆或编造数据。',
  '如果要建议例子，返回 source_index（候选数组的 index）、example_type、how_it_supports、evidence_excerpt、suggested_sentence、strength、caution。',
  'evidence_excerpt 必须是该候选 title 或 abstract 中连续出现的原文片段（不得改写）；若找不到可用片段，就不要给该例子，或把 evidence_excerpt 留空并在 caution 说明需核对全文。',
  'suggested_sentence 是一段“可参考的论文表述”，应说明例子来自哪篇研究；不得捏造数字或结论，不确定的推断要写“需核对原文”。',
  '如果这个观点更适合用逻辑说明而不是举例子，或候选都不合适，返回 needs_example:false 并给出简短建议。',
  'example_type 只能取 empirical / application / comparison / counterexample / background / none；strength 只能取 direct / related / background / uncertain。',
  '输出只能是合法 JSON，不要 Markdown 围栏：',
  '{"examples":[{"claim_id":"S1","needs_example":true,"source_index":1,"example_type":"empirical","how_it_supports":"不超过80字","evidence_excerpt":"候选原文片段","suggested_sentence":"不超过150字的参考表述","strength":"direct|related|background|uncertain","caution":"注意范围或需核对全文"}]}。',
  '如果主张没有对应内容，返回 {"claim_id":"S1","needs_example":false,"advice":"..."}。同一 claim 最多返回 2 条。',
].join('\n');

function clip(text, max) {
  const flat = String(text || '').replace(/\s+/g, ' ').trim();
  return flat.length <= max ? flat : flat.slice(0, max - 1) + '…';
}

function normalizeForQuote(s) {
  return String(s || '').replace(/\s+/g, ' ').trim();
}

export async function callModelJson({ llm, provider, model, system, prompt, maxTokens = 1200, signal }) {
  const chunks = llm.stream({
    provider,
    model,
    system,
    messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
    temperature: 0,
    maxTokens,
    signal,
  });
  const collected = await collectModelStream(chunks);
  if (collected.failureMessage) throw new Error(`模型调用失败：${collected.failureMessage}`);
  let json;
  try {
    json = extractModelJson(collected.text);
  } catch {
    throw new Error(`模型返回了无法解析的 JSON：${collected.text.slice(0, 240)}（finish=${collected.finishKind || 'unknown'}，usage=${JSON.stringify(collected.usage || null)}，字符数=${collected.text.length}）`);
  }
  return { json, usage: collected.usage, finish_reason: collected.finishKind };
}

export function buildSearchPrompt(claims, hints = []) {
  return JSON.stringify({
    hints,
    claims: claims.map((c) => ({ claim_id: c.id, text: c.text })),
  }, null, 2);
}

export function validateSearchPlan(raw, claims, hints = [], maxQueriesPerClaim = 2) {
  const byId = new Map();
  if (Array.isArray(raw?.searches)) {
    for (const item of raw.searches) {
      if (item && typeof item.claim_id === 'string') byId.set(item.claim_id, item);
    }
  }
  return claims.map((claim) => {
    const got = byId.get(claim.id) || {};
    let queries = Array.isArray(got.queries)
      ? got.queries.filter((q) => typeof q === 'string' && q.trim().length >= 2).map((q) => q.trim())
      : [];
    queries = [...new Set(queries)].slice(0, maxQueriesPerClaim);
    if (queries.length === 0) queries = [buildQuery(claim.text, hints)];
    return {
      claim_id: claim.id,
      queries,
      evidence_needed: typeof got.evidence_needed === 'string' ? clip(got.evidence_needed, 140) : '',
    };
  });
}

function dedupeByTitle(candidates) {
  const map = new Map();
  for (const c of candidates || []) {
    if (!c || !c.title) continue;
    const key = normalizeTitle(c.title);
    if (!key) continue;
    const prev = map.get(key);
    if (!prev || (c.citations || 0) > (prev.citations || 0)) map.set(key, c);
  }
  return [...map.values()];
}

export function buildExamplePrompt(items, hints = []) {
  return JSON.stringify({
    hints,
    claims: items.map((item) => ({
      claim_id: item.claim_id,
      claim: item.claim_text,
      evidence_needed: item.evidence_needed,
      candidates: item.candidates.map((c, i) => ({
        index: i + 1,
        title: c.title,
        authors: c.authors || '',
        year: c.year || '',
        venue: c.venue || c.source || '',
        url: c.url || '',
        abstract: clip(c.abstract, 620),
      })),
    })),
  }, null, 2);
}

export function validateExampleOutput(raw, items) {
  const itemById = new Map(items.map((i) => [i.claim_id, i]));
  const grouped = new Map();
  for (const e of Array.isArray(raw?.examples) ? raw.examples : []) {
    if (!e || typeof e !== 'object') continue;
    const item = itemById.get(String(e.claim_id || ''));
    if (!item) continue;
    if (!grouped.has(item.claim_id)) grouped.set(item.claim_id, []);
    const bucket = grouped.get(item.claim_id);

    if (e.needs_example === false || e.source_index === undefined || e.source_index === null || e.source_index === 0) {
      bucket.push({
        claim_id: item.claim_id,
        kind: 'advice_only',
        needs_example: false,
        advice: clip(e.advice || e.caution || e.how_it_supports || '', 220),
      });
      continue;
    }
    const index = Number(e.source_index);
    if (!Number.isInteger(index) || index < 1 || index > item.candidates.length) continue;
    if (bucket.filter((b) => b.kind === 'example').length >= 2) continue;
    const candidate = item.candidates[index - 1];
    const excerpt = normalizeForQuote(e.evidence_excerpt);
    const haystack = normalizeForQuote(`${candidate.title || ''} ${candidate.abstract || ''}`).toLowerCase();
    const excerptVerified = excerpt.length >= 8 && haystack.includes(excerpt.toLowerCase());
    const type = ALLOWED_TYPES.has(e.example_type) ? e.example_type : 'background';
    const strength = ALLOWED_STRENGTH.has(e.strength) ? e.strength : 'uncertain';
    bucket.push({
      claim_id: item.claim_id,
      kind: 'example',
      needs_example: true,
      example_type: type,
      source_index: index,
      source: candidate,
      how_it_supports: clip(e.how_it_supports, 180),
      evidence_excerpt: excerptVerified ? excerpt : '',
      excerpt_verified: excerptVerified,
      suggested_sentence: clip(e.suggested_sentence, 340),
      strength,
      caution: clip(e.caution || '所给为示例性表述，具体事实与措辞请核对原文。', 220),
    });
  }
  return [...itemById.values()].map((item) => {
    const rawEntries = grouped.get(item.claim_id) || [];
    const examples = rawEntries.filter((b) => b.kind === 'example');
    const advices = rawEntries.filter((b) => b.kind === 'advice_only');
    return {
      claim_id: item.claim_id,
      draft_line: item.draft_line,
      claim_text: item.claim_text,
      status: examples.length ? 'examples_suggested' : (advices.length ? 'no_example_needed_or_none_suitable' : 'no_suggestion_returned'),
      advice: advices[0]?.advice || '',
      examples,
    };
  });
}

export async function suggestExamples({
  claims,
  llm,
  provider,
  model,
  hints = [],
  maxClaims = 3,
  maxSources = 4,
  searchImpl = searchSources,
  fetchImpl,
  signal,
}) {
  const picked = (claims || []).slice(0, maxClaims);
  const usageCalls = [];
  if (!picked.length) return { claims: [], usage_calls: [], total_usage: null, provider, model };

  const planResponse = await callModelJson({
    llm, provider, model, system: SEARCH_SYSTEM_PROMPT,
    prompt: `请为以下观点设计找“具体例子”的检索查询：\n${buildSearchPrompt(picked, hints)}`,
    maxTokens: 2000, signal,
  });
  usageCalls.push({ stage: 'query_planning', usage: planResponse.usage });
  const plans = validateSearchPlan(planResponse.json, picked, hints, 2);

  const items = [];
  const searchLog = [];
  for (const plan of plans) {
    const claim = picked.find((c) => c.id === plan.claim_id);
    const gathered = [];
    for (const query of plan.queries) {
      if (signal?.aborted) throw signal.reason ?? new Error('已取消');
      try {
        const querySignal = signal && typeof AbortSignal.any === 'function'
          ? AbortSignal.any([signal, AbortSignal.timeout(20000)])
          : signal;
        const found = await searchImpl(query, { max: Math.min(10, maxSources + 2), fetchImpl, signal: querySignal });
        gathered.push(...(found || []));
        searchLog.push({ claim_id: plan.claim_id, query, count: found?.length || 0 });
      } catch (error) {
        searchLog.push({ claim_id: plan.claim_id, query, count: 0, error: String(error?.message || error) });
      }
    }
    let candidates = dedupeByTitle(gathered)
      .map((c) => ({ ...c, overlap: scoreCandidate(claim.text, c).overlap }))
      .sort((a, b) => (b.overlap - a.overlap) || ((b.citations || 0) - (a.citations || 0)));
    const withAbstract = candidates.filter((c) => c.abstract && c.abstract.trim().length >= 30);
    if (withAbstract.length) candidates = withAbstract;
    candidates = candidates.slice(0, Math.min(8, Math.max(maxSources, 5)));
    items.push({
      claim_id: claim.id,
      draft_line: claim.line,
      claim_text: claim.text,
      evidence_needed: plan.evidence_needed,
      queries: plan.queries,
      candidates,
    });
  }

  const sendable = items.filter((i) => i.candidates.length > 0);
  let validated = [];
  if (sendable.length) {
    const exResponse = await callModelJson({
      llm, provider, model, system: EXAMPLE_SYSTEM_PROMPT,
      prompt: `请基于下列候选论文给每条观点提供“是否该举例、举哪个例子、如何写”的建议：\n${buildExamplePrompt(sendable, hints)}`,
      maxTokens: 4200, signal,
    });
    usageCalls.push({ stage: 'example_review', usage: exResponse.usage });
    validated = validateExampleOutput(exResponse.json, sendable);
  }
  const validatedById = new Map(validated.map((v) => [v.claim_id, v]));
  const results = items.map((item) => {
    if (validatedById.has(item.claim_id)) return { ...validatedById.get(item.claim_id), queries: item.queries, candidates_considered: item.candidates.length };
    return {
      claim_id: item.claim_id, draft_line: item.draft_line, claim_text: item.claim_text,
      status: 'no_candidate_sources', advice: '联网检索未找到可用的公开摘要来源，暂不硬给例子；可补充领域关键词或手动提供文献。',
      examples: [], queries: item.queries, candidates_considered: item.candidates.length,
    };
  });
  const totalUsage = usageCalls.reduce((acc, c) => {
    if (!c.usage) return acc;
    acc.inputTokens += c.usage.inputTokens || 0;
    acc.outputTokens += c.usage.outputTokens || 0;
    return acc;
  }, { inputTokens: 0, outputTokens: 0 });
  return {
    claims: results,
    search_log: searchLog,
    usage_calls: usageCalls,
    total_usage: totalUsage,
    provider,
    model,
    limit_claims: maxClaims,
    limit_sources: maxSources,
    hints,
  };
}

const TYPE_LABEL = {
  empirical: '实证例子', application: '应用案例', comparison: '对比例子',
  counterexample: '反例/边界', background: '背景说明', none: '无需举例',
};
const STRENGTH_LABEL = { direct: '较直接', related: '相关但需核对', background: '背景参考', uncertain: '不确定' };

export function renderExampleReport(result, draftPath) {
  const L = [];
  L.push('# EvidenceLens 举例 / 论据建议（v0.4）');
  L.push('');
  L.push(`- **草稿：** \`${draftPath}\``);
  L.push(`- **模型：** ${result.provider || '—'} / ${result.model || '—'}`);
  L.push(`- **处理主张：** ${result.claims.length} 条（最多 ${result.limit_claims}）`);
  if (result.total_usage) L.push(`- **模型 Token 用量：** 输入 ${result.total_usage.inputTokens}，输出 ${result.total_usage.outputTokens}（来自你的 DSH 模型账户）`);
  L.push('');
  L.push('> **先读这句：** 例子与建议句由模型根据联网检索到的论文标题/摘要生成，只代表“可能有助于说明这个观点”的参考线索。真实例子、数字、适用范围必须打开来源链接核对原文；模型建议句只是写作草稿，不得当作已验证事实直接引用。');
  L.push('');
  const withExamples = result.claims.filter((c) => c.status === 'examples_suggested').length;
  L.push('## 一览');
  L.push('');
  L.push(`- 有例子建议：${withExamples} 条`);
  L.push(`- 不建议硬举例 / 未找到合适例子：${result.claims.length - withExamples} 条`);
  L.push('');
  for (const c of result.claims) {
    L.push(`## ${c.claim_id} · ${c.status === 'examples_suggested' ? '有例子建议' : '暂不建议硬举例'}`);
    L.push('');
    L.push(`**原句（第 ${c.draft_line} 行）：** ${c.claim_text}`);
    L.push('');
    if (c.status !== 'examples_suggested') {
      L.push(`**模型建议：** ${c.advice || '本句更适合逻辑说明或暂未找到合适例子，不强行补例子。'}`);
      L.push('');
      continue;
    }
    L.push(`**建议插入位置：** 这句话之后，用“例如，……”补充一个具体例子，再接回你的论证。`);
    L.push('');
    for (let i = 0; i < c.examples.length; i++) {
      const e = c.examples[i];
      const s = e.source;
      L.push(`### 例子 ${i + 1}｜${TYPE_LABEL[e.example_type] || e.example_type}｜支撑程度：${STRENGTH_LABEL[e.strength] || e.strength}`);
      L.push('');
      L.push(`**可参考的写法：** ${e.suggested_sentence || '—'}`);
      L.push('');
      L.push(`**为什么能辅助论证：** ${e.how_it_supports || '—'}`);
      L.push('');
      L.push(`**真实来源：** ${s.title}`);
      L.push(`- 作者 / 年份：${s.authors || '—'}${s.year ? `，${s.year}` : ''}`);
      L.push(`- 来源：${s.venue || s.source || '—'}`);
      if (s.doi) L.push(`- DOI：${s.doi}`);
      if (s.url) L.push(`- 链接：${s.url}`);
      if (e.evidence_excerpt) {
        L.push(`- 模型引用的原文片段：> ${e.evidence_excerpt}`);
        L.push(`- 原文片段校验：${e.excerpt_verified ? '已在该候选的标题/摘要中逐字找到（忽略空白差异）' : '未通过逐字匹配，请特别警惕'}`);
      } else {
        L.push('- 原文片段校验：模型未给出或未通过逐字匹配，请打开原文核对。');
      }
      L.push(`- 使用提醒：${e.caution || '请核对原文语境与数据。'}`);
      if (s.abstract) L.push(`- 摘要片段：${clip(s.abstract, 320)}`);
      L.push('');
    }
  }
  L.push('## 方法与边界');
  L.push('');
  L.push('1. 检索查询由模型根据待支撑观点提出，随后实际查询 Crossref/OpenAlex/arXiv；候选元数据来自接口，不由模型凭空生成。');
  L.push('2. 只根据可获取的标题/摘要推断是否适合举例，未阅读全文，因此不能保证该例子支持整条观点或适合你的语境。');
  L.push('3. 模型给出的 evidence_excerpt 会检查是否逐字出现在候选摘要/标题中；未通过会被隐藏并标警示。');
  L.push('4. 没有合适例子时会建议不硬举例；不代表该观点错误。');
  L.push('5. 联网与本工具调用模型均在你显式开启本轮操作后发生，会消耗你的 DSH 模型 Token；草稿仅以提炼的句子/模型检索词形式处理，不发送整篇文档给检索接口。');
  L.push('');
  L.push('_EvidenceLens 0.4 · 例子只是辅助论证的候选，事实以原文为准。_');
  return L.join('\n');
}
