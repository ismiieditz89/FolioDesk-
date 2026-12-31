import { useMemo, useState } from 'react';
import { Download, Search, Trash2, BookOpen, Check } from 'lucide-react';
import type { BookMeta, HighlightColor, HighlightItem } from '../types/ebook';
import { downloadTextFile, exportHighlightsToMarkdown } from '../services/exportUtils';

interface AnnotationsViewProps {
  highlights: HighlightItem[];
  books: BookMeta[];
  onDeleteHighlight: (id: string) => void;
  onUpdateNote: (id: string, note: string) => void;
  onJumpToHighlight: (h: HighlightItem) => void;
}

const COLOR_OPTIONS: { id: HighlightColor | 'all'; label: string; dot: string }[] = [
  { id: 'all', label: 'All colors', dot: 'bg-[#6E7680]' },
  { id: 'amber', label: 'Amber', dot: 'bg-[#E5B03B]' },
  { id: 'sage', label: 'Sage', dot: 'bg-[#4E9F72]' },
  { id: 'sky', label: 'Sky', dot: 'bg-[#428FBD]' },
  { id: 'rose', label: 'Rose', dot: 'bg-[#CF687E]' },
];

const COLOR_STRIPE: Record<HighlightColor, string> = {
  amber: 'bg-[#F5C242]/28',
  sage: 'bg-[#5EBA85]/22',
  sky: 'bg-[#4FA3D4]/22',
  rose: 'bg-[#E0758A]/22',
};

