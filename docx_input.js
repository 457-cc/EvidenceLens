/**
 * Read a Word .docx draft through the plugin's configured Python + python-docx.
 * Returns normalized text so the existing sentence/claim extractors can be reused.
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PLUGIN_ROOT = path.dirname(fileURLToPath(import.meta.url));
const MAX_CAPTURE_BYTES = 32 * 1024 * 1024;

export function runDocxText({ docxPath, pythonPath, signal }) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(pythonPath, ['-m', 'evidence_lens.docx_text', '--input', docxPath], {
        cwd: PLUGIN_ROOT,
        env: { ...process.env, PYTHONPATH: PLUGIN_ROOT, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
        windowsHide: true,
        signal,
      });
    } catch (error) {
      reject(new Error(`无法启动 .docx 读取器：${error.message}`));
      return;
    }
    let stdout = '';
    let stderr = '';
    let captured = 0;
    let settled = false;
    const fail = (error) => { if (!settled) { settled = true; reject(error); } };
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      captured += Buffer.byteLength(chunk, 'utf8');
      if (captured > MAX_CAPTURE_BYTES) { child.kill(); fail(new Error('Word 草稿提取结果超过 32 MiB 上限。')); return; }
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => { if (stderr.length < 4000) stderr += chunk; });
    child.on('error', (error) => {
      if (error?.name === 'AbortError') fail(error);
      else if (error?.code === 'ENOENT') fail(new Error(`找不到 Python 引擎 "${pythonPath}"；请运行安装脚本或配置 DSH_EVIDENCE_LENS_PYTHON。`));
      else fail(new Error(`.docx 读取器启动失败：${error.message}`));
    });
    child.on('close', (code) => {
      if (settled) return;
      let payload;
      try { payload = JSON.parse(stdout.trim()); }
      catch { fail(new Error(`读取 .docx 失败（退出码 ${code}）。${stderr.trim().slice(0, 500) || stdout.trim().slice(0, 500)}`)); return; }
      if (code !== 0 || !payload?.ok) { fail(new Error(payload?.error || stderr.trim().slice(0, 800) || '读取 .docx 失败')); return; }
      settled = true;
      resolve(payload.text || '');
    });
  });
}
