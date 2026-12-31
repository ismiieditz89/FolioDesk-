import { useEffect, useMemo, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Headphones,
  List,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Search,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Square,
  Trash2,
  Volume2,
  X,
  CheckCircle2,
  BookMarked,
} from 'lucide-react';
import type {
  BookContent,
  BookMeta,
  BookmarkItem,
  HighlightColor,
  HighlightItem,
  ReaderFont,
  ReaderSettings,
  ReaderTheme,
} from '../types/ebook';
import { ambientAudio, type SoundscapeType } from '../services/ambientAudio';
import {
  applyBionicHtml,
  downloadTextFile,
  estimateReadingMinutes,
  exportHighlightsToMarkdown,
} from '../services/exportUtils';
import { PdfReaderCanvas } from './PdfReaderCanvas';
import { ComicReaderPane } from './ComicReaderPane';

interface ReaderViewProps {
  book: BookMeta;
  content: BookContent;
  settings: ReaderSettings;
  highlights: HighlightItem[];
  bookmarks: BookmarkItem[];
  initialChapterIndex?: number;
  onBack: () => void;
  onSettingsChange: (next: ReaderSettings) => void;
  onUpdateProgress: (patch: Partial<BookMeta>) => void;
  onAddHighlight: (item: Omit<HighlightItem, 'id' | 'createdAt'>) => void;
  onDeleteHighlight: (id: string) => void;
  onAddBookmark: (item: Omit<BookmarkItem, 'id' | 'createdAt'>) => void;
  onDeleteBookmark: (id: string) => void;
  onLogReadingTick: (minutesDelta: number, wordsDelta: number) => void;
  onAudioUsed: () => void;
}

const THEME_STYLES: Record<
  ReaderTheme,
  { bg: string; surface: string; text: string; muted: string; border: string; label: string; swatch: string }
> = {
  paper: {
    bg: '#FAF9F6',
    surface: '#F1EFEA',
    text: '#1E2329',
    muted: '#616973',
    border: '#E4E2DA',
    label: 'Paper',
    swatch: '#FAF9F6',
  },
  sepia: {
    bg: '#F4ECD8',
    surface: '#EAE0C6',
    text: '#382E21',
    muted: '#73634D',
    border: '#DDD0B2',
    label: 'Sepia',
    swatch: '#F4ECD8',
  },
  slate: {
    bg: '#1E252D',
    surface: '#262F39',
    text: '#E1E6EC',
    muted: '#9AA5B2',
    border: '#323D4A',
    label: 'Slate',
    swatch: '#1E252D',
  },
  night: {
    bg: '#0E1013',
    surface: '#171A1F',
    text: '#D8DDE3',
    muted: '#88919C',
    border: '#252931',
    label: 'Night',
    swatch: '#0E1013',
  },
};

const FONT_FAMILIES: Record<ReaderFont, { label: string; css: string }> = {
  lora: { label: 'Lora Serif', css: '"Lora", Georgia, serif' },
  fraunces: { label: 'Fraunces', css: '"Fraunces", Georgia, serif' },
  sans: { label: 'Plus Jakarta', css: '"Plus Jakarta Sans", sans-serif' },
  mono: { label: 'JetBrains Mono', css: '"JetBrains Mono", monospace' },
};

const SOUNDSCAPES: { id: SoundscapeType; label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: 'rain', label: 'Rain' },
  { id: 'fireplace', label: 'Fireplace' },
  { id: 'library', label: 'Library' },
  { id: 'wind', label: 'Soft wind' },
];

const HL_COLORS: { id: HighlightColor; label: string; bg: string }[] = [
  { id: 'amber', label: 'Amber', bg: '#E5B03B' },
  { id: 'sage', label: 'Sage', bg: '#4E9F72' },
  { id: 'sky', label: 'Sky', bg: '#428FBD' },
  { id: 'rose', label: 'Rose', bg: '#CF687E' },
];

interface SelectionState {
  text: string;
  x: number;
  y: number;
}

interface DictResult {
  word: string;
  phonetic?: string;
  definition: string;
  partOfSpeech?: string;
  error?: boolean;
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function injectHighlights(html: string, bookHighlights: HighlightItem[], searchTerm: string): string {
  let out = html;
  for (const hl of bookHighlights) {
    const snippet = hl.text.trim();
    if (snippet.length < 3 || snippet.length > 260) continue;
    const escaped = escapeRegExp(snippet);
    const re = new RegExp(`(${escaped})(?![^<]*>)`, 'i');
    if (re.test(out)) {
      out = out.replace(re, `<mark class="reader-hl-${hl.color}">$1</mark>`);
    }
  }
  if (searchTerm.trim().length >= 2) {
    const re = new RegExp(`(${escapeRegExp(searchTerm.trim())})(?![^<]*>)`, 'gi');
    out = out.replace(re, `<mark class="search-hit">$1</mark>`);
  }
  return out;
}

export function ReaderView({
  book,
  content,
  settings,
  highlights,
  bookmarks,
  initialChapterIndex,
  onBack,
  onSettingsChange,
  onUpdateProgress,
  onAddHighlight,
  onDeleteHighlight,
  onAddBookmark,
  onDeleteBookmark,
  onLogReadingTick,
  onAudioUsed,
}: ReaderViewProps) {
  const [chapterIndex, setChapterIndex] = useState(() =>
    Math.max(
      0,
      Math.min(
        Math.max(0, content.chapters.length - 1),
        initialChapterIndex ?? book.currentChapterIndex ?? 0
      )
    )
  );
  const [sideTab, setSideTab] = useState<'toc' | 'bookmarks' | 'notes' | 'search' | null>(null);
  const [popover, setPopover] = useState<'display' | 'audio' | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSearchTerm, setActiveSearchTerm] = useState('');
  const [rulerY, setRulerY] = useState(280);
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  // Selection popover state
  const [selection, setSelection] = useState<SelectionState | null>(null);
  const [noteInputOpen, setNoteInputOpen] = useState(false);
  const [pendingColor, setPendingColor] = useState<HighlightColor>('amber');
  const [pendingNote, setPendingNote] = useState('');
  const [dictResult, setDictResult] = useState<DictResult | null>(null);
  const [dictLoading, setDictLoading] = useState(false);

