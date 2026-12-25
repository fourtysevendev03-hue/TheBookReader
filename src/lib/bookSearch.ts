import type { BookSearchSource, FreeBookSearchResult } from '../types/book';
import { isNativeCapacitorApp } from './firebaseAuth';

const SAFE_IA_ID = /^[a-zA-Z0-9._-]+$/;
const SAFE_ARXIV_ID = /^[a-zA-Z0-9._-]+(?:\/[a-zA-Z0-9._-]+)?$/;
const MAX_PDF_BYTES = 60 * 1024 * 1024;

interface CapacitorHttpPlugin {
  get: (options: {
    url: string;
    headers?: Record<string, string>;
    responseType?: 'text' | 'json' | 'arraybuffer' | 'blob';
  }) => Promise<{
    status: number;
    data: unknown;
    headers?: Record<string, string>;
  }>;
}

function getCapacitorHttp(): CapacitorHttpPlugin | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window & {
    Capacitor?: { Plugins?: { CapacitorHttp?: CapacitorHttpPlugin } };
  };
  return win.Capacitor?.Plugins?.CapacitorHttp || null;
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const cleaned = base64.replace(/\s+/g, '');
  const binary = window.atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function isJsonResponse(res: Response): boolean {
  const ct = res.headers.get('content-type') || '';
  return ct.toLowerCase().includes('application/json');
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTagText(xml: string, tagName: string): string {
  const match = xml.match(new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)</${tagName}>`, 'i'));
  return match ? decodeXmlEntities(match[1]) : '';
}

export interface SearchBooksOutput {
  results: FreeBookSearchResult[];
  total: number;
}

async function directSearchInternetArchive(
  query: string,
  rows: number
): Promise<SearchBooksOutput> {
  const luceneQuery = `(${query}) AND mediatype:(texts) AND format:(Text PDF)`;
  const iaUrl =
    'https://archive.org/advancedsearch.php?' +
    new URLSearchParams({
      q: luceneQuery,
      output: 'json',
      rows: String(rows),
      page: '1',
      'fl[]': 'identifier',
    }).toString() +
    '&fl[]=title&fl[]=creator&fl[]=year&fl[]=downloads&fl[]=language&fl[]=description&sort[]=downloads+desc';

  const res = await fetch(iaUrl);
  if (!res.ok) throw new Error(`Internet Archive error (${res.status})`);
  const data = await res.json();
  const docs = Array.isArray(data?.response?.docs) ? data.response.docs : [];
  const total = Number(data?.response?.numFound || 0);

  const results: FreeBookSearchResult[] = docs
    .map((doc: Record<string, unknown>): FreeBookSearchResult | null => {
      const id = String(doc.identifier || '').trim();
      if (!id || !SAFE_IA_ID.test(id)) return null;
      const titleRaw = doc.title;
      const creatorRaw = doc.creator;
      const langRaw = doc.language;
      const descRaw = doc.description;
      return {
        id,
        downloadId: id,
        title: Array.isArray(titleRaw) ? String(titleRaw[0] || id) : String(titleRaw || id),
        author: Array.isArray(creatorRaw)
          ? creatorRaw.slice(0, 2).map(String).join(', ')
          : creatorRaw
            ? String(creatorRaw)
            : 'Penulis tidak diketahui',
        year: doc.year ? String(doc.year) : '',
        downloads: Number(doc.downloads || 0),
        language: Array.isArray(langRaw) ? String(langRaw[0] || '') : String(langRaw || ''),
        description: (Array.isArray(descRaw) ? String(descRaw[0] || '') : String(descRaw || ''))
          .replace(/<[^>]+>/g, '')
          .slice(0, 240),
        coverUrl: `https://archive.org/services/img/${encodeURIComponent(id)}`,
        sourceUrl: `https://archive.org/details/${encodeURIComponent(id)}`,
        source: 'Internet Archive',
        sourceType: 'ia',
      };
    })
    .filter((x: FreeBookSearchResult | null): x is FreeBookSearchResult => x !== null);

  return { results, total };
}

