/**
 * Optional semantic review layer for EvidenceLens (v0.3).
 *
 * Uses the model already configured in DeepSeek Harness via ctx.llm — no extra
 * API key. The model only sees the claim and the rule-retrieved evidence
 * quotes; it must judge those quotes, not answer from free memory.
 */

const ALLOWED_VERDICTS = new Set(['supported', 'partial', 'contradicts', 'insufficient', 'uncertain']);
const CONFIDENCE = new Set(['high', 'medium', 'low']);

export const SEMANTIC_SYSTEM_PROMPT = [
  '你是严谨的科研证据复核员。',
  '只允许依据用户提供的“待核验主张”和“候选证据引用”进行判断，不得使用外部记忆补充证据。',
  '对每条主张选择且只能选择一个判定：',
  'supported：至少一条候选证据明确支持整条主张，限定条件一致；',
  'partial：只支持主张的一部分，或有重要限定/范围缺失；',
  'contradicts：候选证据与主张的方向、比较或结论相反；',
  'insufficient：候选证据相关性弱、缺少关键内容，或没有直接依据；',
  'uncertain：引用本身有歧义、需要上下文才能判断。',
  '如果给出 supporting_quote，它必须是所给 evidence 引用中的原文片段，不得改写或编造。',
  '输出只能是合法 JSON 对象，不要 Markdown 代码围栏、不要额外解释。',
  '格式：{"reviews":[{"claim_id":"C1","verdict":"supported|partial|contradicts|insufficient|uncertain","explanation":"不超过60字的中文理由","supporting_quote":"原文片段或空字符串","confidence":"high|medium|low"}]}。',
].join('\n');

function clip(text, max) {
  const flat = String(text || '').replace(/\s+/g, ' ').trim();
  return flat.length <= max ? flat : flat.slice(0, max - 1) + '…';
}

export function buildSemanticPrompt(claims, { maxClaims = 8 } = {}) {
  const picked = (claims || [])
    .filter((c) => Array.isArray(c.evidence) && c.evidence.length > 0)
    .slice(0, maxClaims)
    .map((c) => ({
      claim_id: c.id,
      claim: c.text,
      rule_status: c.status_label,
      evidence: c.evidence.slice(0, 3).map((e, idx) => ({
        index: idx + 1,
        source: e.source,
        page: e.page,
        quote: clip(e.quote, 520),
      })),
    }));
  return JSON.stringify({ claims: picked }, null, 2);
}

export function extractModelJson(text) {
  let s = String(text || '').trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start >= 0 && end > start) s = s.slice(start, end + 1);
  return JSON.parse(s);
}

function normalizeForQuote(s) {
  return String(s || '').replace(/\s+/g, ' ').trim();
}

export function validateSemanticReviews(raw, claims) {
  const input = raw && typeof raw === 'object' && Array.isArray(raw.reviews) ? raw.reviews : [];
  const byId = new Map((claims || []).map((c) => [c.id, c]));
  const out = [];
  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    const id = String(item.claim_id || '');
    const claim = byId.get(id);
    if (!claim) continue;
    if (!ALLOWED_VERDICTS.has(item.verdict)) continue;
    const evidenceText = claim.evidence.map((e) => normalizeForQuote(e.quote));
    const quote = normalizeForQuote(item.supporting_quote);
    const quoteVerified = quote.length > 0 && evidenceText.some((e) => e.includes(quote));
    const confidence = CONFIDENCE.has(item.confidence) ? item.confidence : 'low';
    out.push({
      claim_id: id,
      verdict: item.verdict,
      explanation: clip(item.explanation, 140),
      supporting_quote: quoteVerified ? item.supporting_quote : '',
      quote_verified: quoteVerified,
      confidence,
      rule_status: claim.status,
    });
  }
  return out;
}

/**
 * Collect text and usage from an async ctx.llm.stream() iterable.
 */
