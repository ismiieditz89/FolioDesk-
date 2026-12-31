import { useState } from 'react';
import { Check, Copy, Download, Monitor, FileCheck2 } from 'lucide-react';
import { SUPPORTED_FORMATS } from '../types/ebook';
import { downloadTextFile } from '../services/exportUtils';

const ELECTRON_MAIN_SNIPPET = `const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const path = require('path');

let mainWindow;
let pendingFilePath = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 960,
    minHeight: 640,
    title: 'FolioDesk',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

app.whenReady().then(createWindow);`;

const BUILD_COMMAND = `npm install --legacy-peer-deps
npm install --save-dev electron electron-builder --legacy-peer-deps
npm run build:electron
npx electron-builder --win nsis portable --config electron-builder.json`;

const GH_WORKFLOW_URL = `.github/workflows/build-exe.yml`;

export function DesktopExeView() {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-8 md:px-10">
      <div className="border-b border-[#E5E3DC] pb-6 dark:border-[#24282E]">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-[#1C2127] dark:text-[#ECEEF0]">
          Windows Desktop (.exe)
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#5E6670] dark:text-[#98A0AA]">
          This preview runs in your browser, while the project repository already includes complete
          Electron and <code className="font-mono text-xs">electron-builder</code> packaging files
          so you can compile FolioDesk into a native offline Windows installer and portable{' '}
          <code className="font-mono text-xs">.exe</code>.
        </p>
      </div>

      {/* Packaging steps */}
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-[#E5E3DC] bg-white p-6 dark:border-[#262A30] dark:bg-[#171A1F]">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#1C2127] dark:text-[#ECEEF0]">
            <Monitor className="h-4 w-4 text-[#1D4E5F] dark:text-[#5FB2C7]" />
            Option 1: Build .exe on Windows
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#5E6670] dark:text-[#98A0AA]">
            Export or download this project folder, open PowerShell or Terminal inside it, and run:
          </p>
          <div className="relative mt-4 rounded-lg bg-[#14171B] p-4 font-mono text-xs leading-relaxed text-[#E3E7EC]">
            <pre className="overflow-x-auto pr-8">{BUILD_COMMAND}</pre>
            <button
              type="button"
              onClick={() => copyText('cmd', BUILD_COMMAND)}
              aria-label="Copy build commands"
              className="absolute top-3 right-3 rounded p-1.5 text-[#9EA7B3] hover:bg-white/10 hover:text-white"
            >
              {copiedKey === 'cmd' ? <Check className="h-3.5 w-3.5 text-[#66D19E]" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </div>
          <p className="mt-3 text-xs text-[#646C76] dark:text-[#929AA5]">
            Your compiled files appear in <code className="font-mono">release/</code> as{' '}
            <strong className="font-medium text-[#1C2127] dark:text-[#ECEEF0]">
              FolioDesk Setup.exe
            </strong>{' '}
            (installer with file associations) and{' '}
            <strong className="font-medium text-[#1C2127] dark:text-[#ECEEF0]">
              FolioDesk Portable.exe
            </strong>.
          </p>
        </section>

        <section className="rounded-xl border border-[#E5E3DC] bg-white p-6 dark:border-[#262A30] dark:bg-[#171A1F]">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#1C2127] dark:text-[#ECEEF0]">
            <FileCheck2 className="h-4 w-4 text-[#1D4E5F] dark:text-[#5FB2C7]" />
            Option 2: Automated Cloud Build
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#5E6670] dark:text-[#98A0AA]">
            Push the project to GitHub and run the included workflow{' '}
            <code className="font-mono">{GH_WORKFLOW_URL}</code> on a Windows runner to download
            the signed-ready <code className="font-mono">.exe</code> artifacts without installing
            anything locally.
          </p>

          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  'build-foliodesk-exe.ps1',
                  `# Run inside the FolioDesk project folder on Windows\n${BUILD_COMMAND}\n`,
                  'text/plain;charset=utf-8'
                )
              }
              className="inline-flex items-center gap-2 rounded-lg bg-[#1D4E5F] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#153b48] whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Download .ps1 build script
            </button>
            <button
              type="button"
              onClick={() =>
                downloadTextFile('electron-main-reference.cjs', ELECTRON_MAIN_SNIPPET, 'text/plain;charset=utf-8')
              }
              className="inline-flex items-center gap-2 rounded-lg border border-[#D7D5CC] bg-white px-3.5 py-2 text-xs font-medium text-[#1C2127] hover:bg-[#F3F2ED] whitespace-nowrap shrink-0 dark:border-[#2E343C] dark:bg-[#1F242B] dark:text-[#ECEEF0] dark:hover:bg-[#272D36]"
            >
              Download Electron entry
            </button>
          </div>

          <div className="mt-5 border-t border-[#ECEAE3] pt-4 text-xs text-[#646C76] dark:border-[#24282E] dark:text-[#929AA5]">
            Includes Windows file-type associations for double-clicking{' '}
            <code className="font-mono">.epub</code>, <code className="font-mono">.pdf</code>,{' '}
            <code className="font-mono">.mobi</code>, <code className="font-mono">.azw3</code>,{' '}
            <code className="font-mono">.fb2</code>, <code className="font-mono">.cbz</code>, and{' '}
            <code className="font-mono">.txt</code> straight into FolioDesk.
          </div>
        </section>
      </div>

      {/* Format Support Matrix */}
      <section className="mt-10">
        <div className="flex items-end justify-between gap-4">
          <h2 className="font-display text-2xl font-semibold text-[#1C2127] dark:text-[#ECEEF0]">
            Supported e-book formats
          </h2>
          <span className="text-xs text-[#6E7680] tabular-nums dark:text-[#929AA5]">
            {SUPPORTED_FORMATS.length} formats registered
          </span>
        </div>

        <div className="mt-4 overflow-x-auto rounded-xl border border-[#E5E3DC] bg-white dark:border-[#262A30] dark:bg-[#171A1F]">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#EAE8E1] text-xs text-[#646C76] dark:border-[#262A30] dark:text-[#929AA5]">
                <th className="px-4 py-3 font-medium">Format</th>
                <th className="px-4 py-3 font-medium">Extensions</th>
                <th className="px-4 py-3 font-medium">Support</th>
                <th className="px-4 py-3 font-medium">Capabilities</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EEE8] dark:divide-[#22262C]">
              {SUPPORTED_FORMATS.map((f) => (
                <tr key={f.format} className="hover:bg-[#F8F7F4] dark:hover:bg-[#1C2026]">
                  <td className="px-4 py-3 font-medium text-[#1C2127] dark:text-[#ECEEF0]">
                    {f.label}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[#5E6670] dark:text-[#A0A8B2]">
                    {f.extensions.join(', ')}
                  </td>
                  <td className="px-4 py-3 text-xs font-medium">
                    <span
                      className={
                        f.support === 'Full'
                          ? 'text-[#2D6E4E] dark:text-[#66C794]'
                          : 'text-[#9E6A1C] dark:text-[#E5B05A]'
                      }
                    >
                      {f.support === 'Full' ? 'Native reader' : 'Guided convert'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#5E6670] dark:text-[#98A0AA]">
                    {f.notes}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
