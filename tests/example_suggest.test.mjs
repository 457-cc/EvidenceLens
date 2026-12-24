import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildExamplePrompt,
  buildSearchPrompt,
  renderExampleReport,
  suggestExamples,
  validateExampleOutput,
  validateSearchPlan,
} from '../example_suggest.js';

const claims = [
  { id: 'S1', line: 2, text: 'CLAHE improves local contrast while limiting noise in low-light images.' },
  { id: 'S2', line: 3, text: 'Our proposed workflow consists of three logical steps.' },
];

const candidate = {
  title: 'Low-light image enhancement using CLAHE for night vision',
  authors: 'A. Researcher',
  year: '2023',
  venue: 'Journal of Imaging',
  doi: '10.1234/demo',
  url: 'https://doi.org/10.1234/demo',
  abstract: 'Experiments on night road scenes show that CLAHE improves local contrast while limiting noise amplification.',
  source: 'OpenAlex',
  citations: 42,
};

test('build prompts contain claims and bounded candidates', () => {
  const search = JSON.parse(buildSearchPrompt(claims, ['low-light imaging']));
  assert.equal(search.hints[0], 'low-light imaging');
  assert.equal(search.claims[1].claim_id, 'S2');
  const prompt = JSON.parse(buildExamplePrompt([{ claim_id: 'S1', claim_text: claims[0].text, evidence_needed: '实验例子', candidates: [{ ...candidate, abstract: 'x'.repeat(2000) }] }]));
  assert.equal(prompt.claims[0].candidates[0].index, 1);
  assert.ok(prompt.claims[0].candidates[0].abstract.length <= 620);
});

test('validateSearchPlan dedupes and falls back when model misses a claim', () => {
  const plans = validateSearchPlan({
    searches: [{ claim_id: 'S1', queries: ['CLAHE example', 'CLAHE example', 'CLAHE noise'], evidence_needed: '真实实验' }],
  }, claims, [], 2);
  assert.equal(plans.length, 2);
  assert.deepEqual(plans[0].queries, ['CLAHE example', 'CLAHE noise']);
  assert.ok(plans[1].queries.length >= 1);
  assert.ok(plans[1].queries[0].includes('workflow'));
});

test('validateExampleOutput resolves real metadata and verifies excerpts', () => {
  const items = [{ claim_id: 'S1', draft_line: 2, claim_text: claims[0].text, candidates: [candidate] }];
  const result = validateExampleOutput({
    examples: [
      {
        claim_id: 'S1', needs_example: true, source_index: 1, example_type: 'empirical',
        how_it_supports: '夜间道路实验提供了实证案例。',
        evidence_excerpt: 'CLAHE improves local contrast while limiting noise amplification',
        suggested_sentence: '例如，A. Researcher（2023）报告……',
        strength: 'direct', caution: '核对实验设置。',
      },
      {
        claim_id: 'S1', needs_example: true, source_index: 1, example_type: 'application',
        how_it_supports: '伪造引用片段。', evidence_excerpt: 'this sentence does not exist',
        suggested_sentence: '...', strength: 'not-valid',
      },
      { claim_id: 'S1', needs_example: true, source_index: 9, how_it_supports: 'invalid index' },
    ],
  }, items);
  assert.equal(result[0].status, 'examples_suggested');
  assert.equal(result[0].examples.length, 2);
  assert.equal(result[0].examples[0].excerpt_verified, true);
  assert.equal(result[0].examples[0].source.title, candidate.title);
  assert.equal(result[0].examples[0].source.url, candidate.url);
  assert.equal(result[0].examples[1].excerpt_verified, false);
  assert.equal(result[0].examples[1].evidence_excerpt, '');
  assert.equal(result[0].examples[1].strength, 'uncertain');
});

test('validateExampleOutput keeps advice-only when no example recommended', () => {
  const items = [{ claim_id: 'S2', draft_line: 3, claim_text: claims[1].text, candidates: [candidate] }];
  const result = validateExampleOutput({
    examples: [{ claim_id: 'S2', needs_example: false, advice: '这是逻辑步骤说明，不需要硬塞例子。' }],
  }, items);
  assert.equal(result[0].status, 'no_example_needed_or_none_suitable');
  assert.equal(result[0].examples.length, 0);
  assert.match(result[0].advice, /不需要硬塞例子/);
});

