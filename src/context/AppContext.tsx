import {Capacitor} from '@capacitor/core';
import {StatusBar, Style} from '@capacitor/status-bar';
import React, {createContext, useCallback, useContext, useEffect, useMemo, useState} from 'react';
import {
  clearAllLocalData,
  DEFAULT_SETTINGS,
  deleteBookmark,
  deleteBookCascade,
  deleteCollection,
  deleteCustomFont,
  deleteHighlight,
  exportJsonBackup,
  getAllBookmarks,
  getAllBooks,
  getAllCollections,
  getAllCustomFonts,
  getAllHighlights,
  getAllPositions,
  getAllReadingSessions,
  getBookFile,
  getSettings,
  getStorageDiagnostics,
  recordReadingActivity,
  restoreJsonBackup,
  saveBookmark,
  saveBookWithFile,
  saveCollection,
  saveCustomFont,
  saveHighlight,
  savePosition,
  saveSettings,
  updateBookRecord,
} from '../db/libraryDb';
import {getCopy} from '../i18n/translations';
import {createBilingualStarterEpub, validateAndParseEpub} from '../services/epubService';
import {detectFontFormat, registerCustomFontsInDocument} from '../services/fontService';
import type {
  AppSettings,
  BackupPayload,
  BookmarkItem,
  BookRecord,
  CustomFontRecord,
  DailyReadingSession,
  HighlightColor,
  HighlightItem,
  NavTab,
  ReadingCollection,
  ReadingPosition,
  ThemeMode,
  UILanguage,
} from '../types/library';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface AppContextValue {
  ready: boolean;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  activeReaderBookId: string | null;
  pendingJumpCfi: string | null;
  clearPendingJumpCfi: () => void;
  openBookReader: (bookId: string, cfi?: string) => void;
  closeBookReader: () => void;
  settings: AppSettings;
  t: ReturnType<typeof getCopy>;
  updateSettings: (updater: (prev: AppSettings) => AppSettings) => Promise<void>;
  setTheme: (theme: ThemeMode) => Promise<void>;
  setLanguage: (lang: UILanguage) => Promise<void>;
  books: BookRecord[];
  positions: Record<string, ReadingPosition>;
  bookmarks: BookmarkItem[];
  highlights: HighlightItem[];
  collections: ReadingCollection[];
  sessions: DailyReadingSession[];
  customFonts: CustomFontRecord[];
  storageInfo: {usageBytes: number; quotaBytes: number; persisted: boolean};
  refreshStorageInfo: () => Promise<void>;
  toasts: ToastMessage[];
  pushToast: (type: ToastMessage['type'], text: string) => void;
  dismissToast: (id: string) => void;
  importEpubFiles: (files: FileList | File[]) => Promise<number>;
  importStarterBook: () => Promise<void>;
  toggleFavorite: (bookId: string) => Promise<void>;
  toggleCompleted: (bookId: string) => Promise<void>;
  updateBookCategory: (bookId: string, category: string) => Promise<void>;
  toggleBookCollection: (bookId: string, collectionId: string) => Promise<void>;
  removeBook: (bookId: string) => Promise<void>;
  exportBookEpub: (bookId: string) => Promise<void>;
  createCollection: (name: string) => Promise<void>;
  removeCollection: (id: string) => Promise<void>;
  saveReadingProgress: (pos: ReadingPosition) => Promise<void>;
  addBookmark: (bm: Omit<BookmarkItem, 'id' | 'createdAt'>) => Promise<BookmarkItem>;
  removeBookmark: (id: string) => Promise<void>;
  addHighlight: (
    hl: Omit<HighlightItem, 'id' | 'createdAt'>,
  ) => Promise<HighlightItem>;
  updateHighlightNote: (id: string, note: string, color?: HighlightColor) => Promise<void>;
  removeHighlight: (id: string) => Promise<void>;
  logReadingTime: (bookId: string, seconds: number, locations?: number) => Promise<void>;
  importCustomFont: (file: File) => Promise<void>;
  removeCustomFont: (id: string) => Promise<void>;
  exportBackup: () => Promise<void>;
  restoreBackup: (file: File) => Promise<void>;
  resetAllLocalData: () => Promise<void>;
  streakDays: number;
  totalMinutesRead: number;
  totalLocationsRead: number;
}

