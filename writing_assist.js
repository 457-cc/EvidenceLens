/**
 * v0.6: adapter for the MIT-licensed alfonso0512/research-writing-skill.
 *
 * The upstream prompt library is vendored unmodified under
 * skills/research-writing/. This module only loads/renders its templates and
 * optionally runs one through the user's configured DSH model, with an added
 * research-integrity guardrail.
 */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectModelStream } from './semantic.js';

const PLUGIN_ROOT = path.dirname(fileURLToPath(import.meta.url));
const SKILL_ROOT = path.join(PLUGIN_ROOT, 'skills', 'research-writing');
const PROMPTS_ROOT = path.join(SKILL_ROOT, 'references', 'prompts');

export const UPSTREAM = {
  repository: 'https://github.com/alfonso0512/research-writing-skill',
  commit: '71ccc6a126547304bbb0af122e58becc4cda2a9c',
  version: '3.0.0',
  license: 'MIT',
};

export const WRITING_TEMPLATES = [
  { id: 1, file: '01-zh2en.md', title: '中译英', stage: '翻译润色', use: '中文草稿翻译为英文论文表达' },
  { id: 2, file: '02-en2zh.md', title: '英译中', stage: '翻译润色', use: '英文论文翻译为中文' },
  { id: 3, file: '03-zh-polish.md', title: '中文润色', stage: '润色优化', use: '优化中文学术表达' },
  { id: 4, file: '04-en-shorten.md', title: '英文缩写', stage: '润色优化', use: '压缩英文文本、控制字数' },
  { id: 5, file: '05-en-expand.md', title: '英文扩写', stage: '润色优化', use: '强化逻辑连接、扩展论证' },
  { id: 6, file: '06-en-polish.md', title: '英文润色', stage: '润色优化', use: '按目标期刊要求润色英文' },
  { id: 7, file: '07-zh-deai.md', title: '中文去 AI 味', stage: '风格修改', use: '改善模板化表达、让中文更自然（不用于规避检测）' },
  { id: 8, file: '08-en-deai.md', title: '英文去 AI 味', stage: '风格修改', use: '改善模板化英文表达（不用于规避检测）' },
  { id: 9, file: '09-logic-check.md', title: '逻辑检查', stage: '检查', use: '排查论证漏洞、因果跳跃、结论超出证据等问题' },
  { id: 10, file: '10-abbrev-check.md', title: '缩写检查', stage: '检查', use: '按目标期刊规范检查缩写' },
  { id: 11, file: '11-architecture-diagram.md', title: '绘制架构图', stage: '图表', use: '根据方法描述设计系统架构图' },
  { id: 12, file: '12-chart-recommend.md', title: '实验图推荐', stage: '图表', use: '依据数据或目的推荐图表类型' },
  { id: 13, file: '13-figure-caption.md', title: '图片标题说明', stage: '图表', use: '生成 Figure 标题与说明' },
  { id: 14, file: '14-table-caption.md', title: '表格标题说明', stage: '图表', use: '生成 Table 标题与说明' },
  { id: 15, file: '15-experiment-analysis.md', title: '实验结果分析', stage: '结果分析', use: '把真实实验数据写成分析段落' },
  { id: 16, file: '16-simulate-reviewer.md', title: '模拟审稿人', stage: '审稿', use: '模拟严格但建设性的审稿意见' },
  { id: 17, file: '17-ai-tool-select.md', title: 'AI 写作工具选择', stage: '工具', use: '按写作任务推荐辅助工具' },
  { id: 18, file: '18-lit-summary.md', title: '文献总结与笔记', stage: '文献调研', use: '把论文内容提取成结构化阅读笔记' },
  { id: 19, file: '19-lit-compare.md', title: '文献对比分析', stage: '文献调研', use: '多篇论文对比，用于 Related Work' },
  { id: 20, file: '20-research-gap.md', title: '找研究空白', stage: '文献调研', use: '从综述中识别 Research Gap' },
  { id: 21, file: '21-outline-gen.md', title: '论文大纲生成', stage: '大纲', use: '从研究内容规划论文结构' },
  { id: 22, file: '22-section-expand.md', title: '章节内容扩展', stage: '初稿', use: '把要点扩展成章节内容' },
  { id: 23, file: '23-abstract.md', title: '摘要写作', stage: '初稿', use: '撰写或改进 Abstract' },
  { id: 24, file: '24-introduction.md', title: '引言写作', stage: '初稿', use: '撰写 Introduction' },
  { id: 25, file: '25-method.md', title: '方法章节写作', stage: '初稿', use: '清晰描述技术方法' },
  { id: 26, file: '26-rebuttal.md', title: '回复审稿人', stage: '投稿回复', use: '针对审稿意见起草 Rebuttal' },
  { id: 27, file: '27-cover-letter.md', title: 'Cover Letter', stage: '投稿回复', use: '撰写投稿信' },
  { id: 28, file: '28-grant-proposal.md', title: '基金申请书', stage: '基金申请', use: '基于前期工作与研究想法准备基金申请材料' },
  { id: 29, file: '29-research-proposal.md', title: '研究计划', stage: '基金申请', use: '撰写研究计划 / Proposal' },
  { id: 30, file: '30-academic-talk.md', title: '学术演讲 PPT', stage: '展示', use: '设计学术报告 / 组会汇报结构' },
];