test('suggestExamples orchestrates model planning, online search and grounded suggestions', async () => {
  let call = 0;
  const fakeLlm = {
    stream(options) {
      call += 1;
      const isSearch = options.system.includes('生成 1–2 条');
      const payload = isSearch
        ? { searches: [{ claim_id: 'S1', queries: ['CLAHE night vision example'], evidence_needed: '夜间应用/实验例子' }, { claim_id: 'S2', queries: ['workflow steps'], evidence_needed: '不需要例子' }] }
        : { examples: [
          { claim_id: 'S1', needs_example: true, source_index: 1, example_type: 'empirical', how_it_supports: '夜间道路实验说明应用价值。', evidence_excerpt: 'Experiments on night road scenes show that CLAHE improves local contrast while limiting noise amplification.', suggested_sentence: '例如，A. Researcher（2023）在夜间道路场景中验证了 CLAHE 的效果。', strength: 'direct', caution: '请核对该实验是否适用于你的场景。' },
          { claim_id: 'S2', needs_example: false, advice: '这是你方法的步骤说明，直接用逻辑表述即可，不必举外部例子。' },
        ] };
      async function* gen() {
        yield { type: 'text-delta', text: JSON.stringify(payload) };
        yield { type: 'usage', usage: { inputTokens: isSearch ? 50 : 120, outputTokens: isSearch ? 20 : 80 } };
        yield { type: 'finish', reason: { kind: 'stop' } };
      }
      return gen();
    },
  };
  const queries = [];
  const fakeSearch = async (q) => {
    queries.push(q);
    return [candidate];
  };
  const result = await suggestExamples({
    claims, llm: fakeLlm, provider: 'fake-provider', model: 'fake-model',
    maxClaims: 2, maxSources: 4, searchImpl: fakeSearch, signal: new AbortController().signal,
  });
  assert.equal(call, 2);
  assert.ok(queries.includes('CLAHE night vision example'));
  assert.equal(result.claims.length, 2);
  assert.equal(result.claims[0].status, 'examples_suggested');
  assert.equal(result.claims[0].examples[0].excerpt_verified, true);
  assert.equal(result.claims[0].examples[0].source.title, candidate.title);
  assert.match(result.claims[0].examples[0].suggested_sentence, /A\. Researcher/);
  assert.equal(result.claims[1].status, 'no_example_needed_or_none_suitable');
  assert.equal(result.total_usage.inputTokens, 170);
  assert.equal(result.total_usage.outputTokens, 100);
  assert.equal(result.usage_calls.length, 2);
});

test('suggestExamples handles no search candidates without calling second model stage', async () => {
  let count = 0;
  const fakeLlm = { stream() { count += 1; async function* gen() { yield { type: 'text-delta', text: JSON.stringify({ searches: [{ claim_id: 'S1', queries: ['unfindable query'] }] }) }; yield { type: 'finish', reason: { kind: 'stop' } }; } return gen(); } };
  const result = await suggestExamples({ claims: [claims[0]], llm: fakeLlm, provider: 'p', model: 'm', maxClaims: 1, searchImpl: async () => [], signal: new AbortController().signal });
  assert.equal(count, 1);
  assert.equal(result.claims[0].status, 'no_candidate_sources');
  assert.equal(result.claims[0].examples.length, 0);
});

test('renderExampleReport includes wording, source, excerpt verification and warnings', () => {
  const report = {
    provider: 'p', model: 'm', limit_claims: 3, total_usage: { inputTokens: 100, outputTokens: 30 },
    claims: [
      { claim_id: 'S1', draft_line: 2, claim_text: claims[0].text, status: 'examples_suggested', examples: [{ example_type: 'empirical', strength: 'direct', suggested_sentence: '例如，作者发现……', how_it_supports: '提供夜间道路实证。', source: candidate, evidence_excerpt: 'CLAHE improves local contrast', excerpt_verified: true, caution: '核对原文。' }] },
      { claim_id: 'S2', draft_line: 3, claim_text: claims[1].text, status: 'no_example_needed_or_none_suitable', advice: '逻辑步骤无需硬举例。', examples: [] },
    ],
  };
  const md = renderExampleReport(report, '/tmp/draft.md');
  assert.match(md, /v0\.4/);
  assert.match(md, /真实来源/);
  assert.match(md, /原文片段校验：已在该候选/);
  assert.match(md, /不得当作已验证事实/);
  assert.match(md, /逻辑步骤无需硬举例/);
});
