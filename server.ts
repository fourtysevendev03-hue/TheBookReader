import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Shared Gemini client for fast translation & summarization
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Dedicated v1beta client for Gemini 3.8 TTS
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const app = express();
app.use(express.json({ limit: '2mb' }));

// Helper to surface readable Gemini errors
function getErrorMessage(err: unknown): string {
  if (err && typeof err === 'object' && 'message' in err && typeof err.message === 'string') {
    return err.message;
  }
  return 'Terjadi kesalahan saat menghubungi layanan.';
}

// Fast multi-language translation via Gemini Interactions API
app.post('/api/translate', async (req, res) => {
  try {
    const { text, targetLanguage } = req.body ?? {};
    if (!text || typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'Teks untuk diterjemahkan tidak boleh kosong.' });
      return;
    }
    if (!targetLanguage || typeof targetLanguage !== 'string') {
      res.status(400).json({ error: 'Bahasa tujuan harus dipilih.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Layanan terjemahan belum dikonfigurasi (GEMINI_API_KEY tidak tersedia).',
      });
      return;
    }

    const clipped = text.trim().slice(0, 12000);
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: clipped,
      system_instruction:
        `You are an accurate, natural literary book translator. Translate the user's text into ${targetLanguage}. ` +
        `Preserve paragraph breaks, tone, proper nouns, and meaning faithfully. ` +
        `Return ONLY the translated text with no preamble, explanation, quotes, or markdown fencing.`,
      generation_config: { thinking_level: 'minimal' },
      store: false,
    });

    const translatedText = interaction.output_text?.trim() ?? '';
    if (!translatedText) {
      res.status(502).json({ error: 'Model tidak mengembalikan hasil terjemahan.' });
      return;
    }

    res.json({ translatedText });
  } catch (err) {
    console.error('Translate error:', err);
    res.status(500).json({ error: `Gagal menerjemahkan teks: ${getErrorMessage(err)}` });
  }
});

// Concise chapter / page summary for quick review
app.post('/api/summarize', async (req, res) => {
  try {
    const { text, targetLanguage = 'Bahasa Indonesia' } = req.body ?? {};
    if (!text || typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'Teks halaman kosong.' });
      return;
    }
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Layanan ringkasan belum dikonfigurasi (GEMINI_API_KEY tidak tersedia).',
      });
      return;
    }

    const clipped = text.trim().slice(0, 12000);
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: clipped,
      system_instruction:
        `Summarize the key ideas of this book page concisely in ${targetLanguage} in 3 to 5 clear sentences or short plain lines. No markdown headers or code blocks.`,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const summary = interaction.output_text?.trim() ?? '';
    if (!summary) {
      res.status(502).json({ error: 'Gagal membuat ringkasan halaman.' });
      return;
    }

    res.json({ summary });
  } catch (err) {
    console.error('Summarize error:', err);
    res.status(500).json({ error: `Gagal meringkas teks: ${getErrorMessage(err)}` });
  }
});

// Natural voice narration via Gemini 3.8 Flash Lite TTS (WAV audio)
app.post('/api/tts', async (req, res) => {
  try {
    const { text, language = 'id-ID', voice = 'Kore' } = req.body ?? {};
    if (!text || typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'Teks untuk dibacakan tidak boleh kosong.' });
      return;
    }
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Layanan suara AI belum tersedia (GEMINI_API_KEY tidak tersedia). Gunakan mode Suara Perangkat.',
      });
      return;
    }

    const allowedVoices = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);
    const selectedVoice = typeof voice === 'string' && allowedVoices.has(voice) ? voice : 'Kore';
    const clipped = text.trim().slice(0, 2800);

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: clipped,
          annotations: [
            {
              type: 'speech_metadata',
              style: 'Warm, calm, articulate audiobook narrator with natural pacing',
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: typeof language === 'string' ? language : 'id-ID',
            voice: selectedVoice,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: 'Layanan suara AI tidak mengembalikan audio.' });
      return;
    }

    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
    });
  } catch (err) {
    console.error('TTS error:', err);
    res.status(500).json({ error: `Gagal membuat audio suara AI: ${getErrorMessage(err)}` });
  }
});

// Safe identifier regexes for allowlisted open-access book proxies
const SAFE_IA_ID = /^[a-zA-Z0-9._-]+$/;
const SAFE_ARXIV_ID = /^[a-zA-Z0-9._-]+(?:\/[a-zA-Z0-9._-]+)?$/;
const MAX_PDF_BYTES = 60 * 1024 * 1024;

