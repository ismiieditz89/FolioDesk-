import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Columns2, RectangleVertical, ArrowLeftRight } from 'lucide-react';
import type { ComicPageItem } from '../types/ebook';

interface ComicReaderPaneProps {
  pages: ComicPageItem[];
  initialPage: number;
  direction: 'ltr' | 'rtl';
  spread: 'single' | 'double';
  onDirectionChange: (d: 'ltr' | 'rtl') => void;
  onSpreadChange: (s: 'single' | 'double') => void;
  onPageChange: (page: number, total: number) => void;
}

export function ComicReaderPane({
  pages,
  initialPage,
  direction,
  spread,
  onDirectionChange,
  onSpreadChange,
  onPageChange,
}: ComicReaderPaneProps) {
  const [pageIdx, setPageIdx] = useState(
    Math.max(0, Math.min(pages.length - 1, (initialPage || 1) - 1))
  );

  const step = spread === 'double' ? 2 : 1;

  const goForward = () => setPageIdx((i) => Math.min(pages.length - 1, i + step));
  const goBack = () => setPageIdx((i) => Math.max(0, i - step));

  useEffect(() => {
    onPageChange(pageIdx + 1, pages.length);
  }, [pageIdx, pages.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (direction === 'rtl') goBack();
        else goForward();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (direction === 'rtl') goForward();
        else goBack();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [direction, step, pages.length]);

  const currentPages =
    spread === 'double' && pageIdx + 1 < pages.length
      ? direction === 'rtl'
        ? [pages[pageIdx + 1], pages[pageIdx]]
        : [pages[pageIdx], pages[pageIdx + 1]]
      : [pages[pageIdx]];

  return (
    <div className="flex h-full flex-col">
      <div className="relative flex flex-1 items-center justify-center overflow-hidden p-4 select-none">
        <button
          type="button"
          onClick={direction === 'rtl' ? goForward : goBack}
          aria-label="Previous side"
          className="absolute inset-y-0 left-0 z-10 w-1/4 cursor-w-resize focus:outline-none"
        />
        <button
          type="button"
          onClick={direction === 'rtl' ? goBack : goForward}
          aria-label="Next side"
          className="absolute inset-y-0 right-0 z-10 w-1/4 cursor-e-resize focus:outline-none"
        />

        <div className="flex h-full max-w-full items-center justify-center gap-2">
          {currentPages.map((pg) => (
            <img
              key={pg.id}
              src={pg.dataUrl}
              alt={pg.name}
              referrerPolicy="no-referrer"
              className="max-h-full max-w-full rounded object-contain shadow-lg"
            />
          ))}
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-t border-current/10 px-6 py-2.5 text-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={pageIdx <= 0}
            onClick={goBack}
            className="inline-flex items-center gap-1 rounded-md border border-current/15 px-2.5 py-1.5 hover:bg-current/5 disabled:opacity-35"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev
          </button>
          <span className="font-mono tabular-nums">
            {pageIdx + 1} / {pages.length}
          </span>
          <button
            type="button"
            disabled={pageIdx + step >= pages.length}
            onClick={goForward}
            className="inline-flex items-center gap-1 rounded-md border border-current/15 px-2.5 py-1.5 hover:bg-current/5 disabled:opacity-35"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <input
          type="range"
          min={0}
          max={Math.max(0, pages.length - 1)}
          value={pageIdx}
          onChange={(e) => setPageIdx(Number(e.target.value))}
          aria-label="Comic page scrubber"
          className="hidden max-w-xs flex-1 accent-[#1D4E5F] sm:block"
        />

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSpreadChange(spread === 'single' ? 'double' : 'single')}
            className="inline-flex items-center gap-1.5 rounded-md border border-current/15 px-2.5 py-1.5 hover:bg-current/5 whitespace-nowrap shrink-0"
          >
            {spread === 'single' ? (
              <RectangleVertical className="h-3.5 w-3.5" />
            ) : (
              <Columns2 className="h-3.5 w-3.5" />
            )}
            {spread === 'single' ? 'Single page' : 'Double spread'}
          </button>
          <button
            type="button"
            onClick={() => onDirectionChange(direction === 'ltr' ? 'rtl' : 'ltr')}
            className="inline-flex items-center gap-1.5 rounded-md border border-current/15 px-2.5 py-1.5 hover:bg-current/5 whitespace-nowrap shrink-0"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            {direction === 'ltr' ? 'LTR' : 'RTL Manga'}
          </button>
        </div>
      </div>
    </div>
  );
}