async function directSearchOpenLibrary(
  query: string,
  rows: number
): Promise<SearchBooksOutput> {
  const olUrl =
    'https://openlibrary.org/search.json?' +
    new URLSearchParams({
      q: query,
      has_fulltext: 'true',
      public_scan_b: 'true',
      limit: String(rows),
      fields: 'key,title,author_name,first_publish_year,ia,cover_i,language',
    }).toString();

  const res = await fetch(olUrl);
  if (!res.ok) throw new Error(`Open Library error (${res.status})`);
  const data = await res.json();
  const docs = Array.isArray(data?.docs) ? data.docs : [];
  const total = Number(data?.numFound || 0);

  const results: FreeBookSearchResult[] = docs
    .map((doc: Record<string, unknown>): FreeBookSearchResult | null => {
      const iaList = Array.isArray(doc.ia) ? doc.ia.map(String) : [];
      const iaId = iaList.find((candidate) => SAFE_IA_ID.test(candidate));
      if (!iaId) return null;
      const key = String(doc.key || '').trim();
      const coverId = Number(doc.cover_i || 0);
      return {
        id: `ol:${iaId}`,
        downloadId: iaId,
        title: String(doc.title || iaId).trim(),
        author: Array.isArray(doc.author_name)
          ? doc.author_name.slice(0, 2).map(String).join(', ')
          : 'Penulis tidak diketahui',
        year: doc.first_publish_year ? String(doc.first_publish_year) : '',
        downloads: 0,
        language: Array.isArray(doc.language) ? String(doc.language[0] || '') : '',
        description: 'Buku pindaian publik dari Open Library (unduh PDF langsung).',
        coverUrl:
          coverId > 0
            ? `https://covers.openlibrary.org/b/id/${coverId}-M.jpg`
            : `https://archive.org/services/img/${encodeURIComponent(iaId)}`,
        sourceUrl: key
          ? `https://openlibrary.org${key}`
          : `https://archive.org/details/${encodeURIComponent(iaId)}`,
        source: 'Open Library',
        sourceType: 'openlibrary',
      };
    })
    .filter((x: FreeBookSearchResult | null): x is FreeBookSearchResult => x !== null);

  return { results, total };
}

async function directSearchArxiv(query: string, rows: number): Promise<SearchBooksOutput> {
  const capHttp = getCapacitorHttp();
  if (!capHttp) {
    throw new Error('Pencarian arXiv langsung memerlukan server backend atau aplikasi Android.');
  }
  const arxivUrl =
    'https://export.arxiv.org/api/query?' +
    new URLSearchParams({
      search_query: `all:${query}`,
      start: '0',
      max_results: String(rows),
      sortBy: 'relevance',
    }).toString();

  const res = await capHttp.get({
    url: arxivUrl,
    headers: { 'User-Agent': 'TheBookReader/1.0' },
    responseType: 'text',
  });
  if (res.status < 200 || res.status >= 300 || typeof res.data !== 'string') {
    throw new Error(`arXiv error (${res.status})`);
  }

  const xml = res.data;
  const totalMatch = xml.match(/<opensearch:totalResults[^>]*>(\d+)<\/opensearch:totalResults>/i);
  const total = totalMatch ? Number(totalMatch[1]) : 0;
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/gi) || [];

  const results: FreeBookSearchResult[] = entries
    .map((entry): FreeBookSearchResult | null => {
      const idRaw = extractTagText(entry, 'id');
      const idMatch = idRaw.match(/arxiv\.org\/abs\/([a-zA-Z0-9._/-]+)$/i);
      const arxivId = idMatch ? idMatch[1] : '';
      if (!arxivId || !SAFE_ARXIV_ID.test(arxivId) || arxivId.includes('..')) return null;

      const published = extractTagText(entry, 'published');
      const authors = Array.from(entry.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/gi)).map((m) =>
        decodeXmlEntities(m[1])
      );

      return {
        id: `arxiv:${arxivId}`,
        downloadId: arxivId,
        title: extractTagText(entry, 'title') || arxivId,
        author: authors.length > 0 ? authors.slice(0, 2).join(', ') : 'Peneliti arXiv',
        year: published ? published.slice(0, 4) : '',
        downloads: 0,
        language: 'eng',
        description:
          extractTagText(entry, 'summary').slice(0, 240) ||
          'Makalah & monograf ilmiah akses terbuka dari arXiv.',
        coverUrl: '',
        sourceUrl: `https://arxiv.org/abs/${arxivId}`,
        source: 'arXiv',
        sourceType: 'arxiv',
      };
    })
    .filter((x): x is FreeBookSearchResult => x !== null);

  return { results, total };
}

