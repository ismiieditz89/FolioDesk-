import DOMPurify from 'dompurify';
import JSZip from 'jszip';
import { marked } from 'marked';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type {
  BookContent,
  BookFormat,
  BookMeta,
  ChapterItem,
  ComicPageItem,
} from '../types/ebook';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const ACCENT_PALETTE = [
  '#1D4E5F',
  '#2F4F4F',
  '#3A4A5E',
  '#4A4238',
  '#2C4A3E',
  '#5A3E42',
  '#3E4C59',
];

function pickAccent(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return ACCENT_PALETTE[Math.abs(hash) % ACCENT_PALETTE.length];
}

function generateId(prefix = 'book'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function stripExt(filename: string): string {
  return filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Untitled Book';
}

function sanitizeHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'style'],
  });
}

function htmlToPlainText(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim();
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function makeChapter(title: string, rawHtml: string, idx: number): ChapterItem {
  const html = sanitizeHtml(rawHtml);
  const plainText = htmlToPlainText(html);
  return {
    id: `ch-${idx + 1}`,
    title: title.trim() || `Section ${idx + 1}`,
    html,
    plainText,
    wordCount: countWords(plainText),
  };
}

function decodeSmartText(buffer: ArrayBuffer): string {
  try {
    const utf8 = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    return utf8;
  } catch {
    return new TextDecoder('windows-1252').decode(buffer);
  }
}

export function detectFormat(filename: string): BookFormat {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.epub')) return 'EPUB';
  if (lower.endsWith('.pdf')) return 'PDF';
  if (lower.endsWith('.azw3')) return 'AZW3';
  if (lower.endsWith('.azw')) return 'AZW';
  if (lower.endsWith('.mobi') || lower.endsWith('.prc')) return 'MOBI';
  if (lower.endsWith('.fb2')) return 'FB2';
  if (lower.endsWith('.cbz')) return 'CBZ';
  if (lower.endsWith('.cbr')) return 'CBR';
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return 'MD';
  if (lower.endsWith('.html') || lower.endsWith('.htm') || lower.endsWith('.xhtml')) return 'HTML';
  if (lower.endsWith('.rtf')) return 'RTF';
  if (lower.endsWith('.docx')) return 'DOCX';
  return 'TXT';
}

function resolveZipPath(basePath: string, relativePath: string): string {
  const cleanRel = decodeURIComponent(relativePath.split('#')[0]).replace(/^\//, '');
  if (!basePath || relativePath.startsWith('/')) return cleanRel;
  const parts = basePath.split('/');
  parts.pop();
  for (const seg of cleanRel.split('/')) {
    if (seg === '.' || !seg) continue;
    if (seg === '..') parts.pop();
    else parts.push(seg);
  }
  return parts.join('/');
}

function getMimeForImage(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  return 'image/jpeg';
}

function splitTextIntoChapters(rawText: string, fallbackTitle: string): ChapterItem[] {
  const normalized = rawText.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const headingRegex = /^(chapter\s+[\divxlc]+.*|part\s+[\divxlc]+.*|book\s+[\divxlc]+.*|prologue|epilogue|preface|introduction|appendix\s*[a-z0-9]*)$/i;

  const sections: { title: string; lines: string[] }[] = [];
  let current: { title: string; lines: string[] } = { title: fallbackTitle || 'Chapter 1', lines: [] };

  for (const line of lines) {
    const t = line.trim();
    if (t.length > 0 && t.length <= 72 && headingRegex.test(t)) {
      if (current.lines.some((l) => l.trim().length > 0)) {
        sections.push(current);
      }
      current = { title: t, lines: [] };
    } else {
      current.lines.push(line);
    }
  }
  if (current.lines.some((l) => l.trim().length > 0)) {
    sections.push(current);
  }

  // If no headings found and text is very long, chunk cleanly into ~2200-word sections
  const finalSections: { title: string; text: string }[] = [];
  if (sections.length <= 1) {
    const paragraphs = normalized.split(/\n\s*\n+/).map((p) => p.trim()).filter(Boolean);
    const totalWords = countWords(normalized);
    if (totalWords > 3000) {
      let buf: string[] = [];
      let wCount = 0;
      let part = 1;
      for (const p of paragraphs) {
        buf.push(p);
        wCount += countWords(p);
        if (wCount >= 2200) {
          finalSections.push({ title: `Part ${part}`, text: buf.join('\n\n') });
          buf = [];
          wCount = 0;
          part++;
        }
      }
      if (buf.length > 0) {
        finalSections.push({ title: `Part ${part}`, text: buf.join('\n\n') });
      }
    } else {
      finalSections.push({ title: fallbackTitle || 'Full Text', text: paragraphs.join('\n\n') });
    }
  } else {
    for (const s of sections) {
      finalSections.push({ title: s.title, text: s.lines.join('\n') });
    }
  }

  return finalSections.map((sec, idx) => {
    const paras = sec.text
      .split(/\n\s*\n+/)
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br />')}</p>`)
      .join('\n');
    const html = `<h1>${escapeHtml(sec.title)}</h1>\n${paras}`;
    return makeChapter(sec.title, html, idx);
  });
}

function splitHtmlByHeadings(rawHtml: string, fallbackTitle: string): ChapterItem[] {
  const safe = sanitizeHtml(rawHtml);
  const doc = new DOMParser().parseFromString(safe, 'text/html');
  const nodes = Array.from(doc.body.childNodes);
  const sections: { title: string; html: string[] }[] = [];
  let current: { title: string; html: string[] } = { title: fallbackTitle, html: [] };
  let foundHeading = false;

  for (const node of nodes) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as Element;
      const tag = el.tagName.toLowerCase();
      if ((tag === 'h1' || tag === 'h2') && (el.textContent ?? '').trim()) {
        if (foundHeading && current.html.join('').trim()) {
          sections.push(current);
        }
        foundHeading = true;
        current = { title: (el.textContent ?? '').trim(), html: [el.outerHTML] };
        continue;
      }
      current.html.push(el.outerHTML);
    } else if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
      current.html.push(`<p>${escapeHtml(node.textContent.trim())}</p>`);
    }
  }
  if (current.html.join('').trim()) {
    sections.push(current);
  }

  if (sections.length === 0) {
    return [makeChapter(fallbackTitle, safe, 0)];
  }
  return sections.map((s, idx) => makeChapter(s.title, s.html.join('\n'), idx));
}

