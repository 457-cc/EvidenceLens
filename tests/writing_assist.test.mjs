import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  INTEGRITY_GUARDRAIL,
  WRITING_TEMPLATES,
  extractTemplateVariables,
  listWritingTemplates,
  loadWritingTemplate,
  renderWritingTemplate,
  runWritingTemplate,
} from '../writing_assist.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('bundles all 30 upstream MIT prompt templates with metadata', async () => {
  assert.equal(WRITING_TEMPLATES.length, 30);
  assert.deepEqual(listWritingTemplates().map((t) => t.id), Array.from({ length: 30 }, (_, i) => i + 1));
  for (const meta of WRITING_TEMPLATES) {
    const { raw } = await loadWritingTemplate(meta.id);
    assert.ok(raw.length > 200, `${meta.file} should be non-empty`);
  }
  const license = await readFile(path.join(root, 'skills', 'research-writing', 'LICENSE'), 'utf8');
  assert.match(license, /MIT License/);
  assert.match(license, /research-writing-skill contributors/);
});

test('extracts and renders template variables safely', () => {
  const raw = 'A {{FIRST}} and {{SECOND}} and again {{FIRST}}.';
  assert.deepEqual(extractTemplateVariables(raw), ['FIRST', 'SECOND']);
  const out = renderWritingTemplate(raw, { FIRST: '$& $1', SECOND: '中文' });
  assert.equal(out.text, 'A $& $1 and 中文 and again $& $1.');
  assert.throws(() => renderWritingTemplate(raw, { FIRST: 'only' }), /SECOND/);
});

test('logic-check template has expected required variables', async () => {
  const { meta, raw } = await loadWritingTemplate(9);
  assert.equal(meta.title, '逻辑检查');
  const vars = extractTemplateVariables(raw);
  assert.ok(vars.includes('PAPER_CONTENT'));
  assert.ok(vars.includes('REVIEW_CRITERIA'));
});

test('runWritingTemplate uses DSH model and injects integrity guardrail', async () => {
  let captured;
  const fakeLlm = {
    stream(options) {
      captured = options;
      async function* gen() {
        yield { type: 'text-delta', text: '## 评审建议\n- 第2段存在因果跳跃。' };
        yield { type: 'usage', usage: { inputTokens: 120, outputTokens: 30 } };
        yield { type: 'finish', reason: { kind: 'stop' } };
      }
      return gen();
    },
  };
  const res = await runWritingTemplate({
    id: 9, variables: { PAPER_CONTENT: '论文内容', REVIEW_CRITERIA: '逻辑与证据' },
    llm: fakeLlm, provider: 'p', model: 'm', maxOutputTokens: 500, signal: new AbortController().signal,
  });
  assert.equal(captured.provider, 'p');
  assert.equal(captured.model, 'm');
  assert.equal(captured.maxTokens, 500);
  assert.equal(captured.system, INTEGRITY_GUARDRAIL);
  assert.match(captured.messages[0].content[0].text, /论文内容/);
  assert.doesNotMatch(captured.messages[0].content[0].text, /\{\{[A-Z_]+\}\}/);
  assert.match(res.output, /因果跳跃/);
  assert.equal(res.usage.inputTokens, 120);
  assert.equal(res.title, '逻辑检查');
  assert.equal(res.upstream.license, 'MIT');
});

test('integrity guardrail forbids fabrication and misconduct', () => {
  assert.match(INTEGRITY_GUARDRAIL, /不得编造/);
  assert.match(INTEGRITY_GUARDRAIL, /不得帮助伪造数据/);
  assert.match(INTEGRITY_GUARDRAIL, /不保证可直接投稿/);
});
