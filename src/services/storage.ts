import type {
  BookContent,
  BookFormat,
  BookMeta,
  BookmarkItem,
  HighlightItem,
  ReaderSettings,
  ReadingCollection,
  ReadingStats,
} from '../types/ebook';
import { DEFAULT_READER_SETTINGS } from '../types/ebook';

const DB_NAME = 'foliodesk-library-db';
const DB_VERSION = 1;
const STORE_CONTENT = 'book-content';

const KEYS = {
  books: 'foliodesk_books_v1',
  highlights: 'foliodesk_highlights_v1',
  bookmarks: 'foliodesk_bookmarks_v1',
  collections: 'foliodesk_collections_v1',
  settings: 'foliodesk_reader_settings_v1',
  stats: 'foliodesk_reading_stats_v1',
  theme: 'foliodesk_ui_theme_v1',
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_CONTENT)) {
        db.createObjectStore(STORE_CONTENT, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveBookContent(content: BookContent): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CONTENT, 'readwrite');
      tx.objectStore(STORE_CONTENT).put(content);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('Could not persist book content to IndexedDB:', err);
  }
}

export async function getBookContent(id: string): Promise<BookContent | null> {
  try {
    const db = await openDb();
    return await new Promise<BookContent | null>((resolve, reject) => {
      const tx = db.transaction(STORE_CONTENT, 'readonly');
      const req = tx.objectStore(STORE_CONTENT).get(id);
      req.onsuccess = () => resolve((req.result as BookContent) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('Could not read book content from IndexedDB:', err);
    return null;
  }
}

export async function deleteBookContent(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CONTENT, 'readwrite');
      tx.objectStore(STORE_CONTENT).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('Could not delete book content from IndexedDB:', err);
  }
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn('Could not write localStorage key:', key, err);
  }
}

export function loadBooks(): BookMeta[] {
  return readJson<BookMeta[]>(KEYS.books, []);
}

export function saveBooks(books: BookMeta[]): void {
  writeJson(KEYS.books, books);
}

export function loadHighlights(): HighlightItem[] {
  return readJson<HighlightItem[]>(KEYS.highlights, []);
}

export function saveHighlights(items: HighlightItem[]): void {
  writeJson(KEYS.highlights, items);
}

export function loadBookmarks(): BookmarkItem[] {
  return readJson<BookmarkItem[]>(KEYS.bookmarks, []);
}

export function saveBookmarks(items: BookmarkItem[]): void {
  writeJson(KEYS.bookmarks, items);
}

export function loadCollections(): ReadingCollection[] {
  return readJson<ReadingCollection[]>(KEYS.collections, [
    {
      id: 'col-guides',
      name: 'Guides & Reference',
      description: 'Quick manuals and app reference',
      createdAt: Date.now() - 86400000 * 1,
    },
  ]);
}

export function saveCollections(items: ReadingCollection[]): void {
  writeJson(KEYS.collections, items);
}

export function loadReaderSettings(): ReaderSettings {
  const saved = readJson<Partial<ReaderSettings>>(KEYS.settings, {});
  return { ...DEFAULT_READER_SETTINGS, ...saved };
}

export function saveReaderSettings(settings: ReaderSettings): void {
  writeJson(KEYS.settings, settings);
}

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getYesterdayKey(): string {
  const dt = new Date();
  dt.setDate(dt.getDate() - 1);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function loadReadingStats(): ReadingStats {
  const today = getTodayKey();
  const fallback: ReadingStats = {
    dailyGoalMinutes: 20,
    totalMinutes: 0,
    totalWordsRead: 0,
    streakDays: 0,
    longestStreak: 0,
    lastActiveDate: '',
    dailyHistory: {
      [today]: { date: today, minutes: 0, wordsRead: 0, sessions: 0 },
    },
    formatsOpened: [],
    unlockedAchievements: [],
    nightOwlSessions: 0,
    audioUsed: false,
    importedCount: 0,
  };
  const loaded = readJson<Partial<ReadingStats>>(KEYS.stats, fallback);
  return {
    ...fallback,
    ...loaded,
    dailyHistory: loaded.dailyHistory ?? fallback.dailyHistory,
    formatsOpened: loaded.formatsOpened ?? [],
    unlockedAchievements: loaded.unlockedAchievements ?? [],
  };
}

export function saveReadingStats(stats: ReadingStats): void {
  writeJson(KEYS.stats, stats);
}

export function recordFormatOpened(
  stats: ReadingStats,
  format: BookFormat
): ReadingStats {
  const formatsOpened = stats.formatsOpened.includes(format)
    ? stats.formatsOpened
    : [...stats.formatsOpened, format];
  return { ...stats, formatsOpened };
}

export function logReadingMinutes(
  stats: ReadingStats,
  minutesDelta: number,
  wordsDelta: number,
  options?: { isManualSession?: boolean; dateKey?: string }
): ReadingStats {
  const targetDate = options?.dateKey ?? getTodayKey();
  const today = getTodayKey();
  const yesterday = getYesterdayKey();
  const prevDay = stats.dailyHistory[targetDate] ?? {
    date: targetDate,
    minutes: 0,
    wordsRead: 0,
    sessions: 0,
  };

  let streakDays = stats.streakDays;
  let lastActiveDate = stats.lastActiveDate;
  if (targetDate === today && minutesDelta > 0) {
    if (stats.lastActiveDate !== today) {
      if (stats.lastActiveDate === yesterday) {
        streakDays = Math.max(1, stats.streakDays + 1);
      } else {
        streakDays = 1;
      }
    }
    lastActiveDate = today;
  }

  const longestStreak = Math.max(stats.longestStreak, streakDays);
  const hour = new Date().getHours();
  const isNightOwl = targetDate === today && minutesDelta > 0 && (hour >= 21 || hour < 5);
  const nightOwlSessions =
    (stats.nightOwlSessions ?? 0) + (isNightOwl && (options?.isManualSession || prevDay.sessions === 0) ? 1 : 0);

  return {
    ...stats,
    totalMinutes: +(stats.totalMinutes + minutesDelta).toFixed(2),
    totalWordsRead: Math.round(stats.totalWordsRead + wordsDelta),
    streakDays,
    longestStreak,
    lastActiveDate,
    nightOwlSessions,
    dailyHistory: {
      ...stats.dailyHistory,
      [targetDate]: {
        date: targetDate,
        minutes: +(prevDay.minutes + minutesDelta).toFixed(2),
        wordsRead: Math.round(prevDay.wordsRead + wordsDelta),
        sessions:
          prevDay.sessions +
          (options?.isManualSession || (minutesDelta >= 0.25 && prevDay.sessions === 0) ? 1 : 0),
      },
    },
  };
}

export function loadUiTheme(): 'light' | 'dark' {
  const stored = readJson<'light' | 'dark' | null>(KEYS.theme, null);
  if (stored === 'light' || stored === 'dark') return stored;
  return 'light';
}

export function saveUiTheme(theme: 'light' | 'dark'): void {
  writeJson(KEYS.theme, theme);
}
