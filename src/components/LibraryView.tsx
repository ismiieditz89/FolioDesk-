import { useMemo, useState } from 'react';
import {
  FileUp,
  Grid2x2,
  List,
  Star,
  Trash2,
  FolderPlus,
  BookOpen,
} from 'lucide-react';
import type {
  BookFormat,
  BookMeta,
  LibraryFilter,
  ReadingCollection,
} from '../types/ebook';
import { BookCover } from './BookCover';
import { estimateReadingMinutes, formatBytes } from '../services/exportUtils';

interface LibraryViewProps {
  books: BookMeta[];
  collections: ReadingCollection[];
  searchQuery: string;
  filter: LibraryFilter;
  selectedCollectionId: string | null;
  onFilterChange: (filter: LibraryFilter) => void;
  onOpenBook: (book: BookMeta) => void;
  onToggleFavorite: (bookId: string) => void;
  onDeleteBook: (bookId: string) => void;
  onAssignCollection: (bookId: string, collectionId: string) => void;
  onTriggerImport: () => void;
  isImporting: boolean;
  importError: string | null;
  onClearImportError: () => void;
}

type SortKey = 'recent' | 'title' | 'author' | 'progress';

const FILTER_TABS: { id: LibraryFilter; label: string }[] = [
  { id: 'all', label: 'All books' },
  { id: 'reading', label: 'Reading' },
  { id: 'want', label: 'To read' },
  { id: 'finished', label: 'Finished' },
  { id: 'favorites', label: 'Favorites' },
];

