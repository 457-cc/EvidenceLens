/**
 * Export candidate references from a citation-suggestions report to
 * BibTeX and RIS. These are candidates for the user's literature manager,
 * not confirmed citations: every record carries a verify-original note.
 */
import { normalizeTitle } from './online.js';

const NEED_VERIFY = 'EvidenceLens candidate reference. Verify the original source before citing; no claim that it supports the draft sentence is implied.';

export function collectReferenceRecords(report) {
  const map = new Map();
  for (const suggestion of report?.suggestions || []) {
    if (suggestion.status !== 'suggestions') continue;
    for (const c of suggestion.candidates || []) {
      if (!c?.title) continue;
      const key = c.doi ? `doi:${String(c.doi).toLowerCase()}` : `title:${normalizeTitle(c.title)}`;
      if (!map.has(key)) {
        map.set(key, {
          title: c.title,
          authors: c.authors || '',
          author_list: Array.isArray(c.author_list) ? [...c.author_list] : [],
          year: c.year || '',
          venue: c.venue || '',
          doi: c.doi || '',
          url: c.url || (c.doi ? `https://doi.org/${c.doi}` : ''),
          source: c.source || '',
          claims: [],
        });
      }
      const rec = map.get(key);
      if (!rec.claims.includes(suggestion.claim_id)) rec.claims.push(suggestion.claim_id);
      // Fill missing fields from a duplicate record if another provider had more metadata.
      for (const field of ['authors', 'year', 'venue', 'doi', 'url', 'source']) {
        if (!rec[field] && c[field]) rec[field] = c[field];
      }
      if ((!rec.author_list || rec.author_list.length === 0) && Array.isArray(c.author_list)) rec.author_list = [...c.author_list];
    }
  }
  return [...map.values()];
}

function ascii(s) {
  return String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
}

function keyToken(s) {
  return ascii(s).replace(/[^A-Za-z0-9]/g, '').toLowerCase();
}

function makeCiteKey(record, used) {
  const nameTokens = ascii(record.authors).split(/\s+/).filter(Boolean);
  const family = keyToken(nameTokens[nameTokens.length - 1] || 'ref') || 'ref';
  const year = String(record.year || '').match(/\d{4}/)?.[0] || 'nd';
  const titleWord = ascii(String(record.title).split(/\s+/).find((w) => keyToken(w).length >= 4) || '');
  let base = `${family}${year}${keyToken(titleWord)}`.slice(0, 40);
  if (!base) base = 'evidence';
  let key = base;
  let n = 1;
  while (used.has(key)) key = `${base}_${++n}`;
  used.add(key);
  return key;
}

const BIB_ESCAPE = {
  '\\': '\\textbackslash{}', '&': '\\&', '%': '\\%', '$': '\\$', '#': '\\#',
  '_': '\\_', '{': '\\{', '}': '\\}', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}',
};

function bibValue(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().replace(/[\\&%$#_{}~^]/g, (ch) => BIB_ESCAPE[ch]);
}

function exportedDoi(rec) {
  const doi = String(rec.doi || '').trim();
  if (rec.source === 'arXiv' && /^\d{4}\.\d{4,5}(v\d+)?$/.test(doi)) return `10.48550/arXiv.${doi.replace(/v\d+$/i, '')}`;
  return doi;
}

export function toBibTeX(report) {
  const records = collectReferenceRecords(report);
  if (!records.length) return '% EvidenceLens: no candidate references were found.\n';
  const used = new Set();
  const blocks = [
    '% EvidenceLens candidate references — exported from citation suggestions.',
    '% IMPORTANT: candidates are keyword-related leads. Verify each source before citing.',
    '',
  ];
  for (const rec of records) {
    const key = makeCiteKey(rec, used);
    const doi = exportedDoi(rec);
    const authorField = (rec.author_list && rec.author_list.length ? rec.author_list : (rec.authors ? [rec.authors] : [])).join(' and ');
    const fields = [
      ['title', bibValue(rec.title)],
      authorField ? ['author', bibValue(authorField)] : null,
      rec.year ? ['year', bibValue(rec.year)] : null,
      rec.venue ? ['howpublished', bibValue(rec.venue)] : null,
      doi ? ['doi', bibValue(doi)] : null,
      rec.url ? ['url', bibValue(rec.url)] : null,
      ['note', bibValue(`${NEED_VERIFY} Suggested for: ${rec.claims.join(', ') || '—'}.`)],
    ].filter(Boolean);
    blocks.push(`@misc{${key},`);
    blocks.push(...fields.map(([name, value], i) => `  ${name} = {${value}}${i === fields.length - 1 ? '' : ','}`));
    blocks.push('}', '');
  }
  return blocks.join('\n');
}

export function toRIS(report) {
  const records = collectReferenceRecords(report);
  if (!records.length) return '';
  const blocks = [];
  for (const rec of records) {
    const lines = ['TY  - GEN', `TI  - ${rec.title}`];
    const authorNames = rec.author_list && rec.author_list.length ? rec.author_list : (rec.authors ? [rec.authors] : []);
    for (const author of authorNames) lines.push(`AU  - ${author}`);
    if (rec.year) lines.push(`PY  - ${rec.year}`);
    if (rec.venue) lines.push(`T2  - ${rec.venue}`);
    const doi = exportedDoi(rec);
    if (doi) lines.push(`DO  - ${doi}`);
    if (rec.url) lines.push(`UR  - ${rec.url}`);
    lines.push(`KW  - EvidenceLens candidate; suggested for ${rec.claims.join(', ') || '—'}`);
    lines.push(`N1  - ${NEED_VERIFY}`);
    lines.push('ER  - ', '');
    blocks.push(lines.join('\n'));
  }
  return blocks.join('\n');
}

export function buildReferenceExports(report) {
  const records = collectReferenceRecords(report);
  return { count: records.length, bibtex: toBibTeX(report), ris: toRIS(report) };
}
