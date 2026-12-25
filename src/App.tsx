import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Loader2, Upload, X } from 'lucide-react';
import type {
  AppView,
  BookRecord,
  ReaderTheme,
  StorageEstimateInfo,
} from './types/book';
import { pickFallbackCover } from './types/book';
import {
  clearAllTranslationCache,
  deleteBookCompletely,
  getPdfBinary,
  getStorageInfo,
  listBooks,
  loadCollections,
  loadDarkMode,
  loadReaderTheme,
  loadTextScale,
  removeLocalPdfBinary,
  saveBook,
  saveCollections,
  saveDarkMode,
  savePdfBinary,
  saveReaderTheme,
  saveTextScale,
  type TextScale,
} from './lib/storage';
import { parsePdfMetadataAndCover } from './lib/pdf';
import {
  clearAccessToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  isNativeCapacitorApp,
  logout,
  NATIVE_AUTH_UNSUPPORTED_MSG,
} from './lib/firebaseAuth';
import {
  deleteDriveFile,
  downloadPdfFromDrive,
  DriveAuthError,
  listDriveAppFiles,
  loadProgressFromDrive,
  saveProgressToDrive,
  uploadPdfToDrive,
  type DriveFileSummary,
} from './lib/googleDrive';
import { SignedOutLanding } from './components/SignedOutLanding';
import { LibraryView } from './components/LibraryView';
import { DiscoverView } from './components/DiscoverView';
import { StorageView } from './components/StorageView';
import { CloudDriveView } from './components/CloudDriveView';
import { PdfReader } from './components/PdfReader';
import { EditBookModal } from './components/EditBookModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { HeaderControls } from './components/HeaderControls';

interface PendingConfirm {
  title: string;
  description: string;
  details?: string[];
  confirmLabel: string;
  tone: 'danger' | 'primary';
  action: () => Promise<void>;
}

const EMPTY_STORAGE: StorageEstimateInfo = {
  usageBytes: 0,
  quotaBytes: 0,
  booksCount: 0,
  localFilesCount: 0,
  localFilesBytes: 0,
  translationsCount: 0,
};

