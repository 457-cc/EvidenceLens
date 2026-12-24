/**
 * Claim extraction, keyword scoring and citation-suggestion assembly.
 *
 * These suggestions are transparent keyword-based leads, not a semantic
 * judgement of "this paper supports that sentence". Every report repeats that
 * limitation, and the human must open the source to confirm.
 */

const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'if', 'then', 'else', 'for', 'with', 'without',
  'of', 'to', 'in', 'on', 'at', 'by', 'from', 'as', 'is', 'are', 'was', 'were', 'be',
  'been', 'being', 'this', 'that', 'these', 'those', 'it', 'its', 'we', 'our', 'their',
  'can', 'could', 'may', 'might', 'should', 'would', 'will', 'also', 'using', 'based',
  'show', 'shows', 'shown', 'find', 'finds', 'found', 'paper', 'study', 'studies',
  'method', 'methods', 'results', 'result', 'propose', 'proposes', 'proposed', 'work',
  'often', 'best', 'when', 'while', 'appear', 'appears', 'perform', 'performs', 'performed',
  'improve', 'improves', 'improved', 'combine', 'combines', 'combined', 'large', 'model',
  'models', 'language', 'languages', 'task', 'tasks', 'information', 'also', 'such',
  'limiting', 'limit', 'limits', 'using', 'used', 'based', 'towards', 'toward',
]);

function cleanMarkdownLine(line) {
  let s = line.replace(/^\s*>\s?/, '');
  s = s.replace(/^\s*(?:[-*+•]|\d+[.)、])\s+/, '');
  s = s.replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1');
  s = s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  s = s.replace(/[*_~`]{1,3}/g, '');
  s = s.replace(/https?:\/\/\S+/g, '');
  return s.replace(/\s+/g, ' ').trim();
}

function splitSentences(text) {
  // Split on Chinese/!? terminators and English periods followed by whitespace+capital/start.
  const parts = text
    .replace(/([。！？!?])/g, '$1\n')
    .replace(/([.])\s+(?=[A-Z0-9"'(])/g, '$1\n')
    .split('\n');
  const out = [];
  for (const part of parts) {
    const s = part.replace(/\s+/g, ' ').trim();
    if (s.length >= 4 && /[a-z\u4e00-\u9fff]/i.test(s)) out.push(s);
  }
  return out;
}

export function extractClaims(text) {
  const claims = [];
  let inCode = false;
  const lines = String(text || '').split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const stripped = lines[i].trim();
    if (stripped.startsWith('```')) {
      inCode = !inCode;
      continue;
    }
    if (inCode || !stripped || stripped.startsWith('#') || stripped.startsWith('>') || /^[-*_]{3,}$/.test(stripped)) {
      continue;
    }
    const cleaned = cleanMarkdownLine(lines[i]);
    if (cleaned.length < 4) continue;
    for (const sentence of splitSentences(cleaned)) {
      claims.push({ id: `S${claims.length + 1}`, line: i + 1, text: sentence });
    }
  }
  return claims;
}

function tokenize(text) {
  const lower = String(text || '').toLowerCase().replace(/-/g, ' ');
  const tokens = new Set();
  // English words (with a light possessive/stem strip) of length >= 3.
  for (const m of lower.matchAll(/[a-z][a-z0-9'-]*/g)) {
    let w = m[0].replace(/'s$/, '');
    if (w.length < 3 || STOPWORDS.has(w)) continue;
    if (w.length > 4 && w.endsWith('ies')) w = w.slice(0, -3) + 'y';
    else if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3);
    else if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2);
    else if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1);
    tokens.add('w:' + w);
  }
  // Chinese character bigrams, dropping grams that contain very common function chars.
  const func = new Set('的了是在和与及或等中对为将被把从于其此这那也都就而之与以并向由着过将所个');
  for (const run of lower.matchAll(/[\u4e00-\u9fff]+/g)) {
    for (let i = 0; i < run[0].length - 1; i++) {
      const g = run[0].slice(i, i + 2);
      if (func.has(g[0]) || func.has(g[1])) continue;
      tokens.add('c:' + g);
    }
  }
  return tokens;
}

