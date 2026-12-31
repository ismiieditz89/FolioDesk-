import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Bookmark,
  FileUp,
  FolderOpen,
  Keyboard,
  MonitorDown,
  Moon,
  Plus,
  Search,
  Sun,
  Trash2,
  Menu,
  X,
} from 'lucide-react';
import type {
  AchievementDef,
  ActiveView,
  BookContent,
  BookMeta,
  BookmarkItem,
  HighlightItem,
  LibraryFilter,
  ReaderSettings,
  ReadingCollection,
  ReadingStats,
} from './types/ebook';
import { ACCEPT_ATTRIBUTE, ACHIEVEMENTS } from './types/ebook';
import {
  deleteBookContent,
  getBookContent,
  getTodayKey,
  loadBookmarks,
  loadBooks,
  loadCollections,
  loadHighlights,
  loadReaderSettings,
  loadReadingStats,
  loadUiTheme,
  logReadingMinutes,
  recordFormatOpened,
  saveBookContent,
  saveBookmarks,
  saveBooks,
  saveCollections,
  saveHighlights,
  saveReaderSettings,
  saveReadingStats,
  saveUiTheme,
} from './services/storage';
import { parseEbookFile } from './services/ebookParser';
import { REMOVED_SAMPLE_IDS, SAMPLE_BOOKS } from './services/sampleBooks';
import { ambientAudio } from './services/ambientAudio';
import { evaluateAchievementsDiff } from './services/achievements';
import { LibraryView } from './components/LibraryView';
import { ReaderView } from './components/ReaderView';
import { AnnotationsView } from './components/AnnotationsView';
import { StatsView } from './components/StatsView';
import { DesktopExeView } from './components/DesktopExeView';
import { CommandPalette, ShortcutsModal } from './components/CommandPalette';
import { AchievementToast } from './components/AchievementToast';

function evaluateAchievements(
  stats: ReadingStats,
  books: BookMeta[],
  highlights: HighlightItem[],
  extras?: { usedAudio?: boolean; importedFile?: boolean }
): ReadingStats {
  return evaluateAchievementsDiff(stats, books, highlights, extras).nextStats;
}