function buildMetaFromChapters(params: {
  id: string;
  title: string;
  author: string;
  format: BookFormat;
  description: string;
  chapters: ChapterItem[];
  fileSize: number;
  coverUrl?: string;
  publisher?: string;
  language?: string;
  year?: string;
  notice?: string;
}): BookMeta {
  const wordCount = params.chapters.reduce((sum, c) => sum + c.wordCount, 0);
  const pageCount = Math.max(1, Math.ceil(wordCount / 260));
  return {
    id: params.id,
    title: params.title,
    author: params.author || 'Unknown Author',
    format: params.format,
    description: params.description || 'Imported into your local FolioDesk library.',
    publisher: params.publisher,
    language: params.language,
    year: params.year,
    coverUrl: params.coverUrl,
    accentColor: pickAccent(params.title),
    fileSize: params.fileSize,
    pageCount,
    chapterCount: params.chapters.length,
    wordCount,
    progress: 0,
    currentChapterIndex: 0,
    currentScrollRatio: 0,
    status: 'want',
    favorite: false,
    collections: [],
    addedAt: Date.now(),
    hasBinary: true,
    notice: params.notice,
  };
}

// ---------- EPUB Parser ----------
async function parseEpub(file: File): Promise<{ meta: BookMeta; content: BookContent }> {
  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);
  const id = generateId('epub');

  const containerXml = await zip.file('META-INF/container.xml')?.async('string');
  if (!containerXml) {
    throw new Error('Invalid EPUB: missing META-INF/container.xml.');
  }
  const containerDoc = new DOMParser().parseFromString(containerXml, 'application/xml');
  const rootfilePath =
    containerDoc.querySelector('rootfile')?.getAttribute('full-path') || 'OEBPS/content.opf';

  const opfFile = zip.file(rootfilePath);
  if (!opfFile) {
    throw new Error(`Invalid EPUB: package file "${rootfilePath}" not found.`);
  }
  const opfXml = await opfFile.async('string');
  const opfDoc = new DOMParser().parseFromString(opfXml, 'application/xml');

  const textTag = (selectors: string[]) => {
    for (const sel of selectors) {
      const el = opfDoc.getElementsByTagName(sel)[0];
      if (el?.textContent?.trim()) return el.textContent.trim();
    }
    return '';
  };

  const title = textTag(['dc:title', 'title']) || stripExt(file.name);
  const author = textTag(['dc:creator', 'creator']) || 'Unknown Author';
  const description =
    textTag(['dc:description', 'description'])
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || 'Reflowable EPUB edition.';
  const publisher = textTag(['dc:publisher', 'publisher']) || undefined;
  const language = textTag(['dc:language', 'language']) || undefined;
  const dateRaw = textTag(['dc:date', 'date']);
  const year = dateRaw ? dateRaw.slice(0, 4) : undefined;

  const manifest = new Map<string, { href: string; mediaType: string; properties: string }>();
  const manifestItems = Array.from(opfDoc.getElementsByTagName('item'));
  for (const item of manifestItems) {
    const itemId = item.getAttribute('id');
    const href = item.getAttribute('href');
    if (itemId && href) {
      manifest.set(itemId, {
        href,
        mediaType: item.getAttribute('media-type') || '',
        properties: item.getAttribute('properties') || '',
      });
    }
  }

  // Locate cover image
  let coverUrl: string | undefined;
  let coverHref: string | undefined;
  const coverMeta = Array.from(opfDoc.getElementsByTagName('meta')).find(
    (m) => m.getAttribute('name') === 'cover'
  );
  if (coverMeta) {
    const coverId = coverMeta.getAttribute('content');
    if (coverId && manifest.has(coverId)) {
      coverHref = manifest.get(coverId)!.href;
    }
  }
  if (!coverHref) {
    for (const m of manifest.values()) {
      if (m.properties.includes('cover-image') || (m.mediaType.startsWith('image/') && /cover/i.test(m.href))) {
        coverHref = m.href;
        break;
      }
    }
  }
  if (coverHref) {
    const coverPath = resolveZipPath(rootfilePath, coverHref);
    const coverFile = zip.file(coverPath);
    if (coverFile) {
      const b64 = await coverFile.async('base64');
      coverUrl = `data:${getMimeForImage(coverPath)};base64,${b64}`;
    }
  }

  // Map href -> chapter title from NCX or EPUB3 nav
  const tocMap = new Map<string, string>();
  const ncxEntry = Array.from(manifest.values()).find(
    (m) => m.mediaType === 'application/x-dtbncx+xml' || m.href.toLowerCase().endsWith('.ncx')
  );
  if (ncxEntry) {
    const ncxPath = resolveZipPath(rootfilePath, ncxEntry.href);
    const ncxXml = await zip.file(ncxPath)?.async('string');
    if (ncxXml) {
      const ncxDoc = new DOMParser().parseFromString(ncxXml, 'application/xml');
      const navPoints = Array.from(ncxDoc.getElementsByTagName('navPoint'));
      for (const np of navPoints) {
        const label = np.getElementsByTagName('text')[0]?.textContent?.trim();
        const src = np.getElementsByTagName('content')[0]?.getAttribute('src');
        if (label && src) {
          const resolved = resolveZipPath(ncxPath, src).toLowerCase();
          if (!tocMap.has(resolved)) tocMap.set(resolved, label);
        }
      }
    }
  }

  const navEntry = Array.from(manifest.values()).find((m) => m.properties.includes('nav'));
  if (navEntry) {
    const navPath = resolveZipPath(rootfilePath, navEntry.href);
    const navHtml = await zip.file(navPath)?.async('string');
    if (navHtml) {
      const navDoc = new DOMParser().parseFromString(navHtml, 'text/html');
      const links = Array.from(navDoc.querySelectorAll('nav a[href]'));
      for (const link of links) {
        const label = link.textContent?.trim();
        const href = link.getAttribute('href');
        if (label && href) {
          const resolved = resolveZipPath(navPath, href).toLowerCase();
          if (!tocMap.has(resolved)) tocMap.set(resolved, label);
        }
      }
    }
  }

  const spineIds = Array.from(opfDoc.getElementsByTagName('itemref'))
    .map((ref) => ref.getAttribute('idref'))
    .filter((x): x is string => Boolean(x));

  const chapters: ChapterItem[] = [];
  const imageCache = new Map<string, string>();

  for (let i = 0; i < spineIds.length; i++) {
    const entry = manifest.get(spineIds[i]);
    if (!entry) continue;
    const chapterPath = resolveZipPath(rootfilePath, entry.href);
    const chapterFile = zip.file(chapterPath);
    if (!chapterFile) continue;

    const rawXhtml = await chapterFile.async('string');
    const doc = new DOMParser().parseFromString(rawXhtml, 'text/html');

    // Inline embedded images as data URLs so offline rendering & highlights work
    const imgs = Array.from(doc.querySelectorAll('img'));
    for (const img of imgs) {
      const src = img.getAttribute('src');
      if (!src || src.startsWith('data:') || src.startsWith('http')) continue;
      const imgPath = resolveZipPath(chapterPath, src);
      let dataUrl = imageCache.get(imgPath);
      if (!dataUrl) {
        const imgFile = zip.file(imgPath);
        if (imgFile) {
          const b64 = await imgFile.async('base64');
          dataUrl = `data:${getMimeForImage(imgPath)};base64,${b64}`;
          imageCache.set(imgPath, dataUrl);
        }
      }
      if (dataUrl) {
        img.setAttribute('src', dataUrl);
      }
    }

    const bodyText = (doc.body?.textContent ?? '').trim();
    const hasImg = doc.body?.querySelector('img') !== null;
    if (!bodyText && !hasImg) continue;

    const headingText = doc.body?.querySelector('h1, h2, h3')?.textContent?.trim();
    const chTitle =
      tocMap.get(chapterPath.toLowerCase()) ||
      headingText ||
      doc.querySelector('title')?.textContent?.trim() ||
      `Chapter ${chapters.length + 1}`;

    chapters.push(makeChapter(chTitle, doc.body?.innerHTML || '', chapters.length));
  }

  if (chapters.length === 0) {
    throw new Error('This EPUB archive did not contain readable XHTML chapters.');
  }

  const meta = buildMetaFromChapters({
    id,
    title,
    author,
    format: 'EPUB',
    description,
    chapters,
    fileSize: file.size,
    coverUrl,
    publisher,
    language,
    year,
  });

  return { meta, content: { id, chapters } };
}