async function directSearchBooks(
  query: string,
  source: BookSearchSource
): Promise<SearchBooksOutput> {
  const cleanQuery = query.trim() || 'classic literature book';

  if (source === 'ia') return directSearchInternetArchive(cleanQuery, 18);
  if (source === 'openlibrary') return directSearchOpenLibrary(cleanQuery, 18);
  if (source === 'arxiv') return directSearchArxiv(cleanQuery, 18);

  const settled = await Promise.allSettled([
    directSearchInternetArchive(cleanQuery, 10),
    directSearchOpenLibrary(cleanQuery, 10),
    directSearchArxiv(cleanQuery, 6),
  ]);

  const merged: FreeBookSearchResult[] = [];
  const seen = new Set<string>();
  let total = 0;
  let okCount = 0;

  for (const outcome of settled) {
    if (outcome.status === 'fulfilled') {
      okCount += 1;
      total += outcome.value.total;
      for (const item of outcome.value.results) {
        const key = `${item.sourceType === 'arxiv' ? 'arxiv' : 'ia'}:${item.downloadId || item.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(item);
      }
    }
  }

  if (okCount === 0) {
    throw new Error('Tidak dapat terhubung ke katalog buku gratis. Periksa koneksi internet Anda.');
  }
  return { results: merged, total };
}

export async function searchFreeBooks(
  query: string,
  source: BookSearchSource
): Promise<SearchBooksOutput> {
  const cleanQuery = query.trim() || 'classic literature book';

  // In standalone APK (no local Express backend), call public open-access APIs directly
  if (isNativeCapacitorApp()) {
    return directSearchBooks(cleanQuery, source);
  }

  // On web, prefer our Express proxy; fall back to direct CORS APIs if served statically
  try {
    const params = new URLSearchParams({ q: cleanQuery, source });
    const res = await fetch(`/api/books/search?${params.toString()}`);
    if (isJsonResponse(res)) {
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mencari buku gratis.');
      }
      return {
        results: Array.isArray(data.results) ? data.results : [],
        total: Number(data.total || 0),
      };
    }
  } catch (err) {
    // Only rethrow explicit backend error messages, otherwise try direct CORS search
    if (err instanceof Error && !err.message.includes('JSON')) {
      throw err;
    }
  }

  return directSearchBooks(cleanQuery, source);
}

export async function resolveAndDownloadBookPdf(
  book: FreeBookSearchResult,
  onStatus?: (msg: string) => void
): Promise<ArrayBuffer> {
  const resolvedId = book.downloadId || book.id;
  const sourceType = book.sourceType || 'ia';

  // Web proxy path (skipped in native APK where no Express server runs)
  if (!isNativeCapacitorApp()) {
    try {
      const resolveParams = new URLSearchParams({ identifier: resolvedId, sourceType });
      const resolveRes = await fetch(`/api/books/resolve-pdf?${resolveParams.toString()}`);
      if (isJsonResponse(resolveRes)) {
        const resolveData = await resolveRes.json();
        if (!resolveRes.ok || !resolveData.filename) {
          throw new Error(resolveData.error || 'File PDF langsung tidak tersedia untuk buku ini.');
        }

        onStatus?.(`Mengunduh "${book.title}" ke Pustaka Anda...`);
        const dlParams = new URLSearchParams({
          identifier: resolvedId,
          filename: resolveData.filename,
          sourceType,
        });
        const dlRes = await fetch(`/api/books/download?${dlParams.toString()}`);
        if (!dlRes.ok) {
          let msg = 'Gagal mengunduh file PDF.';
          if (isJsonResponse(dlRes)) {
            const errJson = await dlRes.json();
            if (errJson.error) msg = errJson.error;
          }
          throw new Error(msg);
        }
        return dlRes.arrayBuffer();
      }
    } catch (err) {
      if (err instanceof Error && !err.message.includes('JSON')) {
        throw err;
      }
    }
  }

  // Direct download path (used inside Capacitor Android APK via native HTTP or fetch)
  let pdfUrl = '';
  if (sourceType === 'arxiv') {
    if (!SAFE_ARXIV_ID.test(resolvedId) || resolvedId.includes('..')) {
      throw new Error('ID arXiv tidak valid.');
    }
    pdfUrl = `https://arxiv.org/pdf/${resolvedId}`;
  } else {
    if (!SAFE_IA_ID.test(resolvedId)) {
      throw new Error('ID buku tidak valid.');
    }
    const metaRes = await fetch(`https://archive.org/metadata/${encodeURIComponent(resolvedId)}`);
    if (!metaRes.ok) {
      throw new Error('Gagal membaca informasi file buku dari Internet Archive.');
    }
    const meta = await metaRes.json();
    const files: Array<Record<string, unknown>> = Array.isArray(meta?.files) ? meta.files : [];
    const candidates = files.filter((f) => {
      const name = String(f.name || '').toLowerCase();
      return name.endsWith('.pdf') && !name.includes('_jp2');
    });
    if (candidates.length === 0) {
      throw new Error('File PDF langsung tidak ditemukan untuk buku ini.');
    }
    const chosen =
      candidates.find((f) => f.format === 'Text PDF' && f.source === 'original') ||
      candidates.find((f) => f.format === 'Text PDF') ||
      candidates.find((f) => f.source === 'original') ||
      candidates[0];
    const filename = String(chosen.name || '');
    const size = Number(chosen.size || 0);
    if (size > MAX_PDF_BYTES) {
      throw new Error('Ukuran file PDF terlalu besar (> 60 MB). Silakan unduh lewat tombol Sumber.');
    }
    const encodedPath = filename
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    pdfUrl = `https://archive.org/download/${encodeURIComponent(resolvedId)}/${encodedPath}`;
  }

  onStatus?.(`Mengunduh "${book.title}" ke Pustaka Anda...`);

  const capHttp = getCapacitorHttp();
  if (capHttp) {
    const res = await capHttp.get({
      url: pdfUrl,
      headers: { 'User-Agent': 'TheBookReader/1.0' },
      responseType: 'arraybuffer',
    });
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`Gagal mengunduh file PDF (status ${res.status}).`);
    }
    if (typeof res.data === 'string') {
      const buf = base64ToArrayBuffer(res.data);
      if (buf.byteLength > MAX_PDF_BYTES) {
        throw new Error('Ukuran file PDF terlalu besar (> 60 MB).');
      }
      return buf;
    }
    throw new Error('Format file PDF tidak dikenali. Silakan unduh lewat tombol Sumber.');
  }

  const dlRes = await fetch(pdfUrl);
  if (!dlRes.ok) {
    throw new Error('Gagal mengunduh PDF langsung. Gunakan tombol Sumber untuk mengunduh manual.');
  }
  const buf = await dlRes.arrayBuffer();
  if (buf.byteLength > MAX_PDF_BYTES) {
    throw new Error('Ukuran file PDF terlalu besar (> 60 MB).');
  }
  return buf;
}