export default function App() {
  // Theme & accessibility text scale state
  const [isDark, setIsDark] = useState<boolean>(() => loadDarkMode());
  const [readerTheme, setReaderTheme] = useState<ReaderTheme>(() => loadReaderTheme());
  const [textScale, setTextScale] = useState<TextScale>(() => loadTextScale());

  // Auth state & offline local mode (native Android APK opens straight to local library)
  const isNativeApp = isNativeCapacitorApp();
  const [isLocalMode, setIsLocalMode] = useState<boolean>(() => {
    if (isNativeCapacitorApp()) return true;
    try {
      return window.localStorage.getItem('tbr_local_mode') === '1';
    } catch {
      return false;
    }
  });
  const [isCheckingAuth, setIsCheckingAuth] = useState(() => !isNativeCapacitorApp());
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Navigation & workspace state
  const [activeView, setActiveView] = useState<AppView>('library');
  const [books, setBooks] = useState<BookRecord[]>([]);
  const [collections, setCollections] = useState<string[]>(() => loadCollections());
  const [storageInfo, setStorageInfo] = useState<StorageEstimateInfo>(EMPTY_STORAGE);
  const [isLoadingLibrary, setIsLoadingLibrary] = useState(true);
  const [isUploading, setIsUploading] = useState(false);

  // Reader overlay state
  const [openBookId, setOpenBookId] = useState<string | null>(null);
  const [openBookBuffer, setOpenBookBuffer] = useState<ArrayBuffer | null>(null);

  // Modals & confirmations
  const [editingBook, setEditingBook] = useState<BookRecord | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Google Drive state
  const [driveFiles, setDriveFiles] = useState<DriveFileSummary[]>([]);
  const [isLoadingDriveFiles, setIsLoadingDriveFiles] = useState(false);
  const [isSyncingDrive, setIsSyncingDrive] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [busyBookId, setBusyBookId] = useState<string | null>(null);

  // Inline toast notification
  const [toast, setToast] = useState<{ message: string; tone: 'info' | 'error' } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, tone: 'info' | 'error' = 'info') => {
    setToast({ message, tone });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 4500);
  }, []);

  // Sync Tailwind dark class and readable font scale on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    saveDarkMode(isDark);
  }, [isDark]);

  useEffect(() => {
    document.documentElement.classList.remove('text-scale-large', 'text-scale-xlarge');
    if (textScale === 'large') {
      document.documentElement.classList.add('text-scale-large');
    } else if (textScale === 'xlarge') {
      document.documentElement.classList.add('text-scale-xlarge');
    }
    saveTextScale(textScale);
  }, [textScale]);

  // Initialize Firebase Auth state listener
  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  const refreshLibrary = useCallback(async () => {
    setIsLoadingLibrary(true);
    try {
      const [list, info] = await Promise.all([listBooks(), getStorageInfo()]);
      setBooks(list);
      setStorageInfo(info);
    } catch (err) {
      console.error('Failed to read local library:', err);
      showToast('Gagal membaca penyimpanan lokal browser.', 'error');
    } finally {
      setIsLoadingLibrary(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (!needsAuth || isLocalMode) {
      refreshLibrary();
    }
  }, [needsAuth, isLocalMode, refreshLibrary]);

  const handleDriveAuthFailure = useCallback(
    (err: unknown) => {
      if (err instanceof DriveAuthError) {
        clearAccessToken();
        setToken(null);
        setDriveError(err.message);
        showToast(err.message, 'error');
        return true;
      }
      return false;
    },
    [showToast]
  );

  const refreshDriveFiles = useCallback(
    async (explicitToken?: string) => {
      const activeToken = explicitToken || token || getAccessToken();
      if (!activeToken) return;
      setIsLoadingDriveFiles(true);
      setDriveError(null);
      try {
        const files = await listDriveAppFiles(activeToken);
        setDriveFiles(files);
      } catch (err) {
        if (!handleDriveAuthFailure(err)) {
          setDriveError(err instanceof Error ? err.message : 'Gagal memuat folder Google Drive.');
        }
      } finally {
        setIsLoadingDriveFiles(false);
      }
    },
    [token, handleDriveAuthFailure]
  );

  useEffect(() => {
    if (!needsAuth && token && activeView === 'cloud') {
      refreshDriveFiles(token);
    }
  }, [needsAuth, token, activeView, refreshDriveFiles]);

  const handleContinueLocal = () => {
    setIsLocalMode(true);
    setAuthNotice(null);
    try {
      window.localStorage.setItem('tbr_local_mode', '1');
    } catch {
      // ignore storage errors
    }
  };

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      setUser(result.user);
      setToken(result.accessToken);
      setNeedsAuth(false);
      setIsLocalMode(false);
      setDriveError(null);
      try {
        window.localStorage.removeItem('tbr_local_mode');
      } catch {
        // ignore storage errors
      }
    } catch (err) {
      console.error('Sign-in failed:', err);
      const message =
        err instanceof Error && err.message === NATIVE_AUTH_UNSUPPORTED_MSG
          ? NATIVE_AUTH_UNSUPPORTED_MSG
          : 'Proses masuk dibatalkan atau diblokir pop-up. Izinkan pop-up, atau pilih Lanjut Tanpa Login.';
      setAuthNotice(message);
      setDriveError(message);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    setUser(null);
    setToken(null);
    setDriveFiles([]);
    setNeedsAuth(true);
    setIsLocalMode(false);
    setOpenBookId(null);
    setOpenBookBuffer(null);
    try {
      window.localStorage.removeItem('tbr_local_mode');
    } catch {
      // ignore storage errors
    }
  };

  // Add PDF files from file picker or drag-and-drop
  const ingestPdfBuffer = useCallback(
    async (
      buffer: ArrayBuffer,
      meta: {
        filename?: string;
        title?: string;
        author?: string;
        source?: string;
        sourceId?: string;
        driveFileId?: string;
      }
    ) => {
      const fallbackName = meta.filename || meta.title || 'buku.pdf';
      const parsed = await parsePdfMetadataAndCover(buffer, fallbackName);
      const id = `bk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const now = new Date().toISOString();

      const record: BookRecord = {
        id,
        title: meta.title?.trim() || parsed.title || 'Buku Tanpa Judul',
        author: meta.author?.trim() || parsed.author || 'Penulis tidak diketahui',
        collection: 'Umum',
        totalPages: parsed.totalPages,
        currentPage: 1,
        lastReadAt: now,
        addedAt: now,
        fileSize: buffer.byteLength,
        hasLocalFile: true,
        coverDataUrl: parsed.coverDataUrl,
        fallbackCover: pickFallbackCover(id),
        bookmarks: [],
        source: meta.source,
        sourceId: meta.sourceId,
        driveFileId: meta.driveFileId,
        isFavorite: false,
      };

      await saveBook(record, buffer);
      await refreshLibrary();
      return record;
    },
    [refreshLibrary]
  );

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (files.length === 0) {
      showToast('Pilih file berformat PDF (.pdf).', 'error');
      return;
    }

    setIsUploading(true);
    let addedCount = 0;
    try {
      for (const file of files) {
        const buffer = await file.arrayBuffer();
        await ingestPdfBuffer(buffer, { filename: file.name, source: 'Lokal' });
        addedCount += 1;
      }
      showToast(`${addedCount} buku PDF berhasil ditambahkan ke Pustaka.`);
      setActiveView('library');
    } catch (err) {
      console.error('Upload PDF error:', err);
      showToast('Gagal memproses file PDF. Pastikan file tidak terkunci password atau rusak.', 'error');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  // Open book in PdfReader (restores from Drive automatically if only metadata exists)
  const handleOpenBook = async (book: BookRecord) => {
    try {
      let buffer = await getPdfBinary(book.id);
      if (!buffer && book.driveFileId) {
        const activeToken = token || getAccessToken();
        if (!activeToken) {
          showToast('Silakan masuk kembali ke Google Drive untuk membuka cadangan PDF ini.', 'error');
          setActiveView('cloud');
          return;
        }
        showToast(`Mengunduh "${book.title}" dari Google Drive...`);
        buffer = await downloadPdfFromDrive(activeToken, book.driveFileId);
        await savePdfBinary(book.id, buffer);
        await refreshLibrary();
      }
      if (!buffer) {
        showToast(
          'File PDF lokal tidak tersedia untuk buku ini. Tambahkan ulang file PDF atau pulihkan dari Google Drive.',
          'error'
        );
        return;
      }
      setOpenBookBuffer(buffer);
      setOpenBookId(book.id);
    } catch (err) {
      if (!handleDriveAuthFailure(err)) {
        showToast(err instanceof Error ? err.message : 'Gagal membuka file PDF.', 'error');
      }
    }
  };

  const handleUpdateBook = useCallback(async (updated: BookRecord) => {
    setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    try {
      await saveBook(updated);
    } catch (err) {
      console.error('Persist book update failed:', err);
    }
  }, []);

  const handleCreateCollection = (name: string) => {
    if (collections.includes(name)) return;
    const next = [...collections, name];
    setCollections(next);
    saveCollections(next);
    showToast(`Koleksi "${name}" ditambahkan.`);
  };

  const handleToggleFavorite = (book: BookRecord) => {
    handleUpdateBook({ ...book, isFavorite: !book.isFavorite });
  };

  // Destructive & Drive actions with mandatory confirmation modal
  const requestBackupBookToDrive = (book: BookRecord) => {
    const activeToken = token || getAccessToken();
    if (!activeToken) {
      showToast('Sesi Google Drive berakhir. Masuk ulang terlebih dahulu.', 'error');
      setActiveView('cloud');
      return;
    }

    setPendingConfirm({
      title: 'Cadangkan PDF ke Google Drive?',
      description: `File PDF "${book.title}" akan diunggah ke folder TheBookReader di Google Drive Anda.`,
      details: [`Ukuran: ${(book.fileSize / (1024 * 1024)).toFixed(2)} MB`, `Koleksi: ${book.collection}`],
      confirmLabel: 'Unggah ke Drive',
      tone: 'primary',
      action: async () => {
        setBusyBookId(book.id);
        try {
          const buffer = await getPdfBinary(book.id);
          if (!buffer) {
            throw new Error('File PDF lokal tidak ditemukan.');
          }
          const driveFileId = await uploadPdfToDrive(activeToken, book, buffer);
          const updated: BookRecord = { ...book, driveFileId };
          await saveBook(updated);
          await refreshLibrary();
          showToast(`"${book.title}" berhasil dicadangkan ke Google Drive.`);
        } catch (err) {
          if (!handleDriveAuthFailure(err)) {
            showToast(err instanceof Error ? err.message : 'Gagal mengunggah ke Drive.', 'error');
          }
        } finally {
          setBusyBookId(null);
        }
      },
    });
  };

  const requestRestoreBookFromDrive = async (book: BookRecord) => {
    if (!book.driveFileId) return;
    const activeToken = token || getAccessToken();
    if (!activeToken) {
      showToast('Sesi Google Drive berakhir. Masuk ulang terlebih dahulu.', 'error');
      setActiveView('cloud');
      return;
    }
    setBusyBookId(book.id);
    try {
      const buffer = await downloadPdfFromDrive(activeToken, book.driveFileId);
      await savePdfBinary(book.id, buffer);
      await refreshLibrary();
      showToast(`"${book.title}" berhasil dipulihkan ke penyimpanan lokal.`);
    } catch (err) {
      if (!handleDriveAuthFailure(err)) {
        showToast(err instanceof Error ? err.message : 'Gagal memulihkan file.', 'error');
      }
    } finally {
      setBusyBookId(null);
    }
  };

  const requestRemoveLocalFile = (book: BookRecord) => {
    setPendingConfirm({
      title: 'Hapus file PDF lokal?',
      description: `File PDF "${book.title}" akan dihapus dari penyimpanan browser untuk menghemat ruang. Progres membaca (${book.currentPage}/${book.totalPages} hlm) dan ${book.bookmarks.length} penanda halaman tetap tersimpan.`,
      details: book.driveFileId
        ? ['Cadangan PDF tersedia di Google Drive dan dapat dipulihkan kapan saja.']
        : ['Buku ini belum dicadangkan ke Google Drive.'],
      confirmLabel: 'Bebaskan Ruang',
      tone: 'primary',
      action: async () => {
        setBusyBookId(book.id);
        try {
          await removeLocalPdfBinary(book.id);
          await refreshLibrary();
          showToast(`Ruang lokal dibebaskan untuk "${book.title}".`);
        } finally {
          setBusyBookId(null);
        }
      },
    });
  };

  const requestDeleteBook = (book: BookRecord) => {
    setPendingConfirm({
      title: 'Hapus buku dari Pustaka?',
      description: `Buku "${book.title}" beserta file PDF lokal, progres membaca, penanda halaman, dan cache terjemahannya akan dihapus permanen dari perangkat ini.`,
      details: book.driveFileId
        ? ['File cadangan di Google Drive tidak akan terhapus otomatis.']
        : undefined,
      confirmLabel: 'Hapus Permanen',
      tone: 'danger',
      action: async () => {
        setBusyBookId(book.id);
        try {
          await deleteBookCompletely(book.id);
          await refreshLibrary();
          showToast(`"${book.title}" telah dihapus dari Pustaka.`);
        } finally {
          setBusyBookId(null);
        }
      },
    });
  };

  const requestClearTranslations = () => {
    setPendingConfirm({
      title: 'Bersihkan cache terjemahan?',
      description: `Seluruh ${storageInfo.translationsCount} halaman terjemahan yang tersimpan di browser akan dihapus. File PDF dan penanda halaman Anda tetap aman.`,
      confirmLabel: 'Bersihkan Cache',
      tone: 'danger',
      action: async () => {
        await clearAllTranslationCache();
        await refreshLibrary();
        showToast('Cache terjemahan berhasil dibersihkan.');
      },
    });
  };

  const requestPushProgressToDrive = () => {
    const activeToken = token || getAccessToken();
    if (!activeToken) {
      setDriveError('Sesi Google Drive berakhir. Silakan masuk ulang.');
      return;
    }

    setPendingConfirm({
      title: 'Simpan progres ke Google Drive?',
      description:
        'Data progres membaca, koleksi, dan penanda halaman di file TheBookReader_Progress.json pada Google Drive akan diperbarui sesuai koleksi saat ini.',
      details: [`${books.length} buku`, `${collections.length} koleksi`],
      confirmLabel: 'Simpan ke Drive',
      tone: 'primary',
      action: async () => {
        setIsSyncingDrive(true);
        setDriveError(null);
        try {
          const { updatedAt } = await saveProgressToDrive(activeToken, books, collections);
          setLastSyncedAt(updatedAt);
          await refreshDriveFiles(activeToken);
          showToast('Progres membaca berhasil disinkronkan ke Google Drive.');
        } catch (err) {
          if (!handleDriveAuthFailure(err)) {
            setDriveError(err instanceof Error ? err.message : 'Gagal menyimpan progres.');
          }
        } finally {
          setIsSyncingDrive(false);
        }
      },
    });
  };

  const requestPullProgressFromDrive = () => {
    const activeToken = token || getAccessToken();
    if (!activeToken) {
      setDriveError('Sesi Google Drive berakhir. Silakan masuk ulang.');
      return;
    }

    setPendingConfirm({
      title: 'Muat progres dari Google Drive?',
      description:
        'Data buku, koleksi, halaman terakhir, dan penanda halaman akan digabungkan dengan data dari Google Drive Anda. File PDF lokal yang sudah ada tidak akan dihapus.',
      confirmLabel: 'Muat & Gabungkan',
      tone: 'primary',
      action: async () => {
        setIsSyncingDrive(true);
        setDriveError(null);
        try {
          const payload = await loadProgressFromDrive(activeToken);
          if (!payload) {
            showToast('Belum ditemukan file progres di folder TheBookReader Google Drive.');
            return;
          }

          if (Array.isArray(payload.collections) && payload.collections.length > 0) {
            const mergedCols = Array.from(new Set([...collections, ...payload.collections]));
            setCollections(mergedCols);
            saveCollections(mergedCols);
          }

          const localMap = new Map(books.map((b) => [b.id, b]));
          for (const remote of payload.books) {
            const existing = localMap.get(remote.id);
            if (existing) {
              const remoteNewer =
                new Date(remote.lastReadAt || 0).getTime() >=
                new Date(existing.lastReadAt || 0).getTime();
              await saveBook({
                ...existing,
                currentPage: remoteNewer ? remote.currentPage : existing.currentPage,
                lastReadAt: remoteNewer ? remote.lastReadAt : existing.lastReadAt,
                bookmarks:
                  remote.bookmarks.length >= existing.bookmarks.length
                    ? remote.bookmarks
                    : existing.bookmarks,
                driveFileId: existing.driveFileId || remote.driveFileId,
                collection: remote.collection || existing.collection,
                isFavorite: remote.isFavorite ?? existing.isFavorite,
              });
            } else {
              await saveBook({
                ...remote,
                hasLocalFile: false,
                fallbackCover: pickFallbackCover(remote.id),
              });
            }
          }

          setLastSyncedAt(payload.updatedAt);
          await refreshLibrary();
          showToast(`Berhasil memuat progres untuk ${payload.books.length} buku dari Google Drive.`);
        } catch (err) {
          if (!handleDriveAuthFailure(err)) {
            setDriveError(err instanceof Error ? err.message : 'Gagal memuat progres dari Drive.');
          }
        } finally {
          setIsSyncingDrive(false);
        }
      },
    });
  };

  const handleImportDrivePdf = async (file: DriveFileSummary) => {
    const activeToken = token || getAccessToken();
    if (!activeToken) {
      setDriveError('Sesi Google Drive berakhir. Silakan masuk ulang.');
      return;
    }

    const alreadyLinked = books.find((b) => b.driveFileId === file.id);
    if (alreadyLinked && alreadyLinked.hasLocalFile) {
      handleOpenBook(alreadyLinked);
      return;
    }

    setIsSyncingDrive(true);
    try {
      showToast(`Mengunduh "${file.name}" dari Google Drive...`);
      const buffer = await downloadPdfFromDrive(activeToken, file.id);
      if (alreadyLinked) {
        await savePdfBinary(alreadyLinked.id, buffer);
        await refreshLibrary();
        showToast(`"${alreadyLinked.title}" dipulihkan ke Pustaka lokal.`);
      } else {
        await ingestPdfBuffer(buffer, {
          filename: file.name,
          source: 'Google Drive',
          driveFileId: file.id,
        });
        showToast(`"${file.name}" berhasil dibuka ke Pustaka.`);
      }
      setActiveView('library');
    } catch (err) {
      if (!handleDriveAuthFailure(err)) {
        showToast(err instanceof Error ? err.message : 'Gagal mengunduh PDF dari Drive.', 'error');
      }
    } finally {
      setIsSyncingDrive(false);
    }
  };

  const requestDeleteDriveFile = (file: DriveFileSummary) => {
    const activeToken = token || getAccessToken();
    if (!activeToken) {
      setDriveError('Sesi Google Drive berakhir. Silakan masuk ulang.');
      return;
    }

    setPendingConfirm({
      title: 'Hapus file dari Google Drive?',
      description: `File "${file.name}" akan dihapus permanen dari folder TheBookReader di Google Drive Anda. Tindakan ini tidak dapat dibatalkan.`,
      confirmLabel: 'Hapus dari Drive',
      tone: 'danger',
      action: async () => {
        try {
          await deleteDriveFile(activeToken, file.id);
          await refreshDriveFiles(activeToken);
          // Unlink local metadata if matching driveFileId
          const linked = books.find((b) => b.driveFileId === file.id);
          if (linked) {
            await saveBook({ ...linked, driveFileId: undefined });
            await refreshLibrary();
          }
          showToast(`"${file.name}" telah dihapus dari Google Drive.`);
        } catch (err) {
          if (!handleDriveAuthFailure(err)) {
            showToast(err instanceof Error ? err.message : 'Gagal menghapus file dari Drive.', 'error');
          }
        }
      },
    });
  };

  const handleConfirmExecute = async () => {
    if (!pendingConfirm) return;
    setConfirmBusy(true);
    try {
      await pendingConfirm.action();
      setPendingConfirm(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const existingSourceIds = useMemo(
    () => new Set(books.map((b) => b.sourceId).filter(Boolean) as string[]),
    [books]
  );

  const openBook = useMemo(
    () => books.find((b) => b.id === openBookId) || null,
    [books, openBookId]
  );

  // Loading auth gate
  if (isCheckingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f8f9fa] dark:bg-[#0d1117] text-[#4b5563] dark:text-[#9ca3af]">
        <div className="flex flex-col items-center gap-3 text-sm">
          <Loader2 className="h-6 w-6 animate-spin text-[#1d4ed8] dark:text-[#60a5fa]" />
          <span>Menyiapkan TheBookReader...</span>
        </div>
      </div>
    );
  }

  // Signed-out connect screen (auto-bypassed in Capacitor Android APK into offline Local Mode)
  if ((needsAuth || !user) && !isLocalMode) {
    return (
      <SignedOutLanding
        isDark={isDark}
        textScale={textScale}
        onChangeTextScale={setTextScale}
        onToggleDark={() => setIsDark((v) => !v)}
        onSignIn={handleLogin}
        onContinueLocal={handleContinueLocal}
        isNativeApp={isNativeApp}
        isSigningIn={isLoggingIn}
        notice={authNotice}
      />
    );
  }

  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'library', label: 'Pustaka' },
    { id: 'discover', label: 'Cari Gratis' },
    { id: 'storage', label: 'Penyimpanan' },
    { id: 'cloud', label: 'Cloud Drive' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f5f7] dark:bg-[#0f141b] text-[#0b0f17] dark:text-[#f8fafc] transition-colors">
      {/* Hidden multi-file PDF input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        multiple
        className="hidden"
        onChange={(e) => handleFilesSelected(e.target.files)}
      />

      {/* Top Bar Contract: exactly 3 zones (Wordmark — 4 concise links — 1 primary action) */}
      <header className="sticky top-0 z-30 pt-[env(safe-area-inset-top)] border-b border-[#cbd5e1] dark:border-[#334155] bg-[#f4f5f7]/95 dark:bg-[#0f141b]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-4 sm:px-6 h-16 sm:h-[72px]">
          <button
            type="button"
            onClick={() => setActiveView('library')}
            className="font-serif text-xl sm:text-2xl font-bold tracking-tight text-[#0b0f17] dark:text-[#f8fafc] whitespace-nowrap shrink-0"
          >
            TheBookReader
          </button>

          <nav className="hidden md:flex items-center gap-6 text-base font-semibold">
            {navItems.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`py-2 border-b-[3px] transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#1e40af] dark:border-[#60a5fa] text-[#0b0f17] dark:text-[#f8fafc]'
                      : 'border-transparent text-[#334155] dark:text-[#cbd5e1] hover:text-[#0b0f17] dark:hover:text-[#f8fafc]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <HeaderControls
              isDark={isDark}
              textScale={textScale}
              onChangeTextScale={setTextScale}
              onToggleDark={() => setIsDark((v) => !v)}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              aria-label={isUploading ? 'Memproses PDF' : 'Tambah file PDF'}
              title="Tambah PDF"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#1e40af] hover:bg-[#1e3a8a] dark:bg-[#2563eb] dark:hover:bg-[#1d4ed8] px-3 sm:px-4 text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {isUploading ? (
                <Loader2 className="h-4 w-4 animate-spin shrink-0" />
              ) : (
                <Upload className="h-4 w-4 shrink-0" />
              )}
              <span className="hidden sm:inline">{isUploading ? 'Memproses...' : 'Tambah PDF'}</span>
            </button>
          </div>
        </div>

        {/* Mobile large nav row */}
        <nav className="flex md:hidden items-center justify-around border-t border-[#cbd5e1] dark:border-[#334155] px-1">
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`min-h-[46px] px-2 py-2 text-sm font-semibold border-b-[3px] whitespace-nowrap ${
                  active
                    ? 'border-[#1e40af] dark:border-[#60a5fa] text-[#0b0f17] dark:text-[#f8fafc]'
                    : 'border-transparent text-[#334155] dark:text-[#cbd5e1]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Workspace */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {activeView === 'library' && (
          <LibraryView
            books={books}
            collections={collections}
            isLoading={isLoadingLibrary}
            isUploading={isUploading}
            onAddPdfClick={() => fileInputRef.current?.click()}
            onDropPdfFiles={handleFilesSelected}
            onOpenBook={handleOpenBook}
            onEditBook={(b) => setEditingBook(b)}
            onDeleteBook={requestDeleteBook}
            onBackupToDrive={requestBackupBookToDrive}
            onToggleFavorite={handleToggleFavorite}
            onCreateCollection={handleCreateCollection}
            onGoDiscover={() => setActiveView('discover')}
            onGoCloud={() => setActiveView('cloud')}
            backingUpId={busyBookId}
          />
        )}

        {activeView === 'discover' && (
          <DiscoverView
            existingSourceIds={existingSourceIds}
            onImportPdfBuffer={async (buffer, meta) => {
              await ingestPdfBuffer(buffer, {
                title: meta.title,
                author: meta.author,
                source: meta.source,
                sourceId: meta.sourceId,
              });
              showToast(`"${meta.title}" berhasil ditambahkan ke Pustaka.`);
            }}
          />
        )}

        {activeView === 'storage' && (
          <StorageView
            books={books}
            storageInfo={storageInfo}
            onBackupToDrive={requestBackupBookToDrive}
            onRestoreFromDrive={requestRestoreBookFromDrive}
            onRemoveLocalFile={requestRemoveLocalFile}
            onDeleteBook={requestDeleteBook}
            onClearTranslations={requestClearTranslations}
            busyBookId={busyBookId}
          />
        )}

        {activeView === 'cloud' && (
          <CloudDriveView
            user={user}
            driveFiles={driveFiles}
            isLoadingFiles={isLoadingDriveFiles}
            isSyncing={isSyncingDrive}
            lastSyncedAt={lastSyncedAt}
            error={driveError}
            isNativeApp={isNativeApp}
            onRefresh={() => refreshDriveFiles()}
            onPushProgress={requestPushProgressToDrive}
            onPullProgress={requestPullProgressFromDrive}
            onImportDrivePdf={handleImportDrivePdf}
            onDeleteDriveFile={requestDeleteDriveFile}
            onReauth={handleLogin}
            onSignOut={handleSignOut}
          />
        )}
      </main>

      {/* Quiet High-Contrast Footer */}
      <footer className="border-t border-[#cbd5e1] dark:border-[#334155] py-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-6xl items-center justify-center sm:justify-start px-4 sm:px-6 text-sm text-[#334155] dark:text-[#cbd5e1]">
          <span>TheBookReader · Koleksi tersimpan lokal &amp; tersinkron ke Google Drive</span>
        </div>
      </footer>

      {/* High-Contrast Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 rounded-xl border-2 px-5 py-3 text-sm font-semibold shadow-xl max-w-[92vw] ${
            toast.tone === 'error'
              ? 'border-[#f87171] bg-[#fef2f2] dark:bg-[#450a0a] text-[#991b1b] dark:text-[#fecaca]'
              : 'border-[#60a5fa] bg-white dark:bg-[#18202b] text-[#0b0f17] dark:text-[#f8fafc]'
          }`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
            aria-label="Tutup pemberitahuan"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Fullscreen PDF Reader Studio */}
      {openBook && openBookBuffer && (
        <PdfReader
          book={openBook}
          pdfBuffer={openBookBuffer}
          initialReaderTheme={readerTheme}
          onThemeChange={(theme) => {
            setReaderTheme(theme);
            saveReaderTheme(theme);
          }}
          onUpdateBook={handleUpdateBook}
          onClose={() => {
            setOpenBookId(null);
            setOpenBookBuffer(null);
            refreshLibrary();
          }}
        />
      )}

      {/* Edit Metadata Modal */}
      <EditBookModal
        book={editingBook}
        collections={collections}
        onClose={() => setEditingBook(null)}
        onSave={(updated) => {
          handleUpdateBook(updated);
          showToast('Detail buku diperbarui.');
        }}
      />

      {/* Custom Confirmation Modal */}
      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title || ''}
        description={pendingConfirm?.description || ''}
        details={pendingConfirm?.details}
        confirmLabel={pendingConfirm?.confirmLabel}
        tone={pendingConfirm?.tone}
        busy={confirmBusy}
        onConfirm={handleConfirmExecute}
        onCancel={() => {
          if (!confirmBusy) setPendingConfirm(null);
        }}
      />
    </div>
  );
}
