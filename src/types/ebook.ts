export type BookFormat =
  | 'EPUB'
  | 'PDF'
  | 'MOBI'
  | 'AZW3'
  | 'AZW'
  | 'FB2'
  | 'CBZ'
  | 'CBR'
  | 'TXT'
  | 'MD'
  | 'HTML'
  | 'RTF'
  | 'DOCX';

export type ReadingStatus = 'want' | 'reading' | 'finished';

export type ReaderTheme = 'paper' | 'sepia' | 'slate' | 'night';

export type ReaderFont = 'lora' | 'fraunces' | 'sans' | 'mono';

export type HighlightColor = 'amber' | 'sage' | 'sky' | 'rose';

export interface ChapterItem {
  id: string;
  title: string;
  html: string;
  plainText: string;
  wordCount: number;
}

export interface ComicPageItem {
  id: string;
  name: string;
  dataUrl: string;
}

export interface BookMeta {
  id: string;
  title: string;
  author: string;
  format: BookFormat;
  description: string;
  language?: string;
  publisher?: string;
  year?: string;
  coverUrl?: string;
  accentColor: string;
  fileSize?: number;
  pageCount: number;
  chapterCount: number;
  wordCount: number;
  progress: number; // 0..100
  currentChapterIndex: number;
  currentScrollRatio: number; // 0..1 inside chapter
  currentPdfPage?: number;
  currentComicPage?: number;
  status: ReadingStatus;
  favorite: boolean;
  collections: string[];
  addedAt: number;
  lastReadAt?: number;
  rating?: number; // 1..5
  isSample?: boolean;
  isComic?: boolean;
  isPdf?: boolean;
  unsupportedMessage?: string;
  /** Optional raw binary key stored in IndexedDB */
  hasBinary?: boolean;
  /** Optional notice e.g. DRM detected or conversion hint */
  notice?: string;
}

export interface BookContent {
  id: string;
  chapters: ChapterItem[];
  comicPages?: ComicPageItem[];
  pdfBuffer?: ArrayBuffer;
}

export interface HighlightItem {
  id: string;
  bookId: string;
  bookTitle: string;
  chapterIndex: number;
  chapterTitle: string;
  text: string;
  note?: string;
  color: HighlightColor;
  createdAt: number;
}

export interface BookmarkItem {
  id: string;
  bookId: string;
  bookTitle: string;
  chapterIndex: number;
  chapterTitle: string;
  pdfPage?: number;
  comicPage?: number;
  scrollRatio: number;
  label: string;
  excerpt: string;
  createdAt: number;
}

export interface ReadingCollection {
  id: string;
  name: string;
  description?: string;
  createdAt: number;
}

export interface ReaderSettings {
  theme: ReaderTheme;
  font: ReaderFont;
  fontSize: number; // px, 14..28
  lineHeight: number; // 1.3..2.1
  paragraphGap: number; // em, 0.5..2
  contentWidth: number; // px, 560..1040
  textAlign: 'left' | 'justify';
  layoutMode: 'scroll' | 'paginated';
  columns: 1 | 2;
  bionicReading: boolean;
  focusRuler: boolean;
  autoScrollWpm: number; // 0 = off, 60..400
  ttsRate: number; // 0.7..2
  ttsVoice: string;
  comicDirection: 'ltr' | 'rtl';
  comicSpread: 'single' | 'double';
  pdfZoom: number;
}

export interface DailyReadingRecord {
  date: string; // YYYY-MM-DD
  minutes: number;
  wordsRead: number;
  sessions: number;
}

export interface ReadingStats {
  dailyGoalMinutes: number;
  totalMinutes: number;
  totalWordsRead: number;
  streakDays: number;
  longestStreak: number;
  lastActiveDate: string;
  dailyHistory: Record<string, DailyReadingRecord>;
  formatsOpened: BookFormat[];
  unlockedAchievements: string[];
  nightOwlSessions?: number;
  audioUsed?: boolean;
  importedCount?: number;
}

export type AchievementCategory = 'habit' | 'time' | 'library' | 'engagement';

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  requirement: string;
  category: AchievementCategory;
  target: number;
  unit: string;
}

export interface AchievementProgress {
  current: number;
  target: number;
  pct: number;
  unlocked: boolean;
}

export type ActiveView =
  | 'library'
  | 'collections'
  | 'annotations'
  | 'stats'
  | 'desktop'
  | 'reader';

export type LibraryFilter =
  | 'all'
  | 'reading'
  | 'want'
  | 'finished'
  | 'favorites';

