import {openDB, type DBSchema, type IDBPDatabase} from 'idb';
import type {
  AppSettings,
  BackupPayload,
  BookmarkItem,
  BookRecord,
  BookFileRecord,
  CustomFontRecord,
  DailyReadingSession,
  HighlightItem,
  ReadingCollection,
  ReadingPosition,
} from '../types/library';

interface ThutaLibraryDB extends DBSchema {
  books: {
    key: string;
    value: BookRecord;
    indexes: {'by-added': number; 'by-opened': number};
  };
  bookFiles: {
    key: string;
    value: BookFileRecord;
  };
  positions: {
    key: string;
    value: ReadingPosition;
  };
  bookmarks: {
    key: string;
    value: BookmarkItem;
    indexes: {'by-book': string};
  };
  highlights: {
    key: string;
    value: HighlightItem;
    indexes: {'by-book': string};
  };
  collections: {
    key: string;
    value: ReadingCollection;
  };
  readingSessions: {
    key: string;
    value: DailyReadingSession;
  };
  customFonts: {
    key: string;
    value: CustomFontRecord;
  };
  settings: {
    key: string;
    value: AppSettings;
  };
}

const DB_NAME = 'thutas-library-db';
const DB_VERSION = 1;

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'app-settings',
  theme: 'dark',
  language: 'en',
  dailyGoalMinutes: 20,
  reader: {
    fontFamily: "'Fraunces', 'Noto Sans Myanmar', Georgia, serif",
    fontSize: 18,
    fontWeight: 400,
    lineHeight: 1.72,
    marginHorizontal: 28,
    textAlign: 'left',
    flow: 'paginated',
    foregroundColor: '#111C16',
    backgroundColor: '#FBFBF8',
    useThemeColors: true,
  },
  tts: {
    providerMode: 'auto',
    naraVoiceId: 'shoon',
    webVoiceURI: '',
    language: 'my-MM',
    speed: 1.0,
    pitch: 1.0,
    autoAdvanceChapter: true,
    highlightSpokenSentence: true,
  },
};

let dbPromise: Promise<IDBPDatabase<ThutaLibraryDB>> | null = null;

export function getDb(): Promise<IDBPDatabase<ThutaLibraryDB>> {
  if (!dbPromise) {
    dbPromise = openDB<ThutaLibraryDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('books')) {
          const store = db.createObjectStore('books', {keyPath: 'id'});
          store.createIndex('by-added', 'addedAt');
          store.createIndex('by-opened', 'lastOpenedAt');
        }
        if (!db.objectStoreNames.contains('bookFiles')) {
          db.createObjectStore('bookFiles', {keyPath: 'bookId'});
        }
        if (!db.objectStoreNames.contains('positions')) {
          db.createObjectStore('positions', {keyPath: 'bookId'});
        }
        if (!db.objectStoreNames.contains('bookmarks')) {
          const store = db.createObjectStore('bookmarks', {keyPath: 'id'});
          store.createIndex('by-book', 'bookId');
        }
        if (!db.objectStoreNames.contains('highlights')) {
          const store = db.createObjectStore('highlights', {keyPath: 'id'});
          store.createIndex('by-book', 'bookId');
        }
        if (!db.objectStoreNames.contains('collections')) {
          db.createObjectStore('collections', {keyPath: 'id'});
        }
        if (!db.objectStoreNames.contains('readingSessions')) {
          db.createObjectStore('readingSessions', {keyPath: 'date'});
        }
        if (!db.objectStoreNames.contains('customFonts')) {
          db.createObjectStore('customFonts', {keyPath: 'id'});
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', {keyPath: 'id'});
        }
      },
    });
  }
  return dbPromise;
}

export async function getSettings(): Promise<AppSettings> {
  const db = await getDb();
  const saved = await db.get('settings', 'app-settings');
  if (!saved) {
    await db.put('settings', DEFAULT_SETTINGS);
    return DEFAULT_SETTINGS;
  }
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    reader: {...DEFAULT_SETTINGS.reader, ...saved.reader},
    tts: {...DEFAULT_SETTINGS.tts, ...saved.tts},
  };
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await getDb();
  await db.put('settings', settings);
}

export async function getAllBooks(): Promise<BookRecord[]> {
  const db = await getDb();
  return db.getAll('books');
}

export async function saveBookWithFile(book: BookRecord, data: ArrayBuffer): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['books', 'bookFiles'], 'readwrite');
  await tx.objectStore('books').put(book);
  await tx.objectStore('bookFiles').put({bookId: book.id, data});
  await tx.done;
}

export async function updateBookRecord(book: BookRecord): Promise<void> {
  const db = await getDb();
  await db.put('books', book);
}

export async function getBookFile(bookId: string): Promise<ArrayBuffer | null> {
  const db = await getDb();
  const row = await db.get('bookFiles', bookId);
  return row ? row.data : null;
}

export async function deleteBookCascade(bookId: string): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(
    ['books', 'bookFiles', 'positions', 'bookmarks', 'highlights'],
    'readwrite',
  );
  await tx.objectStore('books').delete(bookId);
  await tx.objectStore('bookFiles').delete(bookId);
  await tx.objectStore('positions').delete(bookId);

  const bmKeys = await tx.objectStore('bookmarks').index('by-book').getAllKeys(bookId);
  for (const key of bmKeys) {
    await tx.objectStore('bookmarks').delete(key);
  }
  const hlKeys = await tx.objectStore('highlights').index('by-book').getAllKeys(bookId);
  for (const key of hlKeys) {
    await tx.objectStore('highlights').delete(key);
  }
  await tx.done;
}