  // Ambient Audio state
  const [soundscape, setSoundscape] = useState<SoundscapeType>(ambientAudio.getCurrent());
  const [soundVolume, setSoundVolume] = useState(0.35);

  // TTS state
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [ttsPlaying, setTtsPlaying] = useState(false);
  const [ttsPaused, setTtsPaused] = useState(false);
  const [ttsParaIndex, setTtsParaIndex] = useState(-1);

  const rootRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const articleRef = useRef<HTMLDivElement>(null);
  const pagedRef = useRef<HTMLDivElement>(null);
  const autoScrollCarry = useRef(0);

  const theme = THEME_STYLES[settings.theme];
  const currentChapter = content.chapters[chapterIndex];
  const bookHighlights = useMemo(
    () => highlights.filter((h) => h.bookId === book.id),
    [highlights, book.id]
  );
  const chapterHighlights = useMemo(
    () => bookHighlights.filter((h) => h.chapterIndex === chapterIndex),
    [bookHighlights, chapterIndex]
  );
  const bookBookmarks = useMemo(
    () => bookmarks.filter((b) => b.bookId === book.id).sort((a, b) => b.createdAt - a.createdAt),
    [bookmarks, book.id]
  );

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  };

  // Load TTS voices
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const loadVoices = () => {
      setVoices(window.speechSynthesis.getVoices());
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.cancel();
    };
  }, []);

  // Reading session timer (ticks every 1s, persists every 15s)
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.hidden) return;
      setSessionSeconds((s) => {
        const next = s + 1;
        if (next % 15 === 0) {
          onLogReadingTick(0.25, Math.round(0.25 * 220));
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [onLogReadingTick]);

  // Reset chapter scroll on chapter change
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    if (pagedRef.current) pagedRef.current.scrollLeft = 0;
    setSelection(null);
    setNoteInputOpen(false);
    setDictResult(null);
    stopTts();
    if (!book.isPdf && !book.isComic && content.chapters.length > 0) {
      const pct = Math.round(((chapterIndex + 1) / content.chapters.length) * 100);
      const nextProgress = Math.max(book.progress === 0 ? 5 : book.progress, chapterIndex === content.chapters.length - 1 ? Math.max(92, pct) : Math.round((chapterIndex / content.chapters.length) * 100));
      onUpdateProgress({
        currentChapterIndex: chapterIndex,
        progress: Math.min(100, Math.max(nextProgress, Math.round(((chapterIndex + 0.15) / content.chapters.length) * 100))),
        status: book.status === 'finished' ? 'finished' : 'reading',
        lastReadAt: Date.now(),
      });
    }
  }, [chapterIndex]);

  // Auto-scroll teleprompter effect
  useEffect(() => {
    if (settings.autoScrollWpm <= 0 || settings.layoutMode !== 'scroll' || book.isPdf || book.isComic) {
      return;
    }
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      const el = scrollRef.current;
      if (el && el.scrollTop + el.clientHeight < el.scrollHeight - 2) {
        // Rough px/sec proportional to reading speed
        const pxPerSec = (settings.autoScrollWpm / 220) * 34;
        autoScrollCarry.current += pxPerSec * dt;
        const step = Math.floor(autoScrollCarry.current);
        if (step >= 1) {
          el.scrollTop += step;
          autoScrollCarry.current -= step;
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [settings.autoScrollWpm, settings.layoutMode, book.isPdf, book.isComic]);

  // Keyboard shortcuts inside reader
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      if (e.key === 'Escape') {
        if (popover) setPopover(null);
        else if (selection) setSelection(null);
        else if (dictResult) setDictResult(null);
        else if (document.fullscreenElement) void document.exitFullscreen();
        return;
      }

      if (e.key.toLowerCase() === 'b') {
        e.preventDefault();
        handleQuickBookmark();
        return;
      }
      if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleFullscreen();
        return;
      }

      if (book.isPdf || book.isComic) return;

      if (e.key === 'ArrowRight') {
        if (settings.layoutMode === 'paginated' && pagedRef.current) {
          e.preventDefault();
          const el = pagedRef.current;
          if (el.scrollLeft + el.clientWidth < el.scrollWidth - 20) {
            el.scrollBy({ left: el.clientWidth, behavior: 'smooth' });
          } else if (chapterIndex < content.chapters.length - 1) {
            setChapterIndex((i) => i + 1);
          }
        } else if (chapterIndex < content.chapters.length - 1) {
          e.preventDefault();
          setChapterIndex((i) => i + 1);
        }
      } else if (e.key === 'ArrowLeft') {
        if (settings.layoutMode === 'paginated' && pagedRef.current) {
          e.preventDefault();
          const el = pagedRef.current;
          if (el.scrollLeft > 20) {
            el.scrollBy({ left: -el.clientWidth, behavior: 'smooth' });
          } else if (chapterIndex > 0) {
            setChapterIndex((i) => i - 1);
          }
        } else if (chapterIndex > 0) {
          e.preventDefault();
          setChapterIndex((i) => i - 1);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [popover, selection, dictResult, chapterIndex, content.chapters.length, settings.layoutMode, book.isPdf, book.isComic]);

  // Listen to fullscreen changes
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void rootRef.current?.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  };

  // Highlight active TTS paragraph in DOM
  useEffect(() => {
    const el = articleRef.current;
    if (!el) return;
    const paras = Array.from(el.querySelectorAll('p, li, blockquote, h1, h2, h3'));
    paras.forEach((p, idx) => {
      if (idx === ttsParaIndex && ttsPlaying) {
        p.classList.add('tts-active-para');
        p.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        p.classList.remove('tts-active-para');
      }
    });
  }, [ttsParaIndex, ttsPlaying]);

  const stopTts = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setTtsPlaying(false);
    setTtsPaused(false);
    setTtsParaIndex(-1);
  };

  const getReadableParagraphs = (): string[] => {
    const el = articleRef.current;
    if (!el) return currentChapter ? [currentChapter.plainText] : [];
    const paras = Array.from(el.querySelectorAll('p, li, blockquote, h1, h2, h3'))
      .map((n) => (n.textContent ?? '').trim())
      .filter(Boolean);
    return paras.length > 0 ? paras : currentChapter ? [currentChapter.plainText] : [];
  };

  const speakParagraph = (idx: number) => {
    if (!('speechSynthesis' in window)) {
      showToast('Read-aloud is not supported in this browser.');
      return;
    }
    const paras = getReadableParagraphs();
    if (idx < 0 || idx >= paras.length) {
      stopTts();
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(paras[idx]);
    utter.rate = settings.ttsRate;
    if (settings.ttsVoice) {
      const match = voices.find((v) => v.name === settings.ttsVoice);
      if (match) utter.voice = match;
    }
    utter.onend = () => {
      if (idx + 1 < paras.length) {
        setTtsParaIndex(idx + 1);
        speakParagraph(idx + 1);
      } else {
        stopTts();
      }
    };
    utter.onerror = () => {
      setTtsPlaying(false);
      setTtsPaused(false);
    };
    setTtsParaIndex(idx);
    setTtsPlaying(true);
    setTtsPaused(false);
    onAudioUsed();
    window.speechSynthesis.speak(utter);
  };

  const togglePlayTts = () => {
    if (!('speechSynthesis' in window)) {
      showToast('Read-aloud is unavailable in this browser.');
      return;
    }
    if (!ttsPlaying) {
      speakParagraph(ttsParaIndex >= 0 ? ttsParaIndex : 0);
    } else if (ttsPaused) {
      window.speechSynthesis.resume();
      setTtsPaused(false);
    } else {
      window.speechSynthesis.pause();
      setTtsPaused(true);
    }
  };

  const handleSoundscape = (next: SoundscapeType) => {
    setSoundscape(next);
    ambientAudio.play(next, soundVolume);
    if (next !== 'off') onAudioUsed();
  };

  const handleQuickBookmark = () => {
    const ratio = scrollRef.current
      ? scrollRef.current.scrollTop /
        Math.max(1, scrollRef.current.scrollHeight - scrollRef.current.clientHeight)
      : 0;
    const excerpt = currentChapter
      ? currentChapter.plainText.slice(0, 110) + (currentChapter.plainText.length > 110 ? '…' : '')
      : `Page ${book.currentPdfPage ?? book.currentComicPage ?? 1}`;
    onAddBookmark({
      bookId: book.id,
      bookTitle: book.title,
      chapterIndex,
      chapterTitle: currentChapter?.title ?? `Page ${book.currentPdfPage ?? book.currentComicPage ?? 1}`,
      pdfPage: book.currentPdfPage,
      comicPage: book.currentComicPage,
      scrollRatio: ratio,
      label: `Bookmark ${bookBookmarks.length + 1}`,
      excerpt,
    });
    showToast('Bookmark saved');
  };

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el || content.chapters.length === 0) return;
    const ratio = el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight);
    const totalPct = Math.round(((chapterIndex + Math.min(1, ratio)) / content.chapters.length) * 100);
    if (Math.abs(totalPct - book.progress) >= 2) {
      onUpdateProgress({
        progress: Math.min(100, Math.max(1, totalPct)),
        currentChapterIndex: chapterIndex,
        currentScrollRatio: ratio,
        status: totalPct >= 98 ? 'finished' : 'reading',
        lastReadAt: Date.now(),
      });
    }
  };

  const handleTextSelect = () => {
    if (book.isPdf || book.isComic) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      if (!noteInputOpen) setSelection(null);
      return;
    }
    const text = sel.toString().trim();
    if (text.length < 2 || text.length > 600) return;
    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    setSelection({
      text,
      x: Math.max(130, Math.min(window.innerWidth - 130, rect.left + rect.width / 2)),
      y: Math.max(68, rect.top - 12),
    });
    setNoteInputOpen(false);
    setPendingNote('');
  };

  const saveHighlight = (color: HighlightColor, note?: string) => {
    if (!selection || !currentChapter) return;
    onAddHighlight({
      bookId: book.id,
      bookTitle: book.title,
      chapterIndex,
      chapterTitle: currentChapter.title,
      text: selection.text,
      note: note?.trim() || undefined,
      color,
    });
    window.getSelection()?.removeAllRanges();
    setSelection(null);
    setNoteInputOpen(false);
    setPendingNote('');
    showToast('Highlight saved');
  };

  const handleLookupWord = async () => {
    if (!selection) return;
    const word = selection.text.split(/\s+/)[0].replace(/[^A-Za-z'-]/g, '').toLowerCase();
    if (!word) return;
    setDictLoading(true);
    setDictResult({ word, definition: 'Looking up definition...' });
    setSelection(null);
    try {
      const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`);
      if (!res.ok) throw new Error('Not found');
      const data = (await res.json()) as {
        word: string;
        phonetic?: string;
        meanings?: { partOfSpeech?: string; definitions?: { definition: string }[] }[];
      }[];
      const entry = data[0];
      const meaning = entry?.meanings?.[0];
      setDictResult({
        word: entry?.word || word,
        phonetic: entry?.phonetic,
        partOfSpeech: meaning?.partOfSpeech,
        definition: meaning?.definitions?.[0]?.definition || 'No definition found.',
      });
    } catch {
      setDictResult({
        word,
        definition: 'Dictionary lookup unavailable offline or word not found in English dictionary.',
        error: true,
      });
    } finally {
      setDictLoading(false);
    }
  };

  const renderedChapterHtml = useMemo(() => {
    if (!currentChapter) return '';
    let html = currentChapter.html;
    if (settings.bionicReading) {
      html = applyBionicHtml(html);
    }
    html = injectHighlights(html, chapterHighlights, activeSearchTerm);
    return DOMPurify.sanitize(html, {
      USE_PROFILES: { html: true },
      ADD_ATTR: ['class'],
    });
  }, [currentChapter, settings.bionicReading, chapterHighlights, activeSearchTerm]);

  // Full-text search across all chapters
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    const hits: { chapterIndex: number; title: string; snippet: string; count: number }[] = [];
    content.chapters.forEach((ch, idx) => {
      const lower = ch.plainText.toLowerCase();
      const first = lower.indexOf(q);
      if (first === -1) return;
      let count = 0;
      let pos = 0;
      while ((pos = lower.indexOf(q, pos)) !== -1) {
        count++;
        pos += q.length;
      }
      const start = Math.max(0, first - 42);
      const end = Math.min(ch.plainText.length, first + q.length + 72);
      hits.push({
        chapterIndex: idx,
        title: ch.title,
        snippet: (start > 0 ? '…' : '') + ch.plainText.slice(start, end) + (end < ch.plainText.length ? '…' : ''),
        count,
      });
    });
    return hits;
  }, [content.chapters, searchQuery]);

  const sessionMins = Math.floor(sessionSeconds / 60);
  const sessionSecs = String(sessionSeconds % 60).padStart(2, '0');
  const chapterEstLeft = currentChapter ? estimateReadingMinutes(currentChapter.wordCount) : 1;

  return (
    <div
      ref={rootRef}
      style={{ backgroundColor: theme.bg, color: theme.text }}
      onMouseMove={(e) => {
        if (settings.focusRuler) setRulerY(e.clientY);
      }}
      className="fixed inset-0 z-40 flex flex-col transition-colors duration-200"
    >
      {/* Top Reader Toolbar */}
      <header
        style={{ borderColor: theme.border, backgroundColor: theme.bg }}
        className="flex h-14 shrink-0 items-center justify-between gap-4 border-b px-4 md:px-6"
      >
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => {
              stopTts();
              onBack();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium hover:bg-current/8 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
            Library
          </button>
          <div className="min-w-0">
            <h1 className="truncate font-display text-sm font-semibold md:text-base">
              {book.title}
            </h1>
            <div
              style={{ color: theme.muted }}
              className="hidden truncate text-[11px] sm:block tabular-nums"
            >
              {book.author} · {book.format} · Session {sessionMins}:{sessionSecs}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {!book.isComic && (
            <button
              type="button"
              onClick={() => setSideTab(sideTab === 'toc' ? null : 'toc')}
              title="Chapters & outline"
              className={`rounded-lg p-2 transition-colors ${sideTab === 'toc' ? 'bg-current/12' : 'hover:bg-current/8'}`}
            >
              <List className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setSideTab(sideTab === 'search' ? null : 'search')}
            title="Search inside book"
            className={`rounded-lg p-2 transition-colors ${sideTab === 'search' ? 'bg-current/12' : 'hover:bg-current/8'}`}
          >
            <Search className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleQuickBookmark}
            title="Bookmark current location (B)"
            className="rounded-lg p-2 transition-colors hover:bg-current/8"
          >
            <Bookmark className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setSideTab(sideTab === 'notes' ? null : 'notes')}
            title="Notes & bookmarks"
            className={`rounded-lg p-2 transition-colors ${sideTab === 'notes' ? 'bg-current/12' : 'hover:bg-current/8'}`}
          >
            <BookMarked className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setPopover(popover === 'audio' ? null : 'audio')}
            title="Read-aloud & ambient sound"
            className={`rounded-lg p-2 transition-colors ${
              popover === 'audio' || ttsPlaying || soundscape !== 'off'
                ? 'bg-current/12'
                : 'hover:bg-current/8'
            }`}
          >
            <Headphones className="h-4 w-4" />
          </button>
          {!book.isPdf && !book.isComic && (
            <button
              type="button"
              onClick={() => setPopover(popover === 'display' ? null : 'display')}
              title="Typography & reading tools"
              className={`rounded-lg p-2 transition-colors ${popover === 'display' ? 'bg-current/12' : 'hover:bg-current/8'}`}
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const finished = book.status === 'finished';
              onUpdateProgress({
                status: finished ? 'reading' : 'finished',
                progress: finished ? book.progress : 100,
              });
              showToast(finished ? 'Moved back to Reading' : 'Marked as finished');
            }}
            title={book.status === 'finished' ? 'Marked finished' : 'Mark book finished'}
            className={`rounded-lg p-2 transition-colors ${
              book.status === 'finished' ? 'text-[#3A7D5B]' : 'hover:bg-current/8'
            }`}
          >
            <CheckCircle2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            title="Toggle fullscreen (F)"
            className="hidden rounded-lg p-2 transition-colors hover:bg-current/8 sm:inline-flex"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Main Reader Stage */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Left Side Drawer */}
        {sideTab && (
          <aside
            style={{ backgroundColor: theme.surface, borderColor: theme.border }}
            className="thin-scroll z-20 flex w-72 shrink-0 flex-col border-r md:w-80"
          >
            <div
              style={{ borderColor: theme.border }}
              className="flex items-center justify-between border-b px-3 py-2 text-xs font-medium"
            >
              <div className="flex items-center gap-1">
                {(['toc', 'notes', 'bookmarks', 'search'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setSideTab(tab)}
                    className={`rounded px-2 py-1 capitalize transition-colors ${
                      sideTab === tab ? 'bg-current/12 font-semibold' : 'opacity-65 hover:opacity-100'
                    }`}
                  >
                    {tab === 'toc' ? 'Chapters' : tab}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setSideTab(null)}
                aria-label="Close drawer"
                className="rounded p-1 opacity-65 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="thin-scroll flex-1 overflow-y-auto p-3 text-sm">
              {sideTab === 'toc' && (
                <div className="space-y-1">
                  {content.chapters.map((ch, idx) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setChapterIndex(idx)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                        idx === chapterIndex ? 'bg-current/12 font-semibold' : 'hover:bg-current/6'
                      }`}
                    >
                      <span className="truncate">{ch.title}</span>
                      <span style={{ color: theme.muted }} className="shrink-0 font-mono text-[10px] tabular-nums">
                        {estimateReadingMinutes(ch.wordCount)}m
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {sideTab === 'bookmarks' && (
                <div className="space-y-2">
                  {bookBookmarks.length === 0 ? (
                    <p style={{ color: theme.muted }} className="px-2 py-6 text-center text-xs">
                      Press B or click the ribbon icon to save a bookmark.
                    </p>
                  ) : (
                    bookBookmarks.map((bm) => (
                      <div
                        key={bm.id}
                        style={{ borderColor: theme.border }}
                        className="rounded-lg border p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setChapterIndex(bm.chapterIndex);
                              setSideTab(null);
                            }}
                            className="truncate font-semibold hover:underline"
                          >
                            {bm.chapterTitle}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteBookmark(bm.id)}
                            aria-label="Delete bookmark"
                            className="opacity-55 hover:opacity-100"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                        <p style={{ color: theme.muted }} className="mt-1 line-clamp-2">
                          {bm.excerpt}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              )}

              {sideTab === 'notes' && (
                <div className="space-y-3">
                  {bookHighlights.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const md = exportHighlightsToMarkdown(bookHighlights, book);
                        downloadTextFile(
                          `${book.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-notes.md`,
                          md,
                          'text/markdown;charset=utf-8'
                        );
                      }}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-current/15 py-1.5 text-xs font-medium hover:bg-current/6"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export Markdown ({bookHighlights.length})
                    </button>
                  )}

                  {bookHighlights.length === 0 ? (
                    <p style={{ color: theme.muted }} className="px-2 py-6 text-center text-xs">
                      Select any sentence in the text to highlight or add a margin note.
                    </p>
                  ) : (
                    bookHighlights.map((hl) => (
                      <div
                        key={hl.id}
                        style={{ borderColor: theme.border }}
                        className="rounded-lg border p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setChapterIndex(hl.chapterIndex)}
                            className="truncate font-medium opacity-75 hover:underline"
                          >
                            {hl.chapterTitle}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteHighlight(hl.id)}
                            aria-label="Delete highlight"
                            className="opacity-55 hover:opacity-100"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                        <p className="mt-1.5 font-serif text-[13px] leading-relaxed">
                          “{hl.text}”
                        </p>
                        {hl.note && (
                          <p style={{ color: theme.muted }} className="mt-1.5 italic">
                            Note: {hl.note}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {sideTab === 'search' && (
                <div>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setActiveSearchTerm(e.target.value);
                    }}
                    placeholder="Find phrase in book..."
                    autoFocus
                    style={{ borderColor: theme.border }}
                    className="w-full rounded-lg border bg-transparent px-3 py-2 text-xs focus:outline-none"
                  />
                  <div className="mt-3 space-y-2">
                    {searchQuery.trim().length < 2 ? (
                      <p style={{ color: theme.muted }} className="px-2 py-4 text-center text-xs">
                        Type at least 2 characters to search across all chapters.
                      </p>
                    ) : searchResults.length === 0 ? (
                      <p style={{ color: theme.muted }} className="px-2 py-4 text-center text-xs">
                        No matches found.
                      </p>
                    ) : (
                      searchResults.map((hit) => (
                        <button
                          key={hit.chapterIndex}
                          type="button"
                          onClick={() => setChapterIndex(hit.chapterIndex)}
                          style={{ borderColor: theme.border }}
                          className="block w-full rounded-lg border p-2.5 text-left text-xs hover:bg-current/6"
                        >
                          <div className="flex items-center justify-between gap-2 font-semibold">
                            <span className="truncate">{hit.title}</span>
                            <span className="font-mono text-[10px] opacity-65 tabular-nums">
                              {hit.count}x
                            </span>
                          </div>
                          <p style={{ color: theme.muted }} className="mt-1 line-clamp-2">
                            {hit.snippet}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Content Viewport */}
        <div className="relative min-w-0 flex-1 overflow-hidden">
          {book.isPdf && content.pdfBuffer ? (
            <PdfReaderCanvas
              pdfBuffer={content.pdfBuffer}
              initialPage={book.currentPdfPage ?? 1}
              zoom={settings.pdfZoom}
              onZoomChange={(pdfZoom) => onSettingsChange({ ...settings, pdfZoom })}
              onPageChange={(page, total) => {
                onUpdateProgress({
                  currentPdfPage: page,
                  progress: Math.round((page / Math.max(1, total)) * 100),
                  status: page >= total ? 'finished' : 'reading',
                  lastReadAt: Date.now(),
                });
              }}
            />
          ) : book.isComic && content.comicPages ? (
            <ComicReaderPane
              pages={content.comicPages}
              initialPage={book.currentComicPage ?? 1}
              direction={settings.comicDirection}
              spread={settings.comicSpread}
              onDirectionChange={(comicDirection) => onSettingsChange({ ...settings, comicDirection })}
              onSpreadChange={(comicSpread) => onSettingsChange({ ...settings, comicSpread })}
              onPageChange={(page, total) => {
                onUpdateProgress({
                  currentComicPage: page,
                  progress: Math.round((page / Math.max(1, total)) * 100),
                  status: page >= total ? 'finished' : 'reading',
                  lastReadAt: Date.now(),
                });
              }}
            />
          ) : settings.layoutMode === 'paginated' ? (
            <div
              ref={pagedRef}
              onMouseUp={handleTextSelect}
              className="thin-scroll h-full overflow-x-auto overflow-y-hidden px-8 py-10 md:px-14"
            >
              <div
                ref={articleRef}
                className="ebook-prose h-full"
                style={
                  {
                    fontFamily: FONT_FAMILIES[settings.font].css,
                    fontSize: `${settings.fontSize}px`,
                    lineHeight: settings.lineHeight,
                    columnWidth: settings.columns === 2 ? '420px' : '680px',
                    columnGap: '4.5rem',
                    columnFill: 'auto',
                    '--reader-para-gap': `${settings.paragraphGap}em`,
                    '--reader-text-align': settings.textAlign,
                  } as React.CSSProperties
                }
                dangerouslySetInnerHTML={{ __html: renderedChapterHtml }}
              />
            </div>
          ) : (
            <div
              ref={scrollRef}
              onScroll={handleScroll}
              onMouseUp={handleTextSelect}
              className="thin-scroll h-full overflow-y-auto px-6 py-10 md:px-12"
            >
              <article
                ref={articleRef}
                className="ebook-prose mx-auto pb-28"
                style={
                  {
                    maxWidth: `${settings.contentWidth}px`,
                    fontFamily: FONT_FAMILIES[settings.font].css,
                    fontSize: `${settings.fontSize}px`,
                    lineHeight: settings.lineHeight,
                    columnCount: settings.columns === 2 ? 2 : 1,
                    columnGap: '3.5rem',
                    '--reader-para-gap': `${settings.paragraphGap}em`,
                    '--reader-text-align': settings.textAlign,
                  } as React.CSSProperties
                }
              >
                {book.notice && (
                  <div
                    style={{ borderColor: theme.border, backgroundColor: theme.surface }}
                    className="mb-8 rounded-xl border p-4 font-sans text-sm leading-relaxed"
                  >
                    {book.notice}
                  </div>
                )}
                <div dangerouslySetInnerHTML={{ __html: renderedChapterHtml }} />
              </article>
            </div>
          )}

          {/* Focus Ruler overlay */}
          {settings.focusRuler && !book.isPdf && !book.isComic && (
            <div
              aria-hidden="true"
              style={{ top: `${Math.max(40, rulerY - 96)}px` }}
              className="pointer-events-none fixed inset-x-0 z-10 h-14 border-y border-[#1D4E5F]/25 bg-[#1D4E5F]/6 transition-[top] duration-75"
            />
          )}

          {/* Display Settings Popover */}
          {popover === 'display' && (
            <div
              style={{ backgroundColor: theme.surface, borderColor: theme.border }}
              className="absolute top-3 right-4 z-30 w-80 rounded-xl border p-5 shadow-xl"
            >
              <div className="mb-4 flex items-center justify-between">
                <span className="text-xs font-semibold">Reading appearance</span>
                <button
                  type="button"
                  onClick={() => setPopover(null)}
                  className="rounded p-1 opacity-65 hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Theme Swatches */}
              <div className="grid grid-cols-4 gap-2">
                {(Object.keys(THEME_STYLES) as ReaderTheme[]).map((tKey) => {
                  const t = THEME_STYLES[tKey];
                  const active = settings.theme === tKey;
                  return (
                    <button
                      key={tKey}
                      type="button"
                      onClick={() => onSettingsChange({ ...settings, theme: tKey })}
                      className={`rounded-lg border px-2 py-2 text-[11px] font-medium transition-all ${
                        active ? 'ring-2 ring-[#2D6F85]' : 'opacity-80 hover:opacity-100'
                      }`}
                      style={{
                        backgroundColor: t.swatch,
                        color: t.text,
                        borderColor: t.border,
                      }}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {/* Font Family */}
              <div className="mt-4">
                <div style={{ color: theme.muted }} className="mb-1.5 text-[11px]">
                  Typeface
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(Object.keys(FONT_FAMILIES) as ReaderFont[]).map((fKey) => (
                    <button
                      key={fKey}
                      type="button"
                      onClick={() => onSettingsChange({ ...settings, font: fKey })}
                      style={{
                        borderColor: theme.border,
                        fontFamily: FONT_FAMILIES[fKey].css,
                      }}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs ${
                        settings.font === fKey ? 'bg-current/12 font-semibold' : 'opacity-75 hover:opacity-100'
                      }`}
                    >
                      {FONT_FAMILIES[fKey].label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Sliders */}
              <div className="mt-4 space-y-3 text-xs">
                <label className="block">
                  <div className="mb-1 flex justify-between tabular-nums">
                    <span style={{ color: theme.muted }}>Font size</span>
                    <span>{settings.fontSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={14}
                    max={28}
                    value={settings.fontSize}
                    onChange={(e) => onSettingsChange({ ...settings, fontSize: Number(e.target.value) })}
                    className="w-full accent-[#1D4E5F]"
                  />
                </label>

                <label className="block">
                  <div className="mb-1 flex justify-between tabular-nums">
                    <span style={{ color: theme.muted }}>Line spacing</span>
                    <span>{settings.lineHeight.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={1.3}
                    max={2.1}
                    step={0.05}
                    value={settings.lineHeight}
                    onChange={(e) => onSettingsChange({ ...settings, lineHeight: Number(e.target.value) })}
                    className="w-full accent-[#1D4E5F]"
                  />
                </label>

                <label className="block">
                  <div className="mb-1 flex justify-between tabular-nums">
                    <span style={{ color: theme.muted }}>Page width</span>
                    <span>{settings.contentWidth}px</span>
                  </div>
                  <input
                    type="range"
                    min={540}
                    max={1020}
                    step={20}
                    value={settings.contentWidth}
                    onChange={(e) => onSettingsChange({ ...settings, contentWidth: Number(e.target.value) })}
                    className="w-full accent-[#1D4E5F]"
                  />
                </label>
              </div>

              {/* Layout Toggles */}
              <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    onSettingsChange({
                      ...settings,
                      layoutMode: settings.layoutMode === 'scroll' ? 'paginated' : 'scroll',
                    })
                  }
                  style={{ borderColor: theme.border }}
                  className="rounded-lg border px-2.5 py-1.5 font-medium hover:bg-current/6"
                >
                  {settings.layoutMode === 'scroll' ? 'Mode: Scroll' : 'Mode: Pages'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onSettingsChange({
                      ...settings,
                      columns: settings.columns === 1 ? 2 : 1,
                    })
                  }
                  style={{ borderColor: theme.border }}
                  className="rounded-lg border px-2.5 py-1.5 font-medium hover:bg-current/6"
                >
                  {settings.columns === 1 ? '1 column' : '2 columns'}
                </button>
              </div>

              {/* Engaging Reading Aids */}
              <div
                style={{ borderColor: theme.border }}
                className="mt-4 space-y-2 border-t pt-3 text-xs"
              >
                <label className="flex cursor-pointer items-center justify-between">
                  <span>Bionic reading emphasis</span>
                  <input
                    type="checkbox"
                    checked={settings.bionicReading}
                    onChange={(e) => onSettingsChange({ ...settings, bionicReading: e.target.checked })}
                    className="accent-[#1D4E5F]"
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between">
                  <span>Focus reading ruler</span>
                  <input
                    type="checkbox"
                    checked={settings.focusRuler}
                    onChange={(e) => onSettingsChange({ ...settings, focusRuler: e.target.checked })}
                    className="accent-[#1D4E5F]"
                  />
                </label>
                <label className="block pt-1">
                  <div className="mb-1 flex justify-between tabular-nums">
                    <span>Auto-scroll pace</span>
                    <span>{settings.autoScrollWpm === 0 ? 'Off' : `${settings.autoScrollWpm} WPM`}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={400}
                    step={20}
                    value={settings.autoScrollWpm}
                    onChange={(e) => onSettingsChange({ ...settings, autoScrollWpm: Number(e.target.value) })}
                    className="w-full accent-[#1D4E5F]"
                  />
                </label>
              </div>
            </div>
          )}

          {/* Audio & Ambient Sound Popover */}
          {popover === 'audio' && (
            <div
              style={{ backgroundColor: theme.surface, borderColor: theme.border }}
              className="absolute top-3 right-4 z-30 w-80 rounded-xl border p-5 shadow-xl"
            >
              <div className="mb-4 flex items-center justify-between">
                <span className="text-xs font-semibold">Read-aloud & focus audio</span>
                <button
                  type="button"
                  onClick={() => setPopover(null)}
                  className="rounded p-1 opacity-65 hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {!book.isPdf && !book.isComic && (
                <div className="space-y-3">
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => speakParagraph(Math.max(0, ttsParaIndex - 1))}
                      aria-label="Previous paragraph"
                      className="rounded-lg border border-current/15 p-2 hover:bg-current/6"
                    >
                      <SkipBack className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={togglePlayTts}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#1D4E5F] px-4 py-2 text-xs font-medium text-white hover:bg-[#153b48]"
                    >
                      {ttsPlaying && !ttsPaused ? (
                        <>
                          <Pause className="h-4 w-4" />
                          Pause
                        </>
                      ) : (
                        <>
                          <Play className="h-4 w-4" />
                          Read aloud
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => speakParagraph(ttsParaIndex + 1)}
                      aria-label="Next paragraph"
                      className="rounded-lg border border-current/15 p-2 hover:bg-current/6"
                    >
                      <SkipForward className="h-4 w-4" />
                    </button>
                    {ttsPlaying && (
                      <button
                        type="button"
                        onClick={stopTts}
                        aria-label="Stop narration"
                        className="rounded-lg border border-current/15 p-2 hover:bg-current/6"
                      >
                        <Square className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="space-y-2 text-xs">
                    <label className="block">
                      <div className="mb-1 flex justify-between tabular-nums">
                        <span style={{ color: theme.muted }}>Narration speed</span>
                        <span>{settings.ttsRate.toFixed(2)}x</span>
                      </div>
                      <input
                        type="range"
                        min={0.75}
                        max={2}
                        step={0.05}
                        value={settings.ttsRate}
                        onChange={(e) => onSettingsChange({ ...settings, ttsRate: Number(e.target.value) })}
                        className="w-full accent-[#1D4E5F]"
                      />
                    </label>

                    {voices.length > 0 && (
                      <select
                        value={settings.ttsVoice}
                        onChange={(e) => onSettingsChange({ ...settings, ttsVoice: e.target.value })}
                        aria-label="Narrator voice"
                        style={{ borderColor: theme.border }}
                        className="w-full rounded-lg border bg-transparent px-2.5 py-1.5 text-xs"
                      >
                        <option value="">Default system voice</option>
                        {voices.slice(0, 20).map((v) => (
                          <option key={v.name} value={v.name} className="text-black">
                            {v.name} ({v.lang})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              )}

              <div
                style={{ borderColor: theme.border }}
                className={`${!book.isPdf && !book.isComic ? 'mt-4 border-t pt-4' : ''}`}
              >
                <div className="mb-2 flex items-center gap-1.5 text-xs font-medium">
                  <Volume2 className="h-3.5 w-3.5 opacity-75" />
                  Ambient soundscape (offline)
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-xs">
                  {SOUNDSCAPES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleSoundscape(s.id)}
                      style={{ borderColor: theme.border }}
                      className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                        soundscape === s.id ? 'bg-[#1D4E5F] text-white border-[#1D4E5F]' : 'hover:bg-current/6'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
                {soundscape !== 'off' && (
                  <label className="mt-3 block text-xs">
                    <div className="mb-1 flex justify-between tabular-nums">
                      <span style={{ color: theme.muted }}>Ambience volume</span>
                      <span>{Math.round(soundVolume * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={soundVolume}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setSoundVolume(v);
                        ambientAudio.setVolume(v);
                      }}
                      className="w-full accent-[#1D4E5F]"
                    />
                  </label>
                )}
              </div>
            </div>
          )}

          {/* Selection Floating Popover */}
          {selection && (
            <div
              style={{
                left: `${selection.x}px`,
                top: `${selection.y}px`,
                transform: 'translate(-50%, -100%)',
              }}
              className="fixed z-50 rounded-xl border border-[#2C3138] bg-[#181B20] p-2 text-white shadow-2xl"
            >
              {!noteInputOpen ? (
                <div className="flex items-center gap-1.5">
                  {HL_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      title={`Highlight ${c.label}`}
                      onClick={() => saveHighlight(c.id)}
                      className="h-6 w-6 rounded-full border border-white/25 transition-transform hover:scale-110"
                      style={{ backgroundColor: c.bg }}
                    />
                  ))}
                  <div className="mx-1 h-4 w-px bg-white/15" />
                  <button
                    type="button"
                    onClick={() => setNoteInputOpen(true)}
                    className="rounded px-2 py-1 text-xs font-medium hover:bg-white/10 whitespace-nowrap"
                  >
                    Note
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleLookupWord()}
                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium hover:bg-white/10 whitespace-nowrap"
                  >
                    <BookOpen className="h-3 w-3" />
                    Define
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(selection.text);
                      setSelection(null);
                      showToast('Copied quote');
                    }}
                    aria-label="Copy selected text"
                    className="rounded p-1 hover:bg-white/10"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex w-64 flex-col gap-2 p-1">
                  <div className="flex items-center gap-1.5">
                    {HL_COLORS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setPendingColor(c.id)}
                        className={`h-5 w-5 rounded-full ${pendingColor === c.id ? 'ring-2 ring-white' : ''}`}
                        style={{ backgroundColor: c.bg }}
                      />
                    ))}
                  </div>
                  <textarea
                    rows={2}
                    value={pendingNote}
                    onChange={(e) => setPendingNote(e.target.value)}
                    placeholder="Add a margin note..."
                    autoFocus
                    className="w-full rounded-md bg-white/10 px-2 py-1.5 text-xs text-white placeholder-white/50 focus:outline-none"
                  />
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setNoteInputOpen(false)}
                      className="rounded px-2 py-1 text-xs text-white/70 hover:text-white"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => saveHighlight(pendingColor, pendingNote)}
                      className="rounded bg-[#4FA3B8] px-2.5 py-1 text-xs font-medium text-[#0E1318]"
                    >
                      Save
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Dictionary Definition Card */}
          {dictResult && (
            <div
              style={{ backgroundColor: theme.surface, borderColor: theme.border }}
              className="fixed right-6 bottom-16 z-40 w-80 rounded-xl border p-4 shadow-xl"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="font-display text-lg font-semibold capitalize">
                    {dictResult.word}
                  </h4>
                  {(dictResult.partOfSpeech || dictResult.phonetic) && (
                    <p style={{ color: theme.muted }} className="text-xs">
                      {[dictResult.partOfSpeech, dictResult.phonetic].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setDictResult(null)}
                  className="rounded p-1 opacity-65 hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="mt-2 text-xs leading-relaxed">
                {dictLoading ? 'Searching dictionary...' : dictResult.definition}
              </p>
            </div>
          )}

          {/* Subtle Action Toast */}
          {toast && (
            <div className="fixed bottom-16 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-[#181B20] px-4 py-2 text-xs font-medium text-white shadow-lg">
              {toast}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Chapter Progress Bar (Reflowable books only) */}
      {!book.isPdf && !book.isComic && (
        <footer
          style={{ borderColor: theme.border, backgroundColor: theme.bg }}
          className="flex h-11 shrink-0 items-center justify-between gap-4 border-t px-4 text-xs md:px-6"
        >
          <button
            type="button"
            disabled={chapterIndex <= 0}
            onClick={() => setChapterIndex((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1 rounded px-2 py-1 hover:bg-current/6 disabled:opacity-30 whitespace-nowrap shrink-0"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Previous
          </button>

          <div className="flex min-w-0 items-center gap-3 tabular-nums">
            <span className="hidden truncate opacity-80 sm:inline">
              {currentChapter?.title}
            </span>
            <span style={{ color: theme.muted }} className="whitespace-nowrap shrink-0">
              {chapterIndex + 1}/{Math.max(1, content.chapters.length)} · ~{chapterEstLeft}m · {book.progress}%
            </span>
          </div>

          <button
            type="button"
            disabled={chapterIndex >= content.chapters.length - 1}
            onClick={() => setChapterIndex((i) => Math.min(content.chapters.length - 1, i + 1))}
            className="inline-flex items-center gap-1 rounded px-2 py-1 hover:bg-current/6 disabled:opacity-30 whitespace-nowrap shrink-0"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </footer>
      )}
    </div>
  );
}