const AppContext = createContext<AppContextValue | null>(null);

function formatLocalDateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function computeStreak(sessions: DailyReadingSession[]): number {
  const activeDates = new Set(sessions.filter((s) => s.secondsRead >= 10).map((s) => s.date));
  if (activeDates.size === 0) return 0;

  let streak = 0;
  const cursor = new Date();
  const todayKey = formatLocalDateKey(cursor);
  if (!activeDates.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (activeDates.has(formatLocalDateKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export const AppProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [activeReaderBookId, setActiveReaderBookId] = useState<string | null>(null);
  const [pendingJumpCfi, setPendingJumpCfi] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [books, setBooks] = useState<BookRecord[]>([]);
  const [positions, setPositions] = useState<Record<string, ReadingPosition>>({});
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [highlights, setHighlights] = useState<HighlightItem[]>([]);
  const [collections, setCollections] = useState<ReadingCollection[]>([]);
  const [sessions, setSessions] = useState<DailyReadingSession[]>([]);
  const [customFonts, setCustomFonts] = useState<CustomFontRecord[]>([]);
  const [storageInfo, setStorageInfo] = useState({
    usageBytes: 0,
    quotaBytes: 0,
    persisted: false,
  });
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((type: ToastMessage['type'], text: string) => {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev.slice(-3), {id, type, text}]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const refreshStorageInfo = useCallback(async () => {
    const info = await getStorageDiagnostics();
    setStorageInfo(info);
  }, []);

  const applyThemeToDom = useCallback((theme: ThemeMode) => {
    const root = document.documentElement;
    root.classList.remove('light', 'dark', 'amoled');
    root.classList.add(theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    const bgHex = theme === 'light' ? '#0E6B4E' : theme === 'dark' ? '#0E1512' : '#000000';
    if (metaTheme) metaTheme.setAttribute('content', bgHex);

    if (Capacitor.isNativePlatform()) {
      StatusBar.setStyle({style: theme === 'light' ? Style.Light : Style.Dark}).catch(() => {});
      StatusBar.setBackgroundColor({
        color: theme === 'light' ? '#FBFBF8' : theme === 'dark' ? '#0E1512' : '#000000',
      }).catch(() => {});
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [
          loadedSettings,
          loadedBooks,
          loadedPositions,
          loadedBookmarks,
          loadedHighlights,
          loadedCollections,
          loadedSessions,
          loadedFonts,
          diag,
        ] = await Promise.all([
          getSettings(),
          getAllBooks(),
          getAllPositions(),
          getAllBookmarks(),
          getAllHighlights(),
          getAllCollections(),
          getAllReadingSessions(),
          getAllCustomFonts(),
          getStorageDiagnostics(),
        ]);

        if (!mounted) return;
        setSettings(loadedSettings);
        applyThemeToDom(loadedSettings.theme);
        setBooks(loadedBooks);
        const posMap: Record<string, ReadingPosition> = {};
        for (const p of loadedPositions) posMap[p.bookId] = p;
        setPositions(posMap);
        setBookmarks(loadedBookmarks);
        setHighlights(loadedHighlights);
        setCollections(loadedCollections);
        setSessions(loadedSessions);
        setCustomFonts(loadedFonts);
        registerCustomFontsInDocument(loadedFonts);
        setStorageInfo(diag);
      } catch (err) {
        console.error('Failed to hydrate library DB:', err);
      } finally {
        if (mounted) setReady(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [applyThemeToDom]);

  const updateSettings = useCallback(
    async (updater: (prev: AppSettings) => AppSettings) => {
      setSettings((prev) => {
        const next = updater(prev);
        applyThemeToDom(next.theme);
        saveSettings(next).catch(console.error);
        return next;
      });
    },
    [applyThemeToDom],
  );

  const setTheme = useCallback(
    async (theme: ThemeMode) => {
      await updateSettings((prev) => ({...prev, theme}));
    },
    [updateSettings],
  );

  const setLanguage = useCallback(
    async (language: UILanguage) => {
      await updateSettings((prev) => ({...prev, language}));
    },
    [updateSettings],
  );

  const t = useMemo(() => getCopy(settings.language), [settings.language]);

  const openBookReader = useCallback(
    (bookId: string, cfi?: string) => {
      setPendingJumpCfi(cfi ?? null);
      setActiveReaderBookId(bookId);
      const target = books.find((b) => b.id === bookId);
      if (target) {
        const updated = {...target, lastOpenedAt: Date.now()};
        setBooks((prev) => prev.map((b) => (b.id === bookId ? updated : b)));
        updateBookRecord(updated).catch(console.error);
      }
    },
    [books],
  );

  const closeBookReader = useCallback(() => {
    setActiveReaderBookId(null);
    setPendingJumpCfi(null);
  }, []);

  const clearPendingJumpCfi = useCallback(() => setPendingJumpCfi(null), []);

  const importEpubFiles = useCallback(
    async (files: FileList | File[]): Promise<number> => {
      const fileArray = Array.from(files);
      let importedCount = 0;

      for (const file of fileArray) {
        if (!file.name.toLowerCase().endsWith('.epub')) {
          pushToast('error', `${file.name}: ${t.library.importInvalid}`);
          continue;
        }
        try {
          const buffer = await file.arrayBuffer();
          const {book, buffer: validBuffer} = await validateAndParseEpub(file.name, buffer);
          await saveBookWithFile(book, validBuffer);
          setBooks((prev) => [book, ...prev]);
          importedCount++;
        } catch (err) {
          const msg = err instanceof Error ? err.message : t.library.importInvalid;
          pushToast('error', `${file.name}: ${msg}`);
        }
      }

      if (importedCount > 0) {
        pushToast('success', `${importedCount} × ${t.library.importSuccess}`);
        await refreshStorageInfo();
      }
      return importedCount;
    },
    [pushToast, refreshStorageInfo, t],
  );

  const importStarterBook = useCallback(async () => {
    try {
      const {book, buffer} = await createBilingualStarterEpub();
      await saveBookWithFile(book, buffer);
      setBooks((prev) => [book, ...prev]);
      pushToast('success', `${book.title} — ${t.library.importSuccess}`);
      await refreshStorageInfo();
      openBookReader(book.id);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to build starter EPUB.');
    }
  }, [openBookReader, pushToast, refreshStorageInfo, t]);

  const toggleFavorite = useCallback(async (bookId: string) => {
    setBooks((prev) =>
      prev.map((b) => {
        if (b.id !== bookId) return b;
        const updated = {...b, favorite: !b.favorite};
        updateBookRecord(updated).catch(console.error);
        return updated;
      }),
    );
  }, []);

  const toggleCompleted = useCallback(async (bookId: string) => {
    setBooks((prev) =>
      prev.map((b) => {
        if (b.id !== bookId) return b;
        const nextCompleted = !b.completed;
        const updated: BookRecord = {
          ...b,
          completed: nextCompleted,
          completedAt: nextCompleted ? Date.now() : null,
        };
        updateBookRecord(updated).catch(console.error);
        return updated;
      }),
    );
  }, []);

  const updateBookCategory = useCallback(async (bookId: string, category: string) => {
    setBooks((prev) =>
      prev.map((b) => {
        if (b.id !== bookId) return b;
        const updated = {...b, category: category.trim() || 'General'};
        updateBookRecord(updated).catch(console.error);
        return updated;
      }),
    );
  }, []);

  const toggleBookCollection = useCallback(async (bookId: string, collectionId: string) => {
    setBooks((prev) =>
      prev.map((b) => {
        if (b.id !== bookId) return b;
        const exists = b.collections.includes(collectionId);
        const updated = {
          ...b,
          collections: exists
            ? b.collections.filter((id) => id !== collectionId)
            : [...b.collections, collectionId],
        };
        updateBookRecord(updated).catch(console.error);
        return updated;
      }),
    );
  }, []);

  const removeBook = useCallback(
    async (bookId: string) => {
      await deleteBookCascade(bookId);
      setBooks((prev) => prev.filter((b) => b.id !== bookId));
      setBookmarks((prev) => prev.filter((bm) => bm.bookId !== bookId));
      setHighlights((prev) => prev.filter((hl) => hl.bookId !== bookId));
      setPositions((prev) => {
        const next = {...prev};
        delete next[bookId];
        return next;
      });
      if (activeReaderBookId === bookId) {
        setActiveReaderBookId(null);
      }
      await refreshStorageInfo();
    },
    [activeReaderBookId, refreshStorageInfo],
  );

  const exportBookEpub = useCallback(
    async (bookId: string) => {
      const book = books.find((b) => b.id === bookId);
      const data = await getBookFile(bookId);
      if (!book || !data) {
        pushToast('error', 'EPUB file binary not found in local storage.');
        return;
      }
      const blob = new Blob([data], {type: 'application/epub+zip'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = book.fileName || `${book.title}.epub`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    },
    [books, pushToast],
  );

  const createCollection = useCallback(async (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const col: ReadingCollection = {
      id: crypto.randomUUID(),
      name: trimmed,
      createdAt: Date.now(),
    };
    await saveCollection(col);
    setCollections((prev) => [...prev, col]);
  }, []);

  const removeCollection = useCallback(async (id: string) => {
    await deleteCollection(id);
    setCollections((prev) => prev.filter((c) => c.id !== id));
    setBooks((prev) =>
      prev.map((b) => {
        if (!b.collections.includes(id)) return b;
        const updated = {...b, collections: b.collections.filter((cid) => cid !== id)};
        updateBookRecord(updated).catch(console.error);
        return updated;
      }),
    );
  }, []);

  const saveReadingProgress = useCallback(async (pos: ReadingPosition) => {
    setPositions((prev) => ({...prev, [pos.bookId]: pos}));
    await savePosition(pos);
    if (pos.percentage >= 99) {
      setBooks((prev) =>
        prev.map((b) => {
          if (b.id !== pos.bookId || b.completed) return b;
          const updated: BookRecord = {...b, completed: true, completedAt: Date.now()};
          updateBookRecord(updated).catch(console.error);
          return updated;
        }),
      );
    }
  }, []);

  const addBookmark = useCallback(async (bm: Omit<BookmarkItem, 'id' | 'createdAt'>) => {
    const item: BookmarkItem = {...bm, id: crypto.randomUUID(), createdAt: Date.now()};
    await saveBookmark(item);
    setBookmarks((prev) => [item, ...prev]);
    return item;
  }, []);

  const removeBookmark = useCallback(async (id: string) => {
    await deleteBookmark(id);
    setBookmarks((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const addHighlight = useCallback(async (hl: Omit<HighlightItem, 'id' | 'createdAt'>) => {
    const item: HighlightItem = {...hl, id: crypto.randomUUID(), createdAt: Date.now()};
    await saveHighlight(item);
    setHighlights((prev) => [item, ...prev]);
    return item;
  }, []);

  const updateHighlightNote = useCallback(
    async (id: string, note: string, color?: HighlightColor) => {
      setHighlights((prev) =>
        prev.map((item) => {
          if (item.id !== id) return item;
          const updated: HighlightItem = {
            ...item,
            note,
            color: color ?? item.color,
          };
          saveHighlight(updated).catch(console.error);
          return updated;
        }),
      );
    },
    [],
  );

  const removeHighlight = useCallback(async (id: string) => {
    await deleteHighlight(id);
    setHighlights((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const logReadingTime = useCallback(async (bookId: string, seconds: number, locations = 0) => {
    if (seconds <= 0 && locations <= 0) return;
    const today = formatLocalDateKey();
    const updated = await recordReadingActivity(today, seconds, locations, bookId);
    setSessions((prev) => {
      const idx = prev.findIndex((s) => s.date === today);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = updated;
        return copy;
      }
      return [...prev, updated];
    });
  }, []);

  const importCustomFont = useCallback(
    async (file: File) => {
      const format = detectFontFormat(file.name);
      if (!format) {
        pushToast('error', 'Unsupported font file. Use .ttf, .otf, .woff, or .woff2.');
        return;
      }
      const data = await file.arrayBuffer();
      const name = file.name.replace(/\.(ttf|otf|woff2?)$/i, '').trim() || 'Custom Font';
      const font: CustomFontRecord = {
        id: crypto.randomUUID(),
        name,
        format,
        data,
        addedAt: Date.now(),
      };
      await saveCustomFont(font);
      setCustomFonts((prev) => {
        const next = [...prev, font];
        registerCustomFontsInDocument(next);
        return next;
      });
      pushToast('success', `Font "${name}" added.`);
    },
    [pushToast],
  );

  const removeCustomFont = useCallback(async (id: string) => {
    await deleteCustomFont(id);
    setCustomFonts((prev) => {
      const next = prev.filter((f) => f.id !== id);
      registerCustomFontsInDocument(next);
      return next;
    });
  }, []);

  const exportBackup = useCallback(async () => {
    const payload = await exportJsonBackup();
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `thutas-library-backup-${formatLocalDateKey()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    pushToast('success', 'JSON backup downloaded.');
  }, [pushToast]);

  const restoreBackup = useCallback(
    async (file: File) => {
      const text = await file.text();
      const payload = JSON.parse(text) as BackupPayload;
      await restoreJsonBackup(payload);
      const [
        loadedSettings,
        loadedBooks,
        loadedPositions,
        loadedBookmarks,
        loadedHighlights,
        loadedCollections,
        loadedSessions,
      ] = await Promise.all([
        getSettings(),
        getAllBooks(),
        getAllPositions(),
        getAllBookmarks(),
        getAllHighlights(),
        getAllCollections(),
        getAllReadingSessions(),
      ]);
      setSettings(loadedSettings);
      applyThemeToDom(loadedSettings.theme);
      setBooks(loadedBooks);
      const posMap: Record<string, ReadingPosition> = {};
      for (const p of loadedPositions) posMap[p.bookId] = p;
      setPositions(posMap);
      setBookmarks(loadedBookmarks);
      setHighlights(loadedHighlights);
      setCollections(loadedCollections);
      setSessions(loadedSessions);
      pushToast('success', 'Backup restored cleanly.');
      await refreshStorageInfo();
    },
    [applyThemeToDom, pushToast, refreshStorageInfo],
  );

  const resetAllLocalData = useCallback(async () => {
    await clearAllLocalData();
    setBooks([]);
    setPositions({});
    setBookmarks([]);
    setHighlights([]);
    setCollections([]);
    setSessions([]);
    setCustomFonts([]);
    registerCustomFontsInDocument([]);
    setActiveReaderBookId(null);
    await refreshStorageInfo();
    pushToast('info', 'All local library data has been cleared.');
  }, [pushToast, refreshStorageInfo]);

  const streakDays = useMemo(() => computeStreak(sessions), [sessions]);
  const totalMinutesRead = useMemo(
    () => Math.round(sessions.reduce((acc, s) => acc + s.secondsRead, 0) / 60),
    [sessions],
  );
  const totalLocationsRead = useMemo(
    () => sessions.reduce((acc, s) => acc + s.locationsRead, 0),
    [sessions],
  );

  return (
    <AppContext.Provider
      value={{
        ready,
        activeTab,
        setActiveTab,
        activeReaderBookId,
        pendingJumpCfi,
        clearPendingJumpCfi,
        openBookReader,
        closeBookReader,
        settings,
        t,
        updateSettings,
        setTheme,
        setLanguage,
        books,
        positions,
        bookmarks,
        highlights,
        collections,
        sessions,
        customFonts,
        storageInfo,
        refreshStorageInfo,
        toasts,
        pushToast,
        dismissToast,
        importEpubFiles,
        importStarterBook,
        toggleFavorite,
        toggleCompleted,
        updateBookCategory,
        toggleBookCollection,
        removeBook,
        exportBookEpub,
        createCollection,
        removeCollection,
        saveReadingProgress,
        addBookmark,
        removeBookmark,
        addHighlight,
        updateHighlightNote,
        removeHighlight,
        logReadingTime,
        importCustomFont,
        removeCustomFont,
        exportBackup,
        restoreBackup,
        resetAllLocalData,
        streakDays,
        totalMinutesRead,
        totalLocationsRead,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