type SourceKey = 'ia' | 'openlibrary' | 'arxiv';

interface NormalizedBookResult {
  id: string;
  downloadId: string;
  title: string;
  author: string;
  year: string;
  downloads: number;
  language: string;
  description: string;
  coverUrl: string;
  sourceUrl: string;
  source: string;
  sourceType: SourceKey;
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

async function searchInternetArchive(
  query: string,
  pageNum: number,
  rows: number
): Promise<{ results: NormalizedBookResult[]; total: number }> {
  const luceneQuery = `(${query}) AND mediatype:(texts) AND format:(Text PDF)`;
  const iaUrl =
    'https://archive.org/advancedsearch.php?' +
    new URLSearchParams({
      q: luceneQuery,
      output: 'json',
      rows: String(rows),
      page: String(pageNum),
      'fl[]': 'identifier',
    }).toString() +
    '&fl[]=title&fl[]=creator&fl[]=year&fl[]=downloads&fl[]=language&fl[]=description&sort[]=downloads+desc';

  const iaRes = await fetch(iaUrl, {
    headers: { 'User-Agent': 'TheBookReader/1.0' },
    signal: AbortSignal.timeout(12000),
  });

  if (!iaRes.ok) {
    throw new Error(`Internet Archive mengembalikan status ${iaRes.status}`);
  }

  const iaData = await iaRes.json();
  const docs = Array.isArray(iaData?.response?.docs) ? iaData.response.docs : [];
  const total = Number(iaData?.response?.numFound || 0);

  const results: NormalizedBookResult[] = docs
    .map((doc: Record<string, unknown>) => {
      const id = String(doc.identifier || '').trim();
      if (!id || !SAFE_IA_ID.test(id)) return null;

      const titleRaw = doc.title;
      const creatorRaw = doc.creator;
      const langRaw = doc.language;
      const descRaw = doc.description;

      const title = Array.isArray(titleRaw) ? String(titleRaw[0] || id) : String(titleRaw || id);
      const author = Array.isArray(creatorRaw)
        ? creatorRaw.slice(0, 2).map(String).join(', ')
        : creatorRaw
          ? String(creatorRaw)
          : 'Penulis tidak diketahui';
      const language = Array.isArray(langRaw) ? String(langRaw[0] || '') : String(langRaw || '');
      const description = Array.isArray(descRaw)
        ? String(descRaw[0] || '')
        : descRaw
          ? String(descRaw)
          : '';

      return {
        id,
        downloadId: id,
        title,
        author,
        year: doc.year ? String(doc.year) : '',
        downloads: Number(doc.downloads || 0),
        language,
        description: description.replace(/<[^>]+>/g, '').slice(0, 240),
        coverUrl: `https://archive.org/services/img/${encodeURIComponent(id)}`,
        sourceUrl: `https://archive.org/details/${encodeURIComponent(id)}`,
        source: 'Internet Archive',
        sourceType: 'ia' as const,
      };
    })
    .filter((item: NormalizedBookResult | null): item is NormalizedBookResult => item !== null);

  return { results, total };
}

async function searchOpenLibrary(
  query: string,
  pageNum: number,
  rows: number
): Promise<{ results: NormalizedBookResult[]; total: number }> {
  const olUrl =
    'https://openlibrary.org/search.json?' +
    new URLSearchParams({
      q: query,
      has_fulltext: 'true',
      public_scan_b: 'true',
      limit: String(rows),
      page: String(pageNum),
      fields: 'key,title,author_name,first_publish_year,ia,cover_i,language',
    }).toString();

  const olRes = await fetch(olUrl, {
    headers: { 'User-Agent': 'TheBookReader/1.0' },
    signal: AbortSignal.timeout(12000),
  });

  if (!olRes.ok) {
    throw new Error(`Open Library mengembalikan status ${olRes.status}`);
  }

  const olData = await olRes.json();
  const docs = Array.isArray(olData?.docs) ? olData.docs : [];
  const total = Number(olData?.numFound || 0);

  const results: NormalizedBookResult[] = docs
    .map((doc: Record<string, unknown>) => {
      const iaList = Array.isArray(doc.ia) ? doc.ia.map(String) : [];
      const iaId = iaList.find((candidate) => SAFE_IA_ID.test(candidate));
      if (!iaId) return null;

      const key = String(doc.key || '').trim();
      const title = String(doc.title || iaId).trim();
      const authors = Array.isArray(doc.author_name)
        ? doc.author_name.slice(0, 2).map(String).join(', ')
        : 'Penulis tidak diketahui';
      const languages = Array.isArray(doc.language) ? String(doc.language[0] || '') : '';
      const coverId = Number(doc.cover_i || 0);

      return {
        id: `ol:${iaId}`,
        downloadId: iaId,
        title,
        author: authors,
        year: doc.first_publish_year ? String(doc.first_publish_year) : '',
        downloads: 0,
        language: languages,
        description: 'Buku pindaian publik dari Open Library (unduh PDF langsung).',
        coverUrl:
          coverId > 0
            ? `https://covers.openlibrary.org/b/id/${coverId}-M.jpg`
            : `https://archive.org/services/img/${encodeURIComponent(iaId)}`,
        sourceUrl: key
          ? `https://openlibrary.org${key}`
          : `https://archive.org/details/${encodeURIComponent(iaId)}`,
        source: 'Open Library',
        sourceType: 'openlibrary' as const,
      };
    })
    .filter((item: NormalizedBookResult | null): item is NormalizedBookResult => item !== null);

  return { results, total };
}

async function searchArxiv(
  query: string,
  pageNum: number,
  rows: number
): Promise<{ results: NormalizedBookResult[]; total: number }> {
  const start = Math.max(0, (pageNum - 1) * rows);
  const arxivUrl =
    'https://export.arxiv.org/api/query?' +
    new URLSearchParams({
      search_query: `all:${query}`,
      start: String(start),
      max_results: String(rows),
      sortBy: 'relevance',
    }).toString();

  const arxivRes = await fetch(arxivUrl, {
    headers: { 'User-Agent': 'TheBookReader/1.0' },
    signal: AbortSignal.timeout(12000),
  });

  if (!arxivRes.ok) {
    throw new Error(`arXiv mengembalikan status ${arxivRes.status}`);
  }

  const xml = await arxivRes.text();
  const totalMatch = xml.match(/<opensearch:totalResults[^>]*>(\d+)<\/opensearch:totalResults>/i);
  const total = totalMatch ? Number(totalMatch[1]) : 0;
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/gi) || [];