// ---------- PDF Parser ----------
async function parsePdf(file: File): Promise<{ meta: BookMeta; content: BookContent }> {
  const buffer = await file.arrayBuffer();
  const bufferCopy = buffer.slice(0);
  const id = generateId('pdf');

  const loadingTask = pdfjsLib.getDocument({ data: buffer.slice(0) });
  const pdf = await loadingTask.promise;

  let title = stripExt(file.name);
  let author = 'Unknown Author';
  let description = `PDF document · ${pdf.numPages} pages`;
  try {
    const metadata = await pdf.getMetadata();
    const info = metadata.info as Record<string, unknown> | undefined;
    if (info?.Title && typeof info.Title === 'string' && info.Title.trim()) {
      title = info.Title.trim();
    }
    if (info?.Author && typeof info.Author === 'string' && info.Author.trim()) {
      author = info.Author.trim();
    }
    if (info?.Subject && typeof info.Subject === 'string' && info.Subject.trim()) {
      description = info.Subject.trim();
    }
  } catch {
    // Metadata optional
  }

  // Generate cover thumbnail from page 1
  let coverUrl: string | undefined;
  try {
    const page1 = await pdf.getPage(1);
    const vp = page1.getViewport({ scale: 0.75 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      await page1.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
      coverUrl = canvas.toDataURL('image/jpeg', 0.82);
    }
  } catch {
    // Fallback cover if render fails
  }

  // Build lightweight text preview chapters for full-text search & word stats (cap first 60 pages for speed)
  const scanPages = Math.min(pdf.numPages, 60);
  const chapters: ChapterItem[] = [];
  let totalWords = 0;

  for (let p = 1; p <= scanPages; p++) {
    try {
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      const text = tc.items
        .map((it) => ('str' in it ? it.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      const wc = countWords(text);
      totalWords += wc;
      chapters.push({
        id: `pdf-page-${p}`,
        title: `Page ${p}`,
        html: `<p>${escapeHtml(text)}</p>`,
        plainText: text,
        wordCount: wc,
      });
    } catch {
      chapters.push({
        id: `pdf-page-${p}`,
        title: `Page ${p}`,
        html: '',
        plainText: '',
        wordCount: 0,
      });
    }
  }

  const meta: BookMeta = {
    id,
    title,
    author,
    format: 'PDF',
    description,
    coverUrl,
    accentColor: pickAccent(title),
    fileSize: file.size,
    pageCount: pdf.numPages,
    chapterCount: pdf.numPages,
    wordCount: totalWords || pdf.numPages * 250,
    progress: 0,
    currentChapterIndex: 0,
    currentScrollRatio: 0,
    currentPdfPage: 1,
    status: 'want',
    favorite: false,
    collections: [],
    addedAt: Date.now(),
    isPdf: true,
    hasBinary: true,
  };

  return {
    meta,
    content: { id, chapters, pdfBuffer: bufferCopy },
  };
}

// ---------- MOBI / AZW / AZW3 (PalmDOC LZ77 Decompressor) ----------
function decompressPalmDoc(src: Uint8Array): Uint8Array {
  const out: number[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i++];
    if (c === 0x00) {
      out.push(0x00);
    } else if (c >= 0x01 && c <= 0x08) {
      for (let j = 0; j < c && i < src.length; j++) {
        out.push(src[i++]);
      }
    } else if (c >= 0x09 && c <= 0x7f) {
      out.push(c);
    } else if (c >= 0x80 && c <= 0xbf) {
      if (i >= src.length) break;
      const next = src[i++];
      const pair = ((c << 8) | next) & 0x3fff;
      const dist = pair >> 3;
      const len = (pair & 0x07) + 3;
      if (dist === 0) continue;
      for (let j = 0; j < len; j++) {
        const idx = out.length - dist;
        out.push(idx >= 0 ? out[idx] : 0x20);
      }
    } else {
      out.push(0x20);
      out.push(c ^ 0x80);
    }
  }
  return new Uint8Array(out);
}

function readAscii(view: DataView, offset: number, length: number): string {
  let s = '';
  for (let i = 0; i < length && offset + i < view.byteLength; i++) {
    const byte = view.getUint8(offset + i);
    if (byte === 0) break;
    s += String.fromCharCode(byte);
  }
  return s;
}

async function parseMobi(
  file: File,
  format: 'MOBI' | 'AZW' | 'AZW3'
): Promise<{ meta: BookMeta; content: BookContent }> {
  const buffer = await file.arrayBuffer();
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const id = generateId(format.toLowerCase());

  if (buffer.byteLength < 96) {
    throw new Error(`Invalid ${format} file: file is too small.`);
  }

  let title = readAscii(view, 0, 32).replace(/[_]+/g, ' ').trim() || stripExt(file.name);
  let author = 'Unknown Author';
  let description = `${format} e-book imported locally.`;
  const recordCount = view.getUint16(76, false);

  const offsets: number[] = [];
  for (let i = 0; i < recordCount; i++) {
    const pos = 78 + i * 8;
    if (pos + 4 > buffer.byteLength) break;
    offsets.push(view.getUint32(pos, false));
  }

  if (offsets.length < 2) {
    throw new Error(`Could not locate PalmDOC records in this ${format} file.`);
  }

  const rec0Start = offsets[0];
  const rec0End = offsets[1];
  const compression = view.getUint16(rec0Start, false);
  const textRecordCount = view.getUint16(rec0Start + 8, false);
  const encryption = view.getUint16(rec0Start + 12, false);

  if (encryption !== 0) {
    const notice = `This ${format} file appears to be DRM-protected (encryption code ${encryption}). Please convert or import a DRM-free copy to read the full text.`;
    const ch = makeChapter(
      'DRM Notice',
      `<h1>${escapeHtml(title)}</h1><p>${escapeHtml(notice)}</p>`,
      0
    );
    return {
      meta: buildMetaFromChapters({
        id,
        title,
        author,
        format,
        description: notice,
        chapters: [ch],
        fileSize: file.size,
        notice,
      }),
      content: { id, chapters: [ch] },
    };
  }

  // Try parsing MOBI header for UTF-8 encoding, full name, and EXTH author/description
  let textEncoding = 65001; // UTF-8 default
  if (rec0Start + 20 <= rec0End && readAscii(view, rec0Start + 16, 4) === 'MOBI') {
    const mobiHeaderLen = view.getUint32(rec0Start + 20, false);
    if (rec0Start + 32 <= rec0End) {
      textEncoding = view.getUint32(rec0Start + 28, false);
    }
    if (rec0Start + 92 <= rec0End) {
      const fullNameOffset = view.getUint32(rec0Start + 84, false);
      const fullNameLen = view.getUint32(rec0Start + 88, false);
      if (fullNameOffset && fullNameLen && rec0Start + fullNameOffset + fullNameLen <= buffer.byteLength) {
        const nameBytes = bytes.slice(rec0Start + fullNameOffset, rec0Start + fullNameOffset + fullNameLen);
        const decoded = new TextDecoder(textEncoding === 1252 ? 'windows-1252' : 'utf-8').decode(nameBytes).trim();
        if (decoded) title = decoded;
      }
    }
    const exthStart = rec0Start + 16 + mobiHeaderLen;
    if (exthStart + 12 <= rec0End && readAscii(view, exthStart, 4) === 'EXTH') {
      const exthCount = view.getUint32(exthStart + 8, false);
      let cursor = exthStart + 12;
      for (let i = 0; i < exthCount && cursor + 8 <= rec0End; i++) {
        const recType = view.getUint32(cursor, false);
        const recLen = view.getUint32(cursor + 4, false);
        if (recLen < 8 || cursor + recLen > rec0End) break;
        const valBytes = bytes.slice(cursor + 8, cursor + recLen);
        const val = new TextDecoder('utf-8').decode(valBytes).trim();
        if (recType === 100 && val) author = val;
        if (recType === 103 && val) description = val.replace(/<[^>]+>/g, ' ').trim();
        cursor += recLen;
      }
    }
  }

  // Extract & decompress text records
  const maxRecords = Math.min(textRecordCount, offsets.length - 1, 180);
  const chunks: Uint8Array[] = [];
  let totalLen = 0;

  for (let i = 1; i <= maxRecords; i++) {
    const start = offsets[i];
    const end = i + 1 < offsets.length ? offsets[i + 1] : buffer.byteLength;
    if (start >= end || end > buffer.byteLength) continue;
    const rawSlice = bytes.slice(start, end);
    const decodedChunk =
      compression === 2 ? decompressPalmDoc(rawSlice) : rawSlice;
    chunks.push(decodedChunk);
    totalLen += decodedChunk.length;
  }

  const combined = new Uint8Array(totalLen);
  let pos = 0;
  for (const ch of chunks) {
    combined.set(ch, pos);
    pos += ch.length;
  }

  const decoder = new TextDecoder(textEncoding === 1252 ? 'windows-1252' : 'utf-8');
  const htmlRaw = decoder.decode(combined);
  // Strip trailing non-printable binary artifacts & mbp pagebreaks
  const cleaned = htmlRaw
    .replace(/<mbp:pagebreak[^>]*\/?>/gi, '<hr class="mobi-break" />')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');

  const chapters = splitHtmlByHeadings(cleaned, title);
  const meta = buildMetaFromChapters({
    id,
    title,
    author,
    format,
    description,
    chapters,
    fileSize: file.size,
  });

  return { meta, content: { id, chapters } };
}

// ---------- FB2 Parser ----------
async function parseFb2(file: File): Promise<{ meta: BookMeta; content: BookContent }> {
  const buffer = await file.arrayBuffer();
  const xmlText = decodeSmartText(buffer);
  const id = generateId('fb2');
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');

  const titleEl = doc.querySelector('title-info book-title');
  const firstName = doc.querySelector('title-info author first-name')?.textContent?.trim() || '';
  const lastName = doc.querySelector('title-info author last-name')?.textContent?.trim() || '';
  const annotation = doc.querySelector('title-info annotation')?.textContent?.replace(/\s+/g, ' ').trim();

  const title = titleEl?.textContent?.trim() || stripExt(file.name);
  const author = `${firstName} ${lastName}`.trim() || 'Unknown Author';

  // Extract cover image from <binary>
  let coverUrl: string | undefined;
  const coverHref = doc.querySelector('title-info coverpage image')?.getAttribute('l:href') ||
    doc.querySelector('title-info coverpage image')?.getAttribute('xlink:href');
  if (coverHref) {
    const binId = coverHref.replace(/^#/, '');
    const bin = Array.from(doc.getElementsByTagName('binary')).find(
      (b) => b.getAttribute('id') === binId
    );
    if (bin?.textContent) {
      const ct = bin.getAttribute('content-type') || 'image/jpeg';
      coverUrl = `data:${ct};base64,${bin.textContent.replace(/\s+/g, '')}`;
    }
  }

  const sections = Array.from(doc.querySelectorAll('body > section'));
  const convertNodeToHtml = (node: Element): string => {
    const out: string[] = [];
    for (const child of Array.from(node.children)) {
      const tag = child.tagName.toLowerCase();
      if (tag === 'title') {
        out.push(`<h2>${escapeHtml(child.textContent?.trim() || '')}</h2>`);
      } else if (tag === 'subtitle') {
        out.push(`<h3>${escapeHtml(child.textContent?.trim() || '')}</h3>`);
      } else if (tag === 'p') {
        out.push(`<p>${escapeHtml(child.textContent?.trim() || '')}</p>`);
      } else if (tag === 'epigraph' || tag === 'cite') {
        out.push(`<blockquote>${escapeHtml(child.textContent?.trim() || '')}</blockquote>`);
      } else if (tag === 'empty-line') {
        out.push('<hr />');
      } else if (tag === 'section') {
        out.push(convertNodeToHtml(child));
      } else {
        const txt = child.textContent?.trim();
        if (txt) out.push(`<p>${escapeHtml(txt)}</p>`);
      }
    }
    return out.join('\n');
  };

  const chapters: ChapterItem[] =
    sections.length > 0
      ? sections.map((sec, idx) => {
          const chTitle =
            sec.querySelector(':scope > title')?.textContent?.replace(/\s+/g, ' ').trim() ||
            `Chapter ${idx + 1}`;
          return makeChapter(chTitle, convertNodeToHtml(sec), idx);
        })
      : [makeChapter(title, convertNodeToHtml(doc.querySelector('body') || doc.documentElement), 0)];

  return {
    meta: buildMetaFromChapters({
      id,
      title,
      author,
      format: 'FB2',
      description: annotation || 'FictionBook 2.0 edition.',
      chapters,
      fileSize: file.size,
      coverUrl,
    }),
    content: { id, chapters },
  };
}

// ---------- CBZ Comic Parser ----------
async function parseCbz(file: File): Promise<{ meta: BookMeta; content: BookContent }> {
  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);
  const id = generateId('cbz');

  const imageFiles = Object.keys(zip.files)
    .filter((name) => !zip.files[name].dir && /\.(jpe?g|png|webp|gif|bmp)$/i.test(name) && !name.includes('__MACOSX'))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));

  if (imageFiles.length === 0) {
    throw new Error('This CBZ archive does not contain any supported comic images.');
  }

  const maxPages = Math.min(imageFiles.length, 160);
  const comicPages: ComicPageItem[] = [];
  for (let i = 0; i < maxPages; i++) {
    const path = imageFiles[i];
    const b64 = await zip.file(path)!.async('base64');
    comicPages.push({
      id: `page-${i + 1}`,
      name: path.split('/').pop() || `Page ${i + 1}`,
      dataUrl: `data:${getMimeForImage(path)};base64,${b64}`,
    });
  }

  const title = stripExt(file.name);
  const meta: BookMeta = {
    id,
    title,
    author: 'Comic / Manga Archive',
    format: 'CBZ',
    description: `CBZ visual archive · ${comicPages.length} illustrated pages. Supports RTL manga reading & double-page spreads.`,
    coverUrl: comicPages[0]?.dataUrl,
    accentColor: pickAccent(title),
    fileSize: file.size,
    pageCount: comicPages.length,
    chapterCount: 1,
    wordCount: 0,
    progress: 0,
    currentChapterIndex: 0,
    currentScrollRatio: 0,
    currentComicPage: 1,
    status: 'want',
    favorite: false,
    collections: [],
    addedAt: Date.now(),
    isComic: true,
    hasBinary: true,
  };

  return {
    meta,
    content: { id, chapters: [], comicPages },
  };
}

