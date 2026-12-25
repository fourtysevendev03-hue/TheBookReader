export interface BookmarkItem {
  id: string;
  page: number;
  note: string;
  createdAt: string;
}

export interface BookRecord {
  id: string;
  title: string;
  author: string;
  collection: string;
  totalPages: number;
  currentPage: number;
  lastReadAt: string;
  addedAt: string;
  fileSize: number;
  hasLocalFile: boolean;
  coverDataUrl?: string;
  fallbackCover?: string;
  bookmarks: BookmarkItem[];
  driveFileId?: string;
  source?: string;
  sourceId?: string;
  isFavorite?: boolean;
}

export interface TranslationCacheEntry {
  key: string; // `${bookId}:${page}:${lang}`
  bookId: string;
  page: number;
  targetLanguage: string;
  translatedText: string;
  createdAt: string;
}

export interface CloudProgressPayload {
  version: number;
  updatedAt: string;
  collections: string[];
  books: Array<{
    id: string;
    title: string;
    author: string;
    collection: string;
    totalPages: number;
    currentPage: number;
    lastReadAt: string;
    addedAt: string;
    fileSize: number;
    bookmarks: BookmarkItem[];
    driveFileId?: string;
    source?: string;
    sourceId?: string;
    isFavorite?: boolean;
  }>;
}

export type BookSearchSource = 'all' | 'ia' | 'openlibrary' | 'arxiv';

export interface FreeBookSearchResult {
  id: string;
  downloadId?: string;
  title: string;
  author: string;
  year: string;
  downloads: number;
  language: string;
  description: string;
  coverUrl: string;
  sourceUrl: string;
  source: string;
  sourceType?: 'ia' | 'openlibrary' | 'arxiv';
}

export interface StorageEstimateInfo {
  usageBytes: number;
  quotaBytes: number;
  booksCount: number;
  localFilesCount: number;
  localFilesBytes: number;
  translationsCount: number;
}

export type AppView = 'library' | 'discover' | 'storage' | 'cloud';
export type ReaderTheme = 'light' | 'sepia' | 'dark';
export type ReaderMode = 'pdf' | 'text';
export type AudioEngine = 'ai' | 'device';

export const DEFAULT_COLLECTIONS = ['Umum', 'Favorit', 'Fiksi & Sastra', 'Sains', 'Filsafat', 'Sejarah'];

export const TRANSLATION_LANGUAGES = [
  { code: 'id-ID', label: 'Bahasa Indonesia', promptName: 'Bahasa Indonesia' },
  { code: 'en-US', label: 'English', promptName: 'English' },
  { code: 'ja-JP', label: '日本語 (Jepang)', promptName: 'Japanese' },
  { code: 'ko-KR', label: '한국어 (Korea)', promptName: 'Korean' },
  { code: 'ar-SA', label: 'العربية (Arab)', promptName: 'Arabic' },
  { code: 'zh-CN', label: '中文 (Mandarin)', promptName: 'Simplified Chinese' },
  { code: 'es-ES', label: 'Español', promptName: 'Spanish' },
  { code: 'fr-FR', label: 'Français', promptName: 'French' },
  { code: 'de-DE', label: 'Deutsch', promptName: 'German' },
  { code: 'pt-BR', label: 'Português', promptName: 'Portuguese' },
  { code: 'nl-NL', label: 'Nederlands', promptName: 'Dutch' },
];

export const GENERATED_COVERS = {
  heroDesk: '/src/assets/images/hero_reading_desk_1798167622078.jpg',
  classic: '/src/assets/images/cover_classic_lit_1798167622196.jpg',
  science: '/src/assets/images/cover_science_nature_1798167622584.jpg',
  philosophy: '/src/assets/images/cover_philosophy_calm_1798167623021.jpg',
  history: '/src/assets/images/cover_history_map_1798167623022.jpg',
};

export function pickFallbackCover(seed: string): string {
  const list = [
    GENERATED_COVERS.classic,
    GENERATED_COVERS.science,
    GENERATED_COVERS.philosophy,
    GENERATED_COVERS.history,
  ];
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return list[hash % list.length];
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatRelativeDate(iso: string): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Baru saja';
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay} hari lalu`;
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