  const rawResults: Array<NormalizedBookResult | null> = entries.map((entry) => {
    const idRaw = extractTagText(entry, 'id');
    const idMatch = idRaw.match(/arxiv\.org\/abs\/([a-zA-Z0-9._/-]+)$/i);
    const arxivId = idMatch ? idMatch[1] : '';
    if (!arxivId || !SAFE_ARXIV_ID.test(arxivId) || arxivId.includes('..')) {
      return null;
    }

    const title = extractTagText(entry, 'title') || arxivId;
    const summary = extractTagText(entry, 'summary').slice(0, 240);
    const published = extractTagText(entry, 'published');
    const year = published ? published.slice(0, 4) : '';
    const authorMatches = Array.from(
      entry.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/gi)
    ).map((m) => decodeXmlEntities(m[1]));
    const author =
      authorMatches.length > 0 ? authorMatches.slice(0, 2).join(', ') : 'Peneliti arXiv';

    return {
      id: `arxiv:${arxivId}`,
      downloadId: arxivId,
      title,
      author,
      year,
      downloads: 0,
      language: 'eng',
      description: summary || 'Makalah & monograf ilmiah akses terbuka dari arXiv.',
      coverUrl: '',
      sourceUrl: `https://arxiv.org/abs/${arxivId}`,
      source: 'arXiv',
      sourceType: 'arxiv',
    };
  });

  const results = rawResults.filter(
    (item): item is NormalizedBookResult => item !== null
  );

  return { results, total };
}

