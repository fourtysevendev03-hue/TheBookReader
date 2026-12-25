import { useMemo, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudUpload,
  Filter,
  Folder,
  Heart,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import type { BookRecord } from '../types/book';
import { formatBytes, formatRelativeDate, pickFallbackCover } from '../types/book';

interface LibraryViewProps {
  books: BookRecord[];
  collections: string[];
  isLoading: boolean;
  isUploading: boolean;
  onAddPdfClick: () => void;
  onDropPdfFiles: (files: FileList) => void;
  onOpenBook: (book: BookRecord) => void;
  onEditBook: (book: BookRecord) => void;
  onDeleteBook: (book: BookRecord) => void;
  onBackupToDrive: (book: BookRecord) => void;
  onToggleFavorite: (book: BookRecord) => void;
  onCreateCollection: (name: string) => void;
  onGoDiscover: () => void;
  onGoCloud: () => void;
  backingUpId: string | null;
}

export function LibraryView({
  books,
  collections,
  isLoading,
  isUploading,
  onAddPdfClick,
  onDropPdfFiles,
  onOpenBook,
  onEditBook,
  onDeleteBook,
  onBackupToDrive,
  onToggleFavorite,
  onCreateCollection,
  onGoDiscover,
  onGoCloud,
  backingUpId,
}: LibraryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<string>('Semua');
  const [isDragging, setIsDragging] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [showNewCollection, setShowNewCollection] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState('');
  const [expandedBookId, setExpandedBookId] = useState<string | null>(null);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return books.filter((book) => {
      if (activeFilter === 'Favorit' && !book.isFavorite) return false;
      if (activeFilter === 'Berpenanda' && book.bookmarks.length === 0) return false;
      if (
        activeFilter !== 'Semua' &&
        activeFilter !== 'Favorit' &&
        activeFilter !== 'Berpenanda' &&
        book.collection !== activeFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        book.title.toLowerCase().includes(q) ||
        book.author.toLowerCase().includes(q) ||
        book.collection.toLowerCase().includes(q)
      );
    });
  }, [books, searchQuery, activeFilter]);

  const shelfCollections = useMemo(
    () => collections.filter((c) => c !== 'Favorit'),
    [collections]
  );

  const quickFilters = [
    { id: 'Semua', label: 'Semua', icon: BookOpen },
    { id: 'Favorit', label: 'Favorit', icon: Heart },
    { id: 'Berpenanda', label: 'Berpenanda', icon: Bookmark },
  ];

  const handleAddCollection = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newCollectionName.trim();
    if (!cleaned) return;
    onCreateCollection(cleaned);
    setActiveFilter(cleaned);
    setNewCollectionName('');
    setShowNewCollection(false);
  };

  // Spotlight most recently read book when viewing the full library without search
  const showResumeSpotlight =
    !isLoading && books.length > 0 && activeFilter === 'Semua' && !searchQuery.trim();
  const latestBook = showResumeSpotlight ? books[0] : null;
  const latestPct =
    latestBook && latestBook.totalPages > 0
      ? Math.min(100, Math.round((latestBook.currentPage / latestBook.totalPages) * 100))
      : 0;

  return (
    <div
      className="space-y-8"
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDragging) setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          onDropPdfFiles(e.dataTransfer.files);
        }
      }}
    >
      {isDragging && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#1e40af]/15 backdrop-blur-[2px] p-6 pointer-events-none">
          <div className="rounded-2xl border-2 border-dashed border-[#1e40af] bg-white dark:bg-[#18202b] px-10 py-8 text-center shadow-xl">
            <Upload className="mx-auto h-10 w-10 text-[#1e40af] dark:text-[#93c5fd]" />
            <p className="mt-3 font-serif text-xl font-bold text-[#0b0f17] dark:text-[#f8fafc]">
              Lepaskan file PDF di sini
            </p>
            <p className="mt-1 text-base text-[#334155] dark:text-[#cbd5e1]">
              Buku akan otomatis ditambahkan ke Pustaka Anda.
            </p>
          </div>
        </div>
      )}

      {/* Spotlight: Continue Last Read Book */}
      {latestBook && (
        <section
          aria-label="Lanjutkan buku terakhir"
          className="rounded-2xl border-2 border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#18202b] p-5 sm:p-6 shadow-sm"
        >
          <p className="text-sm font-semibold text-[#1e40af] dark:text-[#93c5fd] mb-4">
            Lanjutkan Terakhir
          </p>
          <div className="flex flex-col sm:flex-row gap-5 sm:items-center">
            <button
              type="button"
              onClick={() => onOpenBook(latestBook)}
              className="h-40 w-[112px] shrink-0 overflow-hidden rounded-xl border border-[#cbd5e1] dark:border-[#334155] bg-[#e2e8f0] dark:bg-[#0f141b] self-start sm:self-center"
              aria-label={`Lanjutkan membaca ${latestBook.title}`}
            >
              <img
                src={
                  latestBook.coverDataUrl ||
                  latestBook.fallbackCover ||
                  pickFallbackCover(latestBook.id)
                }
                alt={`Sampul buku ${latestBook.title}`}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </button>

            <div className="min-w-0 flex-1 space-y-2.5">
              <h2 className="font-serif text-2xl font-bold leading-tight text-[#0b0f17] dark:text-[#f8fafc]">
                {latestBook.title}
              </h2>
              <p className="text-base font-medium text-[#334155] dark:text-[#cbd5e1]">
                {latestBook.author} · Terakhir dibaca {formatRelativeDate(latestBook.lastReadAt)}
              </p>

              <div className="pt-1 space-y-1.5 max-w-xl">
                <div className="flex items-center justify-between text-sm font-semibold text-[#1e293b] dark:text-[#e2e8f0] tabular-nums">
                  <span>
                    Halaman {latestBook.currentPage} dari {latestBook.totalPages}
                  </span>
                  <span>{latestPct}% selesai</span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-[#e2e8f0] dark:bg-[#0f141b]">
                  <div
                    className="h-full rounded-full bg-[#1e40af] dark:bg-[#60a5fa]"
                    style={{ width: `${latestPct}%` }}
                  />
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onOpenBook(latestBook)}
                  className="inline-flex min-h-[50px] items-center justify-center gap-2.5 rounded-xl bg-[#1e40af] hover:bg-[#1e3a8a] dark:bg-[#2563eb] dark:hover:bg-[#1d4ed8] px-7 py-3 text-base font-semibold text-white transition-colors"
                >
                  <BookOpen className="h-5 w-5" />
                  <span>Lanjutkan Membaca</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Search & Heading */}
      <div className="flex flex-col gap-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="font-serif text-3xl font-bold tracking-tight text-[#0b0f17] dark:text-[#f8fafc]">
              Pustaka Buku Saya
            </h1>
            <p className="mt-1.5 text-base text-[#334155] dark:text-[#cbd5e1] tabular-nums">
              {books.length === 0
                ? 'Pilih tombol Tambah PDF untuk mulai membaca.'
                : `${books.length} buku tersimpan · ${books.reduce((s, b) => s + b.bookmarks.length, 0)} penanda halaman`}
            </p>
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto">
            <div className="relative flex-1 md:w-80">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-[#475569] dark:text-[#cbd5e1]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul atau penulis..."
                className="min-h-[48px] w-full rounded-xl border-2 border-[#cbd5e1] dark:border-[#475569] bg-white dark:bg-[#18202b] pl-11 pr-4 py-2 text-base text-[#0b0f17] dark:text-[#f8fafc] placeholder:text-[#64748b] dark:placeholder:text-[#94a3b8]"
              />
            </div>

            <button
              type="button"
              onClick={() => setFiltersOpen((v) => !v)}
              aria-expanded={filtersOpen}
              className={`inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 px-3.5 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                filtersOpen || activeFilter !== 'Semua'
                  ? 'border-[#1e40af] dark:border-[#60a5fa] bg-[#eff6ff] dark:bg-[#1e3a8a]/35 text-[#1e40af] dark:text-[#bfdbfe]'
                  : 'border-[#cbd5e1] dark:border-[#475569] bg-white dark:bg-[#18202b] text-[#0b0f17] dark:text-[#f8fafc] hover:bg-[#eef2f6] dark:hover:bg-[#243040]'
              }`}
              title="Tampilkan atau sembunyikan kategori rak"
            >
              <Filter className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline max-w-[120px] truncate">
                {activeFilter === 'Semua' ? 'Kategori' : activeFilter}
              </span>
              {filtersOpen ? (
                <ChevronUp className="h-4 w-4 shrink-0" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0" />
              )}
            </button>
          </div>
        </div>

        {/* Collapsible Grouped Category & Shelf Filter Panel */}
        {filtersOpen && (
          <div className="rounded-2xl border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#18202b] p-4 space-y-4">
            {/* Group 1: Quick Filters */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#475569] dark:text-[#94a3b8]">
                  Filter Cepat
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
                {quickFilters.map((item) => {
                  const Icon = item.icon;
                  const active = activeFilter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveFilter(item.id)}
                      className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 border-2 ${
                        active
                          ? 'border-[#1e40af] dark:border-[#60a5fa] bg-[#1e40af] dark:bg-[#2563eb] text-white'
                          : 'border-[#cbd5e1] dark:border-[#334155] bg-[#f8fafc] dark:bg-[#0f141b] text-[#1e293b] dark:text-[#e2e8f0] hover:bg-[#eef2f6] dark:hover:bg-[#243040]'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Group 2: Shelves / Collections */}
            <div className="pt-3 border-t border-[#e2e8f0] dark:border-[#334155] space-y-2">
              <p className="text-xs font-semibold text-[#475569] dark:text-[#94a3b8]">
                Rak Buku
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {shelfCollections.map((tab) => {
                  const active = activeFilter === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setActiveFilter(tab)}
                      className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 border-2 ${
                        active
                          ? 'border-[#1e40af] dark:border-[#60a5fa] bg-[#1e40af] dark:bg-[#2563eb] text-white'
                          : 'border-[#cbd5e1] dark:border-[#334155] bg-[#f8fafc] dark:bg-[#0f141b] text-[#1e293b] dark:text-[#e2e8f0] hover:bg-[#eef2f6] dark:hover:bg-[#243040]'
                      }`}
                    >
                      <Folder className="h-4 w-4 shrink-0" />
                      <span>{tab}</span>
                    </button>
                  );
                })}

                {!showNewCollection ? (
                  <button
                    type="button"
                    onClick={() => setShowNewCollection(true)}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border-2 border-dashed border-[#94a3b8] dark:border-[#475569] px-3.5 py-2 text-sm font-semibold text-[#1e293b] dark:text-[#e2e8f0] hover:border-[#1e40af] dark:hover:border-[#60a5fa] transition-colors whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Rak Baru</span>
                  </button>
                ) : (
                  <form onSubmit={handleAddCollection} className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      autoFocus
                      value={newCollectionName}
                      onChange={(e) => setNewCollectionName(e.target.value)}
                      placeholder="Nama rak baru..."
                      className="min-h-[42px] w-44 rounded-xl border-2 border-[#1e40af] bg-white dark:bg-[#0f141b] px-3 py-1.5 text-sm text-[#0b0f17] dark:text-[#f8fafc]"
                    />
                    <button
                      type="submit"
                      className="min-h-[42px] rounded-xl bg-[#1e40af] dark:bg-[#2563eb] px-3.5 py-1.5 text-sm font-semibold text-white whitespace-nowrap"
                    >
                      Simpan
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowNewCollection(false);
                        setNewCollectionName('');
                      }}
                      className="min-h-[42px] rounded-xl px-3 py-1.5 text-sm font-semibold text-[#334155] dark:text-[#cbd5e1] hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      Batal
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Loading skeleton */}
      {isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#18202b] p-5 space-y-4 animate-pulse"
            >
              <div className="flex gap-4">
                <div className="h-36 w-28 rounded-xl bg-[#e2e8f0] dark:bg-[#243040]" />
                <div className="flex-1 space-y-3 py-2">
                  <div className="h-5 w-4/5 rounded bg-[#e2e8f0] dark:bg-[#243040]" />
                  <div className="h-4 w-1/2 rounded bg-[#e2e8f0] dark:bg-[#243040]" />
                </div>
              </div>
              <div className="h-12 w-full rounded-xl bg-[#e2e8f0] dark:bg-[#243040]" />
            </div>
          ))}
        </div>
      )}

      {/* Friendly Empty State */}
      {!isLoading && books.length === 0 && (
        <div className="rounded-2xl border-2 border-dashed border-[#94a3b8] dark:border-[#475569] bg-white dark:bg-[#18202b] px-6 py-14 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#dbeafe] dark:bg-[#1e3a8a]/50 text-[#1e40af] dark:text-[#93c5fd]">
            <BookOpen className="h-7 w-7" />
          </div>
          <h2 className="mt-5 font-serif text-2xl font-bold text-[#0b0f17] dark:text-[#f8fafc]">
            Belum ada buku di Pustaka Anda
          </h2>
          <p className="mx-auto mt-2.5 max-w-lg text-base leading-relaxed text-[#334155] dark:text-[#cbd5e1]">
            Tekan tombol biru di bawah untuk memasukkan file PDF dari HP atau komputer Anda. Anda
            juga bisa mencari buku gratis atau memuat cadangan dari Google Drive.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
            <button
              type="button"
              onClick={onAddPdfClick}
              disabled={isUploading}
              className="inline-flex min-h-[50px] items-center gap-2.5 rounded-xl bg-[#1e40af] hover:bg-[#1e3a8a] dark:bg-[#2563eb] dark:hover:bg-[#1d4ed8] px-6 py-3 text-base font-semibold text-white transition-colors whitespace-nowrap"
            >
              <Upload className="h-5 w-5" />
              <span>{isUploading ? 'Sedang Memasukkan...' : 'Tambah File PDF'}</span>
            </button>
            <button
              type="button"
              onClick={onGoDiscover}
              className="inline-flex min-h-[50px] items-center gap-2.5 rounded-xl border-2 border-[#cbd5e1] dark:border-[#475569] bg-white dark:bg-[#0f141b] px-6 py-3 text-base font-semibold text-[#0b0f17] dark:text-[#f8fafc] hover:bg-[#f1f5f9] dark:hover:bg-[#243040] transition-colors whitespace-nowrap"
            >
              <Search className="h-5 w-5" />
              <span>Cari Buku Gratis</span>
            </button>
            <button
              type="button"
              onClick={onGoCloud}
              className="inline-flex min-h-[50px] items-center gap-2.5 rounded-xl border-2 border-[#cbd5e1] dark:border-[#475569] bg-white dark:bg-[#0f141b] px-6 py-3 text-base font-semibold text-[#0b0f17] dark:text-[#f8fafc] hover:bg-[#f1f5f9] dark:hover:bg-[#243040] transition-colors whitespace-nowrap"
            >
              <Cloud className="h-5 w-5" />
              <span>Muat dari Google Drive</span>
            </button>
          </div>
        </div>
      )}

      {/* No Search Matches */}
      {!isLoading && books.length > 0 && filteredBooks.length === 0 && (
        <div className="rounded-2xl border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#18202b] px-6 py-12 text-center">
          <p className="text-base font-semibold text-[#0b0f17] dark:text-[#f8fafc]">
            Tidak ditemukan buku yang cocok dengan pencarian ini.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setActiveFilter('Semua');
            }}
            className="mt-4 min-h-[44px] rounded-xl bg-[#1e40af] dark:bg-[#2563eb] px-5 py-2 text-sm font-semibold text-white"
          >
            Tampilkan Semua Buku
          </button>
        </div>
      )}

      {/* Calm, Spacious Book Cards with Single Primary Action + Collapsible "Kelola" */}
      {!isLoading && filteredBooks.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredBooks.map((book) => {
            const pct =
              book.totalPages > 0
                ? Math.min(100, Math.round((book.currentPage / book.totalPages) * 100))
                : 0;
            const coverSrc = book.coverDataUrl || book.fallbackCover || pickFallbackCover(book.id);
            const isExpanded = expandedBookId === book.id;

            return (
              <article
                key={book.id}
                className="flex flex-col rounded-2xl border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#18202b] p-5 gap-4 shadow-sm"
              >
                <div className="flex gap-4">
                  <button
                    type="button"
                    onClick={() => onOpenBook(book)}
                    className="relative h-36 w-[102px] shrink-0 overflow-hidden rounded-xl border border-[#cbd5e1] dark:border-[#334155] bg-[#e2e8f0] dark:bg-[#0f141b]"
                    aria-label={`Buka buku ${book.title}`}
                  >
                    <img
                      src={coverSrc}
                      alt={`Sampul buku ${book.title}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </button>

                  <div className="min-w-0 flex-1 flex flex-col">
                    <h3 className="font-serif text-lg font-bold leading-snug text-[#0b0f17] dark:text-[#f8fafc] line-clamp-2">
                      {book.title}
                    </h3>
                    <p className="mt-1 text-sm font-medium text-[#334155] dark:text-[#cbd5e1] truncate">
                      {book.author}
                    </p>
                    <p className="mt-2 text-sm text-[#475569] dark:text-[#cbd5e1] tabular-nums">
                      {[
                        book.collection,
                        book.hasLocalFile ? formatBytes(book.fileSize) : 'Hanya progres',
                        book.isFavorite ? 'Favorit' : '',
                        book.driveFileId ? 'Di Drive' : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {book.bookmarks.length > 0 && (
                      <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-[#1e40af] dark:text-[#93c5fd] tabular-nums">
                        <Bookmark className="h-4 w-4 shrink-0" />
                        <span>{book.bookmarks.length} penanda</span>
                      </p>
                    )}
                    <p className="mt-auto pt-1 text-sm text-[#475569] dark:text-[#94a3b8]">
                      Terakhir: {formatRelativeDate(book.lastReadAt)}
                    </p>
                  </div>
                </div>

                {/* Clear readable reading progress */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm font-medium text-[#1e293b] dark:text-[#e2e8f0] tabular-nums">
                    <span>
                      Halaman {book.currentPage} dari {book.totalPages}
                    </span>
                    <span>{pct}% selesai</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#e2e8f0] dark:bg-[#0f141b]">
                    <div
                      className="h-full rounded-full bg-[#1e40af] dark:bg-[#60a5fa]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {/* Calm Action Row: Big "Baca" + single "Kelola" button */}
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenBook(book)}
                    className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#1e40af] hover:bg-[#1e3a8a] dark:bg-[#2563eb] dark:hover:bg-[#1d4ed8] px-4 py-2.5 text-base font-semibold text-white transition-colors whitespace-nowrap"
                  >
                    <BookOpen className="h-5 w-5" />
                    <span>{book.currentPage > 1 ? 'Lanjut Baca' : 'Mulai Baca'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setExpandedBookId(isExpanded ? null : book.id)}
                    aria-expanded={isExpanded}
                    aria-label={isExpanded ? 'Sembunyikan menu buku' : 'Kelola buku'}
                    title={isExpanded ? 'Sembunyikan' : 'Kelola'}
                    className={`inline-flex h-[48px] w-[48px] items-center justify-center rounded-xl border-2 transition-colors shrink-0 ${
                      isExpanded
                        ? 'border-[#1e40af] dark:border-[#60a5fa] bg-[#eff6ff] dark:bg-[#1e3a8a]/35 text-[#1e40af] dark:text-[#bfdbfe]'
                        : 'border-[#cbd5e1] dark:border-[#475569] bg-white dark:bg-[#0f141b] text-[#0b0f17] dark:text-[#f8fafc] hover:bg-[#f1f5f9] dark:hover:bg-[#243040]'
                    }`}
                  >
                    {isExpanded ? (
                      <ChevronUp className="h-5 w-5" />
                    ) : (
                      <SlidersHorizontal className="h-5 w-5" />
                    )}
                  </button>
                </div>

                {/* Expanded grouped actions panel */}
                {isExpanded && (
                  <div className="pt-3 border-t border-[#e2e8f0] dark:border-[#334155] space-y-3">
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-[#475569] dark:text-[#94a3b8]">
                        Buku
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(book)}
                          className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#cbd5e1] dark:border-[#334155] px-3 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                            book.isFavorite
                              ? 'bg-[#fef2f2] dark:bg-[#450a0a]/40 border-[#fca5a5] text-[#b91c1c] dark:text-[#fca5a5]'
                              : 'text-[#1e293b] dark:text-[#e2e8f0] hover:bg-[#f1f5f9] dark:hover:bg-[#243040]'
                          }`}
                        >
                          <Heart className={`h-4 w-4 ${book.isFavorite ? 'fill-current' : ''}`} />
                          <span>{book.isFavorite ? 'Favorit' : 'Favoritkan'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setExpandedBookId(null);
                            onEditBook(book);
                          }}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#cbd5e1] dark:border-[#334155] px-3 py-1.5 text-sm font-semibold text-[#1e293b] dark:text-[#e2e8f0] hover:bg-[#f1f5f9] dark:hover:bg-[#243040] transition-colors whitespace-nowrap"
                        >
                          <Pencil className="h-4 w-4" />
                          <span>Edit</span>
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-[#475569] dark:text-[#94a3b8]">
                        Penyimpanan
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        {book.hasLocalFile && !book.driveFileId ? (
                          <button
                            type="button"
                            onClick={() => onBackupToDrive(book)}
                            disabled={backingUpId === book.id}
                            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#cbd5e1] dark:border-[#334155] px-3 py-1.5 text-sm font-semibold text-[#1e40af] dark:text-[#93c5fd] hover:bg-[#eff6ff] dark:hover:bg-[#1e3a8a]/30 transition-colors whitespace-nowrap disabled:opacity-50"
                          >
                            <CloudUpload className="h-4 w-4" />
                            <span>Drive</span>
                          </button>
                        ) : book.driveFileId ? (
                          <div className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#86efac] dark:border-[#166534] bg-[#f0fdf4] dark:bg-[#052e16]/40 px-3 py-1.5 text-sm font-semibold text-[#166534] dark:text-[#86efac] whitespace-nowrap">
                            <Cloud className="h-4 w-4" />
                            <span>Di Drive</span>
                          </div>
                        ) : (
                          <div className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-[#cbd5e1] dark:border-[#334155] px-3 py-1.5 text-sm text-[#475569] dark:text-[#94a3b8]">
                            Progres Saja
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setExpandedBookId(null);
                            onDeleteBook(book);
                          }}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#fca5a5] dark:border-[#7f1d1d] px-3 py-1.5 text-sm font-semibold text-[#b91c1c] dark:text-[#fca5a5] hover:bg-[#fef2f2] dark:hover:bg-[#450a0a]/40 transition-colors whitespace-nowrap"
                        >
                          <Trash2 className="h-4 w-4" />
                          <span>Hapus</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
