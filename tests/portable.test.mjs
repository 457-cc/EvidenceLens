import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('portable SKILL.md has frontmatter, four modes and honesty rules', () => {
  const skill = readFileSync(path.join(root, 'skills', 'evidence-lens', 'SKILL.md'), 'utf8');
  assert.match(skill, /^---\nname: evidence-lens\n/);
  assert.match(skill, /description: .*Never fabricate citations/);
  for (const term of ['本地证据核验', '联网补引用与注释建议', '语义复核', '举例/论据建议', '不能编造文献', '提示词辅助模式', 'DSH']) {
    assert.ok(skill.includes(term), `SKILL.md should mention ${term}`);
  }
  assert.match(skill, /不能假装运行过引擎|不能伪造具体文献引用/);
});

test('portable doc states compatibility boundaries rather than overclaiming', () => {
  const doc = readFileSync(path.join(root, 'docs', 'PORTABLE_SKILLS.md'), 'utf8');
  for (const tool of ['Claude Code', 'OpenCode', 'ChatGPT', 'Cursor', 'Cherry Studio', 'Markdown']) {
    assert.ok(doc.includes(tool), `doc should list ${tool}`);
  }
  assert.match(doc, /没有在这些第三方产品内逐一做端到端实测/);
});

test('portable CLI --help works and refuses implicit online without --online', () => {
  const cli = path.join(root, 'bin', 'evidence-lens-suggest.mjs');
  const help = spawnSync(process.execPath, [cli, '--help'], { cwd: root, encoding: 'utf8' });
  assert.equal(help.status, 0);
  assert.match(help.stdout, /--draft/);
  assert.match(help.stdout, /--online/);
  const refused = spawnSync(process.execPath, [cli, '--draft', 'x.md', '--max-claims', '1'], { cwd: root, encoding: 'utf8' });
  assert.equal(refused.status, 2);
  assert.match(refused.stderr, /联网默认关闭/);
});
