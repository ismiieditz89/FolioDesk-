import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  FileUp,
  Keyboard,
  Moon,
  Search,
  Sun,
  BarChart3,
  Bookmark,
  MonitorDown,
  X,
} from 'lucide-react';
import type { ActiveView, BookMeta } from '../types/ebook';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  books: BookMeta[];
  uiTheme: 'light' | 'dark';
  onOpenBook: (book: BookMeta) => void;
  onNavigate: (view: ActiveView) => void;
  onTriggerImport: () => void;
  onToggleTheme: () => void;
  onOpenShortcuts: () => void;
}

export function CommandPalette({
  open,
  onClose,
  books,
  uiTheme,
  onOpenBook,
  onNavigate,
  onTriggerImport,
  onToggleTheme,
  onOpenShortcuts,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const actions = useMemo(() => {
    const quick = [
      {
        id: 'act-import',
        label: 'Import e-book file',
        hint: 'EPUB, PDF, MOBI, AZW3, FB2, CBZ, TXT, MD...',
        icon: FileUp,
        run: () => onTriggerImport(),
      },
      {
        id: 'act-library',
        label: 'Go to Library',
        hint: 'All books and shelves',
        icon: BookOpen,
        run: () => onNavigate('library'),
      },
      {
        id: 'act-annotations',
        label: 'Go to Annotations',
        hint: 'Highlights and margin notes',
        icon: Bookmark,
        run: () => onNavigate('annotations'),
      },
      {
        id: 'act-stats',
        label: 'Go to Reading Stats',
        hint: 'Streak, goals, and milestones',
        icon: BarChart3,
        run: () => onNavigate('stats'),
      },
      {
        id: 'act-exe',
        label: 'Open Desktop App (.exe) packager',
        hint: 'Electron build config & GitHub Actions',
        icon: MonitorDown,
        run: () => onNavigate('desktop'),
      },
      {
        id: 'act-theme',
        label: uiTheme === 'dark' ? 'Switch to light interface' : 'Switch to dark interface',
        hint: 'App shell appearance',
        icon: uiTheme === 'dark' ? Sun : Moon,
        run: () => onToggleTheme(),
      },
      {
        id: 'act-shortcuts',
        label: 'View keyboard shortcuts',
        hint: 'Press ? anytime',
        icon: Keyboard,
        run: () => onOpenShortcuts(),
      },
    ];

    const bookItems = books.map((b) => ({
      id: `book-${b.id}`,
      label: b.title,
      hint: `${b.author} · ${b.format} · ${b.progress}%`,
      icon: BookOpen,
      run: () => onOpenBook(b),
    }));

    const combined = [...bookItems, ...quick];
    const q = query.trim().toLowerCase();
    if (!q) return combined;
    return combined.filter(
      (item) => item.label.toLowerCase().includes(q) || item.hint.toLowerCase().includes(q)
    );
  }, [books, query, uiTheme, onNavigate, onOpenBook, onOpenShortcuts, onToggleTheme, onTriggerImport]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((i) => Math.min(actions.length - 1, i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && actions[selectedIndex]) {
        e.preventDefault();
        actions[selectedIndex].run();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, actions, selectedIndex, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 px-4 pt-[12vh] backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick command palette"
        className="w-full max-w-xl overflow-hidden rounded-xl border border-[#DFDDD4] bg-[#FFFFFF] shadow-2xl dark:border-[#2C3138] dark:bg-[#191C21]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[#E8E6DF] px-4 py-3 dark:border-[#262A30]">
          <Search className="h-4 w-4 shrink-0 text-[#68707A]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a book, view, or command..."
            className="w-full bg-transparent text-sm text-[#1C2127] placeholder-[#8A919B] focus:outline-none dark:text-[#ECEEF0]"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="rounded p-1 text-[#68707A] hover:bg-[#F0EFEA] hover:text-[#1C2127] dark:hover:bg-[#242930] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="thin-scroll max-h-[380px] overflow-y-auto p-2">
          {actions.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-[#68707A]">
              No matching books or commands found.
            </div>
          ) : (
            actions.map((item, idx) => {
              const Icon = item.icon;
              const active = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
                    active
                      ? 'bg-[#1D4E5F]/10 text-[#12323D] dark:bg-[#4FA3B8]/18 dark:text-white'
                      : 'text-[#2C333B] hover:bg-[#F5F4F0] dark:text-[#D5DAE0] dark:hover:bg-[#22262C]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0 opacity-75" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{item.label}</div>
                    <div className="truncate text-xs text-[#6E7680] dark:text-[#929AA5]">
                      {item.hint}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { keys: 'Ctrl + K', desc: 'Open quick command palette' },
  { keys: 'Left / Right', desc: 'Previous or next page / chapter' },
  { keys: 'Space', desc: 'Scroll down or turn page in reader' },
  { keys: 'B', desc: 'Add bookmark at current location' },
  { keys: 'F', desc: 'Toggle fullscreen reading mode' },
  { keys: 'Esc', desc: 'Close modal, popover, or exit fullscreen' },
  { keys: '?', desc: 'Show keyboard shortcuts reference' },
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard shortcuts"
        className="w-full max-w-md rounded-xl border border-[#DFDDD4] bg-[#FFFFFF] p-6 shadow-2xl dark:border-[#2C3138] dark:bg-[#191C21]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display text-xl font-semibold text-[#1C2127] dark:text-[#ECEEF0]">
            Keyboard shortcuts
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts guide"
            className="rounded p-1 text-[#68707A] hover:bg-[#F0EFEA] hover:text-[#1C2127] dark:hover:bg-[#242930] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="divide-y divide-[#EBEAE4] dark:divide-[#262A30]">
          {SHORTCUTS.map((s) => (
            <div key={s.keys} className="flex items-center justify-between gap-4 py-2.5">
              <span className="text-sm text-[#39414B] dark:text-[#C8CFD6]">{s.desc}</span>
              <kbd className="whitespace-nowrap shrink-0 rounded border border-[#D8D6CD] bg-[#F6F5F1] px-2 py-0.5 font-mono text-xs text-[#1C2127] dark:border-[#343A43] dark:bg-[#23272E] dark:text-[#E5E8EC]">
                {s.keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
