import type { BookMeta, HighlightItem } from '../types/ebook';

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportHighlightsToMarkdown(highlights: HighlightItem[], book?: BookMeta): string {
  const lines: string[] = [];
  if (book) {
    lines.push(`# ${book.title}`);
    lines.push(`*by ${book.author}* · ${book.format}`);
    lines.push('');
    lines.push(`Exported from FolioDesk on ${new Date().toLocaleDateString()}`);
    lines.push('');
    lines.push('---');
    lines.push('');
  } else {
    lines.push('# FolioDesk — Reading Annotations');
    lines.push('');
    lines.push(`Exported on ${new Date().toLocaleDateString()} · ${highlights.length} highlight${highlights.length === 1 ? '' : 's'}`);
    lines.push('');
    lines.push('---');
    lines.push('');
  }

  const grouped = new Map<string, HighlightItem[]>();
  for (const h of highlights) {
    const key = book ? h.chapterTitle : `${h.bookTitle} — ${h.chapterTitle}`;
    const list = grouped.get(key) ?? [];
    list.push(h);
    grouped.set(key, list);
  }

  for (const [heading, items] of grouped.entries()) {
    lines.push(`## ${heading}`);
    lines.push('');
    for (const item of items) {
      lines.push(`> ${item.text.replace(/\n+/g, '\n> ')}`);
      if (item.note) {
        lines.push('');
        lines.push(`**Note:** ${item.note}`);
      }
      lines.push('');
      lines.push(`*Color: ${item.color} · Saved ${new Date(item.createdAt).toLocaleDateString()}*`);
      lines.push('');
    }
  }
  return lines.join('\n');
}

export function formatDuration(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function estimateReadingMinutes(wordCount: number, wpm = 230): number {
  return Math.max(1, Math.round(wordCount / wpm));
}

export function applyBionicHtml(rawHtml: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, 'text/html');
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  let node: Node | null;
  while ((node = walker.nextNode())) {
    const parent = node.parentElement;
    if (!parent) continue;
    const tag = parent.tagName.toLowerCase();
    if (tag === 'script' || tag === 'style' || tag === 'code' || tag === 'pre' || tag === 'b' || tag === 'strong') {
      continue;
    }
    if (node.textContent && /\S/.test(node.textContent)) {
      nodes.push(node as Text);
    }
  }

  for (const textNode of nodes) {
    const value = textNode.textContent ?? '';
    const span = doc.createElement('span');
    const parts = value.split(/(\s+)/);
    for (const part of parts) {
      if (!part || /^\s+$/.test(part)) {
        span.appendChild(doc.createTextNode(part));
        continue;
      }
      const match = part.match(/^([^A-Za-zÀ-ÖØ-öø-ÿ]*)([A-Za-zÀ-ÖØ-öø-ÿ]+)([^A-Za-zÀ-ÖØ-öø-ÿ]*)$/);
      if (!match) {
        span.appendChild(doc.createTextNode(part));
        continue;
      }
      const [, prefix, word, suffix] = match;
      if (prefix) span.appendChild(doc.createTextNode(prefix));
      const boldLen = word.length <= 2 ? 1 : word.length <= 4 ? 2 : Math.ceil(word.length * 0.45);
      const b = doc.createElement('b');
      b.textContent = word.slice(0, boldLen);
      span.appendChild(b);
      if (word.length > boldLen) {
        span.appendChild(doc.createTextNode(word.slice(boldLen)));
      }
      if (suffix) span.appendChild(doc.createTextNode(suffix));
    }
    textNode.replaceWith(span);
  }

  return doc.body.innerHTML;
}
