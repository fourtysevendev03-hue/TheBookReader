import type {
  BookRecord,
  StorageEstimateInfo,
  TranslationCacheEntry,
} from '../types/book';
import { DEFAULT_COLLECTIONS } from '../types/book';

const DB_NAME = 'TheBookReaderDB';
const DB_VERSION = 1;
const STORE_BOOKS = 'books';
const STORE_FILES = 'pdf_files';
const STORE_TRANSLATIONS = 'translations';

const COLLECTIONS_KEY = 'tbr_collections_v1';
const THEME_KEY = 'tbr_theme_mode_v1';
const READER_THEME_KEY = 'tbr_reader_theme_v1';
const TEXT_SCALE_KEY = 'tbr_text_scale_v1';
const READER_FONT_SIZE_KEY = 'tbr_reader_font_size_v1';

export type TextScale = 'normal' | 'large' | 'xlarge';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_BOOKS)) {
        db.createObjectStore(STORE_BOOKS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_FILES)) {
        db.createObjectStore(STORE_FILES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_TRANSLATIONS)) {
        db.createObjectStore(STORE_TRANSLATIONS, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error || new Error('Gagal membuka penyimpanan lokal.'));
    };
  });

  return dbPromise;
}

export async function listBooks(): Promise<BookRecord[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BOOKS, 'readonly');
    const store = tx.objectStore(STORE_BOOKS);
    const req = store.getAll();
    req.onsuccess = () => {
      const items = (req.result as BookRecord[]) || [];
      items.sort(
        (a, b) => new Date(b.lastReadAt || b.addedAt).getTime() - new Date(a.lastReadAt || a.addedAt).getTime()
      );
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function getBook(id: string): Promise<BookRecord | undefined> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BOOKS, 'readonly');
    const req = tx.objectStore(STORE_BOOKS).get(id);
    req.onsuccess = () => resolve(req.result as BookRecord | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function saveBook(book: BookRecord, pdfData?: ArrayBuffer): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const stores = pdfData ? [STORE_BOOKS, STORE_FILES] : [STORE_BOOKS];
    const tx = db.transaction(stores, 'readwrite');
    tx.objectStore(STORE_BOOKS).put(book);
    if (pdfData) {
      tx.objectStore(STORE_FILES).put({
        id: book.id,
        buffer: pdfData,
        size: pdfData.byteLength,
        savedAt: new Date().toISOString(),
      });
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function savePdfBinary(bookId: string, pdfData: ArrayBuffer): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_FILES, STORE_BOOKS], 'readwrite');
    tx.objectStore(STORE_FILES).put({
      id: bookId,
      buffer: pdfData,
      size: pdfData.byteLength,
      savedAt: new Date().toISOString(),
    });
    const bookReq = tx.objectStore(STORE_BOOKS).get(bookId);
    bookReq.onsuccess = () => {
      const book = bookReq.result as BookRecord | undefined;
      if (book) {
        book.hasLocalFile = true;
        book.fileSize = pdfData.byteLength;
        tx.objectStore(STORE_BOOKS).put(book);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getPdfBinary(bookId: string): Promise<ArrayBuffer | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_FILES, 'readonly');
    const req = tx.objectStore(STORE_FILES).get(bookId);
    req.onsuccess = () => {
      const row = req.result as { buffer?: ArrayBuffer } | undefined;
      resolve(row?.buffer ?? null);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function removeLocalPdfBinary(bookId: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_FILES, STORE_BOOKS], 'readwrite');
    tx.objectStore(STORE_FILES).delete(bookId);
    const req = tx.objectStore(STORE_BOOKS).get(bookId);
    req.onsuccess = () => {
      const book = req.result as BookRecord | undefined;
      if (book) {
        book.hasLocalFile = false;
        tx.objectStore(STORE_BOOKS).put(book);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteBookCompletely(bookId: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_BOOKS, STORE_FILES, STORE_TRANSLATIONS], 'readwrite');
    tx.objectStore(STORE_BOOKS).delete(bookId);
    tx.objectStore(STORE_FILES).delete(bookId);

    const transStore = tx.objectStore(STORE_TRANSLATIONS);
    const cursorReq = transStore.openCursor();
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (cursor) {
        const val = cursor.value as TranslationCacheEntry;
        if (val.bookId === bookId) {
          cursor.delete();
        }
        cursor.continue();
      }
    };

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getCachedTranslation(
  bookId: string,
  page: number,
  targetLanguage: string
): Promise<string | null> {
  const db = await openDB();
  const key = `${bookId}:${page}:${targetLanguage}`;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_TRANSLATIONS, 'readonly');
    const req = tx.objectStore(STORE_TRANSLATIONS).get(key);
    req.onsuccess = () => {
      const entry = req.result as TranslationCacheEntry | undefined;
      resolve(entry?.translatedText ?? null);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function setCachedTranslation(
  bookId: string,
  page: number,
  targetLanguage: string,
  translatedText: string
): Promise<void> {
  const db = await openDB();
  const entry: TranslationCacheEntry = {
    key: `${bookId}:${page}:${targetLanguage}`,
    bookId,
    page,
    targetLanguage,
    translatedText,
    createdAt: new Date().toISOString(),
  };
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_TRANSLATIONS, 'readwrite');
    tx.objectStore(STORE_TRANSLATIONS).put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllTranslationCache(): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_TRANSLATIONS, 'readwrite');
    tx.objectStore(STORE_TRANSLATIONS).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getStorageInfo(): Promise<StorageEstimateInfo> {
  const [books, db] = await Promise.all([listBooks(), openDB()]);

  const translationsCount = await new Promise<number>((resolve) => {
    const tx = db.transaction(STORE_TRANSLATIONS, 'readonly');
    const req = tx.objectStore(STORE_TRANSLATIONS).count();
    req.onsuccess = () => resolve(req.result || 0);
    req.onerror = () => resolve(0);
  });

  const localFilesBytes = await new Promise<number>((resolve) => {
    const tx = db.transaction(STORE_FILES, 'readonly');
    const req = tx.objectStore(STORE_FILES).getAll();
    req.onsuccess = () => {
      const rows = (req.result as Array<{ size?: number; buffer?: ArrayBuffer }>) || [];
      const sum = rows.reduce((acc, r) => acc + (r.size || r.buffer?.byteLength || 0), 0);
      resolve(sum);
    };
    req.onerror = () => resolve(0);
  });

  let usageBytes = localFilesBytes;
  let quotaBytes = 0;
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      if (typeof est.usage === 'number') usageBytes = est.usage;
      if (typeof est.quota === 'number') quotaBytes = est.quota;
    } catch {
      // Ignore estimate failures in restricted contexts
    }
  }

  return {
    usageBytes,
    quotaBytes,
    booksCount: books.length,
    localFilesCount: books.filter((b) => b.hasLocalFile).length,
    localFilesBytes,
    translationsCount,
  };
}