export function LibraryView({
  books,
  collections,
  searchQuery,
  filter,
  selectedCollectionId,
  onFilterChange,
  onOpenBook,
  onToggleFavorite,
  onDeleteBook,
  onAssignCollection,
  onTriggerImport,
  isImporting,
  importError,
  onClearImportError,
}: LibraryViewProps) {
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const [sortBy, setSortBy] = useState<SortKey>('recent');
  const [formatFilter, setFormatFilter] = useState<BookFormat | 'ALL'>('ALL');
  const [shelfMenuBookId, setShelfMenuBookId] = useState<string | null>(null);

  const availableFormats = useMemo(() => {
    const set = new Set<BookFormat>(books.map((b) => b.format));
    return Array.from(set).sort();
  }, [books]);

  const featuredBook = useMemo(() => {
    const inProgress = books
      .filter((b) => b.status === 'reading' && b.progress > 0 && b.progress < 100)
      .sort((a, b) => (b.lastReadAt ?? b.addedAt) - (a.lastReadAt ?? a.addedAt));
    return inProgress[0] ?? null;
  }, [books]);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = books.filter((b) => {
      if (selectedCollectionId && !b.collections.includes(selectedCollectionId)) return false;
      if (filter === 'reading' && b.status !== 'reading') return false;
      if (filter === 'want' && b.status !== 'want') return false;
      if (filter === 'finished' && b.status !== 'finished') return false;
      if (filter === 'favorites' && !b.favorite) return false;
      if (formatFilter !== 'ALL' && b.format !== formatFilter) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.format.toLowerCase().includes(q) ||
        b.description.toLowerCase().includes(q)
      );
    });

    return list.sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'author') return a.author.localeCompare(b.author);
      if (sortBy === 'progress') return b.progress - a.progress;
      return (b.lastReadAt ?? b.addedAt) - (a.lastReadAt ?? a.addedAt);
    });
  }, [books, filter, formatFilter, searchQuery, selectedCollectionId, sortBy]);

  const activeCollection = selectedCollectionId
    ? collections.find((c) => c.id === selectedCollectionId)
    : null;

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-8 md:px-10">
      {importError && (
        <div
          role="alert"
          className="mb-6 flex items-center justify-between gap-4 rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/8 px-4 py-3 text-sm text-[#991B1B] dark:border-[#F87171]/30 dark:bg-[#DC2626]/15 dark:text-[#FCA5A5]"
        >
          <span>{importError}</span>
          <button
            type="button"
            onClick={onClearImportError}
            className="text-xs font-medium underline whitespace-nowrap shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Featured Continue Reading Hero (only on main unfiltered library view) */}
      {featuredBook && !selectedCollectionId && filter === 'all' && !searchQuery && formatFilter === 'ALL' && (
        <section className="mb-10 grid items-center gap-8 rounded-2xl border border-[#E5E3DC] bg-white p-6 md:grid-cols-12 md:p-8 dark:border-[#24282E] dark:bg-[#171A1F]">
          <div className="md:col-span-3 lg:col-span-2">
            <button
              type="button"
              onClick={() => onOpenBook(featuredBook)}
              className="group block w-full max-w-[160px] text-left focus:outline-none"
            >
              <BookCover book={featuredBook} />
            </button>
          </div>
          <div className="md:col-span-9 lg:col-span-10">
            <div className="text-xs font-medium text-[#1D4E5F] dark:text-[#66BDD1]">
              Continue reading
            </div>
            <h1 className="mt-1.5 font-display text-3xl font-semibold tracking-tight text-[#1C2127] text-balance md:text-4xl dark:text-[#ECEEF0]">
              {featuredBook.title}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-[#5E6670] dark:text-[#98A0AA]">
              <span>{featuredBook.author}</span>
              <span aria-hidden="true">·</span>
              <span>{featuredBook.format}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{featuredBook.progress}% complete</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {featuredBook.wordCount > 0
                  ? `${estimateReadingMinutes(featuredBook.wordCount * (1 - featuredBook.progress / 100))} min left`
                  : `${featuredBook.pageCount} pages`}
              </span>
            </div>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#4C545E] line-clamp-2 dark:text-[#A8B0BA]">
              {featuredBook.description}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onOpenBook(featuredBook)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#1D4E5F] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#153b48] whitespace-nowrap shrink-0"
              >
                <BookOpen className="h-4 w-4" />
                Resume reading
              </button>
              <div className="flex w-44 items-center gap-2.5">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#EAE8E1] dark:bg-[#262B33]">
                  <div
                    className="h-full rounded-full bg-[#1D4E5F] dark:bg-[#4FA3B8]"
                    style={{ width: `${featuredBook.progress}%` }}
                  />
                </div>
                <span className="font-mono text-xs text-[#646C76] tabular-nums dark:text-[#929AA5]">
                  {featuredBook.progress}%
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Header & Controls */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E3DC] pb-5 dark:border-[#24282E]">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-[#1C2127] md:text-3xl dark:text-[#ECEEF0]">
            {activeCollection ? activeCollection.name : 'Library'}
          </h2>
          <p className="mt-1 text-xs text-[#646C76] tabular-nums dark:text-[#929AA5]">
            {activeCollection?.description
              ? `${activeCollection.description} · ${filteredBooks.length} book${filteredBooks.length === 1 ? '' : 's'}`
              : `${filteredBooks.length} of ${books.length} title${books.length === 1 ? '' : 's'} stored locally for offline reading`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {availableFormats.length > 1 && (
            <select
              value={formatFilter}
              onChange={(e) => setFormatFilter(e.target.value as BookFormat | 'ALL')}
              aria-label="Filter by format"
              className="rounded-lg border border-[#D8D6CD] bg-white px-3 py-1.5 text-xs font-medium text-[#1C2127] focus:border-[#1D4E5F] focus:outline-none dark:border-[#2C3138] dark:bg-[#191C21] dark:text-[#ECEEF0]"
            >
              <option value="ALL">All formats</option>
              {availableFormats.map((fmt) => (
                <option key={fmt} value={fmt}>
                  {fmt}
                </option>
              ))}
            </select>
          )}

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            aria-label="Sort books"
            className="rounded-lg border border-[#D8D6CD] bg-white px-3 py-1.5 text-xs font-medium text-[#1C2127] focus:border-[#1D4E5F] focus:outline-none dark:border-[#2C3138] dark:bg-[#191C21] dark:text-[#ECEEF0]"
          >
            <option value="recent">Recently read</option>
            <option value="title">Title A–Z</option>
            <option value="author">Author A–Z</option>
            <option value="progress">Progress</option>
          </select>

          <div className="flex items-center gap-0.5 rounded-lg bg-[#EAE8E1] p-0.5 dark:bg-[#1D2127]">
            <button
              type="button"
              onClick={() => setLayout('grid')}
              aria-label="Grid view"
              className={`rounded-md p-1.5 transition-colors ${
                layout === 'grid'
                  ? 'bg-white text-[#1C2127] shadow-xs dark:bg-[#2C323B] dark:text-white'
                  : 'text-[#68707A] hover:text-[#1C2127] dark:text-[#929AA5] dark:hover:text-white'
              }`}
            >
              <Grid2x2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setLayout('list')}
              aria-label="List view"
              className={`rounded-md p-1.5 transition-colors ${
                layout === 'list'
                  ? 'bg-white text-[#1C2127] shadow-xs dark:bg-[#2C323B] dark:text-white'
                  : 'text-[#68707A] hover:text-[#1C2127] dark:text-[#929AA5] dark:hover:text-white'
              }`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Filter Segmented Bar */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#EBEAE4] p-1 dark:bg-[#1D2127]">
          {FILTER_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onFilterChange(t.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === t.id
                  ? 'bg-white text-[#1C2127] shadow-xs dark:bg-[#2C323B] dark:text-white'
                  : 'text-[#5E6670] hover:text-[#1C2127] dark:text-[#98A0AA] dark:hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onTriggerImport}
          disabled={isImporting}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4E5F] hover:underline whitespace-nowrap shrink-0 dark:text-[#66BDD1]"
        >
          <FileUp className="h-3.5 w-3.5" />
          {isImporting ? 'Parsing file...' : 'Drop or import EPUB, PDF, MOBI, CBZ, FB2, TXT...'}
        </button>
      </div>

      {/* Bookshelf Grid / List */}
      {filteredBooks.length === 0 ? (
        <div className="mt-12 rounded-2xl border border-dashed border-[#D6D4CB] px-6 py-16 text-center dark:border-[#2C3138]">
          <h3 className="font-display text-xl font-medium text-[#1C2127] dark:text-[#ECEEF0]">
            No books match this view
          </h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#616973] dark:text-[#969EA8]">
            Import your own EPUB, PDF, MOBI, AZW3, FB2, CBZ, TXT, Markdown, HTML, RTF, or DOCX file to begin reading offline.
          </p>
          <button
            type="button"
            onClick={onTriggerImport}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#1D4E5F] px-4 py-2 text-sm font-medium text-white hover:bg-[#153b48]"
          >
            <FileUp className="h-4 w-4" />
            Import Book
          </button>
        </div>
      ) : layout === 'grid' ? (
        <div className="mt-7 grid grid-cols-2 gap-x-6 gap-y-9 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {filteredBooks.map((book) => (
            <div key={book.id} className="group relative flex flex-col">
              <button
                type="button"
                onClick={() => onOpenBook(book)}
                className="block w-full text-left focus:outline-none"
              >
                <BookCover book={book} />
              </button>

              <div className="mt-3 flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onOpenBook(book)}
                  className="min-w-0 flex-1 text-left"
                >
                  <h3 className="font-display text-[15px] leading-snug font-semibold text-[#1C2127] line-clamp-2 group-hover:text-[#1D4E5F] dark:text-[#ECEEF0] dark:group-hover:text-[#66BDD1]">
                    {book.title}
                  </h3>
                  <p className="mt-0.5 truncate text-xs text-[#646C76] dark:text-[#929AA5]">
                    {book.author}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleFavorite(book.id)}
                  aria-label={book.favorite ? 'Remove from favorites' : 'Add to favorites'}
                  className={`mt-0.5 shrink-0 rounded p-1 transition-colors ${
                    book.favorite
                      ? 'text-[#C98B27]'
                      : 'text-[#9BA2AB] opacity-0 group-hover:opacity-100 hover:text-[#1C2127] dark:text-[#68707A] dark:hover:text-white'
                  }`}
                >
                  <Star className="h-3.5 w-3.5" fill={book.favorite ? 'currentColor' : 'none'} />
                </button>
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-[#6E7680] tabular-nums dark:text-[#8E96A2]">
                <span>
                  {book.format} · {book.progress > 0 ? `${book.progress}%` : `${book.pageCount}p`}
                </span>
                <div className="relative flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                  <button
                    type="button"
                    onClick={() =>
                      setShelfMenuBookId(shelfMenuBookId === book.id ? null : book.id)
                    }
                    title="Add to collection"
                    className="rounded p-1 hover:bg-[#EAE8E1] hover:text-[#1C2127] dark:hover:bg-[#242930] dark:hover:text-white"
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteBook(book.id)}
                    title="Remove from library"
                    className="rounded p-1 hover:bg-[#DC2626]/10 hover:text-[#DC2626]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>

                  {shelfMenuBookId === book.id && (
                    <div
                      onMouseLeave={() => setShelfMenuBookId(null)}
                      className="absolute right-0 bottom-7 z-20 w-44 rounded-lg border border-[#DCDAD2] bg-white p-1 shadow-lg dark:border-[#2E343C] dark:bg-[#191C21]"
                    >
                      <div className="px-2 py-1 text-[10px] font-medium text-[#7A828C]">
                        Shelves
                      </div>
                      {collections.length === 0 ? (
                        <div className="px-2 py-1.5 text-xs text-[#6E7680]">No shelves yet</div>
                      ) : (
                        collections.map((c) => {
                          const active = book.collections.includes(c.id);
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => {
                                onAssignCollection(book.id, c.id);
                                setShelfMenuBookId(null);
                              }}
                              className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-xs text-[#1C2127] hover:bg-[#F3F2ED] dark:text-[#E5E8EC] dark:hover:bg-[#242930]"
                            >
                              <span className="truncate">{c.name}</span>
                              {active && (
                                <span className="ml-2 text-[#1D4E5F] dark:text-[#66BDD1]">✓</span>
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-xl border border-[#E5E3DC] bg-white dark:border-[#262A30] dark:bg-[#171A1F]">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#EAE8E1] text-xs text-[#646C76] dark:border-[#262A30] dark:text-[#929AA5]">
                <th className="px-4 py-3 font-medium">Title</th>
                <th className="px-4 py-3 font-medium">Author</th>
                <th className="px-4 py-3 font-medium">Format</th>
                <th className="px-4 py-3 font-medium text-right">Length</th>
                <th className="px-4 py-3 font-medium text-right">Progress</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EEE8] dark:divide-[#22262C]">
              {filteredBooks.map((b) => (
                <tr
                  key={b.id}
                  className="hover:bg-[#F8F7F4] dark:hover:bg-[#1C2026]"
                >
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => onOpenBook(b)}
                      className="flex items-center gap-3 text-left font-medium text-[#1C2127] hover:text-[#1D4E5F] dark:text-[#ECEEF0] dark:hover:text-[#66BDD1]"
                    >
                      <div className="w-8 shrink-0">
                        <BookCover book={b} showFormatFooter={false} />
                      </div>
                      <span className="truncate max-w-[260px]">{b.title}</span>
                    </button>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#5E6670] dark:text-[#A0A8B2]">
                    {b.author}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[#5E6670] dark:text-[#A0A8B2]">
                    {b.format}
                  </td>
                  <td className="px-4 py-3 text-right text-xs text-[#5E6670] tabular-nums dark:text-[#A0A8B2]">
                    {b.pageCount}p · {formatBytes(b.fileSize)}
                  </td>
                  <td className="px-4 py-3 text-right text-xs font-medium text-[#1C2127] tabular-nums dark:text-[#ECEEF0]">
                    {b.progress}%
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(b.id)}
                        aria-label="Toggle favorite"
                        className={`rounded p-1.5 ${
                          b.favorite ? 'text-[#C98B27]' : 'text-[#8C949E] hover:text-[#1C2127] dark:hover:text-white'
                        }`}
                      >
                        <Star className="h-3.5 w-3.5" fill={b.favorite ? 'currentColor' : 'none'} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteBook(b.id)}
                        aria-label="Remove book"
                        className="rounded p-1.5 text-[#8C949E] hover:bg-[#DC2626]/10 hover:text-[#DC2626]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