export function AnnotationsView({
  highlights,
  books,
  onDeleteHighlight,
  onUpdateNote,
  onJumpToHighlight,
}: AnnotationsViewProps) {
  const [query, setQuery] = useState('');
  const [selectedBook, setSelectedBook] = useState<string>('all');
  const [selectedColor, setSelectedColor] = useState<HighlightColor | 'all'>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...highlights]
      .sort((a, b) => b.createdAt - a.createdAt)
      .filter((h) => {
        if (selectedBook !== 'all' && h.bookId !== selectedBook) return false;
        if (selectedColor !== 'all' && h.color !== selectedColor) return false;
        if (!q) return true;
        return (
          h.text.toLowerCase().includes(q) ||
          (h.note ?? '').toLowerCase().includes(q) ||
          h.bookTitle.toLowerCase().includes(q)
        );
      });
  }, [highlights, query, selectedBook, selectedColor]);

  const booksWithHighlights = useMemo(() => {
    const ids = new Set(highlights.map((h) => h.bookId));
    return books.filter((b) => ids.has(b.id));
  }, [books, highlights]);

  const handleExportMd = () => {
    const book = selectedBook !== 'all' ? books.find((b) => b.id === selectedBook) : undefined;
    const md = exportHighlightsToMarkdown(filtered, book);
    const filename = book
      ? `${book.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-notes.md`
      : 'foliodesk-annotations.md';
    downloadTextFile(filename, md, 'text/markdown;charset=utf-8');
  };

  const handleExportJson = () => {
    downloadTextFile(
      'foliodesk-annotations.json',
      JSON.stringify(filtered, null, 2),
      'application/json;charset=utf-8'
    );
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-8 md:px-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E3DC] pb-6 dark:border-[#24282E]">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#1C2127] dark:text-[#ECEEF0]">
            Annotations & Notes
          </h1>
          <p className="mt-1.5 text-sm text-[#5E6670] dark:text-[#98A0AA] tabular-nums">
            {highlights.length} saved passage{highlights.length === 1 ? '' : 's'} across{' '}
            {booksWithHighlights.length} book{booksWithHighlights.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleExportMd}
            className="inline-flex items-center gap-2 rounded-lg border border-[#D7D5CC] bg-white px-3.5 py-2 text-xs font-medium text-[#1C2127] transition-colors hover:bg-[#F3F2ED] disabled:opacity-40 whitespace-nowrap shrink-0 dark:border-[#2E343C] dark:bg-[#191C21] dark:text-[#ECEEF0] dark:hover:bg-[#232830]"
          >
            <Download className="h-3.5 w-3.5" />
            Export Markdown
          </button>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleExportJson}
            className="inline-flex items-center gap-2 rounded-lg border border-[#D7D5CC] bg-white px-3.5 py-2 text-xs font-medium text-[#1C2127] transition-colors hover:bg-[#F3F2ED] disabled:opacity-40 whitespace-nowrap shrink-0 dark:border-[#2E343C] dark:bg-[#191C21] dark:text-[#ECEEF0] dark:hover:bg-[#232830]"
          >
            Export JSON
          </button>
        </div>
      </div>

      {/* Filter toolbar */}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7A828C]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search quotes, notes, or book titles..."
            className="w-full rounded-lg border border-[#DCDAD2] bg-white py-2 pr-3 pl-9 text-sm text-[#1C2127] placeholder-[#8A919B] focus:border-[#1D4E5F] focus:outline-none dark:border-[#2C3138] dark:bg-[#181B20] dark:text-[#ECEEF0]"
          />
        </div>

        <select
          value={selectedBook}
          onChange={(e) => setSelectedBook(e.target.value)}
          aria-label="Filter by book"
          className="rounded-lg border border-[#DCDAD2] bg-white px-3 py-2 text-sm text-[#1C2127] focus:border-[#1D4E5F] focus:outline-none dark:border-[#2C3138] dark:bg-[#181B20] dark:text-[#ECEEF0]"
        >
          <option value="all">All books</option>
          {booksWithHighlights.map((b) => (
            <option key={b.id} value={b.id}>
              {b.title}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1 rounded-lg bg-[#EBEAE4] p-1 dark:bg-[#1D2127]">
          {COLOR_OPTIONS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedColor(c.id)}
              title={c.label}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedColor === c.id
                  ? 'bg-white text-[#1C2127] shadow-xs dark:bg-[#2C323B] dark:text-white'
                  : 'text-[#5E6670] hover:text-[#1C2127] dark:text-[#98A0AA] dark:hover:text-white'
              }`}
            >
              <span className={`h-2.5 w-2.5 rounded-full ${c.dot}`} aria-hidden="true" />
              <span className="hidden sm:inline">{c.id === 'all' ? 'All' : c.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Highlights list */}
      {filtered.length === 0 ? (
        <div className="mt-14 rounded-xl border border-dashed border-[#D8D6CD] px-6 py-16 text-center dark:border-[#2D323A]">
          <h3 className="font-display text-xl font-medium text-[#1C2127] dark:text-[#ECEEF0]">
            {highlights.length === 0 ? 'Your commonplace book is empty' : 'No matching annotations'}
          </h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#616973] dark:text-[#969EA8]">
            Open any book and select text to highlight passages in four ink colors or attach personal margin notes.
          </p>
        </div>
      ) : (
        <div className="mt-6 divide-y divide-[#E6E4DC] dark:divide-[#24282E]">
          {filtered.map((h) => {
            const isEditing = editingId === h.id;
            return (
              <article key={h.id} className="py-6">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#646C76] dark:text-[#949CA6]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#1C2127] dark:text-[#E5E8EC]">
                      {h.bookTitle}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{h.chapterTitle}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {new Date(h.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onJumpToHighlight(h)}
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[#1D4E5F] hover:bg-[#1D4E5F]/10 whitespace-nowrap shrink-0 dark:text-[#66BDD1] dark:hover:bg-[#4FA3B8]/15"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      Open chapter
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteHighlight(h.id)}
                      aria-label="Delete highlight"
                      className="rounded p-1.5 text-[#7A828C] hover:bg-[#DC2626]/10 hover:text-[#DC2626]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <blockquote
                  className={`mt-3 rounded-lg px-4 py-3 font-serif text-[16px] leading-relaxed text-[#1C2127] dark:text-[#EAECEF] ${COLOR_STRIPE[h.color]}`}
                >
                  “{h.text}”
                </blockquote>

                <div className="mt-3">
                  {isEditing ? (
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <input
                        type="text"
                        value={draftNote}
                        onChange={(e) => setDraftNote(e.target.value)}
                        placeholder="Write a margin note..."
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            onUpdateNote(h.id, draftNote.trim());
                            setEditingId(null);
                          }
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        className="flex-1 rounded-lg border border-[#D7D5CC] bg-white px-3 py-1.5 text-sm text-[#1C2127] focus:border-[#1D4E5F] focus:outline-none dark:border-[#2E343C] dark:bg-[#181B20] dark:text-[#ECEEF0]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateNote(h.id, draftNote.trim());
                          setEditingId(null);
                        }}
                        className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#1D4E5F] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#153b48] whitespace-nowrap shrink-0"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Save
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm text-[#4C545E] dark:text-[#A8B0BA]">
                        {h.note ? h.note : 'No margin note yet.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(h.id);
                          setDraftNote(h.note ?? '');
                        }}
                        className="text-xs font-medium text-[#1D4E5F] hover:underline whitespace-nowrap shrink-0 dark:text-[#66BDD1]"
                      >
                        {h.note ? 'Edit note' : 'Add note'}
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
