import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ALargeSmall,
  ArrowLeft,
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Coffee,
  Eye,
  FileText,
  Globe,
  Headphones,
  Languages,
  Loader2,
  Moon,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Type,
  Volume2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { AudioEngine, BookRecord, BookmarkItem, ReaderMode, ReaderTheme } from '../types/book';
import { TRANSLATION_LANGUAGES } from '../types/book';
import {
  destroyPdfDocument,
  extractPageText,
  loadPdfDocument,
  type PdfDocumentProxy,
} from '../lib/pdf';
import {
  getCachedTranslation,
  loadReaderFontSize,
  saveReaderFontSize,
  setCachedTranslation,
} from '../lib/storage';

interface PdfReaderProps {
  book: BookRecord;
  pdfBuffer: ArrayBuffer;
  initialReaderTheme: ReaderTheme;
  onThemeChange: (theme: ReaderTheme) => void;
  onUpdateBook: (updated: BookRecord) => void;
  onClose: () => void;
}

type DrawerTab = 'translate' | 'bookmarks' | 'summary';
type LineSpacingMode = 'normal' | 'relaxed' | 'loose';
const AI_VOICES = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'];
const SPEED_OPTIONS = [0.75, 0.9, 1.0, 1.25, 1.5, 1.75, 2.0];

