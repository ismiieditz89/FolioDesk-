import type { BookContent, BookMeta, ChapterItem } from '../types/ebook';
import coverHandbook from '../assets/images/cover_handbook_1798693049958.jpg';

function buildChapter(id: string, title: string, html: string): ChapterItem {
  const plainText = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const wordCount = plainText ? plainText.split(/\s+/).length : 0;
  return { id, title, html, plainText, wordCount };
}

export interface SampleBookBundle {
  meta: BookMeta;
  content: BookContent;
}

export const REMOVED_SAMPLE_IDS = [
  'sample-alice',
  'sample-meditations',
  'sample-sherlock',
  'sample-dorian',
];

export const SAMPLE_BOOKS: SampleBookBundle[] = [
  {
    meta: {
      id: 'sample-handbook',
      title: 'FolioDesk Reader Guide',
      author: 'FolioDesk Press',
      format: 'MD',
      description:
        'A quick practical guide to importing every e-book format, using annotations and focus tools, listening with ambient soundscapes, and packaging FolioDesk as a Windows .exe.',
      language: 'English',
      year: '2026',
      publisher: 'FolioDesk Reference',
      coverUrl: coverHandbook,
      accentColor: '#1D4E5F',
      fileSize: 18400,
      pageCount: 8,
      chapterCount: 2,
      wordCount: 520,
      progress: 0,
      currentChapterIndex: 0,
      currentScrollRatio: 0,
      status: 'want',
      favorite: false,
      collections: ['col-guides'],
      addedAt: Date.now() - 86400000 * 1,
      isSample: true,
    },
    content: {
      id: 'sample-handbook',
      chapters: [
        buildChapter(
          'hb-ch1',
          '1. Supported Formats & Reading Tools',
          `<h1>1. Supported Formats & Reading Tools</h1>
<p>FolioDesk reads your local library directly on your device—no cloud upload required. Simply click <strong>Import Book</strong> or drag and drop any e-book file onto the window.</p>
<h2>Formats You Can Open Today</h2>
<ul>
<li><strong>Reflowable e-books:</strong> EPUB 2/3, MOBI, AZW, AZW3, PRC, and FictionBook 2.0 (FB2).</li>
<li><strong>Documents & manuscripts:</strong> PDF (full page rendering with zoom & outline), DOCX, RTF, Markdown (MD), HTML/XHTML, and plain TXT.</li>
<li><strong>Comics & manga:</strong> CBZ archives with left-to-right or right-to-left manga order and single or double-page spreads. (CBR RAR archives are detected with one-step CBZ conversion tips.)</li>
</ul>
<h2>Interactive Features Worth Trying</h2>
<ul>
<li><strong>Select any sentence</strong> to highlight it in four ink colors, attach a margin note, copy the quote, or look up a word definition instantly.</li>
<li><strong>Toggle Bionic Reading</strong> in Display Settings to emphasize word openings and guide eye momentum across paragraphs.</li>
<li><strong>Turn on the Focus Ruler</strong> for a subtle horizontal reading band that follows your cursor down long pages.</li>
<li><strong>Open Read-Aloud & Ambient Audio</strong> to listen via built-in speech narration paired with procedural rain, fireplace, library tone, or gentle wind.</li>
</ul>`
        ),
        buildChapter(
          'hb-ch2',
          '2. Keyboard Shortcuts & Windows .exe Build',
          `<h1>2. Keyboard Shortcuts & Windows .exe Build</h1>
<p>Every core action works seamlessly from the keyboard so FolioDesk feels like a crisp native desktop application:</p>
<table>
<thead><tr><th>Shortcut</th><th>Action</th></tr></thead>
<tbody>
<tr><td><code>Ctrl+K</code></td><td>Open the quick command palette</td></tr>
<tr><td><code>Arrow Left / Right</code></td><td>Turn pages or move between chapters</td></tr>
<tr><td><code>B</code></td><td>Add a quick bookmark at the current spot</td></tr>
<tr><td><code>F</code></td><td>Toggle distraction-free fullscreen reading</td></tr>
<tr><td><code>?</code></td><td>Open the keyboard shortcuts guide</td></tr>
</tbody>
</table>
<h2>Packaging as a Standalone Windows .exe</h2>
<p>This repository ships with complete <strong>Electron + electron-builder</strong> packaging files (<code>electron/main.cjs</code>, <code>electron/preload.cjs</code>, <code>electron-builder.json</code>) and an automated GitHub Actions workflow (<code>.github/workflows/build-exe.yml</code>) that produces both an NSIS Windows installer (<code>FolioDesk Setup.exe</code>) and a portable <code>.exe</code>.</p>
<p>Visit the <strong>Desktop App (.exe)</strong> tab in the sidebar to inspect or download the exact build configuration.</p>`
        ),
      ],
    },
  },
];
