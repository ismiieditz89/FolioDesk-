const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const fs = require('fs');
const path = require('path');

let mainWindow = null;
let pendingFilePath = null;

const SUPPORTED_EXTENSIONS = new Set([
  '.epub',
  '.pdf',
  '.mobi',
  '.prc',
  '.azw',
  '.azw3',
  '.fb2',
  '.cbz',
  '.cbr',
  '.txt',
  '.md',
  '.markdown',
  '.html',
  '.htm',
  '.xhtml',
  '.rtf',
  '.docx',
]);

function sendFileToRenderer(filePath) {
  if (!mainWindow || !filePath || !fs.existsSync(filePath)) return;
  const ext = path.extname(filePath).toLowerCase();
  if (!SUPPORTED_EXTENSIONS.has(ext)) return;
  const data = fs.readFileSync(filePath);
  const arrayBuffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
  mainWindow.webContents.send('foliodesk:open-file', {
    name: path.basename(filePath),
    buffer: arrayBuffer,
  });
}

function findArgFilePath(argv) {
  return argv.slice(1).find((arg) => {
    const ext = path.extname(arg || '').toLowerCase();
    return SUPPORTED_EXTENSIONS.has(ext) && fs.existsSync(arg);
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    title: 'FolioDesk',
    autoHideMenuBar: true,
    backgroundColor: '#F6F5F1',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('did-finish-load', () => {
    if (pendingFilePath) {
      sendFileToRenderer(pendingFilePath);
      pendingFilePath = null;
    }
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, commandLine) => {
    const file = findArgFilePath(commandLine);
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
      if (file) sendFileToRenderer(file);
    }
  });

  app.whenReady().then(() => {
    pendingFilePath = findArgFilePath(process.argv) || null;
    createWindow();

    ipcMain.handle('foliodesk:open-dialog', async () => {
      const result = await dialog.showOpenDialog(mainWindow, {
        title: 'Import E-Book',
        properties: ['openFile', 'multiSelections'],
        filters: [
          {
            name: 'E-Books',
            extensions: [
              'epub', 'pdf', 'mobi', 'prc', 'azw', 'azw3',
              'fb2', 'cbz', 'cbr', 'txt', 'md', 'html', 'htm', 'xhtml', 'rtf', 'docx',
            ],
          },
        ],
      });
      if (result.canceled) return [];
      return result.filePaths.map((fp) => {
        const buf = fs.readFileSync(fp);
        return {
          name: path.basename(fp),
          buffer: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
        };
      });
    });

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('open-file', (event, filePath) => {
    event.preventDefault();
    if (mainWindow) sendFileToRenderer(filePath);
    else pendingFilePath = filePath;
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