export function PdfReader({
  book,
  pdfBuffer,
  initialReaderTheme,
  onThemeChange,
  onUpdateBook,
  onClose,
}: PdfReaderProps) {
  const [pdfDoc, setPdfDoc] = useState<PdfDocumentProxy | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(Math.max(1, book.currentPage || 1));
  const [pageInput, setPageInput] = useState<string>(String(Math.max(1, book.currentPage || 1)));
  const [totalPages, setTotalPages] = useState<number>(book.totalPages || 1);
  const [zoom, setZoom] = useState<number>(1.2);
  const [readerMode, setReaderMode] = useState<ReaderMode>('pdf');
  const [readerTheme, setReaderTheme] = useState<ReaderTheme>(initialReaderTheme);
  const [invertDarkPdf, setInvertDarkPdf] = useState<boolean>(false);
  const [useNativeFallback, setUseNativeFallback] = useState<boolean>(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [isRenderingPage, setIsRenderingPage] = useState<boolean>(false);
  const [textFontSize, setTextFontSize] = useState<number>(() => loadReaderFontSize());
  const [lineSpacing, setLineSpacing] = useState<LineSpacingMode>('relaxed');

  const [pageText, setPageText] = useState<string>('');
  const [isExtractingText, setIsExtractingText] = useState(false);

  // Expandable reading settings panel with individually collapsible categories
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<{
    display: boolean;
    sizing: boolean;
    tools: boolean;
  }>({ display: true, sizing: true, tools: true });
  const [audioOptionsOpen, setAudioOptionsOpen] = useState(false);

  const toggleGroup = (key: 'display' | 'sizing' | 'tools') => {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Utility Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('translate');

  // Translation state
  const [targetLangCode, setTargetLangCode] = useState<string>('id-ID');
  const [translatedText, setTranslatedText] = useState<string>('');
  const [translationFromCache, setTranslationFromCache] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translateError, setTranslateError] = useState<string | null>(null);

  // Summary state
  const [summaryText, setSummaryText] = useState<string>('');
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  // Bookmarks state
  const [bookmarkNote, setBookmarkNote] = useState('');

  // Audio player state
  const [audioBarOpen, setAudioBarOpen] = useState(false);
  const [audioEngine, setAudioEngine] = useState<AudioEngine>('device');
  const [aiVoice, setAiVoice] = useState<string>('Kore');
  const [readSource, setReadSource] = useState<'original' | 'translated'>('original');
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const [autoAdvance, setAutoAdvance] = useState<boolean>(true);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isGeneratingAudio, setIsGeneratingAudio] = useState<boolean>(false);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);

  const [canvasEl, setCanvasEl] = useState<HTMLCanvasElement | null>(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const canvasWrapperRef = useRef<HTMLDivElement | null>(null);
  const renderTaskRef = useRef<{ cancel: () => void; promise?: Promise<unknown> } | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const bookRef = useRef(book);
  bookRef.current = book;

  // Create safe Blob URL for optional native browser PDF fallback viewer
  useEffect(() => {
    const blob = new Blob([pdfBuffer.slice(0)], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    setPdfBlobUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [pdfBuffer]);

  const stopAllAudio = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.currentTime = 0;
      audioElRef.current.src = '';
    }
    setIsPlaying(false);
    setIsGeneratingAudio(false);
  }, []);

  // Load PDF document once
  useEffect(() => {
    let cancelled = false;
    let loadedDoc: PdfDocumentProxy | null = null;
    setLoadError(null);

    loadPdfDocument(pdfBuffer)
      .then((doc) => {
        if (cancelled) {
          destroyPdfDocument(doc).catch(() => undefined);
          return;
        }
        loadedDoc = doc;
        setPdfDoc(doc);
        setTotalPages(doc.numPages);
        const clamped = Math.min(Math.max(1, bookRef.current.currentPage || 1), doc.numPages);
        setCurrentPage(clamped);
        setPageInput(String(clamped));
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('PDF load failed:', err);
          setLoadError('Gagal memuat dokumen PDF. Pastikan file tidak rusak.');
        }
      });

    return () => {
      cancelled = true;
      stopAllAudio();
      if (loadedDoc) {
        destroyPdfDocument(loadedDoc).catch(() => undefined);
      }
    };
  }, [pdfBuffer, stopAllAudio]);

  // Persist reading progress whenever page changes
  useEffect(() => {
    setPageInput(String(currentPage));
    const latest = bookRef.current;
    if (latest.currentPage !== currentPage || latest.totalPages !== totalPages) {
      onUpdateBook({
        ...latest,
        currentPage,
        totalPages,
        lastReadAt: new Date().toISOString(),
      });
    }
    setSummaryText('');
    setSummaryError(null);
  }, [currentPage, totalPages, onUpdateBook]);

  // Persist reader font size
  useEffect(() => {
    saveReaderFontSize(textFontSize);
  }, [textFontSize]);

  // Serialized PDF canvas renderer using pdfjs-dist v6 transform + background API
  useEffect(() => {
    if (!pdfDoc || readerMode !== 'pdf' || useNativeFallback || !canvasEl) return;
    let cancelled = false;

    const renderPage = async () => {
      setRenderError(null);
      setIsRenderingPage(true);
      try {
        const previousTask = renderTaskRef.current;
        if (previousTask) {
          previousTask.cancel();
          if (previousTask.promise) {
            await previousTask.promise.catch(() => undefined);
          }
          renderTaskRef.current = null;
        }
        if (cancelled) return;

        const page = await pdfDoc.getPage(currentPage);
        if (cancelled) return;

        const containerWidth = Math.max(
          320,
          canvasWrapperRef.current?.clientWidth || window.innerWidth - 48
        );
        const baseViewport = page.getViewport({ scale: 1 });
        const fitScale = Math.min(1.65, Math.max(0.55, (containerWidth - 40) / baseViewport.width));
        const finalScale = fitScale * zoom;
        const viewport = page.getViewport({ scale: finalScale });

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cssWidth = Math.max(1, Math.floor(viewport.width));
        const cssHeight = Math.max(1, Math.floor(viewport.height));
        canvasEl.width = Math.max(1, Math.floor(cssWidth * dpr));
        canvasEl.height = Math.max(1, Math.floor(cssHeight * dpr));
        canvasEl.style.width = `${cssWidth}px`;
        canvasEl.style.height = `${cssHeight}px`;

        const ctx = canvasEl.getContext('2d', { alpha: false });
        if (!ctx) {
          throw new Error('Tidak dapat membuat kanvas grafis untuk menampilkan PDF.');
        }

        const task = page.render({
          canvasContext: ctx,
          canvas: canvasEl,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
          background: '#ffffff',
        });
        renderTaskRef.current = task;
        await task.promise;
        if (renderTaskRef.current === task) {
          renderTaskRef.current = null;
        }
      } catch (err: unknown) {
        if (
          err &&
          typeof err === 'object' &&
          'name' in err &&
          err.name === 'RenderingCancelledException'
        ) {
          return;
        }
        console.error('Render page error:', err);
        if (!cancelled) {
          setRenderError(
            'Halaman ini gagal digambar dengan pembaca standar. Coba aktifkan tombol "Mode Browser" di atas.'
          );
        }
      } finally {
        if (!cancelled) {
          setIsRenderingPage(false);
        }
      }
    };

    renderPage();
    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
      }
    };
  }, [pdfDoc, currentPage, zoom, readerMode, useNativeFallback, canvasEl]);

  // Extract page text
  useEffect(() => {
    if (!pdfDoc) return;
    let cancelled = false;
    setIsExtractingText(true);
    extractPageText(pdfDoc, currentPage)
      .then((text) => {
        if (!cancelled) setPageText(text);
      })
      .catch(() => {
        if (!cancelled) setPageText('');
      })
      .finally(() => {
        if (!cancelled) setIsExtractingText(false);
      });

    return () => {
      cancelled = true;
    };
  }, [pdfDoc, currentPage]);

  // Load cached translation
  useEffect(() => {
    let cancelled = false;
    setTranslateError(null);
    getCachedTranslation(book.id, currentPage, targetLangCode)
      .then((cached) => {
        if (cancelled) return;
        if (cached) {
          setTranslatedText(cached);
          setTranslationFromCache(true);
        } else {
          setTranslatedText('');
          setTranslationFromCache(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setTranslatedText('');
          setTranslationFromCache(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [book.id, currentPage, targetLangCode]);

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.key === 'ArrowRight') {
        setCurrentPage((p) => Math.min(totalPages, p + 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentPage((p) => Math.max(1, p - 1));
      } else if (e.key === 'Escape' && drawerOpen) {
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [totalPages, drawerOpen]);

  useEffect(() => {
    if (audioElRef.current) {
      audioElRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  const handleSetTheme = (next: ReaderTheme) => {
    setReaderTheme(next);
    onThemeChange(next);
  };

  const handlePageJump = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number.parseInt(pageInput, 10);
    if (Number.isFinite(num)) {
      const clamped = Math.min(Math.max(1, num), totalPages);
      setCurrentPage(clamped);
      setPageInput(String(clamped));
    } else {
      setPageInput(String(currentPage));
    }
  };

  const currentBookmark = book.bookmarks.find((b) => b.page === currentPage);

  const toggleCurrentBookmark = () => {
    if (currentBookmark) {
      onUpdateBook({
        ...book,
        bookmarks: book.bookmarks.filter((b) => b.page !== currentPage),
      });
    } else {
      const next: BookmarkItem = {
        id: `bm_${Date.now()}`,
        page: currentPage,
        note: bookmarkNote.trim(),
        createdAt: new Date().toISOString(),
      };
      onUpdateBook({
        ...book,
        bookmarks: [...book.bookmarks, next].sort((a, b) => a.page - b.page),
      });
      setBookmarkNote('');
    }
  };

  const addBookmarkWithNote = (e: React.FormEvent) => {
    e.preventDefault();
    const existingIdx = book.bookmarks.findIndex((b) => b.page === currentPage);
    let nextBookmarks: BookmarkItem[];
    if (existingIdx >= 0) {
      nextBookmarks = [...book.bookmarks];
      nextBookmarks[existingIdx] = {
        ...nextBookmarks[existingIdx],
        note: bookmarkNote.trim(),
      };
    } else {
      nextBookmarks = [
        ...book.bookmarks,
        {
          id: `bm_${Date.now()}`,
          page: currentPage,
          note: bookmarkNote.trim(),
          createdAt: new Date().toISOString(),
        },
      ].sort((a, b) => a.page - b.page);
    }
    onUpdateBook({ ...book, bookmarks: nextBookmarks });
    setBookmarkNote('');
  };

  const removeBookmark = (id: string) => {
    onUpdateBook({
      ...book,
      bookmarks: book.bookmarks.filter((b) => b.id !== id),
    });
  };

  const handleTranslate = async () => {
    if (!pageText.trim()) {
      setTranslateError(
        'Halaman ini tidak memiliki teks yang bisa dibaca (mungkin berupa foto atau hasil scan).'
      );
      return;
    }
    const langObj = TRANSLATION_LANGUAGES.find((l) => l.code === targetLangCode);
    const targetLanguage = langObj?.promptName || 'Bahasa Indonesia';

    setIsTranslating(true);
    setTranslateError(null);
    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: pageText, targetLanguage }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(
          'Fitur terjemahan membutuhkan server online (APP_SERVER_URL) dan belum tersedia di APK mode lokal.'
        );
      }
      const data = await res.json();
      if (!res.ok || !data.translatedText) {
        throw new Error(data.error || 'Gagal menerjemahkan halaman.');
      }
      setTranslatedText(data.translatedText);
      setTranslationFromCache(false);
      await setCachedTranslation(book.id, currentPage, targetLangCode, data.translatedText);
    } catch (err) {
      setTranslateError(err instanceof Error ? err.message : 'Gagal menerjemahkan halaman.');
    } finally {
      setIsTranslating(false);
    }
  };

  const handleSummarize = async () => {
    if (!pageText.trim()) {
      setSummaryError('Halaman ini tidak memiliki teks untuk diringkas.');
      return;
    }
    const langObj = TRANSLATION_LANGUAGES.find((l) => l.code === targetLangCode);
    setIsSummarizing(true);
    setSummaryError(null);
    try {
      const res = await fetch('/api/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: pageText,
          targetLanguage: langObj?.promptName || 'Bahasa Indonesia',
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(
          'Fitur ringkasan membutuhkan server online (APP_SERVER_URL) dan belum tersedia di APK mode lokal.'
        );
      }
      const data = await res.json();
      if (!res.ok || !data.summary) {
        throw new Error(data.error || 'Gagal membuat ringkasan.');
      }
      setSummaryText(data.summary);
    } catch (err) {
      setSummaryError(err instanceof Error ? err.message : 'Gagal meringkas halaman.');
    } finally {
      setIsSummarizing(false);
    }
  };

  const playWithDeviceSpeech = useCallback(
    (textToRead: string, langCode: string) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setAudioNotice('Perangkat ini tidak mendukung pembaca suara bawaan.');
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(textToRead);
      utterance.lang = langCode;
      utterance.rate = playbackRate;

      const voices = window.speechSynthesis.getVoices();
      const prefix = langCode.slice(0, 2).toLowerCase();
      const matchedVoice =
        voices.find((v) => v.lang.toLowerCase() === langCode.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
      if (matchedVoice) {
        utterance.voice = matchedVoice;
      }

      utterance.onend = () => {
        setIsPlaying(false);
        if (autoAdvance && currentPage < totalPages) {
          setCurrentPage((p) => p + 1);
        }
      };
      utterance.onerror = () => {
        setIsPlaying(false);
      };

      setIsPlaying(true);
      setAudioNotice(null);
      window.speechSynthesis.speak(utterance);
    },
    [playbackRate, autoAdvance, currentPage, totalPages]
  );

  const handleTogglePlayAudio = async (forceSource?: 'original' | 'translated') => {
    setAudioNotice(null);
    if (isPlaying && !forceSource) {
      stopAllAudio();
      return;
    }

    stopAllAudio();
    setAudioBarOpen(true);

    const activeSource = forceSource || readSource;
    if (forceSource) setReadSource(forceSource);

    const textToRead = activeSource === 'translated' ? translatedText : pageText;
    if (!textToRead.trim()) {
      setAudioNotice(
        activeSource === 'translated'
          ? 'Terjemahkan halaman ini dulu sebelum mendengarkan versi terjemahan.'
          : 'Tidak ada teks yang bisa dibacakan pada halaman ini.'
      );
      return;
    }

    const langCode = activeSource === 'translated' ? targetLangCode : 'id-ID';

    if (audioEngine === 'device') {
      playWithDeviceSpeech(textToRead, langCode);
      return;
    }

    setIsGeneratingAudio(true);
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: textToRead,
          language: langCode,
          voice: aiVoice,
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error('Suara AI membutuhkan server online.');
      }
      const data = await res.json();
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || 'Gagal membuat suara AI.');
      }

      if (!audioElRef.current) {
        audioElRef.current = new Audio();
      }
      const audio = audioElRef.current;
      audio.src = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
      audio.playbackRate = playbackRate;
      audio.onended = () => {
        setIsPlaying(false);
        if (autoAdvance && currentPage < totalPages) {
          setCurrentPage((p) => p + 1);
        }
      };
      audio.onerror = () => {
        setIsPlaying(false);
        setAudioNotice('Gagal memutar audio AI.');
      };
      await audio.play();
      setIsPlaying(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Layanan suara AI bermasalah.';
      setAudioNotice(`${msg} Otomatis memakai Suara Perangkat.`);
      playWithDeviceSpeech(textToRead, langCode);
    } finally {
      setIsGeneratingAudio(false);
    }
  };

  // High-contrast theme surfaces
  const surfaceClasses =
    readerTheme === 'dark'
      ? 'bg-[#0f141b] text-[#f8fafc]'
      : readerTheme === 'sepia'
        ? 'bg-[#f4edde] text-[#241c13]'
        : 'bg-[#eef1f5] text-[#0b0f17]';

  const chromeClasses =
    readerTheme === 'dark'
      ? 'bg-[#18202b] border-[#334155] text-[#f8fafc]'
      : readerTheme === 'sepia'
        ? 'bg-[#e9dfc9] border-[#cbbca0] text-[#241c13]'
        : 'bg-white border-[#cbd5e1] text-[#0b0f17]';

  const paperClasses =
    readerTheme === 'dark'
      ? 'bg-[#18202b] text-[#f8fafc] border-[#334155]'
      : readerTheme === 'sepia'
        ? 'bg-[#fcf8ef] text-[#241c13] border-[#d6c8ad]'
        : 'bg-white text-[#0b0f17] border-[#cbd5e1]';

  const subtleBtn =
    readerTheme === 'dark'
      ? 'border-[#475569] bg-[#0f141b] text-[#f8fafc] hover:bg-[#243040]'
      : readerTheme === 'sepia'
        ? 'border-[#c2b293] bg-[#f7f1e3] text-[#241c13] hover:bg-[#e5d9bf]'
        : 'border-[#cbd5e1] bg-[#f8fafc] text-[#0b0f17] hover:bg-[#e2e8f0]';

  const activeBtn =
    readerTheme === 'dark'
      ? 'border-[#60a5fa] bg-[#2563eb] text-white'
      : 'border-[#1e40af] bg-[#1e40af] text-white';

  const lineHeightValue = lineSpacing === 'normal' ? 1.6 : lineSpacing === 'relaxed' ? 1.9 : 2.25;

  return (
    <div className={`fixed inset-0 z-50 flex flex-col ${surfaceClasses} transition-colors`}>
      {/* Minimal single-row top header — leaves maximum room for the book */}
      <header className={`border-b px-3 sm:px-4 pt-[calc(0.5rem+env(safe-area-inset-top))] pb-2 ${chromeClasses} shrink-0`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                stopAllAudio();
                onClose();
              }}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border-2 px-3 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${subtleBtn}`}
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Kembali</span>
            </button>

            <h2 className="font-serif text-base sm:text-lg font-bold truncate">
              {book.title}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handleSetTheme(readerTheme === 'dark' ? 'light' : 'dark')}
              className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border-2 transition-colors ${subtleBtn}`}
              aria-label={readerTheme === 'dark' ? 'Ganti kertas terang' : 'Ganti kertas gelap'}
              title={readerTheme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
            >
              {readerTheme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>

            <button
              type="button"
              onClick={toggleCurrentBookmark}
              className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border-2 transition-colors ${
                currentBookmark ? activeBtn : subtleBtn
              }`}
              aria-label={currentBookmark ? 'Hapus penanda halaman' : 'Tandai halaman ini'}
              title={currentBookmark ? 'Hapus Penanda' : 'Tandai Halaman'}
            >
              <Bookmark className={`h-5 w-5 ${currentBookmark ? 'fill-current' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => setAudioBarOpen((v) => !v)}
              className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border-2 transition-colors ${
                audioBarOpen || isPlaying ? activeBtn : subtleBtn
              }`}
              aria-label="Pembaca suara"
              title="Dengarkan"
            >
              <Headphones className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen((v) => !v)}
              aria-expanded={settingsOpen}
              aria-label="Pengaturan baca"
              title="Pengaturan Baca"
              className={`inline-flex h-11 items-center gap-1.5 rounded-xl border-2 px-3 text-sm font-semibold transition-colors whitespace-nowrap ${
                settingsOpen ? activeBtn : subtleBtn
              }`}
            >
              <SlidersHorizontal className="h-5 w-5 shrink-0" />
              <span className="hidden sm:inline">Pengaturan</span>
            </button>
          </div>
        </div>

        {/* Collapsible & Categorized Reading Settings Panel */}
        {settingsOpen && (
          <div className="mt-3 pt-3 border-t border-black/10 dark:border-white/10 space-y-2.5 max-h-[60vh] overflow-y-auto">
            {/* Group 1: Tampilan */}
            <div className="rounded-xl border border-black/10 dark:border-white/10 p-2.5">
              <button
                type="button"
                onClick={() => toggleGroup('display')}
                aria-expanded={openGroups.display}
                className="flex w-full items-center justify-between gap-2 text-left text-xs font-bold opacity-85"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Eye className="h-4 w-4" />
                  <span>Tampilan &amp; Kertas</span>
                </span>
                {openGroups.display ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>
              {openGroups.display && (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setReaderMode('pdf');
                        setUseNativeFallback(false);
                      }}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-sm font-semibold whitespace-nowrap ${
                        readerMode === 'pdf' && !useNativeFallback ? activeBtn : subtleBtn
                      }`}
                    >
                      <FileText className="h-4 w-4" />
                      <span>Asli</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReaderMode('text');
                        setUseNativeFallback(false);
                      }}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-sm font-semibold whitespace-nowrap ${
                        readerMode === 'text' ? activeBtn : subtleBtn
                      }`}
                    >
                      <Type className="h-4 w-4" />
                      <span>Teks Besar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReaderMode('pdf');
                        setUseNativeFallback(true);
                      }}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-sm font-semibold whitespace-nowrap ${
                        readerMode === 'pdf' && useNativeFallback ? activeBtn : subtleBtn
                      }`}
                    >
                      <Globe className="h-4 w-4" />
                      <span>Browser</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSetTheme('light')}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-sm font-semibold whitespace-nowrap ${
                        readerTheme === 'light' ? activeBtn : subtleBtn
                      }`}
                    >
                      <Sun className="h-4 w-4" />
                      <span>Terang</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetTheme('sepia')}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-sm font-semibold whitespace-nowrap ${
                        readerTheme === 'sepia' ? activeBtn : subtleBtn
                      }`}
                    >
                      <Coffee className="h-4 w-4" />
                      <span>Sepia</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetTheme('dark')}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-sm font-semibold whitespace-nowrap ${
                        readerTheme === 'dark' ? activeBtn : subtleBtn
                      }`}
                    >
                      <Moon className="h-4 w-4" />
                      <span>Gelap</span>
                    </button>

                    {readerMode === 'pdf' && !useNativeFallback && readerTheme === 'dark' && (
                      <button
                        type="button"
                        onClick={() => setInvertDarkPdf((v) => !v)}
                        className={`min-h-[40px] rounded-xl border-2 px-3 py-1.5 text-sm font-semibold whitespace-nowrap ${
                          invertDarkPdf ? activeBtn : subtleBtn
                        }`}
                      >
                        {invertDarkPdf ? 'Kertas Hitam' : 'Kertas Asli'}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Group 2: Ukuran & Spasi */}
            <div className="rounded-xl border border-black/10 dark:border-white/10 p-2.5">
              <button
                type="button"
                onClick={() => toggleGroup('sizing')}
                aria-expanded={openGroups.sizing}
                className="flex w-full items-center justify-between gap-2 text-left text-xs font-bold opacity-85"
              >
                <span className="inline-flex items-center gap-1.5">
                  <ALargeSmall className="h-4 w-4" />
                  <span>{readerMode === 'text' ? 'Ukuran Huruf & Spasi' : 'Perbesar Halaman'}</span>
                </span>
                {openGroups.sizing ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>
              {openGroups.sizing && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {readerMode === 'text' ? (
                    <>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setTextFontSize((s) => Math.max(16, s - 2))}
                          className={`min-h-[40px] rounded-xl border-2 px-3 py-1.5 text-sm font-bold whitespace-nowrap ${subtleBtn}`}
                          aria-label="Perkecil huruf"
                        >
                          A-
                        </button>
                        <span className="w-12 text-center font-mono text-sm font-semibold tabular-nums">
                          {textFontSize}px
                        </span>
                        <button
                          type="button"
                          onClick={() => setTextFontSize((s) => Math.min(36, s + 2))}
                          className={`min-h-[40px] rounded-xl border-2 px-3 py-1.5 text-sm font-bold whitespace-nowrap ${subtleBtn}`}
                          aria-label="Perbesar huruf"
                        >
                          A+
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {(
                          [
                            { id: 'normal', label: 'Normal' },
                            { id: 'relaxed', label: 'Lega' },
                            { id: 'loose', label: 'Ekstra' },
                          ] as Array<{ id: LineSpacingMode; label: string }>
                        ).map((sp) => (
                          <button
                            key={sp.id}
                            type="button"
                            onClick={() => setLineSpacing(sp.id)}
                            className={`min-h-[40px] rounded-xl border-2 px-3 py-1.5 text-sm font-semibold whitespace-nowrap ${
                              lineSpacing === sp.id ? activeBtn : subtleBtn
                            }`}
                          >
                            {sp.label}
                          </button>
                        ))}
                      </div>
                    </>
                  ) : !useNativeFallback ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setZoom((z) => Math.max(0.65, Math.round((z - 0.15) * 100) / 100))
                        }
                        className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border-2 ${subtleBtn}`}
                        aria-label="Perkecil halaman"
                      >
                        <ZoomOut className="h-4 w-4" />
                      </button>
                      <span className="w-14 text-center font-mono text-sm font-semibold tabular-nums">
                        {Math.round(zoom * 100)}%
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setZoom((z) => Math.min(2.4, Math.round((z + 0.15) * 100) / 100))
                        }
                        className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border-2 ${subtleBtn}`}
                        aria-label="Perbesar halaman"
                      >
                        <ZoomIn className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs opacity-75">
                      Gunakan kontrol zoom bawaan di area baca.
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Group 3: Alat Bantu */}
            <div className="rounded-xl border border-black/10 dark:border-white/10 p-2.5">
              <button
                type="button"
                onClick={() => toggleGroup('tools')}
                aria-expanded={openGroups.tools}
                className="flex w-full items-center justify-between gap-2 text-left text-xs font-bold opacity-85"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4" />
                  <span>Alat Bantu</span>
                </span>
                {openGroups.tools ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>
              {openGroups.tools && (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerTab('translate');
                      setDrawerOpen(true);
                      setSettingsOpen(false);
                    }}
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-sm font-semibold whitespace-nowrap ${
                      drawerOpen && drawerTab === 'translate' ? activeBtn : subtleBtn
                    }`}
                  >
                    <Languages className="h-4 w-4" />
                    <span>Terjemah</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDrawerTab('bookmarks');
                      setDrawerOpen(true);
                      setSettingsOpen(false);
                    }}
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-sm font-semibold whitespace-nowrap tabular-nums ${
                      drawerOpen && drawerTab === 'bookmarks' ? activeBtn : subtleBtn
                    }`}
                  >
                    <Bookmark className="h-4 w-4" />
                    <span>Penanda ({book.bookmarks.length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDrawerTab('summary');
                      setDrawerOpen(true);
                      setSettingsOpen(false);
                    }}
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-sm font-semibold whitespace-nowrap ${
                      drawerOpen && drawerTab === 'summary' ? activeBtn : subtleBtn
                    }`}
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>Ringkas</span>
                  </button>
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold opacity-80 hover:opacity-100"
              >
                <ChevronUp className="h-3.5 w-3.5" />
                <span>Sembunyikan Panel</span>
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Content Area + Drawer */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        <div
          ref={canvasWrapperRef}
          className="flex-1 overflow-auto px-3 sm:px-6 py-6"
        >
          {loadError ? (
            <div className={`mx-auto my-8 max-w-md rounded-2xl border-2 p-7 text-center ${paperClasses}`}>
              <p className="text-base font-semibold text-[#b91c1c] dark:text-[#fca5a5]">
                {loadError}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-5 min-h-[48px] rounded-xl bg-[#1e40af] px-5 py-2.5 text-base font-semibold text-white"
              >
                Kembali ke Pustaka
              </button>
            </div>
          ) : !pdfDoc ? (
            <div className="my-20 flex flex-col items-center gap-3 text-base font-medium">
              <Loader2 className="h-8 w-8 animate-spin text-[#1e40af] dark:text-[#60a5fa]" />
              <span>Sedang membuka buku PDF...</span>
            </div>
          ) : readerMode === 'pdf' && useNativeFallback && pdfBlobUrl ? (
            <div className="mx-auto w-full h-full min-h-[75vh] max-w-5xl rounded-2xl overflow-hidden border-2 border-[#cbd5e1] dark:border-[#334155] bg-white">
              <iframe
                src={`${pdfBlobUrl}#page=${currentPage}`}
                title={book.title}
                className="h-full w-full min-h-[75vh] border-0"
              />
            </div>
          ) : readerMode === 'pdf' ? (
            <div className="flex flex-col items-center gap-4">
              {renderError && (
                <div className={`w-full max-w-xl rounded-xl border-2 border-[#f87171] bg-[#fef2f2] dark:bg-[#450a0a]/60 p-4 text-center text-sm font-semibold text-[#991b1b] dark:text-[#fecaca]`}>
                  <p>{renderError}</p>
                  <button
                    type="button"
                    onClick={() => setUseNativeFallback(true)}
                    className="mt-3 min-h-[42px] rounded-lg bg-[#1e40af] px-4 py-2 text-sm font-semibold text-white"
                  >
                    Buka dengan Mode Browser
                  </button>
                </div>
              )}

              <div className="relative shrink-0 rounded-xl shadow-lg border border-black/20 dark:border-white/20 bg-white overflow-hidden">
                {isRenderingPage && (
                  <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/70">
                    <Loader2 className="h-7 w-7 animate-spin text-[#1e40af]" />
                  </div>
                )}
                <canvas
                  ref={setCanvasEl}
                  className={
                    readerTheme === 'dark'
                      ? invertDarkPdf
                        ? 'pdf-canvas-dark block'
                        : 'pdf-canvas-dim block'
                      : readerTheme === 'sepia'
                        ? 'pdf-canvas-sepia block'
                        : 'block'
                  }
                />
              </div>
            </div>
          ) : (
            <article
              className={`mx-auto shrink-0 w-full max-w-[74ch] rounded-2xl border-2 px-6 sm:px-12 py-8 sm:py-10 shadow-sm ${paperClasses}`}
            >
              <p className="font-mono text-sm font-medium opacity-75 tabular-nums mb-6">
                Halaman {currentPage} dari {totalPages}
              </p>
              {isExtractingText ? (
                <div className="flex items-center gap-3 text-base">
                  <Loader2 className="h-5 w-5 animate-spin" />
                  <span>Menyiapkan teks halaman...</span>
                </div>
              ) : pageText ? (
                <div
                  className="font-sans whitespace-pre-wrap"
                  style={{ fontSize: `${textFontSize}px`, lineHeight: lineHeightValue }}
                >
                  {pageText}
                </div>
              ) : (
                <p className="text-base leading-relaxed opacity-85">
                  Halaman ini tidak memiliki teks yang dapat diperbesar (kemungkinan halaman berupa
                  gambar atau scan). Silakan pilih tombol <strong>Halaman Asli</strong> atau{' '}
                  <strong>Mode Browser</strong> di atas untuk melihatnya.
                </p>
              )}
            </article>
          )}
        </div>

        {/* Right Utility Drawer */}
        {drawerOpen && (
          <aside
            className={`w-full sm:w-[420px] border-l-2 ${chromeClasses} flex flex-col shrink-0 absolute sm:static inset-0 z-20`}
          >
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-black/10 dark:border-white/10">
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'translate', label: 'Terjemahan' },
                    { id: 'bookmarks', label: 'Penanda' },
                    { id: 'summary', label: 'Ringkasan' },
                  ] as Array<{ id: DrawerTab; label: string }>
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDrawerTab(t.id)}
                    className={`min-h-[42px] px-3 py-1.5 text-sm font-semibold rounded-lg border-2 whitespace-nowrap ${
                      drawerTab === t.id ? activeBtn : subtleBtn
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border ${subtleBtn}`}
                aria-label="Tutup panel"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* TRANSLATE */}
              {drawerTab === 'translate' && (
                <>
                  <div className="space-y-2">
                    <label htmlFor="target-lang" className="block text-sm font-semibold">
                      Pilih Bahasa Terjemahan
                    </label>
                    <select
                      id="target-lang"
                      value={targetLangCode}
                      onChange={(e) => setTargetLangCode(e.target.value)}
                      className={`min-h-[48px] w-full rounded-xl border-2 px-3.5 py-2 text-base font-medium ${subtleBtn}`}
                    >
                      {TRANSLATION_LANGUAGES.map((l) => (
                        <option
                          key={l.code}
                          value={l.code}
                          className="bg-white text-[#0b0f17] dark:bg-[#18202b] dark:text-[#f8fafc]"
                        >
                          {l.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    <button
                      type="button"
                      onClick={handleTranslate}
                      disabled={isTranslating || isExtractingText}
                      className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#1e40af] hover:bg-[#1e3a8a] dark:bg-[#2563eb] px-4 py-2.5 text-base font-semibold text-white disabled:opacity-60"
                    >
                      {isTranslating ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <Languages className="h-5 w-5" />
                      )}
                      <span>
                        {isTranslating
                          ? 'Sedang Menerjemahkan...'
                          : translatedText
                            ? 'Terjemahkan Ulang Halaman'
                            : 'Terjemahkan Halaman Ini'}
                      </span>
                    </button>

                    {translatedText && (
                      <button
                        type="button"
                        onClick={() => handleTogglePlayAudio('translated')}
                        className={`inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border-2 px-4 py-2 text-sm font-semibold ${subtleBtn}`}
                      >
                        <Volume2 className="h-5 w-5" />
                        <span>Bacakan Hasil Terjemahan</span>
                      </button>
                    )}
                  </div>

                  {translateError && (
                    <p className="rounded-xl border-2 border-[#f87171] bg-[#fef2f2] dark:bg-[#450a0a]/60 p-4 text-sm font-medium text-[#991b1b] dark:text-[#fecaca]">
                      {translateError}
                    </p>
                  )}

                  {translatedText ? (
                    <div className="space-y-2">
                      <p className="text-sm font-medium opacity-80">
                        Halaman {currentPage}
                        {translationFromCache ? ' · Tersimpan di perangkat' : ' · Baru diterjemahkan'}
                      </p>
                      <div
                        className={`rounded-xl border-2 p-5 whitespace-pre-wrap ${paperClasses}`}
                        style={{
                          fontSize: `${Math.min(26, Math.max(16, textFontSize - 2))}px`,
                          lineHeight: 1.8,
                        }}
                      >
                        {translatedText}
                      </div>
                    </div>
                  ) : (
                    !isTranslating && (
                      <p className="text-sm leading-relaxed opacity-85">
                        Tekan tombol biru di atas untuk menerjemahkan halaman ini ke bahasa pilihan
                        Anda. Hasilnya tersimpan otomatis agar cepat dibuka kembali.
                      </p>
                    )
                  )}
                </>
              )}

              {/* BOOKMARKS */}
              {drawerTab === 'bookmarks' && (
                <>
                  <form onSubmit={addBookmarkWithNote} className="space-y-3">
                    <label htmlFor="bookmark-note" className="block text-sm font-semibold">
                      Catatan untuk Halaman {currentPage}
                    </label>
                    <input
                      id="bookmark-note"
                      type="text"
                      value={bookmarkNote}
                      onChange={(e) => setBookmarkNote(e.target.value)}
                      placeholder="Contoh: Bagian penting yang ingin dibaca ulang..."
                      className={`min-h-[48px] w-full rounded-xl border-2 px-4 py-2 text-base ${subtleBtn}`}
                    />
                    <button
                      type="submit"
                      className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#1e40af] hover:bg-[#1e3a8a] dark:bg-[#2563eb] px-4 py-2.5 text-base font-semibold text-white"
                    >
                      <Bookmark className="h-5 w-5" />
                      <span>
                        {currentBookmark ? 'Simpan Perubahan Penanda' : `Tandai Halaman ${currentPage}`}
                      </span>
                    </button>
                  </form>

                  <div className="pt-4 border-t border-black/10 dark:border-white/10 space-y-3">
                    <p className="text-sm font-semibold tabular-nums">
                      Penanda Tersimpan ({book.bookmarks.length})
                    </p>
                    {book.bookmarks.length === 0 ? (
                      <p className="text-sm opacity-75 py-4 text-center">
                        Belum ada penanda halaman pada buku ini.
                      </p>
                    ) : (
                      <ul className="space-y-2.5">
                        {book.bookmarks.map((bm) => (
                          <li
                            key={bm.id}
                            className={`flex items-start justify-between gap-2 rounded-xl border-2 p-3.5 ${paperClasses}`}
                          >
                            <button
                              type="button"
                              onClick={() => setCurrentPage(bm.page)}
                              className="text-left min-w-0 flex-1"
                            >
                              <p className="text-base font-bold text-[#1e40af] dark:text-[#93c5fd] tabular-nums">
                                Halaman {bm.page}
                              </p>
                              <p className="mt-1 text-sm opacity-90 leading-snug">
                                {bm.note || 'Tanpa catatan tambahan'}
                              </p>
                            </button>
                            <button
                              type="button"
                              onClick={() => removeBookmark(bm.id)}
                              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#b91c1c] dark:text-[#fca5a5] hover:bg-[#fef2f2] dark:hover:bg-[#450a0a]/40 shrink-0"
                              aria-label="Hapus penanda"
                            >
                              <Trash2 className="h-5 w-5" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              )}

              {/* SUMMARY */}
              {drawerTab === 'summary' && (
                <>
                  <button
                    type="button"
                    onClick={handleSummarize}
                    disabled={isSummarizing || isExtractingText}
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#1e40af] hover:bg-[#1e3a8a] dark:bg-[#2563eb] px-4 py-2.5 text-base font-semibold text-white disabled:opacity-60"
                  >
                    {isSummarizing ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <Sparkles className="h-5 w-5" />
                    )}
                    <span>{isSummarizing ? 'Sedang Meringkas...' : `Ringkas Halaman ${currentPage}`}</span>
                  </button>

                  {summaryError && (
                    <p className="rounded-xl border-2 border-[#f87171] bg-[#fef2f2] dark:bg-[#450a0a]/60 p-4 text-sm font-medium text-[#991b1b] dark:text-[#fecaca]">
                      {summaryError}
                    </p>
                  )}

                  {summaryText ? (
                    <div
                      className={`rounded-xl border-2 p-5 leading-relaxed whitespace-pre-wrap ${paperClasses}`}
                      style={{ fontSize: `${Math.min(22, Math.max(16, textFontSize - 3))}px` }}
                    >
                      {summaryText}
                    </div>
                  ) : (
                    !isSummarizing && (
                      <p className="text-sm leading-relaxed opacity-85">
                        Tekan tombol di atas untuk membaca inti sari singkat halaman ini agar mata
                        tidak cepat lelah.
                      </p>
                    )
                  )}
                </>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Compact Audio Player Bar with Collapsible Voice Options */}
      {audioBarOpen && (
        <div className={`border-t-2 px-4 py-2.5 ${chromeClasses} shrink-0`}>
          <div className="mx-auto max-w-6xl space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    stopAllAudio();
                    setCurrentPage((p) => Math.max(1, p - 1));
                  }}
                  disabled={currentPage <= 1}
                  className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border-2 disabled:opacity-40 ${subtleBtn}`}
                  aria-label="Halaman sebelumnya"
                >
                  <SkipBack className="h-5 w-5" />
                </button>

                <button
                  type="button"
                  onClick={() => handleTogglePlayAudio()}
                  disabled={isGeneratingAudio}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#1e40af] hover:bg-[#1e3a8a] dark:bg-[#2563eb] text-white transition-colors disabled:opacity-60"
                  aria-label={isPlaying ? 'Jeda pembacaan suara' : 'Putar pembacaan suara'}
                >
                  {isGeneratingAudio ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="h-5 w-5" />
                  ) : (
                    <Play className="h-5 w-5 translate-x-[1px]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    stopAllAudio();
                    setCurrentPage((p) => Math.min(totalPages, p + 1));
                  }}
                  disabled={currentPage >= totalPages}
                  className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border-2 disabled:opacity-40 ${subtleBtn}`}
                  aria-label="Halaman berikutnya"
                >
                  <SkipForward className="h-5 w-5" />
                </button>

                <span className="hidden sm:inline font-mono text-xs font-semibold opacity-75 tabular-nums pl-1">
                  {playbackRate}x · {readSource === 'translated' ? 'Terjemahan' : 'Asli'}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAudioOptionsOpen((v) => !v)}
                  aria-expanded={audioOptionsOpen}
                  className={`inline-flex h-10 items-center gap-1.5 rounded-xl border-2 px-3 text-xs font-semibold whitespace-nowrap ${
                    audioOptionsOpen ? activeBtn : subtleBtn
                  }`}
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  <span>Opsi</span>
                  {audioOptionsOpen ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    stopAllAudio();
                    setAudioBarOpen(false);
                  }}
                  className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border ${subtleBtn}`}
                  aria-label="Tutup pemutar suara"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {audioOptionsOpen && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-black/10 dark:border-white/10">
                <select
                  value={audioEngine}
                  onChange={(e) => {
                    stopAllAudio();
                    setAudioEngine(e.target.value as AudioEngine);
                  }}
                  className={`min-h-[40px] rounded-xl border-2 px-3 py-1.5 text-sm font-semibold ${subtleBtn}`}
                  aria-label="Pilih jenis suara"
                >
                  <option value="device" className="bg-white text-[#0b0f17] dark:bg-[#18202b] dark:text-[#f8fafc]">
                    Suara Perangkat
                  </option>
                  <option value="ai" className="bg-white text-[#0b0f17] dark:bg-[#18202b] dark:text-[#f8fafc]">
                    Suara AI
                  </option>
                </select>

                {audioEngine === 'ai' && (
                  <select
                    value={aiVoice}
                    onChange={(e) => setAiVoice(e.target.value)}
                    className={`min-h-[40px] rounded-xl border-2 px-3 py-1.5 text-sm font-semibold ${subtleBtn}`}
                    aria-label="Pilih karakter suara"
                  >
                    {AI_VOICES.map((v) => (
                      <option key={v} value={v} className="bg-white text-[#0b0f17] dark:bg-[#18202b] dark:text-[#f8fafc]">
                        {v}
                      </option>
                    ))}
                  </select>
                )}

                <select
                  value={readSource}
                  onChange={(e) => {
                    stopAllAudio();
                    setReadSource(e.target.value as 'original' | 'translated');
                  }}
                  className={`min-h-[40px] rounded-xl border-2 px-3 py-1.5 text-sm font-semibold ${subtleBtn}`}
                  aria-label="Pilih teks yang dibacakan"
                >
                  <option value="original" className="bg-white text-[#0b0f17] dark:bg-[#18202b] dark:text-[#f8fafc]">
                    Teks Asli
                  </option>
                  <option value="translated" className="bg-white text-[#0b0f17] dark:bg-[#18202b] dark:text-[#f8fafc]">
                    Hasil Terjemahan
                  </option>
                </select>

                <select
                  value={playbackRate}
                  onChange={(e) => setPlaybackRate(Number(e.target.value))}
                  className={`min-h-[40px] rounded-xl border-2 px-3 py-1.5 text-sm font-mono font-semibold tabular-nums ${subtleBtn}`}
                  aria-label="Kecepatan membaca"
                >
                  {SPEED_OPTIONS.map((rate) => (
                    <option key={rate} value={rate} className="bg-white text-[#0b0f17] dark:bg-[#18202b] dark:text-[#f8fafc]">
                      {rate}x
                    </option>
                  ))}
                </select>

                <label className="inline-flex min-h-[40px] items-center gap-2 text-sm font-medium cursor-pointer whitespace-nowrap px-1">
                  <input
                    type="checkbox"
                    checked={autoAdvance}
                    onChange={(e) => setAutoAdvance(e.target.checked)}
                    className="h-4 w-4 accent-[#1e40af]"
                  />
                  <span>Lanjut otomatis</span>
                </label>
              </div>
            )}

            {audioNotice && (
              <p className="text-sm font-medium text-[#92400e] dark:text-[#fde68a]">
                {audioNotice}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Big Bottom Page Turn Bar */}
      <footer
        className={`flex items-center justify-between gap-3 px-4 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] border-t-2 ${chromeClasses} shrink-0`}
      >
        <button
          type="button"
          onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
          disabled={currentPage <= 1}
          className={`inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border-2 px-4 py-2 text-sm sm:text-base font-semibold disabled:opacity-40 whitespace-nowrap ${subtleBtn}`}
        >
          <ChevronLeft className="h-5 w-5" />
          <span>Sebelumnya</span>
        </button>

        <form onSubmit={handlePageJump} className="flex items-center gap-2 text-sm sm:text-base tabular-nums font-semibold">
          <span className="hidden sm:inline">Hal.</span>
          <input
            type="text"
            inputMode="numeric"
            value={pageInput}
            onChange={(e) => setPageInput(e.target.value)}
            onBlur={handlePageJump}
            className={`h-11 w-16 rounded-xl border-2 px-2 text-center font-mono text-base font-bold ${subtleBtn}`}
            aria-label="Nomor halaman"
          />
          <span>/ {totalPages}</span>
        </form>

        <button
          type="button"
          onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
          disabled={currentPage >= totalPages}
          className={`inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border-2 px-4 py-2 text-sm sm:text-base font-semibold disabled:opacity-40 whitespace-nowrap ${activeBtn}`}
        >
          <span>Berikutnya</span>
          <ChevronRight className="h-5 w-5" />
        </button>
      </footer>
    </div>
  );
}
