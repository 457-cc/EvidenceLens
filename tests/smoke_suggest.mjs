// Real-network smoke test for the optional citation-suggestion tool.
// Run from the project root: node tests/smoke_suggest.mjs
// Requires network access to Crossref, OpenAlex and arXiv. No API key is used.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCitationSuggestions } from '../index.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const started = Date.now();
const result = await runCitationSuggestions({
  draftPath: path.join(root, 'examples', 'drafts', 'citation_suggestions_demo.md'),
  hints: [],
  maxClaims: 3,
  maxSources: 3,
  outDir: path.join(root, 'examples', 'citation-suggestions-output'),
  signal: new AbortController().signal,
});
console.log(JSON.stringify({
  ok: result.ok,
  elapsedMs: Date.now() - started,
  summary: result.summary,
  suggestions: result.suggestions,
  report_md: result.report_md,
  report_json: result.report_json,
}, null, 2));
