import { useState } from 'react';
import type { BookMeta } from '../types/ebook';

interface BookCoverProps {
  book: BookMeta;
  className?: string;
  showFormatFooter?: boolean;
}

export function BookCover({ book, className = '', showFormatFooter = true }: BookCoverProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const hasImage = Boolean(book.coverUrl && !imgFailed);

  return (
    <div
      className={`relative aspect-[3/4] w-full overflow-hidden rounded-lg select-none shadow-[0_6px_18px_-6px_rgba(15,23,32,0.22)] dark:shadow-[0_8px_22px_-6px_rgba(0,0,0,0.6)] ${className}`}
      style={{ backgroundColor: book.accentColor || '#1D4E5F' }}
    >
      {hasImage ? (
        <>
          <img
            src={book.coverUrl}
            alt={`Cover of ${book.title}`}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/28 via-black/10 to-transparent"
          />
          {book.progress > 0 && book.progress < 100 && (
            <div className="absolute inset-x-0 bottom-0 h-1 bg-black/25">
              <div
                className="h-full bg-white/90 transition-all duration-300"
                style={{ width: `${Math.min(100, book.progress)}%` }}
              />
            </div>
          )}
        </>
      ) : (
        <div className="relative flex h-full w-full flex-col justify-between p-4 text-[#F6F5F1]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/30 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-3 rounded border border-white/18"
          />
          <div className="relative z-10 text-[11px] font-medium tracking-wider opacity-75">
            {book.format}
          </div>
          <div className="relative z-10 my-auto px-1 text-center">
            <h4 className="font-display text-base leading-snug font-semibold text-balance line-clamp-4">
              {book.title}
            </h4>
            <p className="mt-2 text-[11px] opacity-80 line-clamp-2">{book.author}</p>
          </div>
          {showFormatFooter && (
            <div className="relative z-10 flex items-center justify-between text-[10px] opacity-65 tabular-nums">
              <span>{book.pageCount}p</span>
              <span>{book.year || 'Edition'}</span>
            </div>
          )}
          {book.progress > 0 && book.progress < 100 && (
            <div className="absolute inset-x-0 bottom-0 h-1 bg-black/25">
              <div
                className="h-full bg-white/90"
                style={{ width: `${Math.min(100, book.progress)}%` }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