export default function App() {
  const [books, setBooks] = useState<BookMeta[]>(() => {
    const stored = loadBooks();
    if (stored.length > 0) {
      const cleaned = stored
        .filter((b) => !REMOVED_SAMPLE_IDS.includes(b.id))
        .map((b) => {
          if (!b.isSample) return b;
          const fresh = SAMPLE_BOOKS.find((s) => s.meta.id === b.id);
          return fresh ? { ...b, coverUrl: fresh.meta.coverUrl } : b;
        });
      const hasGuide = cleaned.some((b) => b.id === 'sample-handbook');
      const finalBooks = hasGuide ? cleaned : [...cleaned, ...SAMPLE_BOOKS.map((s) => s.meta)];
      saveBooks(finalBooks);
      return finalBooks;
    }
    const seeded = SAMPLE_BOOKS.map((s) => s.meta);
    saveBooks(seeded);
    return seeded;
  });
  const [highlights, setHighlights] = useState<HighlightItem[]>(() => loadHighlights());
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(() => loadBookmarks());
  const [collections, setCollections] = useState<ReadingCollection[]>(() => loadCollections());
  const [readerSettings, setReaderSettings] = useState<ReaderSettings>(() => loadReaderSettings());
  const [stats, setStats] = useState<ReadingStats>(() => loadReadingStats());
  const [uiTheme, setUiTheme] = useState<'light' | 'dark'>(() => loadUiTheme());

  const [activeView, setActiveView] = useState<ActiveView>('library');
  const [libraryFilter, setLibraryFilter] = useState<LibraryFilter>('all');
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [openBookId, setOpenBookId] = useState<string | null>(null);
  const [openBookContent, setOpenBookContent] = useState<BookContent | null>(null);
  const [openChapterIndex, setOpenChapterIndex] = useState<number | undefined>(undefined);

  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [commandOpen, setCommandOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState('');
  const [creatingCollection, setCreatingCollection] = useState(false);
  const [toastQueue, setToastQueue] = useState<AchievementDef[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const seenAchievementsRef = useRef<Set<string>>(new Set(stats.unlockedAchievements));

  // Ensure the guide exists and purge removed sample books from IndexedDB
  useEffect(() => {
    REMOVED_SAMPLE_IDS.forEach((id) => {
      void deleteBookContent(id);
    });
    SAMPLE_BOOKS.forEach((bundle) => {
      void getBookContent(bundle.meta.id).then((existing) => {
        if (!existing) {
          void saveBookContent(bundle.content);
        }
      });
    });
  }, []);

  // Sync Tailwind v4 .dark class with theme preference
  useEffect(() => {
    const root = document.documentElement;
    if (uiTheme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    saveUiTheme(uiTheme);
  }, [uiTheme]);

  // Persist core collections whenever updated
  useEffect(() => saveBooks(books), [books]);
  useEffect(() => saveHighlights(highlights), [highlights]);
  useEffect(() => saveBookmarks(bookmarks), [bookmarks]);
  useEffect(() => saveCollections(collections), [collections]);
  useEffect(() => saveReaderSettings(readerSettings), [readerSettings]);
  useEffect(() => saveReadingStats(stats), [stats]);

  // Queue celebration toast whenever a new achievement badge is unlocked
  useEffect(() => {
    const newlyEarned: AchievementDef[] = [];
    for (const id of stats.unlockedAchievements) {
      if (!seenAchievementsRef.current.has(id)) {
        seenAchievementsRef.current.add(id);
        const def = ACHIEVEMENTS.find((a) => a.id === id);
        if (def) newlyEarned.push(def);
      }
    }
    if (newlyEarned.length > 0) {
      setToastQueue((prev) => [...prev, ...newlyEarned]);
    }
  }, [stats.unlockedAchievements]);

  // Auto-dismiss current achievement toast after 5 seconds
  useEffect(() => {
    if (toastQueue.length === 0) return;
    const timer = window.setTimeout(() => {
      setToastQueue((prev) => prev.slice(1));
    }, 5200);
    return () => window.clearTimeout(timer);
  }, [toastQueue]);

  // Clean up ambient audio on unload
  useEffect(() => {
    return () => ambientAudio.stop();
  }, []);

  // Global keyboard shortcuts (Ctrl+K, ?)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((o) => !o);
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleOpenBook = useCallback(async (book: BookMeta, chapterIdx?: number) => {
    let content = await getBookContent(book.id);
    if (!content) {
      const sample = SAMPLE_BOOKS.find((s) => s.meta.id === book.id);
      if (sample) {
        content = sample.content;
        void saveBookContent(content);
      }
    }
    if (!content) {
      setImportError(`Could not load content for "${book.title}". Try re-importing the file.`);
      return;
    }

    setOpenChapterIndex(chapterIdx);
    setOpenBookId(book.id);
    setOpenBookContent(content);
    setActiveView('reader');
    setMobileMenuOpen(false);

    setBooks((prev) =>
      prev.map((b) =>
        b.id === book.id
          ? {
              ...b,
              lastReadAt: Date.now(),
              status: b.status === 'want' ? 'reading' : b.status,
            }
          : b
      )
    );

    setStats((prev) => {
      const updated = recordFormatOpened(prev, book.format);
      return evaluateAchievements(updated, books, highlights);
    });
  }, [books, highlights]);

  const handleFiles = useCallback(async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;
    setIsImporting(true);
    setImportError(null);

    let lastImported: { meta: BookMeta; content: BookContent } | null = null;
    try {
      for (const file of list) {
        const parsed = await parseEbookFile(file);
        await saveBookContent(parsed.content);
        setBooks((prev) => [parsed.meta, ...prev]);
        lastImported = parsed;
      }

      setStats((prev) => evaluateAchievements(prev, books, highlights, { importedFile: true }));

      if (lastImported && list.length === 1) {
        setOpenChapterIndex(0);
        setOpenBookId(lastImported.meta.id);
        setOpenBookContent(lastImported.content);
        setActiveView('reader');
        setStats((prev) =>
          evaluateAchievements(
            recordFormatOpened(prev, lastImported!.meta.format),
            [lastImported!.meta, ...books],
            highlights,
            { importedFile: true }
          )
        );
      }
    } catch (err) {
      setImportError(
        err instanceof Error
          ? err.message
          : 'Could not import that file. Ensure it is a valid, DRM-free e-book.'
      );
    } finally {
      setIsImporting(false);
    }
  }, [books, highlights]);

  // Listen for Windows .exe Electron file associations if running inside Electron shell
  useEffect(() => {
    const bridge = (
      window as unknown as {
        folioDesktop?: {
          onOpenFile?: (cb: (file: { name: string; buffer: ArrayBuffer }) => void) => void;
        };
      }
    ).folioDesktop;
    if (bridge?.onOpenFile) {
      bridge.onOpenFile((payload) => {
        const file = new File([payload.buffer], payload.name);
        void handleFiles([file]);
      });
    }
  }, [handleFiles]);

  const handleUpdateBookProgress = useCallback(
    (bookId: string, patch: Partial<BookMeta>) => {
      setBooks((prev) => {
        const next = prev.map((b) => (b.id === bookId ? { ...b, ...patch } : b));
        if (patch.status === 'finished') {
          setStats((s) => evaluateAchievements(s, next, highlights));
        }
        return next;
      });
    },
    [highlights]
  );

  const handleAddHighlight = useCallback(
    (item: Omit<HighlightItem, 'id' | 'createdAt'>) => {
      const nextItem: HighlightItem = {
        ...item,
        id: `hl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: Date.now(),
      };
      setHighlights((prev) => {
        const next = [nextItem, ...prev];
        setStats((s) => evaluateAchievements(s, books, next));
        return next;
      });
    },
    [books]
  );

  const handleAddBookmark = useCallback(
    (item: Omit<BookmarkItem, 'id' | 'createdAt'>) => {
      setBookmarks((prev) => [
        {
          ...item,
          id: `bm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          createdAt: Date.now(),
        },
        ...prev,
      ]);
    },
    []
  );

  const handleLogReadingTick = useCallback(
    (minutesDelta: number, wordsDelta: number) => {
      setStats((prev) => {
        const next = logReadingMinutes(prev, minutesDelta, wordsDelta);
        return evaluateAchievements(next, books, highlights);
      });
    },
    [books, highlights]
  );

  const handleLogManualSession = useCallback(
    (minutes: number) => {
      setStats((prev) => {
        const next = logReadingMinutes(prev, minutes, Math.round(minutes * 220), {
          isManualSession: true,
        });
        return evaluateAchievements(next, books, highlights);
      });
    },
    [books, highlights]
  );

  const handleAudioUsed = useCallback(() => {
    setStats((prev) => evaluateAchievements(prev, books, highlights, { usedAudio: true }));
  }, [books, highlights]);

  const handleDeleteBook = (bookId: string) => {
    setBooks((prev) => prev.filter((b) => b.id !== bookId));
    setHighlights((prev) => prev.filter((h) => h.bookId !== bookId));
    setBookmarks((prev) => prev.filter((bm) => bm.bookId !== bookId));
    void deleteBookContent(bookId);
    if (openBookId === bookId) {
      setOpenBookId(null);
      setOpenBookContent(null);
      setActiveView('library');
    }
  };

  const handleAssignCollection = (bookId: string, collectionId: string) => {
    setBooks((prev) =>
      prev.map((b) => {
        if (b.id !== bookId) return b;
        const exists = b.collections.includes(collectionId);
        return {
          ...b,
          collections: exists
            ? b.collections.filter((id) => id !== collectionId)
            : [...b.collections, collectionId],
        };
      })
    );
  };

  const handleCreateCollection = () => {
    const name = newCollectionName.trim();
    if (!name) return;
    setCollections((prev) => [
      ...prev,
      { id: `col-${Date.now()}`, name, createdAt: Date.now() },
    ]);
    setNewCollectionName('');
    setCreatingCollection(false);
  };

  const triggerImport = () => {
    fileInputRef.current?.click();
  };

  const openBook = books.find((b) => b.id === openBookId) ?? null;
  const todayMinutes = stats.dailyHistory[getTodayKey()]?.minutes ?? 0;
  const goalPct = Math.min(100, Math.round((todayMinutes / Math.max(1, stats.dailyGoalMinutes)) * 100));

  const navItems: { id: ActiveView; label: string; icon: typeof BookOpen; count?: number }[] = [
    { id: 'library', label: 'Library', icon: BookOpen, count: books.length },
    { id: 'annotations', label: 'Annotations', icon: Bookmark, count: highlights.length },
    { id: 'stats', label: 'Reading Stats', icon: BarChart3 },
    { id: 'desktop', label: 'Desktop (.exe)', icon: MonitorDown },
  ];

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center justify-between px-5">
        <button
          type="button"
          onClick={() => {
            setActiveView('library');
            setSelectedCollectionId(null);
            setMobileMenuOpen(false);
          }}
          className="font-display text-xl font-semibold tracking-tight text-[#1C2127] whitespace-nowrap shrink-0 dark:text-[#ECEEF0]"
        >
          FolioDesk
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close sidebar"
          className="rounded p-1 text-[#68707A] lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="mt-2 space-y-0.5 px-3">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id && !selectedCollectionId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveView(item.id);
                setSelectedCollectionId(null);
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#1D4E5F]/10 text-[#12323D] dark:bg-[#4FA3B8]/16 dark:text-white'
                  : 'text-[#4C545E] hover:bg-[#ECEAE4] hover:text-[#1C2127] dark:text-[#9CA4AE] dark:hover:bg-[#1E2228] dark:hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0 opacity-80" />
                {item.label}
              </span>
              {typeof item.count === 'number' && (
                <span className="font-mono text-[11px] opacity-55 tabular-nums">{item.count}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Custom Shelves / Collections */}
      <div className="mt-7 flex-1 overflow-y-auto px-3 thin-scroll">
        <div className="mb-1.5 flex items-center justify-between px-3">
          <span className="text-[11px] font-medium text-[#707882] dark:text-[#848C96]">
            Shelves
          </span>
          <button
            type="button"
            onClick={() => setCreatingCollection((v) => !v)}
            aria-label="New shelf"
            className="rounded p-0.5 text-[#707882] hover:bg-[#E7E5DE] hover:text-[#1C2127] dark:hover:bg-[#22262D] dark:hover:text-white"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>

        {creatingCollection && (
          <div className="mb-2 flex items-center gap-1 px-2">
            <input
              type="text"
              value={newCollectionName}
              onChange={(e) => setNewCollectionName(e.target.value)}
              placeholder="Shelf name"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCreateCollection();
                if (e.key === 'Escape') setCreatingCollection(false);
              }}
              className="min-w-0 flex-1 rounded border border-[#D4D2C9] bg-white px-2 py-1 text-xs dark:border-[#2E343C] dark:bg-[#191C21]"
            />
            <button
              type="button"
              onClick={handleCreateCollection}
              className="rounded bg-[#1D4E5F] px-2 py-1 text-[11px] font-medium text-white"
            >
              Add
            </button>
          </div>
        )}

        <div className="space-y-0.5">
          {collections.map((col) => {
            const active = activeView === 'library' && selectedCollectionId === col.id;
            const count = books.filter((b) => b.collections.includes(col.id)).length;
            return (
              <div key={col.id} className="group flex items-center">
                <button
                  type="button"
                  onClick={() => {
                    setActiveView('library');
                    setSelectedCollectionId(col.id);
                    setLibraryFilter('all');
                    setMobileMenuOpen(false);
                  }}
                  className={`flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[#1D4E5F]/10 text-[#12323D] dark:bg-[#4FA3B8]/16 dark:text-white'
                      : 'text-[#555D67] hover:bg-[#ECEAE4] hover:text-[#1C2127] dark:text-[#969EA8] dark:hover:bg-[#1E2228] dark:hover:text-white'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <FolderOpen className="h-3.5 w-3.5 shrink-0 opacity-70" />
                    <span className="truncate">{col.name}</span>
                  </span>
                  <span className="font-mono text-[10px] opacity-55 tabular-nums">{count}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCollections((prev) => prev.filter((c) => c.id !== col.id));
                    if (selectedCollectionId === col.id) setSelectedCollectionId(null);
                  }}
                  aria-label={`Delete shelf ${col.name}`}
                  className="mr-1 rounded p-1 text-[#8A929C] opacity-0 group-hover:opacity-100 hover:text-[#DC2626]"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Compact Daily Goal Footer */}
      <div className="border-t border-[#E5E3DC] p-4 dark:border-[#22262C]">
        <button
          type="button"
          onClick={() => {
            setActiveView('stats');
            setSelectedCollectionId(null);
            setMobileMenuOpen(false);
          }}
          className="block w-full text-left"
        >
          <div className="flex items-center justify-between text-[11px] font-medium text-[#5E6670] dark:text-[#949CA6] tabular-nums">
            <span>Today&apos;s goal</span>
            <span>
              {Math.round(todayMinutes)}/{stats.dailyGoalMinutes}m
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E3DC] dark:bg-[#252A32]">
            <div
              className="h-full rounded-full bg-[#1D4E5F] transition-all duration-300 dark:bg-[#4FA3B8]"
              style={{ width: `${goalPct}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-[#707882] tabular-nums dark:text-[#828A94]">
            <span>{stats.streakDays}-day streak</span>
            <span>{goalPct}%</span>
          </div>
        </button>
      </div>
    </div>
  );

  return (
    <div
      className="flex h-screen w-full overflow-hidden bg-[#F6F5F1] text-[#1C2127] dark:bg-[#111316] dark:text-[#ECEEF0]"
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDragging) setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer.files?.length) {
          void handleFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Hidden universal e-book file input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={ACCEPT_ATTRIBUTE}
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            void handleFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {/* Drag-and-drop full overlay */}
      {isDragging && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1D4E5F]/20 p-8 backdrop-blur-[2px]"
          onDragLeave={() => setIsDragging(false)}
        >
          <div className="rounded-2xl border-2 border-dashed border-[#1D4E5F] bg-white/95 px-12 py-10 text-center shadow-2xl dark:bg-[#181C22]/95">
            <FileUp className="mx-auto h-10 w-10 text-[#1D4E5F] dark:text-[#66BDD1]" />
            <h3 className="mt-3 font-display text-2xl font-semibold">
              Drop e-books to import
            </h3>
            <p className="mt-1 text-sm text-[#5E6670] dark:text-[#98A0AA]">
              EPUB, PDF, MOBI, AZW3, FB2, CBZ, TXT, Markdown, HTML, RTF, DOCX
            </p>
          </div>
        </div>
      )}

      {/* Desktop Fixed Sidebar */}
      <aside className="hidden w-60 shrink-0 border-r border-[#E5E3DC] bg-[#F1EFEA] lg:block dark:border-[#22262C] dark:bg-[#14171B]">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 border-r border-[#E5E3DC] bg-[#F1EFEA] dark:border-[#22262C] dark:bg-[#14171B]">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Clean Desktop Top Bar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#E5E3DC] bg-[#F6F5F1] px-4 md:px-6 dark:border-[#22262C] dark:bg-[#111316]">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-1.5 text-[#4C545E] hover:bg-[#E8E6DF] lg:hidden dark:text-[#9CA4AE] dark:hover:bg-[#1E2228]"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="relative w-full max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7A828C]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (activeView !== 'library') setActiveView('library');
                }}
                placeholder="Search library or press Ctrl+K..."
                className="w-full rounded-lg border border-[#DFDDD4] bg-white py-1.5 pr-3 pl-9 text-sm text-[#1C2127] placeholder-[#8A919B] focus:border-[#1D4E5F] focus:outline-none dark:border-[#262B33] dark:bg-[#171A1F] dark:text-[#ECEEF0]"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              title="Keyboard shortcuts (?)"
              className="hidden rounded-lg p-2 text-[#5E6670] hover:bg-[#E8E6DF] hover:text-[#1C2127] sm:inline-flex dark:text-[#98A0AA] dark:hover:bg-[#1E2228] dark:hover:text-white"
            >
              <Keyboard className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setUiTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              title={uiTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="rounded-lg p-2 text-[#5E6670] hover:bg-[#E8E6DF] hover:text-[#1C2127] dark:text-[#98A0AA] dark:hover:bg-[#1E2228] dark:hover:text-white"
            >
              {uiTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={triggerImport}
              disabled={isImporting}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1D4E5F] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#153b48] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <FileUp className="h-3.5 w-3.5" />
              {isImporting ? 'Importing...' : 'Import Book'}
            </button>
          </div>
        </header>

        {/* Main Scroll Viewport */}
        <main className="thin-scroll flex-1 overflow-y-auto">
          {activeView === 'library' && (
            <LibraryView
              books={books}
              collections={collections}
              searchQuery={searchQuery}
              filter={libraryFilter}
              selectedCollectionId={selectedCollectionId}
              onFilterChange={setLibraryFilter}
              onOpenBook={(book) => void handleOpenBook(book)}
              onToggleFavorite={(id) =>
                setBooks((prev) =>
                  prev.map((b) => (b.id === id ? { ...b, favorite: !b.favorite } : b))
                )
              }
              onDeleteBook={handleDeleteBook}
              onAssignCollection={handleAssignCollection}
              onTriggerImport={triggerImport}
              isImporting={isImporting}
              importError={importError}
              onClearImportError={() => setImportError(null)}
            />
          )}

          {activeView === 'annotations' && (
            <AnnotationsView
              highlights={highlights}
              books={books}
              onDeleteHighlight={(id) => setHighlights((prev) => prev.filter((h) => h.id !== id))}
              onUpdateNote={(id, note) =>
                setHighlights((prev) => prev.map((h) => (h.id === id ? { ...h, note } : h)))
              }
              onJumpToHighlight={(h) => {
                const target = books.find((b) => b.id === h.bookId);
                if (target) void handleOpenBook(target, h.chapterIndex);
              }}
            />
          )}

          {activeView === 'stats' && (
            <StatsView
              stats={stats}
              books={books}
              highlightCount={highlights.length}
              onUpdateDailyGoal={(dailyGoalMinutes) =>
                setStats((prev) => ({ ...prev, dailyGoalMinutes }))
              }
              onLogManualSession={handleLogManualSession}
            />
          )}

          {activeView === 'desktop' && <DesktopExeView />}
        </main>
      </div>

      {/* Fullscreen Reader Overlay */}
      {activeView === 'reader' && openBook && openBookContent && (
        <ReaderView
          book={openBook}
          content={openBookContent}
          settings={readerSettings}
          highlights={highlights}
          bookmarks={bookmarks}
          initialChapterIndex={openChapterIndex}
          onBack={() => {
            setActiveView('library');
            setOpenBookId(null);
            setOpenBookContent(null);
          }}
          onSettingsChange={setReaderSettings}
          onUpdateProgress={(patch) => handleUpdateBookProgress(openBook.id, patch)}
          onAddHighlight={handleAddHighlight}
          onDeleteHighlight={(id) => setHighlights((prev) => prev.filter((h) => h.id !== id))}
          onAddBookmark={handleAddBookmark}
          onDeleteBookmark={(id) => setBookmarks((prev) => prev.filter((b) => b.id !== id))}
          onLogReadingTick={handleLogReadingTick}
          onAudioUsed={handleAudioUsed}
        />
      )}

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        books={books}
        uiTheme={uiTheme}
        onOpenBook={(book) => void handleOpenBook(book)}
        onNavigate={(view) => {
          setActiveView(view);
          setSelectedCollectionId(null);
        }}
        onTriggerImport={triggerImport}
        onToggleTheme={() => setUiTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />

      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      {toastQueue[0] && (
        <AchievementToast
          achievement={toastQueue[0]}
          onDismiss={() => setToastQueue((prev) => prev.slice(1))}
          onViewAll={() => {
            setActiveView('stats');
            setSelectedCollectionId(null);
          }}
        />
      )}
    </div>
  );
}