// Search free public-domain / open-access PDF books across Internet Archive, Open Library, and arXiv
app.get('/api/books/search', async (req, res) => {
  try {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const pageNum = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
    const rawSource = typeof req.query.source === 'string' ? req.query.source.trim().toLowerCase() : 'all';
    const source: 'all' | SourceKey =
      rawSource === 'ia' || rawSource === 'openlibrary' || rawSource === 'arxiv' ? rawSource : 'all';
    const query = rawQuery || 'classic literature book';

    if (source === 'ia') {
      const data = await searchInternetArchive(query, pageNum, 18);
      res.json({ ...data, page: pageNum, query, source });
      return;
    }
    if (source === 'openlibrary') {
      const data = await searchOpenLibrary(query, pageNum, 18);
      res.json({ ...data, page: pageNum, query, source });
      return;
    }
    if (source === 'arxiv') {
      const data = await searchArxiv(query, pageNum, 18);
      res.json({ ...data, page: pageNum, query, source });
      return;
    }

    // Combined mode: query all 3 legal open-access sources in parallel and degrade gracefully
    const settled = await Promise.allSettled([
      searchInternetArchive(query, pageNum, 8),
      searchOpenLibrary(query, pageNum, 8),
      searchArxiv(query, pageNum, 6),
    ]);

    const merged: NormalizedBookResult[] = [];
    const seenDownloadIds = new Set<string>();
    let total = 0;
    let succeededCount = 0;

    for (const outcome of settled) {
      if (outcome.status === 'fulfilled') {
        succeededCount += 1;
        total += outcome.value.total;
        for (const item of outcome.value.results) {
          const dedupeKey = `${item.sourceType === 'arxiv' ? 'arxiv' : 'ia'}:${item.downloadId}`;
          if (seenDownloadIds.has(dedupeKey)) continue;
          seenDownloadIds.add(dedupeKey);
          merged.push(item);
        }
      } else {
        console.warn('Partial book source error:', outcome.reason);
      }
    }

    if (succeededCount === 0) {
      throw new Error('Semua katalog buku gratis sedang tidak dapat dihubungi.');
    }

    res.json({
      results: merged,
      total,
      page: pageNum,
      query,
      source: 'all',
    });
  } catch (err) {
    console.error('Book search error:', err);
    res.status(502).json({
      error: `Gagal mencari buku gratis saat ini: ${getErrorMessage(err)}`,
      results: [],
      total: 0,
    });
  }
});

// Resolve direct PDF metadata for Internet Archive / Open Library / arXiv
app.get('/api/books/resolve-pdf', async (req, res) => {
  try {
    const id = typeof req.query.identifier === 'string' ? req.query.identifier.trim() : '';
    const rawType = typeof req.query.sourceType === 'string' ? req.query.sourceType.trim().toLowerCase() : 'ia';
    const sourceType: SourceKey =
      rawType === 'arxiv' ? 'arxiv' : rawType === 'openlibrary' ? 'openlibrary' : 'ia';

    if (sourceType === 'arxiv') {
      if (!id || !SAFE_ARXIV_ID.test(id) || id.includes('..')) {
        res.status(400).json({ error: 'ID arXiv tidak valid.' });
        return;
      }
      res.json({
        identifier: id,
        sourceType: 'arxiv',
        filename: `${id.replace(/\//g, '_')}.pdf`,
        size: 0,
        sourceUrl: `https://arxiv.org/abs/${id}`,
      });
      return;
    }

    if (!id || !SAFE_IA_ID.test(id)) {
      res.status(400).json({ error: 'ID buku tidak valid.' });
      return;
    }

    const metaRes = await fetch(`https://archive.org/metadata/${encodeURIComponent(id)}`, {
      headers: { 'User-Agent': 'TheBookReader/1.0' },
      signal: AbortSignal.timeout(12000),
    });
    if (!metaRes.ok) {
      res.status(502).json({ error: 'Gagal membaca informasi file buku.' });
      return;
    }

    const meta = await metaRes.json();
    const files: Array<Record<string, unknown>> = Array.isArray(meta?.files) ? meta.files : [];

    const pdfCandidates = files.filter((f) => {
      const name = String(f.name || '').toLowerCase();
      return name.endsWith('.pdf') && !name.includes('_jp2');
    });

    if (pdfCandidates.length === 0) {
      res.status(404).json({ error: 'File PDF langsung tidak ditemukan untuk buku ini.' });
      return;
    }

    const chosen =
      pdfCandidates.find((f) => f.format === 'Text PDF' && f.source === 'original') ||
      pdfCandidates.find((f) => f.format === 'Text PDF') ||
      pdfCandidates.find((f) => f.source === 'original') ||
      pdfCandidates[0];

    const filename = String(chosen.name || '');
    const size = Number(chosen.size || 0);

    res.json({
      identifier: id,
      sourceType,
      filename,
      size,
      sourceUrl: `https://archive.org/details/${encodeURIComponent(id)}`,
    });
  } catch (err) {
    console.error('Resolve PDF error:', err);
    res.status(502).json({ error: `Gagal memeriksa file PDF: ${getErrorMessage(err)}` });
  }
});