export const SUPPORTED_FORMATS: {
  format: BookFormat;
  extensions: string[];
  label: string;
  support: 'Full' | 'Partial' | 'Notice';
  notes: string;
}[] = [
  { format: 'EPUB', extensions: ['.epub'], label: 'EPUB 2 / 3', support: 'Full', notes: 'Chapters, TOC, embedded images, cover art, reflowable typography' },
  { format: 'PDF', extensions: ['.pdf'], label: 'PDF Document', support: 'Full', notes: 'Native canvas rendering, zoom, outline TOC, thumbnail cover, search' },
  { format: 'MOBI', extensions: ['.mobi', '.prc'], label: 'Mobipocket', support: 'Full', notes: 'PalmDOC LZ77 decompression, UTF-8 / Latin-1 text extraction (DRM-free)' },
  { format: 'AZW3', extensions: ['.azw3'], label: 'Kindle KF8', support: 'Full', notes: 'Direct binary metadata & PalmDOC decompression (DRM-free files)' },
  { format: 'AZW', extensions: ['.azw'], label: 'Kindle AZW', support: 'Full', notes: 'Decompresses DRM-free AZW ebooks with auto chapter splitting' },
  { format: 'FB2', extensions: ['.fb2'], label: 'FictionBook 2.0', support: 'Full', notes: 'XML sections, title-info metadata, footnotes, base64 cover art' },
  { format: 'CBZ', extensions: ['.cbz'], label: 'Comic Archive (ZIP)', support: 'Full', notes: 'Image sequence viewer, RTL manga mode, single & double-page spreads' },
  { format: 'TXT', extensions: ['.txt'], label: 'Plain Text', support: 'Full', notes: 'Smart chapter heading detection, clean paragraph reflow, encoding fallback' },
  { format: 'MD', extensions: ['.md', '.markdown'], label: 'Markdown', support: 'Full', notes: 'Rendered rich prose, code blocks, tables, and automatic heading TOC' },
  { format: 'HTML', extensions: ['.html', '.htm', '.xhtml'], label: 'HTML / XHTML', support: 'Full', notes: 'Sanitized editorial reading mode with extracted chapter outline' },
  { format: 'RTF', extensions: ['.rtf'], label: 'Rich Text Format', support: 'Full', notes: 'Control-word & Unicode escape parser with clean paragraph formatting' },
  { format: 'DOCX', extensions: ['.docx'], label: 'Word Document', support: 'Full', notes: 'Direct OpenXML parsing with headings, bold/italic, lists, and TOC' },
  { format: 'CBR', extensions: ['.cbr'], label: 'Comic Archive (RAR)', support: 'Notice', notes: 'Recognized on import with conversion instructions to CBZ for viewing' },
];

export const ACCEPT_ATTRIBUTE =
  '.epub,.pdf,.mobi,.prc,.azw,.azw3,.fb2,.cbz,.cbr,.txt,.md,.markdown,.html,.htm,.xhtml,.rtf,.docx';

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  theme: 'paper',
  font: 'lora',
  fontSize: 19,
  lineHeight: 1.72,
  paragraphGap: 1.15,
  contentWidth: 680,
  textAlign: 'left',
  layoutMode: 'scroll',
  columns: 1,
  bionicReading: false,
  focusRuler: false,
  autoScrollWpm: 0,
  ttsRate: 1,
  ttsVoice: '',
  comicDirection: 'ltr',
  comicSpread: 'single',
  pdfZoom: 1.15,
};

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first-open',
    title: 'First Page Turned',
    description: 'Open any book in the reader and start your reading session.',
    requirement: 'Open 1 book',
    category: 'library',
    target: 1,
    unit: 'book',
  },
  {
    id: 'streak-3',
    title: 'Steady Habit',
    description: 'Read on three consecutive days to build lasting momentum.',
    requirement: '3-day streak',
    category: 'habit',
    target: 3,
    unit: 'days',
  },
  {
    id: 'streak-7',
    title: 'Weekly Ritual',
    description: 'Maintain an unbroken reading streak for a full week.',
    requirement: '7-day streak',
    category: 'habit',
    target: 7,
    unit: 'days',
  },
  {
    id: 'streak-30',
    title: 'Unbroken Chapter',
    description: 'Show up to your reading desk thirty consecutive days in a row.',
    requirement: '30-day streak',
    category: 'habit',
    target: 30,
    unit: 'days',
  },
  {
    id: 'night-owl',
    title: 'Night Owl',
    description: 'Log a quiet reading session late at night (9 PM – 5 AM).',
    requirement: '1 night session',
    category: 'habit',
    target: 1,
    unit: 'session',
  },
  {
    id: 'dedicated-reader',
    title: 'Deep Focus',
    description: 'Accumulate 30 minutes of logged reading time.',
    requirement: '30 min read',
    category: 'time',
    target: 30,
    unit: 'min',
  },
  {
    id: 'time-120',
    title: 'Two-Hour Immersion',
    description: 'Spend two full hours absorbed in your library.',
    requirement: '120 min read',
    category: 'time',
    target: 120,
    unit: 'min',
  },
  {
    id: 'time-600',
    title: 'Long-Form Reader',
    description: 'Reach ten hours of cumulative focused reading time.',
    requirement: '600 min read',
    category: 'time',
    target: 600,
    unit: 'min',
  },
  {
    id: 'book-finisher',
    title: 'Cover to Cover',
    description: 'Complete a book and mark it finished on your shelf.',
    requirement: 'Finish 1 book',
    category: 'library',
    target: 1,
    unit: 'book',
  },
  {
    id: 'shelf-3-finished',
    title: 'Well-Read',
    description: 'Finish three books across any format in your library.',
    requirement: 'Finish 3 books',
    category: 'library',
    target: 3,
    unit: 'books',
  },
  {
    id: 'format-explorer',
    title: 'Format Collector',
    description: 'Experience FolioDesk across multiple e-book formats.',
    requirement: 'Open 3 formats',
    category: 'library',
    target: 3,
    unit: 'formats',
  },
  {
    id: 'importer',
    title: 'Curator',
    description: 'Import your own e-book file into the offline desktop library.',
    requirement: 'Import 1 file',
    category: 'library',
    target: 1,
    unit: 'file',
  },
  {
    id: 'first-highlight',
    title: 'Margin Thinker',
    description: 'Highlight a passage or jot down your first margin note.',
    requirement: 'Save 1 highlight',
    category: 'engagement',
    target: 1,
    unit: 'highlight',
  },
  {
    id: 'annotator',
    title: 'Careful Scholar',
    description: 'Build a personal commonplace book of insightful excerpts.',
    requirement: 'Save 5 highlights',
    category: 'engagement',
    target: 5,
    unit: 'highlights',
  },
  {
    id: 'audio-listener',
    title: 'Ambient Listener',
    description: 'Use Read-Aloud narration or an ambient focus soundscape.',
    requirement: 'Use audio mode',
    category: 'engagement',
    target: 1,
    unit: 'session',
  },
];