export async function collectModelStream(chunks) {
  let text = '';
  let usage = null;
  let finishKind = null;
  let failureMessage = '';
  for await (const chunk of chunks) {
    if (!chunk || typeof chunk !== 'object') continue;
    if (chunk.type === 'text-delta') text += chunk.text || '';
    else if (chunk.type === 'usage') usage = chunk.usage || usage;
    else if (chunk.type === 'finish') {
      finishKind = chunk.reason?.kind || null;
      if (finishKind === 'error' || finishKind === 'aborted') {
        failureMessage = chunk.reason?.failure?.message || finishKind;
      }
    }
  }
  return { text, usage, finishKind, failureMessage };
}

export async function reviewEvidenceWithModel({ claims, llm, provider, model, maxClaims = 8, signal }) {
  const withEvidence = (claims || []).filter((c) => c.evidence && c.evidence.length);
  if (withEvidence.length === 0) {
    return { reviews: [], usage: null, skipped_no_evidence: (claims || []).length, provider, model };
  }
  const prompt = buildSemanticPrompt(claims, { maxClaims });
  const chunks = llm.stream({
    provider,
    model,
    system: SEMANTIC_SYSTEM_PROMPT,
    messages: [{ role: 'user', content: [{ type: 'text', text: `请复核以下主张与候选证据：\n${prompt}` }] }],
    temperature: 0,
    maxTokens: 1800,
    signal,
  });
  const collected = await collectModelStream(chunks);
  if (collected.failureMessage) throw new Error(`模型复核失败：${collected.failureMessage}`);
  let raw;
  try {
    raw = extractModelJson(collected.text);
  } catch {
    throw new Error(`模型返回了无法解析的 JSON：${collected.text.slice(0, 240)}`);
  }
  const reviews = validateSemanticReviews(raw, withEvidence.slice(0, maxClaims));
  return {
    reviews,
    usage: collected.usage,
    finish_reason: collected.finishKind,
    reviewed_claims: Math.min(withEvidence.length, maxClaims),
    skipped_no_evidence: claims.length - Math.min(withEvidence.length, maxClaims),
    provider,
    model,
  };
}

const VERDICT_LABEL = {
  supported: '模型判断：支持',
  partial: '模型判断：部分支持',
  contradicts: '模型判断：相反/冲突',
  insufficient: '模型判断：依据不足',
  uncertain: '模型判断：不确定',
};

export function renderSemanticReport(result, claims) {
  const L = [];
  L.push('# EvidenceLens 模型语义复核（v0.3）');
  L.push('');
  L.push(`- **复核模型：** ${result.provider || '未知'} / ${result.model || '未知'}`);
  L.push(`- **模型判定条数：** ${result.reviews.length}`);
  if (result.usage) {
    L.push(`- **Token 用量：** 输入 ${result.usage.inputTokens ?? '—'}，输出 ${result.usage.outputTokens ?? '—'}（来自你已在 DSH 配置的模型账户）`);
  }
  L.push('');
  L.push('> 模型只看到了“主张 + 规则召回的候选原文”。它的判断用于辅助复核，不是事实裁决；请重点检查模型给出的判定理由和它引用的原文片段。');
  L.push('');
  if (!result.reviews.length) {
    L.push('_本次没有可送模型复核的候选证据。_');
    return L.join('\n');
  }
  const byId = new Map(result.reviews.map((r) => [r.claim_id, r]));
  for (const claim of claims) {
    const r = byId.get(claim.id);
    if (!r) continue;
    L.push(`## ${claim.id} · ${VERDICT_LABEL[r.verdict] || r.verdict}`);
    L.push('');
    L.push(`**主张：** ${claim.text}`);
    L.push('');
    L.push(`**规则线索：** ${claim.status_label}（${Math.round((claim.topic_coverage || 0) * 100)}%）`);
    L.push('');
    L.push(`**模型理由：** ${r.explanation || '—'}`);
    L.push('');
    if (r.supporting_quote) {
      L.push(`**模型引用：** > ${r.supporting_quote}`);
      L.push('');
    }
    L.push(`**引用是否在候选原文中找到：** ${r.quote_verified ? '是（规范化空白后逐字匹配）' : '否 / 未提供原文片段'}`);
    L.push(`**模型自报置信：** ${r.confidence}`);
    L.push('');
  }
  L.push('---');
  L.push('');
  L.push('_模型可能出错；规则结果与原报告仍保留，供对照。_');
  return L.join('\n');
}