// ---------- DOCX Parser ----------
async function parseDocx(file: File): Promise<{ meta: BookMeta; content: BookContent }> {
  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);
  const id = generateId('docx');

  const docXml = await zip.file('word/document.xml')?.async('string');
  if (!docXml) {
    throw new Error('Invalid DOCX file: missing word/document.xml.');
  }

  const doc = new DOMParser().parseFromString(docXml, 'application/xml');
  const paragraphs = Array.from(doc.getElementsByTagName('w:p'));
  const htmlParts: string[] = [];

  for (const p of paragraphs) {
    const styleEl = p.getElementsByTagName('w:pStyle')[0];
    const styleVal = styleEl?.getAttribute('w:val') || '';
    const runs = Array.from(p.getElementsByTagName('w:r'));
    let lineHtml = '';
    for (const r of runs) {
      const textEls = Array.from(r.getElementsByTagName('w:t'));
      const rawTxt = textEls.map((t) => t.textContent || '').join('');
      if (!rawTxt) continue;
      let chunk = escapeHtml(rawTxt);
      const rPr = r.getElementsByTagName('w:rPr')[0];
      if (rPr) {
        if (rPr.getElementsByTagName('w:b').length > 0) chunk = `<strong>${chunk}</strong>`;
        if (rPr.getElementsByTagName('w:i').length > 0) chunk = `<em>${chunk}</em>`;
      }
      lineHtml += chunk;
    }
    if (!lineHtml.trim()) continue;
    if (/heading\s*1|title/i.test(styleVal)) {
      htmlParts.push(`<h1>${lineHtml}</h1>`);
    } else if (/heading\s*2/i.test(styleVal)) {
      htmlParts.push(`<h2>${lineHtml}</h2>`);
    } else if (/heading\s*3/i.test(styleVal)) {
      htmlParts.push(`<h3>${lineHtml}</h3>`);
    } else {
      htmlParts.push(`<p>${lineHtml}</p>`);
    }
  }

  let title = stripExt(file.name);
  let author = 'Document Author';
  const coreXml = await zip.file('docProps/core.xml')?.async('string');
  if (coreXml) {
    const cDoc = new DOMParser().parseFromString(coreXml, 'application/xml');
    const t = cDoc.getElementsByTagName('dc:title')[0]?.textContent?.trim();
    const a = cDoc.getElementsByTagName('dc:creator')[0]?.textContent?.trim();
    if (t) title = t;
    if (a) author = a;
  }

  const chapters = splitHtmlByHeadings(htmlParts.join('\n'), title);
  return {
    meta: buildMetaFromChapters({
      id,
      title,
      author,
      format: 'DOCX',
      description: 'Word document converted to clean reflowable typography.',
      chapters,
      fileSize: file.size,
    }),
    content: { id, chapters },
  };
}

