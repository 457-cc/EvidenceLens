/**
 * Node → Python bridge for editable PPTX export.
 * Deterministic layout only; no model/network is used by the renderer.
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PLUGIN_ROOT = path.dirname(fileURLToPath(import.meta.url));
const MAX_CAPTURE_BYTES = 2 * 1024 * 1024;

export function runPptxExport({ markdownPath, outputPath, pythonPath, theme = 'academic-blue', title, signal }) {
  return new Promise((resolve, reject) => {
    const args = ['-m', 'evidence_lens.pptx_export', '--input', markdownPath, '--output', outputPath, '--theme', theme];
    if (title) args.push('--title', title);
    let child;
    try {
      child = spawn(pythonPath, args, {
        cwd: PLUGIN_ROOT,
        env: { ...process.env, PYTHONPATH: PLUGIN_ROOT, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
        windowsHide: true,
        signal,
      });
    } catch (error) {
      reject(new Error(`无法启动 PPTX 导出引擎：${error.message}`));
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
      if (captured > MAX_CAPTURE_BYTES) { child.kill(); fail(new Error('PPTX 导出输出超过 2 MiB 上限。')); return; }
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => { if (Buffer.byteLength(stderr, 'utf8') < MAX_CAPTURE_BYTES) stderr += chunk; });
    child.on('error', (error) => {
      if (error?.name === 'AbortError') fail(error);
      else if (error?.code === 'ENOENT') fail(new Error(`找不到 Python 引擎 "${pythonPath}"；请运行安装脚本或配置 DSH_EVIDENCE_LENS_PYTHON。`));
      else fail(new Error(`PPTX 导出引擎启动失败：${error.message}`));
    });
    child.on('close', (code) => {
      if (settled) return;
      let payload;
      try { payload = JSON.parse(stdout.trim()); }
      catch { fail(new Error(`PPTX 导出返回了无法解析的输出（退出码 ${code}）。${stderr.trim().slice(0, 600) || stdout.trim().slice(0, 600)}`)); return; }
      if (code !== 0 || !payload?.ok) { fail(new Error(payload?.error || stderr.trim().slice(0, 1200) || `PPTX 导出失败（退出码 ${code}）。`)); return; }
      settled = true;
      resolve(payload);
    });
  });
}
