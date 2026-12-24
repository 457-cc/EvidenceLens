import test from 'node:test';
import assert from 'node:assert/strict';

import {
  parseCrossref,
  parseOpenAlex,
  parseArxivAtom,
  searchSources,
} from '../online.js';
import {
  buildQuery,
  buildSuggestion,
  extractClaims,
  renderCitationReport,
  scoreCandidate,
} from '../suggest.js';

test('extractClaims ignores headings, quotes, code and splits sentences', () => {
  const text = [
    '# 标题',
    '> 说明',
    '- First claim is here. Second claim is also here.',
    '2. 第三个中文主张需要引用。',
    '```python',
    'secret = 1',
    '```',
  ].join('\n');
  const claims = extractClaims(text);
  assert.equal(claims.length, 3);
  assert.match(claims[0].text, /^First claim/);
  assert.equal(claims[2].line, 4);
});

test('buildQuery prefixes hints and strips citation markers', () => {
  const q = buildQuery('RAG reduces hallucination [12].', ['retrieval-augmented generation']);
  assert.match(q, /^retrieval-augmented generation/);
  assert.match(q, /RAG reduces hallucination/);
  assert.doesNotMatch(q, /\[12\]/);
});

test('scoreCandidate rewards shared topic terms', () => {
  const claim = 'Low-light image enhancement using CLAHE preserves details.';
  const good = { title: 'CLAHE based low-light enhancement', abstract: 'preserves image details with contrast limited equalization' };
  const bad = { title: 'A survey of quantum error correction', abstract: 'logical qubits and surface codes' };
  assert.ok(scoreCandidate(claim, good).overlap > scoreCandidate(claim, bad).overlap);
});

test('buildSuggestion ranks and annotates candidates', () => {
  const claim = { id: 'S1', line: 3, text: '低照度图像增强可以提升暗区可见性。' };
  const candidates = [
    { title: 'Low-light enhancement via CLAHE', authors: 'A. Author', year: '2022', abstract: '低照度图像 增强 暗区 可见性' },
    { title: 'Unrelated topic', authors: 'B. Writer', year: '2019', abstract: 'nothing shared' },
  ];
  const suggestion = buildSuggestion(claim, candidates, { max: 3 });
  assert.equal(suggestion.status, 'suggestions');
  assert.equal(suggestion.candidates.length, 2);
  assert.ok(suggestion.candidates[0].overlap >= suggestion.candidates[1].overlap);
  assert.match(suggestion.candidates[0].annotation, /Low-light enhancement via CLAHE/);
});

test('parseCrossref extracts title, author, year, DOI and strips JATS abstract', () => {
  const item = {
    title: ['A Study of X'],
    author: [{ family: 'Li', given: 'Wei' }],
    issued: { 'date-parts': [[2021, 3, 5]] },
    'container-title': ['Journal of Tests'],
    DOI: '10.1234/example',
    URL: 'https://example.org/x',
    abstract: '&lt;jats:p&gt;We study &lt;jats:italic&gt;X&lt;/jats:italic&gt; and find results.&lt;/jats:p&gt;',
  };
  const c = parseCrossref(item);
  assert.equal(c.title, 'A Study of X');
  assert.equal(c.authors, 'Wei Li');
  assert.equal(c.year, '2021');
  assert.equal(c.doi, '10.1234/example');
  assert.match(c.abstract, /We study X and find results/);
});

test('parseOpenAlex reconstructs abstract from inverted index', () => {
  const item = {
    display_name: 'Open work',
    authorships: [{ author: { display_name: 'Jane Doe' } }],
    publication_year: 2020,
    doi: 'https://doi.org/10.1/2',
    abstract_inverted_index: { hello: [1], world: [0] },
  };
  const c = parseOpenAlex(item);
  assert.equal(c.title, 'Open work');
  assert.equal(c.authors, 'Jane Doe');
  assert.equal(c.year, '2020');
  assert.equal(c.doi, '10.1/2');
  assert.equal(c.abstract, 'world hello');
});

test('parseArxivAtom extracts entries from Atom XML', () => {
  const xml = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <title>ArXiv Paper Title</title>
    <id>http://arxiv.org/abs/2307.03172v3</id>
    <published>2023-07-13T00:00:00Z</published>
    <name>Nelson Liu</name>
    <summary>We analyze long contexts.</summary>
  </entry>
</feed>`;
  const entries = parseArxivAtom(xml, 5);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].title, 'ArXiv Paper Title');
  assert.equal(entries[0].year, '2023');
  assert.equal(entries[0].doi, '2307.03172');
  assert.match(entries[0].abstract, /long contexts/);
});

test('searchSources dedupes across providers and tolerates one failure', async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    if (url.includes('crossref')) {
      return {
        ok: true,
        json: async () => ({ message: { items: [{ title: ['Shared Title'], DOI: '10.1/dup', issued: { 'date-parts': [[2020]] }, author: [] }] } }),
      };
    }
    if (url.includes('openalex')) {
      return {
        ok: true,
        json: async () => ({ results: [{ display_name: 'Shared Title', doi: 'https://doi.org/10.1/dup', publication_year: 2020 }] }),
      };
    }
    throw new Error('arxiv unavailable');
  };
  const results = await searchSources('shared topic', { max: 3, fetchImpl });
  assert.equal(results.length, 1);
  assert.equal(results[0].doi, '10.1/dup');
  assert.equal(calls.length, 3);
});

test('renderCitationReport includes the honesty disclaimer', () => {
  const report = {
    draft: '/tmp/draft.md',
    generated_at: '2026-12-22T00:00:00.000Z',
    limit_claims: 8,
    limit_sources: 5,
    suggestions: [
      { claim_id: 'S1', draft_line: 2, claim_text: 'A claim.', status: 'suggestions', candidates: [{ title: 'T', authors: 'A', year: '2022', overlap: 0.5, matched_terms: ['claim'], annotation: 'note', venue: '', doi: '', url: '', abstract: '' }] },
      { claim_id: 'S2', draft_line: 3, claim_text: 'No result.', status: 'no_candidates', candidates: [] },
    ],
  };
  const md = renderCitationReport(report);
  assert.match(md, /可能相关/);
  assert.match(md, /未找到候选/);
  assert.match(md, /打开原文确认/);
});
