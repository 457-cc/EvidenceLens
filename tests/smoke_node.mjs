// Smoke-test the exported plugin runner without loading it into a DSH profile.
// Run: node tests/smoke_node.mjs
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runEvidenceLens } from '../index.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'tests', '.tmp', 'node_smoke');
const payload = await runEvidenceLens({
  draftPath: path.join(root, 'examples', 'drafts', 'lost_in_the_middle_claims.md'),
  sourcePaths: [path.join(root, 'examples', 'sources')],
  outDir,
  cacheDir: path.join(outDir, '.cache'),
  topK: 2,
  pythonPath: process.env.EVIDENCE_LENS_PYTHON || 'python',
});
console.log(JSON.stringify({
  ok: payload.ok,
  total_claims: payload.summary.total_claims,
  statuses: payload.claims.map((c) => `${c.id}:${c.status}`),
  report_md: payload.report_md,
}, null, 2));
