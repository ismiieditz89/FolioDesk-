import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfReaderCanvasProps {
  pdfBuffer: ArrayBuffer;
  initialPage: number;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  onPageChange: (page: number, totalPages: number) => void;
}

export function PdfReaderCanvas({
  pdfBuffer,
  initialPage,
  zoom,
  onZoomChange,
  onPageChange,
}: PdfReaderCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pageNum, setPageNum] = useState(Math.max(1, initialPage));
  const [numPages, setNumPages] = useState(1);
  const [pageInput, setPageInput] = useState(String(Math.max(1, initialPage)));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const task = pdfjsLib.getDocument({ data: pdfBuffer.slice(0) });
    task.promise
      .then((doc) => {
        if (!active) return;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        const clamped = Math.max(1, Math.min(doc.numPages, initialPage || 1));
        setPageNum(clamped);
        setPageInput(String(clamped));
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to render PDF document.');
        setLoading(false);
      });

    return () => {
      active = false;
      void task.destroy();
    };
  }, [pdfBuffer]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let renderTask: pdfjsLib.RenderTask | null = null;
    let cancelled = false;

    pdfDoc.getPage(pageNum).then((page) => {
      if (cancelled || !canvasRef.current) return;
      const dpr = window.devicePixelRatio || 1;
      const viewport = page.getViewport({ scale: zoom });
      const canvas = canvasRef.current;
      canvas.width = Math.round(viewport.width * dpr);
      canvas.height = Math.round(viewport.height * dpr);
      canvas.style.width = `${Math.round(viewport.width)}px`;
      canvas.style.height = `${Math.round(viewport.height)}px`;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      renderTask = page.render({ canvasContext: ctx, viewport, canvas });
      renderTask.promise.catch(() => {
        // Ignore cancellation
      });
    });

    onPageChange(pageNum, numPages);
    setPageInput(String(pageNum));

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNum, zoom, numPages]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        setPageNum((p) => Math.min(numPages, p + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setPageNum((p) => Math.max(1, p - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [numPages]);

  const jumpToInput = () => {
    const parsed = parseInt(pageInput, 10);
    if (!Number.isNaN(parsed)) {
      setPageNum(Math.max(1, Math.min(numPages, parsed)));
    } else {
      setPageInput(String(pageNum));
    }
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center p-12 text-sm opacity-70">
        Rendering PDF pages...
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full items-center justify-center p-12 text-center text-sm text-[#DC2626]">
        {error}
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="thin-scroll flex-1 overflow-auto p-6">
        <div className="mx-auto flex w-fit justify-center rounded-lg bg-white shadow-[0_10px_30px_-10px_rgba(0,0,0,0.28)]">
          <canvas ref={canvasRef} className="block rounded-lg" />
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-t border-current/10 px-6 py-2.5 text-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={pageNum <= 1}
            onClick={() => setPageNum((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 rounded-md border border-current/15 px-2.5 py-1.5 hover:bg-current/5 disabled:opacity-35"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev
          </button>
          <div className="flex items-center gap-1.5 tabular-nums">
            <span>Page</span>
            <input
              type="text"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onBlur={jumpToInput}
              onKeyDown={(e) => e.key === 'Enter' && jumpToInput()}
              aria-label="Current PDF page"
              className="w-12 rounded border border-current/20 bg-transparent px-1.5 py-0.5 text-center font-mono text-xs"
            />
            <span className="opacity-65">of {numPages}</span>
          </div>
          <button
            type="button"
            disabled={pageNum >= numPages}
            onClick={() => setPageNum((p) => Math.min(numPages, p + 1))}
            className="inline-flex items-center gap-1 rounded-md border border-current/15 px-2.5 py-1.5 hover:bg-current/5 disabled:opacity-35"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onZoomChange(Math.max(0.6, +(zoom - 0.15).toFixed(2)))}
            aria-label="Zoom out"
            className="rounded-md border border-current/15 p-1.5 hover:bg-current/5"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="w-12 text-center font-mono tabular-nums">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            onClick={() => onZoomChange(Math.min(2.4, +(zoom + 0.15).toFixed(2)))}
            aria-label="Zoom in"
            className="rounded-md border border-current/15 p-1.5 hover:bg-current/5"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
