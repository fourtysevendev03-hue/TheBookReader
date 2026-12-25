import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { BookRecord } from '../types/book';

interface EditBookModalProps {
  book: BookRecord | null;
  collections: string[];
  onClose: () => void;
  onSave: (updated: BookRecord) => void;
}

export function EditBookModal({ book, collections, onClose, onSave }: EditBookModalProps) {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [collection, setCollection] = useState('Umum');
  const [isFavorite, setIsFavorite] = useState(false);

  useEffect(() => {
    if (!book) return;
    setTitle(book.title);
    setAuthor(book.author);
    setCollection(book.collection || 'Umum');
    setIsFavorite(Boolean(book.isFavorite));
  }, [book]);

  if (!book) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextTitle = title.trim() || book.title;
    const nextAuthor = author.trim() || 'Penulis tidak diketahui';
    onSave({
      ...book,
      title: nextTitle,
      author: nextAuthor,
      collection,
      isFavorite,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-book-title"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#18202b] border border-[#cbd5e1] dark:border-[#334155] p-6 sm:p-7 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <h3
            id="edit-book-title"
            className="font-serif text-xl font-semibold text-[#0b0f17] dark:text-[#f8fafc]"
          >
            Edit Detail Buku
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#334155] dark:text-[#cbd5e1] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
            aria-label="Tutup"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          <div>
            <label
              htmlFor="book-title-input"
              className="block text-sm font-semibold text-[#1e293b] dark:text-[#e2e8f0] mb-1.5"
            >
              Judul Buku
            </label>
            <input
              id="book-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border-2 border-[#cbd5e1] dark:border-[#475569] bg-white dark:bg-[#0f141b] px-4 py-2.5 text-base text-[#0b0f17] dark:text-[#f8fafc]"
            />
          </div>

          <div>
            <label
              htmlFor="book-author-input"
              className="block text-sm font-semibold text-[#1e293b] dark:text-[#e2e8f0] mb-1.5"
            >
              Nama Penulis
            </label>
            <input
              id="book-author-input"
              type="text"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border-2 border-[#cbd5e1] dark:border-[#475569] bg-white dark:bg-[#0f141b] px-4 py-2.5 text-base text-[#0b0f17] dark:text-[#f8fafc]"
            />
          </div>

          <div>
            <label
              htmlFor="book-collection-select"
              className="block text-sm font-semibold text-[#1e293b] dark:text-[#e2e8f0] mb-1.5"
            >
              Rak / Koleksi
            </label>
            <select
              id="book-collection-select"
              value={collection}
              onChange={(e) => setCollection(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border-2 border-[#cbd5e1] dark:border-[#475569] bg-white dark:bg-[#0f141b] px-4 py-2.5 text-base text-[#0b0f17] dark:text-[#f8fafc]"
            >
              {collections.map((col) => (
                <option key={col} value={col}>
                  {col}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-center gap-3 text-base text-[#1e293b] dark:text-[#e2e8f0] cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={isFavorite}
              onChange={(e) => setIsFavorite(e.target.checked)}
              className="h-5 w-5 rounded border-[#94a3b8] accent-[#1e40af]"
            />
            <span>Simpan ke daftar Buku Favorit</span>
          </label>
        </div>

        <div className="mt-7 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] px-5 py-2.5 text-sm font-semibold rounded-xl border-2 border-[#cbd5e1] dark:border-[#475569] text-[#0b0f17] dark:text-[#f8fafc] hover:bg-[#f1f5f9] dark:hover:bg-[#243040] transition-colors"
          >
            Batal
          </button>
          <button
            type="submit"
            className="min-h-[46px] px-5 py-2.5 text-sm font-semibold rounded-xl bg-[#1e40af] hover:bg-[#1e3a8a] dark:bg-[#2563eb] dark:hover:bg-[#1d4ed8] text-white transition-colors"
          >
            Simpan Perubahan
          </button>
        </div>
      </form>
    </div>
  );
}
