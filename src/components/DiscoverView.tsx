import { useEffect, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Filter,
  Globe,
  GraduationCap,
  Library,
  Loader2,
  Search,
} from 'lucide-react';
import type { BookSearchSource, FreeBookSearchResult } from '../types/book';
import { formatBytes, pickFallbackCover } from '../types/book';

interface DiscoverViewProps {
  onImportPdfBuffer: (
    buffer: ArrayBuffer,
    meta: { title: string; author: string; source: string; sourceId: string }
  ) => Promise<void>;
  existingSourceIds: Set<string>;
}

const SOURCE_OPTIONS: Array<{
  id: BookSearchSource;
  label: string;
  icon: typeof Globe;
}> = [
  { id: 'all', label: 'Semua', icon: Globe },
  { id: 'ia', label: 'Internet Archive', icon: Library },
  { id: 'openlibrary', label: 'Open Library', icon: BookOpen },
  { id: 'arxiv', label: 'arXiv (Sains)', icon: GraduationCap },
];

const QUICK_TOPICS: Array<{ label: string; query: string; source?: BookSearchSource }> = [
  { label: 'Sastra Klasik', query: 'classic literature novel', source: 'all' },
  { label: 'Filsafat', query: 'philosophy ethics', source: 'all' },
  { label: 'Sains & Alam', query: 'astronomy science nature', source: 'all' },
  { label: 'Sejarah', query: 'world history biography', source: 'all' },
  { label: 'Indonesia', query: 'indonesia sejarah sastra', source: 'all' },
  { label: 'Jurnal & AI', query: 'artificial intelligence education', source: 'arxiv' },
];

