import test from 'node:test';
import assert from 'node:assert/strict';

import { buildReferenceExports, collectReferenceRecords, toBibTeX, toRIS } from '../references_export.js';

const report = {
  suggestions: [
    {
      claim_id: 'S1', status: 'suggestions', candidates: [
        { title: 'Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks', authors: 'Patrick Lewis', year: 2020, venue: 'NeurIPS', doi: '10.48550/arxiv.2005.11401', url: 'https://doi.org/10.48550/arxiv.2005.11401', source: 'OpenAlex' },
        { title: 'Lost in the Middle & 100% Tips_for{Models}', authors: 'Nelson F. Liu', year: 2024, venue: 'TACL', doi: '', url: 'https://example.org/paper', source: 'arXiv' },
      ],
    },
    {
      claim_id: 'S2', status: 'suggestions', candidates: [
        { title: 'RAG for Knowledge-Intensive NLP Tasks', authors: 'Patrick Lewis', year: 2020, venue: 'NeurIPS', doi: '10.48550/ARXIV.2005.11401', url: 'https://doi.org/10.48550/arxiv.2005.11401', source: 'OpenAlex' },
      ],
    },
    { claim_id: 'S3', status: 'no_candidates', candidates: [] },
  ],
};

test('collectReferenceRecords dedupes by DOI and records all suggested claim IDs', () => {
  const records = collectReferenceRecords(report);
  assert.equal(records.length, 2);
  assert.deepEqual(records[0].claims, ['S1', 'S2']);
  assert.equal(records[0].title, 'Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks');
  assert.equal(records[1].claims[0], 'S1');
});

test('toBibTeX emits one portable misc entry per unique candidate with verify note', () => {
  const bib = toBibTeX(report);
  assert.equal((bib.match(/^@misc\{/gm) || []).length, 2);
  assert.match(bib, /@misc\{lewis2020retrieval/);
  assert.match(bib, /@misc\{liu2024lost/);
  assert.match(bib, /doi = \{10\.48550\/arxiv\.2005\.11401\}/i);
  assert.match(bib, /Verify the original source before citing/);
  assert.match(bib, /Suggested for: S1, S2/);
  assert.match(bib, /Lost in the Middle \\& 100\\% Tips\\_for\\\{Models\\\}/);
});

test('toRIS emits complete generic records terminated by ER', () => {
  const ris = toRIS(report);
  assert.equal((ris.match(/^TY  - GEN/gm) || []).length, 2);
  assert.equal((ris.match(/^ER  - /gm) || []).length, 2);
  assert.match(ris, /TI  - Retrieval-Augmented Generation/);
  assert.match(ris, /AU  - Patrick Lewis/);
  assert.match(ris, /DO  - 10\.48550\/arxiv\.2005\.11401/i);
  assert.match(ris, /EvidenceLens candidate/);
  assert.match(ris, /suggested for S1, S2/);
});

test('empty reports produce honest empty exports', () => {
  const empty = { suggestions: [{ claim_id: 'S1', status: 'no_candidates', candidates: [] }] };
  assert.equal(collectReferenceRecords(empty).length, 0);
  assert.match(toBibTeX(empty), /no candidate references were found/);
  assert.equal(toRIS(empty), '');
  const files = buildReferenceExports(empty);
  assert.equal(files.count, 0);
});

test('exports full author lists when providers returned them, and normalizes arXiv DOI', () => {
  const rich = {
    suggestions: [{
      claim_id: 'S1', status: 'suggestions', candidates: [{
        title: 'A Rich Paper', authors: 'Patrick Lewis', author_list: ['Patrick Lewis', 'Ethan Perez', 'Aleksandra Piktus'],
        year: 2020, venue: 'NeurIPS', doi: '2005.11401v2', url: 'https://arxiv.org/abs/2005.11401', source: 'arXiv',
      }],
    }],
  };
  const bib = toBibTeX(rich);
  assert.match(bib, /author = \{Patrick Lewis and Ethan Perez and Aleksandra Piktus\}/);
  assert.match(bib, /doi = \{10\.48550\/arXiv\.2005\.11401\}/);
  const ris = toRIS(rich);
  assert.match(ris, /AU  - Patrick Lewis\nAU  - Ethan Perez\nAU  - Aleksandra Piktus/);
  assert.match(ris, /DO  - 10\.48550\/arXiv\.2005\.11401/);
});
