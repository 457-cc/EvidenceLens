import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildSemanticPrompt,
  collectModelStream,
  extractModelJson,
  renderSemanticReport,
  reviewEvidenceWithModel,
  validateSemanticReviews,
} from '../semantic.js';

const claims = [
  {
    id: 'C1',
    text: 'Model performance is highest at the beginning or end.',
    status: 'likely_supported',
    status_label: '较可能支持',
    topic_coverage: 0.9,
    evidence: [{ source: 'paper.pdf', page: 1, quote: 'We observe that performance is highest at the beginning or end of context.' }],
  },
  { id: 'C2', text: 'No evidence claim.', status: 'insufficient_evidence', status_label: '证据不足', topic_coverage: 0, evidence: [] },
];

test('buildSemanticPrompt includes claims with evidence and truncates quotes', () => {
  const prompt = JSON.parse(buildSemanticPrompt(claims));
  assert.equal(prompt.claims.length, 1);
  assert.equal(prompt.claims[0].claim_id, 'C1');
  assert.equal(prompt.claims[0].evidence[0].page, 1);
  assert.ok(prompt.claims[0].evidence[0].quote.length <= 520);
});

test('extractModelJson tolerates Markdown fences and surrounding text', () => {
  assert.deepEqual(extractModelJson('```json\n{"reviews":[]}\n```'), { reviews: [] });
  assert.deepEqual(extractModelJson('Here: {"reviews":[{"claim_id":"C1"}]} done'), { reviews: [{ claim_id: 'C1' }] });
});

test('validateSemanticReviews filters invalid verdicts and verifies supporting quote', () => {
  const reviews = validateSemanticReviews({
    reviews: [
      { claim_id: 'C1', verdict: 'supported', explanation: '原文直接支持。', supporting_quote: 'performance is highest at the beginning or end', confidence: 'high' },
      { claim_id: 'C1', verdict: 'made-up', explanation: 'bad', confidence: 'high' },
      { claim_id: 'C1', verdict: 'contradicts', explanation: '伪造引用', supporting_quote: 'this quote is not in the evidence', confidence: 'low' },
      { claim_id: 'C9', verdict: 'supported', explanation: 'unknown id' },
    ],
  }, claims);
  assert.equal(reviews.length, 2);
  assert.equal(reviews[0].quote_verified, true);
  assert.equal(reviews[1].quote_verified, false);
  assert.equal(reviews[1].supporting_quote, '');
});

test('collectModelStream gathers text, usage and finish state', async () => {
  async function* chunks() {
    yield { type: 'text-delta', index: 0, text: '{"reviews":' };
    yield { type: 'text-delta', index: 0, text: '[]}' };
    yield { type: 'usage', usage: { inputTokens: 10, outputTokens: 3 } };
    yield { type: 'finish', reason: { kind: 'stop' } };
  }
  const got = await collectModelStream(chunks());
  assert.equal(got.text, '{"reviews":[]}');
  assert.equal(got.usage.outputTokens, 3);
  assert.equal(got.finishKind, 'stop');
  assert.equal(got.failureMessage, '');
});

test('reviewEvidenceWithModel uses DSH llm.stream and validates result', async () => {
  let captured;
  const fakeLlm = {
    stream(options) {
      captured = options;
      async function* gen() {
        yield { type: 'text-delta', text: JSON.stringify({ reviews: [{ claim_id: 'C1', verdict: 'supported', explanation: '模型认为直接支持。', supporting_quote: 'performance is highest at the beginning or end', confidence: 'high' }] }) };
        yield { type: 'usage', usage: { inputTokens: 120, outputTokens: 30 } };
        yield { type: 'finish', reason: { kind: 'stop' } };
      }
      return gen();
    },
  };
  const result = await reviewEvidenceWithModel({ claims, llm: fakeLlm, provider: 'test-provider', model: 'test-model', signal: new AbortController().signal });
  assert.equal(captured.provider, 'test-provider');
  assert.equal(captured.model, 'test-model');
  assert.equal(captured.temperature, 0);
  assert.equal(result.reviews.length, 1);
  assert.equal(result.reviews[0].quote_verified, true);
  assert.equal(result.usage.inputTokens, 120);
  assert.equal(result.skipped_no_evidence, 1);
});

test('renderSemanticReport includes model name, usage, reason and disclaimer', () => {
  const md = renderSemanticReport({
    provider: 'p',
    model: 'm',
    usage: { inputTokens: 12, outputTokens: 4 },
    reviews: [{ claim_id: 'C1', verdict: 'supported', explanation: '直接支持。', supporting_quote: 'performance is highest', quote_verified: true, confidence: 'high' }],
  }, claims);
  assert.match(md, /p \/ m/);
  assert.match(md, /输入 12/);
  assert.match(md, /不是事实裁决/);
  assert.match(md, /直接支持/);
});