export function buildQuery(claimText, hints = []) {
  const raw = String(claimText || '')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/-/g, ' ')
    .replace(/[^\w\u4e00-\u9fff\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const terms = [];
  const seen = new Set();
  // Keep short acronyms (RAG, CNN, GAN) and normal English content words.
  for (const m of raw.matchAll(/[A-Za-z][A-Za-z0-9]{1,}/g)) {
    const word = m[0];
    const lower = word.toLowerCase();
    if (STOPWORDS.has(lower)) continue;
    if (word.length < 4 && !(word.length >= 2 && word === word.toUpperCase())) continue;
    if (seen.has(lower)) continue;
    seen.add(lower);
    terms.push(word);
    if (terms.length >= 12) break;
  }
  // Chinese clauses are already split by punctuation-to-space above; keep a few short runs.
  for (const m of raw.matchAll(/[\u4e00-\u9fff]{2,}/g)) {
    if (seen.has(m[0])) continue;
    seen.add(m[0]);
    terms.push(m[0].slice(0, 24));
    if (terms.length >= 12) break;
  }
  const head = (hints || []).map((x) => String(x).trim()).filter(Boolean);
  return [...head, ...terms].join(' ').slice(0, 200).trim();
}

function visible(term) {
  return term.slice(2);
}

export function scoreCandidate(claimText, candidate) {
  const text = `${candidate.title || ''} ${candidate.abstract || ''}`.slice(0, 4000);
  const claimTokens = tokenize(claimText);
  const candidateTokens = tokenize(text);
  const matched = [];
  for (const t of claimTokens) {
    if (candidateTokens.has(t)) matched.push(t);
  }
  const overlap = claimTokens.size ? matched.length / claimTokens.size : 0;
  return {
    overlap: Number(overlap.toFixed(4)),
    matched: matched.slice(0, 10).map(visible),
    total_claim_terms: claimTokens.size,
  };
}

function shortClaim(text, len = 40) {
  const flat = String(text || '').replace(/\s+/g, ' ');
  return flat.length <= len ? flat : `${flat.slice(0, len - 1)}…`;
}

function annotationFor(claimText, candidate) {
  const title = candidate.title || '（未命名文献）';
  const who = candidate.authors ? `${candidate.authors}${candidate.year ? `，${candidate.year}` : ''}` : candidate.source;
  return `针对这一表述，可先参考《${title}》（${who}），并回原文确认其是否真的支持本句。`;
}

export function buildSuggestion(claim, candidates, { max = 5 } = {}) {
  const ranked = (candidates || [])
    .map((c) => {
      const score = scoreCandidate(claim.text, c);
      return {
        ...c,
        overlap: score.overlap,
        rank_score: Number((score.overlap + 0.08 * Math.log10(1 + Number(c.citations || 0))).toFixed(4)),
        matched_terms: score.matched,
        annotation: annotationFor(claim.text, c),
      };
    })
    .sort((a, b) => b.rank_score - a.rank_score
      || String(b.year || '').localeCompare(String(a.year || '')))
    .slice(0, max);
  return {
    claim_id: claim.id,
    draft_line: claim.line,
    claim_text: claim.text,
    status: ranked.length ? 'suggestions' : 'no_candidates',
    candidates: ranked,
  };
}

export function renderCitationReport(report) {
  const L = [];
  L.push('# EvidenceLens 引用与注释建议');
  L.push('');
  L.push(`- **草稿：** \`${report.draft}\``);
  L.push(`- **生成时间（UTC）：** ${report.generated_at}`);
  L.push(`- **处理主张：** ${report.suggestions.length} 条（最多 ${report.limit_claims} 条）`);
  L.push(`- **每句候选文献上限：** ${report.limit_sources}`);
  L.push('');
  L.push('> **先读这句：** 下面的候选文献只来自 Crossref / OpenAlex / arXiv 的**主题关键词检索**，表示“可能相关”，不代表该论文真的支持原句。插入前请打开原文确认其结论是否真的支持该句，再决定是否采用。');
  L.push('');

  const withCandidates = report.suggestions.filter((s) => s.status === 'suggestions');
  const empty = report.suggestions.filter((s) => s.status === 'no_candidates');
  L.push('## 一览');
  L.push('');
  L.push(`- 有候选文献：${withCandidates.length} 条`);
  L.push(`- 未找到候选：${empty.length} 条（可尝试扩展关键词或提供题目/DOI）`);
  L.push('');

  for (const s of report.suggestions) {
    L.push(`### ${s.claim_id} · ${s.status === 'suggestions' ? '有候选' : '未找到候选'}`);
    L.push('');
    L.push(`**原句：** ${s.claim_text}`);
    L.push('');
    L.push(`**建议插入位置：** 草稿第 ${s.draft_line} 行，该句句末（或作为对应段落脚注）。`);
    L.push('');
    if (s.status === 'no_candidates') {
      L.push('_未找到足够相关的候选文献。可补充题目、DOI、作者，或把句子改写成更具体的检索词。_');
      L.push('');
      continue;
    }
    for (let i = 0; i < s.candidates.length; i++) {
      const c = s.candidates[i];
      const who = c.authors ? `${c.authors}${c.year ? `，${c.year}` : ''}` : '作者未标注';
      L.push(`**候选 ${i + 1}（主题重合 ${(c.overlap * 100).toFixed(0)}%）**`);
      L.push('');
      L.push(`- **文献：** ${c.title}`);
      L.push(`- **作者 / 年份：** ${who}`);
      const venue = c.venue || c.source || '';
      if (venue) L.push(`- **来源：** ${venue}`);
      if (c.doi) L.push(`- **DOI：** ${c.doi}`);
      if (c.url) L.push(`- **链接：** ${c.url}`);
      if (c.citations) L.push(`- **被引次数参考：** ${c.citations}（来源库口径，仅作排序参考）`);
      L.push(`- **命中主题词：** ${(c.matched_terms || []).slice(0, 8).join('、') || '较少'}`);
      L.push(`- **建议注释：** ${c.annotation}`);
      if (c.abstract) L.push(`- **摘要片段：** ${c.abstract.slice(0, 240)}${c.abstract.length > 240 ? '…' : ''}`);
      L.push('');
    }
  }

  L.push('## 方法与边界');
  L.push('');
  L.push('1. 检索来源：Crossref、OpenAlex、arXiv 三个公开学术接口；只返回元数据与摘要（若可获取）。');
  L.push('2. 相关度：基于中文二元组与英文词干的主题词重合，并加入轻微的被引次数先验用于排序；这不是语义支持判断，插入前必须核对原文。');
  L.push('3. 联网搜索必须由用户显式开启（online: true）；本工具不会上传整篇未发表草稿，只向检索接口发送从句子提炼出的检索词。');
  L.push('4. 受接口可用性、限流与开放获取范围影响，可能漏掉付费墙内或未被索引的文献；不同来源的被引次数口径也不完全一致。');
  L.push('');
  L.push('_EvidenceLens 0.2 · 建议供人工取舍，不替作者作最终引用决定。_');
  L.push('');
  return L.join('\n');
}