// Stream PDF bytes strictly from allowlisted open-access hosts (Internet Archive or arXiv)
app.get('/api/books/download', async (req, res) => {
  try {
    const id = typeof req.query.identifier === 'string' ? req.query.identifier.trim() : '';
    const filename = typeof req.query.filename === 'string' ? req.query.filename.trim() : '';
    const rawType = typeof req.query.sourceType === 'string' ? req.query.sourceType.trim().toLowerCase() : 'ia';
    const sourceType: SourceKey =
      rawType === 'arxiv' ? 'arxiv' : rawType === 'openlibrary' ? 'openlibrary' : 'ia';

    let targetUrl = '';
    if (sourceType === 'arxiv') {
      if (!id || !SAFE_ARXIV_ID.test(id) || id.includes('..')) {
        res.status(400).json({ error: 'ID arXiv tidak valid.' });
        return;
      }
      targetUrl = `https://arxiv.org/pdf/${id}`;
    } else {
      if (!id || !SAFE_IA_ID.test(id)) {
        res.status(400).json({ error: 'ID buku tidak valid.' });
        return;
      }
      if (
        !filename ||
        filename.includes('..') ||
        filename.includes('\\') ||
        filename.startsWith('/') ||
        !filename.toLowerCase().endsWith('.pdf')
      ) {
        res.status(400).json({ error: 'Nama file PDF tidak valid.' });
        return;
      }
      const encodedPath = filename
        .split('/')
        .map((segment) => encodeURIComponent(segment))
        .join('/');
      targetUrl = `https://archive.org/download/${encodeURIComponent(id)}/${encodedPath}`;
    }

    const upstream = await fetch(targetUrl, {
      headers: { 'User-Agent': 'TheBookReader/1.0' },
      redirect: 'follow',
      signal: AbortSignal.timeout(45000),
    });

    if (!upstream.ok) {
      res.status(502).json({ error: `Gagal mengunduh PDF (status ${upstream.status}).` });
      return;
    }

    // Ensure response stays within reasonable browser IndexedDB download limits (60 MB cap)
    const contentLength = Number(upstream.headers.get('content-length') || '0');
    if (contentLength > MAX_PDF_BYTES) {
      res.status(413).json({
        error: 'Ukuran file PDF terlalu besar (> 60 MB). Silakan unduh langsung dari sumbernya.',
      });
      return;
    }

    const buffer = Buffer.from(await upstream.arrayBuffer());
    if (buffer.byteLength > MAX_PDF_BYTES) {
      res.status(413).json({
        error: 'Ukuran file PDF terlalu besar (> 60 MB). Silakan unduh langsung dari sumbernya.',
      });
      return;
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Length', String(buffer.byteLength));
    res.send(buffer);
  } catch (err) {
    console.error('Download PDF error:', err);
    res.status(502).json({ error: `Gagal mengunduh file PDF: ${getErrorMessage(err)}` });
  }
});

// Serve pdf.js font, CMap, and WASM image decoder assets for scanned & international PDFs
const pdfjsRoot = path.resolve(__dirname, 'node_modules/pdfjs-dist');
if (fs.existsSync(path.join(pdfjsRoot, 'cmaps'))) {
  app.use('/pdfjs/cmaps', express.static(path.join(pdfjsRoot, 'cmaps')));
}
if (fs.existsSync(path.join(pdfjsRoot, 'standard_fonts'))) {
  app.use('/pdfjs/standard_fonts', express.static(path.join(pdfjsRoot, 'standard_fonts')));
}
if (fs.existsSync(path.join(pdfjsRoot, 'wasm'))) {
  app.use(
    '/pdfjs/wasm',
    express.static(path.join(pdfjsRoot, 'wasm'), {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.wasm')) {
          res.setHeader('Content-Type', 'application/wasm');
        }
      },
    })
  );
}

// Mount Vite middlewares in development, or serve built dist/ in production
async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const srcAssets = path.resolve(__dirname, 'src/assets');
    if (fs.existsSync(path.join(distDir, 'src/assets'))) {
      app.use('/src/assets', express.static(path.join(distDir, 'src/assets')));
    } else if (fs.existsSync(srcAssets)) {
      app.use('/src/assets', express.static(srcAssets));
    }
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TheBookReader server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