// Lightweight preferences in localStorage
export function loadCollections(): string[] {
  try {
    const raw = localStorage.getItem(COLLECTIONS_KEY);
    if (!raw) return DEFAULT_COLLECTIONS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return Array.from(new Set(parsed.map(String)));
    }
  } catch {
    // Fallback to defaults
  }
  return DEFAULT_COLLECTIONS;
}

export function saveCollections(collections: string[]): void {
  try {
    localStorage.setItem(COLLECTIONS_KEY, JSON.stringify(Array.from(new Set(collections))));
  } catch {
    // Ignore quota error for tiny preferences
  }
}

export function loadDarkMode(): boolean {
  try {
    const val = localStorage.getItem(THEME_KEY);
    if (val === 'dark') return true;
    if (val === 'light') return false;
  } catch {
    // Ignore
  }
  return false;
}

export function saveDarkMode(isDark: boolean): void {
  try {
    localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
  } catch {
    // Ignore
  }
}

export function loadReaderTheme(): 'light' | 'sepia' | 'dark' {
  try {
    const val = localStorage.getItem(READER_THEME_KEY);
    if (val === 'light' || val === 'sepia' || val === 'dark') return val;
  } catch {
    // Ignore
  }
  return loadDarkMode() ? 'dark' : 'light';
}

export function saveReaderTheme(theme: 'light' | 'sepia' | 'dark'): void {
  try {
    localStorage.setItem(READER_THEME_KEY, theme);
  } catch {
    // Ignore
  }
}

export function loadTextScale(): TextScale {
  try {
    const val = localStorage.getItem(TEXT_SCALE_KEY);
    if (val === 'normal' || val === 'large' || val === 'xlarge') return val;
  } catch {
    // Ignore
  }
  return 'large';
}

export function saveTextScale(scale: TextScale): void {
  try {
    localStorage.setItem(TEXT_SCALE_KEY, scale);
  } catch {
    // Ignore
  }
}

export function loadReaderFontSize(): number {
  try {
    const num = Number.parseInt(localStorage.getItem(READER_FONT_SIZE_KEY) || '', 10);
    if (Number.isFinite(num) && num >= 16 && num <= 36) return num;
  } catch {
    // Ignore
  }
  return 22;
}

export function saveReaderFontSize(size: number): void {
  try {
    localStorage.setItem(READER_FONT_SIZE_KEY, String(size));
  } catch {
    // Ignore
  }
}