export const INTEGRITY_GUARDRAIL = [
  '你是严谨的科研写作助手，正在使用 EvidenceLens 内置的 research-writing-skill 模板。',
  '必须遵守科研诚信底线：',
  '1. 不得编造论文、引用、作者、DOI、实验数据、统计结果或“已有研究表明”的来源；缺失的真实内容用[需补充真实数据/引用]标注。',
  '2. 只能基于用户提供的真实材料进行表达、组织、检查或提出修改建议；不确定之处要明确说不确定。',
  '3. 不得帮助伪造数据、规避查重/AI检测、学术不端或代写后冒充独立完成。可以改善清晰度、逻辑和语言风格。',
  '4. AI 输出是修改建议/草稿，不保证可直接投稿；用户需核实事实与引用并对最终内容负责。',
].join('\n');

export function listWritingTemplates() {
  return WRITING_TEMPLATES.map((t) => ({ ...t }));
}

function metaFor(id) {
  const meta = WRITING_TEMPLATES.find((t) => t.id === id);
  if (!meta) throw new Error(`research-writing 模板编号必须是 1–30，收到：${id}`);
  return meta;
}

export async function loadWritingTemplate(id) {
  const meta = metaFor(Number(id));
  const file = path.join(PROMPTS_ROOT, meta.file);
  const raw = await readFile(file, 'utf8');
  return { meta, raw };
}

export function extractTemplateVariables(text) {
  return [...new Set([...String(text || '').matchAll(/\{\{([A-Z0-9_]+)\}\}/g)].map((m) => m[1]))];
}

export function renderWritingTemplate(raw, variables = {}) {
  const names = extractTemplateVariables(raw);
  const missing = names.filter((name) => typeof variables[name] !== 'string' || variables[name].trim() === '');
  if (missing.length) throw new Error(`模板缺少必填变量：${missing.join(', ')}`);
  let rendered = String(raw);
  for (const name of names) {
    const value = variables[name];
    rendered = rendered.replaceAll(`{{${name}}}`, () => value);
  }
  return { text: rendered, variables: names };
}

export async function runWritingTemplate({ id, variables, llm, provider, model, maxOutputTokens = 2400, signal }) {
  const { meta, raw } = await loadWritingTemplate(id);
  const { text: rendered, variables: names } = renderWritingTemplate(raw, variables);
  if (!llm || typeof llm.stream !== 'function') throw new Error('当前环境没有可用的 DSH 模型服务');
  const chunks = llm.stream({
    provider,
    model,
    system: INTEGRITY_GUARDRAIL,
    messages: [{ role: 'user', content: [{ type: 'text', text: rendered }] }],
    temperature: 0.3,
    maxTokens: maxOutputTokens,
    signal,
  });
  const collected = await collectModelStream(chunks);
  if (collected.failureMessage) throw new Error(`模型调用失败：${collected.failureMessage}`);
  return {
    prompt_id: meta.id,
    title: meta.title,
    rendered_prompt: rendered,
    variables: names,
    output: collected.text.trim(),
    usage: collected.usage,
    finish_reason: collected.finishKind,
    provider,
    model,
    upstream: UPSTREAM,
  };
}
