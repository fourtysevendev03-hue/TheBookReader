import { CloudDownload, CloudUpload, Eraser, HardDrive, Trash2 } from 'lucide-react';
import type { BookRecord, StorageEstimateInfo } from '../types/book';
import { formatBytes } from '../types/book';

interface StorageViewProps {
  books: BookRecord[];
  storageInfo: StorageEstimateInfo;
  onBackupToDrive: (book: BookRecord) => void;
  onRestoreFromDrive: (book: BookRecord) => void;
  onRemoveLocalFile: (book: BookRecord) => void;
  onDeleteBook: (book: BookRecord) => void;
  onClearTranslations: () => void;
  busyBookId: string | null;
}

export function StorageView({
  books,
  storageInfo,
  onBackupToDrive,
  onRestoreFromDrive,
  onRemoveLocalFile,
  onDeleteBook,
  onClearTranslations,
  busyBookId,
}: StorageViewProps) {
  const usagePct =
    storageInfo.quotaBytes > 0
      ? Math.min(100, Math.round((storageInfo.usageBytes / storageInfo.quotaBytes) * 1000) / 10)
      : 0;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-serif text-3xl font-bold tracking-tight text-[#0b0f17] dark:text-[#f8fafc]">
          Penyimpanan Perangkat
        </h1>
        <p className="mt-1.5 text-base text-[#334155] dark:text-[#cbd5e1] max-w-2xl leading-relaxed">
          Kelola ruang memori dengan mudah. Anda dapat menghapus file PDF lokal untuk menghemat
          ruang tanpa menghilangkan catatan halaman terakhir dan penanda buku.
        </p>
      </div>

      {/* Clear summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="rounded-2xl border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#18202b] p-5">
          <p className="text-sm font-semibold text-[#334155] dark:text-[#cbd5e1]">
            Total Ukuran Buku PDF
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#0b0f17] dark:text-[#f8fafc] tabular-nums">
            {formatBytes(storageInfo.localFilesBytes)}
          </p>
          <p className="mt-1.5 text-sm text-[#475569] dark:text-[#cbd5e1] tabular-nums">
            {storageInfo.localFilesCount} dari {storageInfo.booksCount} buku di perangkat
          </p>
        </div>

        <div className="rounded-2xl border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#18202b] p-5">
          <p className="text-sm font-semibold text-[#334155] dark:text-[#cbd5e1]">
            Total Ruang Terpakai
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#0b0f17] dark:text-[#f8fafc] tabular-nums">
            {formatBytes(storageInfo.usageBytes)}
          </p>
          <p className="mt-1.5 text-sm text-[#475569] dark:text-[#cbd5e1] tabular-nums">
            {storageInfo.quotaBytes > 0
              ? `Dari ${formatBytes(storageInfo.quotaBytes)} (${usagePct}%)`
              : 'Tersimpan lokal di perangkat'}
          </p>
        </div>

        <div className="rounded-2xl border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#18202b] p-5">
          <p className="text-sm font-semibold text-[#334155] dark:text-[#cbd5e1]">
            Cache Terjemahan
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#0b0f17] dark:text-[#f8fafc] tabular-nums">
            {storageInfo.translationsCount}
          </p>
          <p className="mt-1.5 text-sm text-[#475569] dark:text-[#cbd5e1]">
            Halaman terjemahan tersimpan
          </p>
        </div>

        <div className="rounded-2xl border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#18202b] p-5 flex flex-col justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-[#334155] dark:text-[#cbd5e1]">
              Bersihkan Cache
            </p>
            <p className="mt-1 text-sm text-[#475569] dark:text-[#cbd5e1]">
              Hapus cache terjemahan saja; buku tetap aman.
            </p>
          </div>
          <button
            type="button"
            onClick={onClearTranslations}
            disabled={storageInfo.translationsCount === 0}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border-2 border-[#cbd5e1] dark:border-[#475569] px-4 py-2 text-sm font-semibold text-[#0b0f17] dark:text-[#f8fafc] hover:bg-[#f1f5f9] dark:hover:bg-[#243040] disabled:opacity-50"
          >
            <Eraser className="h-4 w-4" />
            <span>Bersihkan Cache</span>
          </button>
        </div>
      </div>

      {storageInfo.quotaBytes > 0 && (
        <div className="rounded-2xl border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#18202b] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-[#0b0f17] dark:text-[#f8fafc] tabular-nums mb-3">
            <span className="inline-flex items-center gap-2">
              <HardDrive className="h-5 w-5 text-[#1e40af] dark:text-[#93c5fd]" />
              Pemakaian Kapasitas Perangkat
            </span>
            <span>
              {formatBytes(storageInfo.usageBytes)} / {formatBytes(storageInfo.quotaBytes)}
            </span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-[#e2e8f0] dark:bg-[#0f141b]">
            <div
              className="h-full rounded-full bg-[#1e40af] dark:bg-[#60a5fa]"
              style={{ width: `${Math.max(usagePct > 0 ? 1 : 0, usagePct)}%` }}
            />
          </div>
        </div>
      )}

      {/* Comfortable stacked card list instead of cramped table */}
      <div className="space-y-4">
        <h2 className="font-serif text-xl font-bold text-[#0b0f17] dark:text-[#f8fafc]">
          Daftar Buku &amp; Ukuran File
        </h2>

        {books.length === 0 ? (
          <div className="rounded-2xl border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#18202b] px-6 py-12 text-center text-base text-[#334155] dark:text-[#cbd5e1]">
            Belum ada buku di penyimpanan perangkat Anda.
          </div>
        ) : (
          <ul className="space-y-4">
            {books.map((book) => {
              const isBusy = busyBookId === book.id;
              return (
                <li
                  key={book.id}
                  className="rounded-2xl border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#18202b] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="font-serif text-lg font-bold text-[#0b0f17] dark:text-[#f8fafc] truncate">
                      {book.title}
                    </p>
                    <p className="text-sm font-medium text-[#334155] dark:text-[#cbd5e1] tabular-nums">
                      {book.author} · Halaman {book.currentPage} dari {book.totalPages} ·{' '}
                      <span className="font-mono font-semibold">{formatBytes(book.fileSize)}</span>
                    </p>
                    <p className="text-sm font-semibold">
                      <span
                        className={
                          book.hasLocalFile
                            ? 'text-[#166534] dark:text-[#86efac]'
                            : 'text-[#475569] dark:text-[#cbd5e1]'
                        }
                      >
                        {book.hasLocalFile ? 'Tersimpan di perangkat' : 'Hanya progres baca'}
                      </span>
                      <span className="mx-2 text-[#94a3b8]">·</span>
                      <span
                        className={
                          book.driveFileId
                            ? 'text-[#1e40af] dark:text-[#93c5fd]'
                            : 'text-[#475569] dark:text-[#cbd5e1]'
                        }
                      >
                        {book.driveFileId ? 'Sudah dicadangkan ke Drive' : 'Belum di Google Drive'}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {book.hasLocalFile && !book.driveFileId && (
                      <button
                        type="button"
                        onClick={() => onBackupToDrive(book)}
                        disabled={isBusy}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#1e40af] hover:bg-[#1e3a8a] dark:bg-[#2563eb] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 whitespace-nowrap"
                      >
                        <CloudUpload className="h-4 w-4" />
                        <span>Simpan ke Drive</span>
                      </button>
                    )}
                    {!book.hasLocalFile && book.driveFileId && (
                      <button
                        type="button"
                        onClick={() => onRestoreFromDrive(book)}
                        disabled={isBusy}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#1e40af] hover:bg-[#1e3a8a] dark:bg-[#2563eb] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 whitespace-nowrap"
                      >
                        <CloudDownload className="h-4 w-4" />
                        <span>Pulihkan PDF</span>
                      </button>
                    )}
                    {book.hasLocalFile && (
                      <button
                        type="button"
                        onClick={() => onRemoveLocalFile(book)}
                        disabled={isBusy}
                        className="min-h-[44px] rounded-xl border-2 border-[#cbd5e1] dark:border-[#475569] px-4 py-2 text-sm font-semibold text-[#0b0f17] dark:text-[#f8fafc] hover:bg-[#f1f5f9] dark:hover:bg-[#243040] whitespace-nowrap"
                      >
                        Bebaskan Ruang
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteBook(book)}
                      disabled={isBusy}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border-2 border-[#fca5a5] dark:border-[#7f1d1d] px-4 py-2 text-sm font-semibold text-[#b91c1c] dark:text-[#fca5a5] hover:bg-[#fef2f2] dark:hover:bg-[#450a0a]/40 whitespace-nowrap"
                    >
                      <Trash2 className="h-4 w-4" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