// ---------- RTF Parser ----------
function rtfToPlainText(rtf: string): string {
  const skipDestinations = new Set(['fonttbl', 'colortbl', 'stylesheet', 'info', 'pict', 'object', 'header', 'footer']);
  let out = '';
  let i = 0;
  let stack: { skip: boolean }[] = [];
  let skip = false;

  while (i < rtf.length) {
    const ch = rtf[i];
    if (ch === '{') {
      stack.push({ skip });
      i++;
    } else if (ch === '}') {
      const prev = stack.pop();
      skip = prev ? prev.skip : false;
      i++;
    } else if (ch === '\\') {
      i++;
      if (i >= rtf.length) break;
      const next = rtf[i];
      if (next === '\\' || next === '{' || next === '}') {
        if (!skip) out += next;
        i++;
      } else if (next === "'") {
        const hex = rtf.slice(i + 1, i + 3);
        const code = parseInt(hex, 16);
        if (!skip && !Number.isNaN(code)) out += String.fromCharCode(code);
        i += 3;
      } else if (next === '*') {
        skip = true;
        i++;
      } else if (/[a-zA-Z]/.test(next)) {
        let word = '';
        while (i < rtf.length && /[a-zA-Z]/.test(rtf[i])) word += rtf[i++];
        let param = '';
        if (i < rtf.length && (rtf[i] === '-' || /[0-9]/.test(rtf[i]))) {
          param += rtf[i++];
          while (i < rtf.length && /[0-9]/.test(rtf[i])) param += rtf[i++];
        }
        if (i < rtf.length && rtf[i] === ' ') i++;

        if (skipDestinations.has(word)) {
          skip = true;
        } else if (!skip) {
          if (word === 'par' || word === 'line') out += '\n\n';
          else if (word === 'tab') out += '  ';
          else if (word === 'u' && param) {
            const code = parseInt(param, 10);
            if (!Number.isNaN(code)) {
              out += String.fromCharCode(code < 0 ? code + 65536 : code);
            }
          }
        }
      } else {
        i++;
      }
    } else if (ch === '\r' || ch === '\n') {
      i++;
    } else {
      if (!skip) out += ch;
      i++;
    }
  }
  return out;
}

