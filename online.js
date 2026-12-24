/**
 * Online scholarly-source lookup for EvidenceLens.
 *
 * This module only searches and returns metadata (and abstracts when available).
 * It never claims that a retrieved paper supports a specific sentence; that
 * judgement belongs to the human, and the local verification engine can check
 * full text when the user supplies a PDF.
 */

const USER_AGENT = 'EvidenceLens/0.2 (DeepSeek Harness plugin)';

export function normalizeTitle(title) {
  return String(title || '')
    .replace(/\s+/g, ' ')
    .replace(/[^a-z0-9\u4e00-\u9fff]+/gi, ' ')
    .trim()
    .toLowerCase();
}

function authorName(first) {
  if (!first) return '';
  if (typeof first === 'string') return first;
  if (first.family) return first.given ? `${first.given} ${first.family}` : first.family;
  if (first.name) return first.name;
  if (first.author && first.author.name) return first.author.name;
  return '';
}

function allAuthors(authors) {
  const list = Array.isArray(authors) ? authors : [];
  return list.map(authorName).filter(Boolean);
}

function firstAuthor(authors) {
  return allAuthors(authors)[0] || '';
}

function yearFrom(issued) {
  if (!issued) return '';
  if (Array.isArray(issued)) {
    const found = issued.find((p) => p && p['date-parts'] && p['date-parts'][0] && p['date-parts'][0][0]);
    return found ? String(found['date-parts'][0][0]) : '';
  }
  if (issued['date-parts'] && issued['date-parts'][0] && issued['date-parts'][0][0]) {
    return String(issued['date-parts'][0][0]);
  }
  return '';
}

function plainAbstract(abstract) {
  if (!abstract) return '';
  // Crossref returns JATS XML for abstracts. Strip tags but keep word boundaries.
  const text = String(abstract)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/<[^>]+>/g, ' ');
  return text.replace(/\s+/g, ' ').trim();
}

export function parseCrossref(item) {
  if (!item) return null;
  const title = Array.isArray(item.title) ? item.title[0] : item.title;
  if (!title) return null;
  const authorList = allAuthors(item.author);
  return {
    title,
    authors: authorList[0] || '',
    author_list: authorList,
    year: yearFrom(item.issued),
    venue: item['container-title'] && item['container-title'][0] ? item['container-title'][0] : '',
    doi: item.DOI || '',
    url: item.URL || (item.DOI ? `https://doi.org/${item.DOI}` : ''),
    abstract: plainAbstract(item.abstract),
    source: 'Crossref',
    citations: Number(item['is-referenced-by-count'] || 0),
  };
}

function abstractFromInverted(inverted) {
  if (!inverted || typeof inverted !== 'object') return '';
  const entries = Object.entries(inverted).map(([word, positions]) => [word, positions]);
  const flat = [];
  for (const [word, positions] of entries) {
    for (const pos of positions || []) flat.push([pos, word]);
  }
  flat.sort((a, b) => a[0] - b[0]);
  return flat.map(([, w]) => w).join(' ').replace(/\s+/g, ' ').trim();
}

export function parseOpenAlex(item) {
  if (!item) return null;
  const title = item.display_name || item.title;
  if (!title) return null;
  const authors = (item.authorships || []).map((a) => a.author && a.author.display_name).filter(Boolean);
  return {
    title,
    authors: authors[0] || '',
    author_list: authors,
    year: item.publication_year ? String(item.publication_year) : '',
    venue: item.primary_location && item.primary_location.source && item.primary_location.source.display_name
      ? item.primary_location.source.display_name
      : '',
    doi: item.doi ? item.doi.replace(/^https?:\/\/doi\.org\//, '') : '',
    url: item.doi || (item.open_access && item.open_access.oa_url) || '',
    abstract: abstractFromInverted(item.abstract_inverted_index),
    source: 'OpenAlex',
    citations: Number(item.cited_by_count || 0),
  };
}

function decodeXml(s) {
  return String(s || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function xmlTag(xml, tag) {
  const match = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`));
  return match ? decodeXml(match[1]).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : '';
}

export function parseArxivAtom(xml, max) {
  const entries = [];
  const entryRe = /<entry>([\s\S]*?)<\/entry>/g;
  let m;
  while ((m = entryRe.exec(xml)) && entries.length < max) {
    const entry = m[1];
    const title = xmlTag(entry, 'title');
    if (!title) continue;
    const id = xmlTag(entry, 'id');
    const authorNames = [...entry.matchAll(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/g)]
      .map((match) => decodeXml(match[1]).replace(/\s+/g, ' ').trim()).filter(Boolean);
    entries.push({
      title,
      authors: xmlTag(entry, 'name'),
      author_list: authorNames,
      year: (xmlTag(entry, 'published').match(/^\d{4}/) || [''])[0],
      venue: 'arXiv',
      doi: id.includes('arxiv.org/abs/') ? id.replace(/^.*arxiv\.org\/abs\//, '').replace(/v\d+$/, '') : '',
      url: id,
      abstract: xmlTag(entry, 'summary'),
      source: 'arXiv',
      citations: 0,
    });
  }
  return entries;
}

function dedupe(candidates) {
  const byTitle = new Map();
  for (const c of candidates) {
    if (!c || !c.title) continue;
    const titleKey = normalizeTitle(c.title);
    if (!titleKey) continue;
    const previous = byTitle.get(titleKey);
    if (!previous) {
      byTitle.set(titleKey, c);
      continue;
    }
    // Same title across providers/versions: keep the record with stronger citation signal.
    if ((c.citations || 0) > (previous.citations || 0)) byTitle.set(titleKey, c);
  }
  return [...byTitle.values()];
}

async function fetchJson(url, fetchImpl, signal) {
  const res = await fetchImpl(url, { headers: { 'User-Agent': USER_AGENT }, signal });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function fetchText(url, fetchImpl, signal) {
  const res = await fetchImpl(url, { headers: { 'User-Agent': USER_AGENT }, signal });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

/**
 * Search three public scholarly sources for one query. `fetchImpl` defaults to
 * global fetch and can be injected by tests.
 */
export async function searchSources(query, { max = 5, fetchImpl = globalThis.fetch, signal } = {}) {
  const q = encodeURIComponent(String(query || '').trim());
  if (!q) return [];
  const crossrefUrl = `https://api.crossref.org/works?query=${q}&rows=${max}&select=title,author,container-title,DOI,URL,issued,abstract`;
  const openalexUrl = `https://api.openalex.org/works?search=${q}&per-page=${max}`;
  const arxivTerms = String(query || '')
    .split(/\s+/)
    .map((t) => t.replace(/[^A-Za-z0-9\u4e00-\u9fff]/g, ''))
    .filter(Boolean)
    .slice(0, 8)
    .map((t) => `all:${encodeURIComponent(t)}`)
    .join('+AND+');
  const arxivUrl = `https://export.arxiv.org/api/query?search_query=${arxivTerms}&start=0&max_results=${max}`;

  const [crossref, openalex, arxiv] = await Promise.allSettled([
    fetchJson(crossrefUrl, fetchImpl, signal).then((j) => (j.message?.items || []).map(parseCrossref).filter(Boolean)),
    fetchJson(openalexUrl, fetchImpl, signal).then((j) => (j.results || []).map(parseOpenAlex).filter(Boolean)),
    fetchText(arxivUrl, fetchImpl, signal).then((text) => parseArxivAtom(text, max)),
  ]);

  const gathered = [];
  for (const result of [crossref, openalex, arxiv]) {
    if (result.status === 'fulfilled') gathered.push(...result.value);
  }
  return dedupe(gathered);
}
