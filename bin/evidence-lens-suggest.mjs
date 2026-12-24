#!/usr/bin/env node
/**
 * Portable CLI for EvidenceLens v0.2+ online citation suggestions.
 * Works outside DeepSeek Harness with Node 18+ (built-in fetch).
 *
 * Usage:
 *   node bin/evidence-lens-suggest.mjs --draft draft.md --online --max-claims 3 --max-sources 3
 */
import path from 'node:path';
import { runCitationSuggestions } from '../index.js';

function parseArgs(argv) {
  const out = { online: false, maxClaims: 3, maxSources: 3, hints: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--online') out.online = true;
    else if (a === '--draft') out.draft = argv[++i];
    else if (a === '--out-dir') out.outDir = argv[++i];
    else if (a === '--max-claims') out.maxClaims = Number(argv[++i]);
    else if (a === '--max-sources') out.maxSources = Number(argv[++i]);
    else if (a === '--hint') out.hints.push(argv[++i]);
    else if (a === '--help' || a === '-h') out.help = true;
    else throw new Error(`未知参数：${a}`);
  }
  return out;
}

const help = '用法：node bin/evidence-lens-suggest.mjs --draft <草稿.md> --online [--max-claims 3] [--max-sources 3] [--hint 领域词] [--out-dir 目录]';

try {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.draft) {
    console.log(help);
    process.exit(args.help ? 0 : 1);
  }
  if (!args.online) {
    console.error('联网默认关闭：请显式加 --online 才会访问 Crossref/OpenAlex/arXiv。');
    process.exit(2);
  }
  if (!Number.isInteger(args.maxClaims) || args.maxClaims < 1 || args.maxClaims > 50) throw new Error('--max-claims 需为 1–50 整数');
  if (!Number.isInteger(args.maxSources) || args.maxSources < 1 || args.maxSources > 10) throw new Error('--max-sources 需为 1–10 整数');
  const cwd = process.cwd();
  const draftPath = path.resolve(cwd, args.draft);
  const outDir = args.outDir ? path.resolve(cwd, args.outDir) : path.join(cwd, 'evidence-reports', path.basename(args.draft, path.extname(args.draft)));
  const started = Date.now();
  const result = await runCitationSuggestions({
    draftPath, hints: args.hints, maxClaims: args.maxClaims, maxSources: args.maxSources, outDir,
    signal: new AbortController().signal,
  });
  console.log(`EvidenceLens 引用建议完成：${result.summary.total_claims} 句，${result.summary.with_suggestions} 句有候选（${((Date.now() - started) / 1000).toFixed(1)} 秒）`);
  for (const s of result.suggestions) {
    console.log(`${s.status === 'suggestions' ? '▸' : '·'} ${s.claim_id}｜第${s.draft_line}行｜${s.status === 'suggestions' ? `候选 ${s.candidate_count} 篇｜${s.top_title}` : '未找到候选'}｜${s.claim_text.slice(0, 60)}`);
  }
  console.log(`报告：${result.report_md}`);
  console.log(`JSON：${result.report_json}`);
  console.log('提醒：候选只是关键词相关的线索，不代表论文真的支持原句；引用前请打开原文确认。');
} catch (error) {
  console.error(`EvidenceLens 建议失败：${error.message}`);
  process.exit(1);
}