// ---------- Main Unified Import Entry ----------
export async function parseEbookFile(
  file: File
): Promise<{ meta: BookMeta; content: BookContent }> {
  const format = detectFormat(file.name);

  if (format === 'EPUB') return parseEpub(file);
  if (format === 'PDF') return parsePdf(file);
  if (format === 'MOBI' || format === 'AZW' || format === 'AZW3') return parseMobi(file, format);
  if (format === 'FB2') return parseFb2(file);
  if (format === 'CBZ') return parseCbz(file);
  if (format === 'DOCX') return parseDocx(file);

  if (format === 'CBR') {
    const id = generateId('cbr');
    const title = stripExt(file.name);
    const notice =
      'CBR archives use proprietary RAR compression. Rename or repack the archive images as a .CBZ (ZIP) file using 7-Zip or Calibre to read all pages natively inside FolioDesk.';
    const ch = makeChapter(
      'Format Conversion Note',
      `<h1>${escapeHtml(title)}</h1><p>${escapeHtml(notice)}</p>`,
      0
    );
    return {
      meta: buildMetaFromChapters({
        id,
        title,
        author: 'Comic Archive (RAR)',
        format: 'CBR',
        description: notice,
        chapters: [ch],
        fileSize: file.size,
        notice,
      }),
      content: { id, chapters: [ch] },
    };
  }

  const buffer = await file.arrayBuffer();
  const rawText = decodeSmartText(buffer);
  const id = generateId(format.toLowerCase());
  const title = stripExt(file.name);

  if (format === 'MD') {
    const html = await marked.parse(rawText);
    const chapters = splitHtmlByHeadings(html, title);
    return {
      meta: buildMetaFromChapters({
        id,
        title,
        author: 'Markdown Author',
        format: 'MD',
        description: 'Markdown manuscript rendered with heading navigation.',
        chapters,
        fileSize: file.size,
      }),
      content: { id, chapters },
    };
  }

  if (format === 'HTML') {
    const doc = new DOMParser().parseFromString(rawText, 'text/html');
    const docTitle = doc.querySelector('title')?.textContent?.trim() || title;
    const author =
      doc.querySelector('meta[name="author"]')?.getAttribute('content')?.trim() ||
      'Web Author';
    const chapters = splitHtmlByHeadings(doc.body?.innerHTML || rawText, docTitle);
    return {
      meta: buildMetaFromChapters({
        id,
        title: docTitle,
        author,
        format: 'HTML',
        description: 'HTML document cleaned into a distraction-free book layout.',
        chapters,
        fileSize: file.size,
      }),
      content: { id, chapters },
    };
  }

  if (format === 'RTF') {
    const plain = rtfToPlainText(rawText);
    const chapters = splitTextIntoChapters(plain, title);
    return {
      meta: buildMetaFromChapters({
        id,
        title,
        author: 'Document Author',
        format: 'RTF',
        description: 'Rich Text document extracted with clean paragraph typography.',
        chapters,
        fileSize: file.size,
      }),
      content: { id, chapters },
    };
  }

  // Plain TXT
  const chapters = splitTextIntoChapters(rawText, title);
  return {
    meta: buildMetaFromChapters({
      id,
      title,
      author: 'Local Manuscript',
      format: 'TXT',
      description: 'Plain text book formatted with smart chapter detection.',
      chapters,
      fileSize: file.size,
    }),
    content: { id, chapters },
  };
}