export function DiscoverView({ onImportPdfBuffer, existingSourceIds }: DiscoverViewProps) {
  const [query, setQuery] = useState('classic literature novel');
  const [source, setSource] = useState<BookSearchSource>('all');
  const [activeTopic, setActiveTopic] = useState('Sastra Klasik');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [results, setResults] = useState<FreeBookSearchResult[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const runSearch = async (searchTerm: string, targetSource: BookSearchSource = source) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        q: searchTerm.trim(),
        source: targetSource,
      });
      const res = await fetch(`/api/books/search?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mencari buku gratis.');
      }
      setResults(Array.isArray(data.results) ? data.results : []);
      setTotal(Number(data.total || 0));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghubungi katalog buku gratis.');
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runSearch('classic literature novel', 'all');
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setActiveTopic('');
    runSearch(query, source);
  };

  const handleDownloadBook = async (book: FreeBookSearchResult) => {
    setImportingId(book.id);
    setImportError(null);
    setImportStatus(`Memeriksa file PDF untuk "${book.title}"...`);
    try {
      const resolvedId = book.downloadId || book.id;
      const sourceType = book.sourceType || 'ia';

      const resolveParams = new URLSearchParams({
        identifier: resolvedId,
        sourceType,
      });
      const resolveRes = await fetch(`/api/books/resolve-pdf?${resolveParams.toString()}`);
      const resolveData = await resolveRes.json();
      if (!resolveRes.ok || !resolveData.filename) {
        throw new Error(resolveData.error || 'File PDF langsung tidak tersedia untuk buku ini.');
      }

      const sizeHint = resolveData.size ? ` (${formatBytes(resolveData.size)})` : '';
      setImportStatus(`Mengunduh "${book.title}"${sizeHint} ke Pustaka Anda...`);

      const dlParams = new URLSearchParams({
        identifier: resolvedId,
        filename: resolveData.filename,
        sourceType,
      });
      const dlRes = await fetch(`/api/books/download?${dlParams.toString()}`);
      if (!dlRes.ok) {
        let msg = 'Gagal mengunduh file PDF.';
        try {
          const errJson = await dlRes.json();
          if (errJson.error) msg = errJson.error;
        } catch {
          // ignore
        }
        throw new Error(msg);
      }

      const buffer = await dlRes.arrayBuffer();
      await onImportPdfBuffer(buffer, {
        title: book.title,
        author: book.author,
        source: book.source,
        sourceId: book.id,
      });
      setImportStatus(`"${book.title}" sudah masuk ke Pustaka Anda.`);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Gagal menambahkan buku.');
      setImportStatus(null);
    } finally {
      setImportingId(null);
    }
  };

  const activeSourceLabel = SOURCE_OPTIONS.find((o) => o.id === source)?.label || 'Semua';

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-bold tracking-tight text-[#0b0f17] dark:text-[#f8fafc]">
            Cari Buku Gratis
          </h1>
          <p className="mt-1.5 text-base text-[#334155] dark:text-[#cbd5e1]">
            Jelajahi PDF gratis &amp; legal dari Internet Archive, Open Library, dan arXiv.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:w-72">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-[#475569] dark:text-[#cbd5e1]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari judul atau penulis..."
              className="min-h-[48px] w-full rounded-xl border-2 border-[#cbd5e1] dark:border-[#475569] bg-white dark:bg-[#18202b] pl-11 pr-3.5 py-2 text-base text-[#0b0f17] dark:text-[#f8fafc] placeholder:text-[#64748b]"
            />
          </div>

          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
            title="Pilih sumber dan topik"
            className={`inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border-2 px-3.5 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
              filtersOpen || source !== 'all'
                ? 'border-[#1e40af] dark:border-[#60a5fa] bg-[#eff6ff] dark:bg-[#1e3a8a]/35 text-[#1e40af] dark:text-[#bfdbfe]'
                : 'border-[#cbd5e1] dark:border-[#475569] bg-white dark:bg-[#18202b] text-[#0b0f17] dark:text-[#f8fafc] hover:bg-[#eef2f6] dark:hover:bg-[#243040]'
            }`}
          >
            <Filter className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline max-w-[110px] truncate">{activeSourceLabel}</span>
            {filtersOpen ? (
              <ChevronUp className="h-4 w-4 shrink-0" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0" />
            )}
          </button>

          <button
            type="submit"
            disabled={loading}
            className="min-h-[48px] rounded-xl bg-[#1e40af] hover:bg-[#1e3a8a] dark:bg-[#2563eb] dark:hover:bg-[#1d4ed8] px-5 py-2 text-sm sm:text-base font-semibold text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            Cari
          </button>
        </form>
      </div>

      {/* Collapsible grouped Source & Topic panel */}
      {filtersOpen && (
        <div className="rounded-2xl border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#18202b] p-4 space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#475569] dark:text-[#94a3b8]">
                Sumber Katalog Legal
              </p>
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[#475569] dark:text-[#cbd5e1] hover:bg-[#eef2f6] dark:hover:bg-[#243040]"
              >
                <ChevronUp className="h-3.5 w-3.5" />
                <span>Sembunyikan</span>
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {SOURCE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = source === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setSource(opt.id);
                      runSearch(query, opt.id);
                    }}
                    className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl border-2 px-3.5 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-[#1e40af] dark:border-[#60a5fa] bg-[#1e40af] dark:bg-[#2563eb] text-white'
                        : 'border-[#cbd5e1] dark:border-[#334155] bg-[#f8fafc] dark:bg-[#0f141b] text-[#1e293b] dark:text-[#e2e8f0] hover:bg-[#eef2f6] dark:hover:bg-[#243040]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-[#e2e8f0] dark:border-[#334155] space-y-2">
            <p className="text-xs font-semibold text-[#475569] dark:text-[#94a3b8]">Topik Cepat</p>
            <div className="flex flex-wrap items-center gap-2">
              {QUICK_TOPICS.map((topic) => {
                const active = activeTopic === topic.label;
                return (
                  <button
                    key={topic.label}
                    type="button"
                    onClick={() => {
                      const nextSource = topic.source || source;
                      setActiveTopic(topic.label);
                      setQuery(topic.query);
                      setSource(nextSource);
                      runSearch(topic.query, nextSource);
                    }}
                    className={`min-h-[40px] rounded-xl border-2 px-3.5 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-[#1e40af] dark:border-[#60a5fa] bg-[#1e40af] dark:bg-[#2563eb] text-white'
                        : 'border-[#cbd5e1] dark:border-[#334155] bg-[#f8fafc] dark:bg-[#0f141b] text-[#1e293b] dark:text-[#e2e8f0] hover:bg-[#eef2f6] dark:hover:bg-[#243040]'
                    }`}
                  >
                    {topic.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {importStatus && (
        <div className="flex items-center gap-3 rounded-xl border-2 border-[#60a5fa] bg-[#eff6ff] dark:bg-[#1e3a8a]/35 px-4 py-3.5 text-sm font-semibold text-[#1e3a8a] dark:text-[#bfdbfe]">
          {importingId && <Loader2 className="h-4 w-4 animate-spin shrink-0" />}
          <span>{importStatus}</span>
        </div>
      )}
      {importError && (
        <div className="rounded-xl border-2 border-[#f87171] bg-[#fef2f2] dark:bg-[#450a0a]/50 px-4 py-3.5 text-sm font-semibold text-[#991b1b] dark:text-[#fecaca]">
          {importError}
        </div>
      )}

      {error && (
        <div className="rounded-2xl border-2 border-[#f87171] bg-[#fef2f2] dark:bg-[#450a0a]/50 p-6 text-center">
          <p className="text-base font-semibold text-[#991b1b] dark:text-[#fecaca]">{error}</p>
          <button
            type="button"
            onClick={() => runSearch(query, source)}
            className="mt-4 min-h-[44px] rounded-xl bg-[#1e40af] px-5 py-2 text-sm font-semibold text-white"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {!loading && !error && total > 0 && (
        <p className="text-sm font-medium text-[#334155] dark:text-[#cbd5e1] tabular-nums">
          Menampilkan {results.length} hasil dari {activeSourceLabel} ({total.toLocaleString('id-ID')} tersedia)
        </p>
      )}

      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="flex gap-4 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#18202b] p-5 animate-pulse"
            >
              <div className="h-36 w-28 shrink-0 rounded-xl bg-[#e2e8f0] dark:bg-[#243040]" />
              <div className="flex-1 space-y-3 py-2">
                <div className="h-5 w-5/6 rounded bg-[#e2e8f0] dark:bg-[#243040]" />
                <div className="h-4 w-1/2 rounded bg-[#e2e8f0] dark:bg-[#243040]" />
                <div className="h-4 w-full rounded bg-[#e2e8f0] dark:bg-[#243040]" />
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && !error && results.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {results.map((item) => {
            const alreadySaved = existingSourceIds.has(item.id);
            const isBusy = importingId === item.id;
            const imgSrc = item.coverUrl || pickFallbackCover(item.id);

            return (
              <article
                key={item.id}
                className="flex flex-col rounded-2xl border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#18202b] p-5 gap-4 shadow-sm"
              >
                <div className="flex gap-4">
                  <div className="relative h-36 w-[102px] shrink-0 overflow-hidden rounded-xl border border-[#cbd5e1] dark:border-[#334155] bg-[#e2e8f0] dark:bg-[#0f141b]">
                    <img
                      src={imgSrc}
                      alt={`Sampul ${item.title}`}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const img = e.currentTarget;
                        const fallback = pickFallbackCover(item.id);
                        if (img.src !== window.location.origin + fallback) {
                          img.src = fallback;
                        }
                      }}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-serif text-lg font-bold leading-snug text-[#0b0f17] dark:text-[#f8fafc] line-clamp-2">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-sm font-medium text-[#334155] dark:text-[#cbd5e1] truncate">
                      {item.author}
                    </p>
                    <p className="mt-2 text-sm text-[#475569] dark:text-[#cbd5e1] tabular-nums">
                      {[
                        item.source,
                        item.year,
                        item.language,
                        item.downloads ? `${item.downloads.toLocaleString('id-ID')} unduhan` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {item.description && (
                      <p className="mt-2 text-sm text-[#334155] dark:text-[#cbd5e1] line-clamp-2 leading-relaxed">
                        {item.description}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-auto pt-3 border-t border-[#e2e8f0] dark:border-[#334155] flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => handleDownloadBook(item)}
                    disabled={isBusy || importingId !== null || alreadySaved}
                    className={`inline-flex min-h-[46px] items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap disabled:opacity-65 ${
                      alreadySaved
                        ? 'bg-[#dcfce7] dark:bg-[#052e16]/60 text-[#166534] dark:text-[#86efac]'
                        : 'bg-[#1e40af] hover:bg-[#1e3a8a] dark:bg-[#2563eb] dark:hover:bg-[#1d4ed8] text-white'
                    }`}
                  >
                    {isBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : alreadySaved ? (
                      <BookOpen className="h-4 w-4" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )}
                    <span>
                      {alreadySaved
                        ? 'Sudah di Pustaka'
                        : isBusy
                          ? 'Mengunduh...'
                          : 'Tambah ke Pustaka'}
                    </span>
                  </button>

                  <a
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-[#1e40af] dark:text-[#93c5fd] hover:underline whitespace-nowrap"
                  >
                    <span>Sumber</span>
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {!loading && !error && results.length === 0 && (
        <div className="rounded-2xl border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#18202b] px-6 py-12 text-center text-base text-[#334155] dark:text-[#cbd5e1]">
          Tidak ada hasil ditemukan di {activeSourceLabel}. Coba ubah sumber atau kata kunci.
        </div>
      )}
    </div>
  );
}
