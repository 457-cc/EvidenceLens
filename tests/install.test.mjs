import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { candidatePythonExecutables, inject, resolvePythonExecutable } from '../index.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('bundle patch is portable and contains no machine-specific pythonPath', () => {
  const patch = readFileSync(path.join(root, 'cordis.patch.yml'), 'utf8');
  const activeConfig = patch.split(/\r?\n/).filter((line) => !line.trimStart().startsWith('#')).join('\n');
  assert.doesNotMatch(activeConfig, /pythonPath:/);
  assert.doesNotMatch(patch, /C:\/Users\/|C:\\Users\\/);
  assert.match(patch, /auto-detected/i);
});

test('Python auto-detection includes explicit override and DSH bundled runtime', () => {
  const list = candidatePythonExecutables({ pythonPath: '/custom/python' });
  assert.equal(list[0], '/custom/python');
  const expectedBundled = process.platform === 'win32'
    ? path.join(os.homedir(), '.dsh', 'dsh-runtimes', 'dsh-primary-runtime', 'dependencies', 'python', 'python.exe')
    : path.join(os.homedir(), '.dsh', 'dsh-runtimes', 'dsh-primary-runtime', 'dependencies', 'python', 'bin', 'python3');
  assert.ok(list.includes(expectedBundled));
  assert.ok(list.includes('python3'));
  assert.ok(list.includes('python'));
});

test('resolver finds a Python with pypdf on this DSH machine', { skip: process.env.CI === '1' }, () => {
  const chosen = resolvePythonExecutable({});
  assert.equal(chosen.verified, true, `no pypdf-capable Python found; tried ${chosen.tried.join(', ')}`);
  assert.ok(existsSync(chosen.executable) || !chosen.executable.includes(path.sep));
});

test('installer files are self-contained and avoid hard-coded user names', () => {
  const win = readFileSync(path.join(root, 'install-windows.cmd'), 'utf8');
  const unix = readFileSync(path.join(root, 'install-macos-linux.sh'), 'utf8');
  const doc = readFileSync(path.join(root, 'INSTALL.md'), 'utf8');
  for (const text of [win, unix]) {
    assert.match(text, /dsh-runtimes/);
    assert.match(text, /import pypdf/);
    assert.match(text, /pip install -r requirements\.txt/);
    assert.doesNotMatch(text, /Lenovo|Users\\Lenovo|Users\/Lenovo/);
  }
  assert.match(win, /--no-pause/);
  assert.match(doc, /不用再手改|不需要.*pythonPath|不用.*路径/i);
  assert.match(doc, /Add plugin|添加插件/);
});

test('v0.8 removes the DSH version gate and only hard-injects tools', () => {
  const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(Object.hasOwn(pkg, 'engines'), false);
  assert.equal(Object.hasOwn(pkg, 'peerDependencies'), false);
  assert.deepEqual(inject, ['tools']);
  const source = readFileSync(path.join(root, 'index.js'), 'utf8');
  assert.match(source, /getService\(ctx, 'llm'\)|getService\(ctx, 'workingDirectory'\)/);
  assert.doesNotMatch(source, /ctx\.workingDirectory\.ensure/);
  assert.doesNotMatch(source, /llm: ctx\.llm/);
});