export async function getAllPositions(): Promise<ReadingPosition[]> {
  const db = await getDb();
  return db.getAll('positions');
}

export async function savePosition(pos: ReadingPosition): Promise<void> {
  const db = await getDb();
  await db.put('positions', pos);
}

export async function getAllBookmarks(): Promise<BookmarkItem[]> {
  const db = await getDb();
  return db.getAll('bookmarks');
}

export async function saveBookmark(item: BookmarkItem): Promise<void> {
  const db = await getDb();
  await db.put('bookmarks', item);
}

export async function deleteBookmark(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('bookmarks', id);
}

export async function getAllHighlights(): Promise<HighlightItem[]> {
  const db = await getDb();
  return db.getAll('highlights');
}

export async function saveHighlight(item: HighlightItem): Promise<void> {
  const db = await getDb();
  await db.put('highlights', item);
}

export async function deleteHighlight(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('highlights', id);
}

export async function getAllCollections(): Promise<ReadingCollection[]> {
  const db = await getDb();
  return db.getAll('collections');
}

export async function saveCollection(col: ReadingCollection): Promise<void> {
  const db = await getDb();
  await db.put('collections', col);
}

export async function deleteCollection(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('collections', id);
}

export async function getAllReadingSessions(): Promise<DailyReadingSession[]> {
  const db = await getDb();
  return db.getAll('readingSessions');
}

export async function recordReadingActivity(
  date: string,
  addSeconds: number,
  addLocations: number,
  bookId: string,
): Promise<DailyReadingSession> {
  const db = await getDb();
  const existing = (await db.get('readingSessions', date)) ?? {
    date,
    secondsRead: 0,
    locationsRead: 0,
    bookIds: [],
  };
  const updated: DailyReadingSession = {
    date,
    secondsRead: existing.secondsRead + Math.max(0, addSeconds),
    locationsRead: existing.locationsRead + Math.max(0, addLocations),
    bookIds: existing.bookIds.includes(bookId)
      ? existing.bookIds
      : [...existing.bookIds, bookId],
  };
  await db.put('readingSessions', updated);
  return updated;
}

export async function getAllCustomFonts(): Promise<CustomFontRecord[]> {
  const db = await getDb();
  return db.getAll('customFonts');
}

export async function saveCustomFont(font: CustomFontRecord): Promise<void> {
  const db = await getDb();
  await db.put('customFonts', font);
}

export async function deleteCustomFont(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('customFonts', id);
}

export async function getStorageDiagnostics(): Promise<{
  usageBytes: number;
  quotaBytes: number;
  persisted: boolean;
}> {
  let usageBytes = 0;
  let quotaBytes = 0;
  let persisted = false;
  if (typeof navigator !== 'undefined' && navigator.storage) {
    try {
      const est = await navigator.storage.estimate();
      usageBytes = est.usage ?? 0;
      quotaBytes = est.quota ?? 0;
      if (navigator.storage.persisted) {
        persisted = await navigator.storage.persisted();
      }
    } catch {
      // ignore unsupported storage API errors
    }
  }
  return {usageBytes, quotaBytes, persisted};
}

export async function exportJsonBackup(): Promise<BackupPayload> {
  const [settings, books, positions, bookmarks, highlights, collections, readingSessions] =
    await Promise.all([
      getSettings(),
      getAllBooks(),
      getAllPositions(),
      getAllBookmarks(),
      getAllHighlights(),
      getAllCollections(),
      getAllReadingSessions(),
    ]);

  return {
    schemaVersion: 1,
    exportedAt: Date.now(),
    appName: "THUTA'S LIBRARY",
    settings,
    books,
    positions,
    bookmarks,
    highlights,
    collections,
    readingSessions,
  };
}

export async function restoreJsonBackup(payload: BackupPayload): Promise<void> {
  if (!payload || payload.schemaVersion !== 1 || !Array.isArray(payload.books)) {
    throw new Error('Invalid backup schema.');
  }
  const db = await getDb();
  const tx = db.transaction(
    ['settings', 'books', 'positions', 'bookmarks', 'highlights', 'collections', 'readingSessions'],
    'readwrite',
  );
  if (payload.settings) {
    await tx.objectStore('settings').put({
      ...DEFAULT_SETTINGS,
      ...payload.settings,
      id: 'app-settings',
    });
  }
  for (const b of payload.books) await tx.objectStore('books').put(b);
  for (const p of payload.positions ?? []) await tx.objectStore('positions').put(p);
  for (const bm of payload.bookmarks ?? []) await tx.objectStore('bookmarks').put(bm);
  for (const hl of payload.highlights ?? []) await tx.objectStore('highlights').put(hl);
  for (const c of payload.collections ?? []) await tx.objectStore('collections').put(c);
  for (const s of payload.readingSessions ?? []) await tx.objectStore('readingSessions').put(s);
  await tx.done;
}

export async function clearAllLocalData(): Promise<void> {
  const db = await getDb();
  const stores = [
    'books',
    'bookFiles',
    'positions',
    'bookmarks',
    'highlights',
    'collections',
    'readingSessions',
    'customFonts',
  ] as const;
  const tx = db.transaction([...stores], 'readwrite');
  for (const store of stores) {
    await tx.objectStore(store).clear();
  }
  await tx.done;
}
