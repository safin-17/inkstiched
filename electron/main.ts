import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

let mainWindow: BrowserWindow | null = null;

function getPptxScriptPath(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'pptxToPdf.ps1');
  }
  return path.join(app.getAppPath(), 'electron', 'pptxToPdf.ps1');
}

function getIconPath(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'icon.png');
  }
  return path.join(app.getAppPath(), 'build', 'icon.png');
}

function runPowerShellPptxToPdf(inputPath: string, outputPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const scriptPath = getPptxScriptPath();
    const child = spawn(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        scriptPath,
        '-InputPath',
        inputPath,
        '-OutputPath',
        outputPath,
      ],
      { windowsHide: true }
    );

    let stderr = '';
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    child.on('error', (err) => reject(err));
    child.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(stderr.trim() || `PowerShell exited with code ${code}`));
      }
    });
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 900,
    minHeight: 600,
    frame: false,
    backgroundColor: '#18191d',
    icon: getIconPath(),
    show: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
    mainWindow?.focus();
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    console.error(`Failed to load ${validatedURL}: [${errorCode}] ${errorDescription}`);
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL || (!app.isPackaged ? 'http://localhost:5173' : '');
  const distHtml = path.join(__dirname, '../dist/index.html');
  if (!app.isPackaged && process.env.NOTE3_USE_DIST !== '1') {
    mainWindow.loadURL(devUrl).catch(() => {
      mainWindow?.loadFile(distHtml);
    });
  } else {
    mainWindow.loadFile(distHtml);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Window controls
ipcMain.handle('win:minimize', () => {
  mainWindow?.minimize();
});

ipcMain.handle('win:toggleMaximize', () => {
  if (!mainWindow) return false;
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
    return false;
  }
  mainWindow.maximize();
  return true;
});

ipcMain.handle('win:toggleFullscreen', () => {
  if (!mainWindow) return false;
  const next = !mainWindow.isFullScreen();
  mainWindow.setFullScreen(next);
  return next;
});

ipcMain.handle('win:close', () => {
  mainWindow?.close();
});

ipcMain.handle('win:isMaximized', () => {
  return mainWindow?.isMaximized() ?? false;
});

// File dialogs
ipcMain.handle('dialog:openImport', async () => {
  if (!mainWindow) return { canceled: true };
  const res = await dialog.showOpenDialog(mainWindow, {
    title: 'Import PDF, PowerPoint, or Image',
    properties: ['openFile'],
    filters: [
      {
        name: 'Documents & Images',
        extensions: ['pdf', 'pptx', 'ppt', 'png', 'jpg', 'jpeg', 'webp'],
      },
      { name: 'PDF Documents', extensions: ['pdf'] },
      { name: 'PowerPoint Presentations', extensions: ['pptx', 'ppt'] },
      { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] },
    ],
  });
  if (res.canceled || res.filePaths.length === 0) {
    return { canceled: true };
  }
  const filePath = res.filePaths[0];
  const buf = await fs.readFile(filePath);
  return {
    canceled: false,
    filePath,
    name: path.basename(filePath),
    ext: path.extname(filePath).toLowerCase(),
    data: new Uint8Array(buf),
  };
});

ipcMain.handle('dialog:openNotebook', async () => {
  if (!mainWindow) return { canceled: true };
  const res = await dialog.showOpenDialog(mainWindow, {
    title: 'Open Inkstiched Notebook',
    properties: ['openFile'],
    filters: [{ name: 'Inkstiched Notebook', extensions: ['note3'] }],
  });
  if (res.canceled || res.filePaths.length === 0) {
    return { canceled: true };
  }
  const filePath = res.filePaths[0];
  const buf = await fs.readFile(filePath);
  return {
    canceled: false,
    filePath,
    name: path.basename(filePath),
    ext: '.note3',
    data: new Uint8Array(buf),
  };
});

ipcMain.handle(
  'dialog:save',
  async (
    _evt,
    options: {
      title: string;
      defaultPath: string;
      filters: { name: string; extensions: string[] }[];
    }
  ) => {
    if (!mainWindow) return { canceled: true };
    const res = await dialog.showSaveDialog(mainWindow, options);
    if (res.canceled || !res.filePath) {
      return { canceled: true };
    }
    return { canceled: false, filePath: res.filePath };
  }
);

ipcMain.handle('fs:readFileBytes', async (_evt, filePath: string) => {
  const buf = await fs.readFile(filePath);
  return {
    name: path.basename(filePath),
    ext: path.extname(filePath).toLowerCase(),
    data: new Uint8Array(buf),
  };
});

ipcMain.handle('fs:writeFileBytes', async (_evt, filePath: string, data: Uint8Array) => {
  await fs.writeFile(filePath, Buffer.from(data));
  return true;
});

ipcMain.handle('pptx:convertToPdf', async (_evt, filePath: string) => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'note3-pptx-'));
  const outPdf = path.join(tmpDir, 'slides.pdf');
  try {
    await runPowerShellPptxToPdf(filePath, outPdf);
    const pdfBuf = await fs.readFile(outPdf);
    return { ok: true, pdfBytes: new Uint8Array(pdfBuf) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
});

ipcMain.handle('pptx:convertBytesToPdf', async (_evt, fileName: string, bytes: Uint8Array) => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'note3-pptx-'));
  const safeName = path.basename(fileName || 'presentation.pptx');
  const inPptx = path.join(tmpDir, safeName);
  const outPdf = path.join(tmpDir, 'slides.pdf');
  try {
    await fs.writeFile(inPptx, Buffer.from(bytes));
    await runPowerShellPptxToPdf(inPptx, outPdf);
    const pdfBuf = await fs.readFile(outPdf);
    return { ok: true, pdfBytes: new Uint8Array(pdfBuf) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
});

ipcMain.handle('autosave:write', async (_evt, data: Uint8Array) => {
  try {
    const autoPath = path.join(app.getPath('userData'), 'autosave.note3');
    await fs.writeFile(autoPath, Buffer.from(data));
    return true;
  } catch {
    return false;
  }
});

ipcMain.handle('autosave:read', async () => {
  try {
    const autoPath = path.join(app.getPath('userData'), 'autosave.note3');
    const buf = await fs.readFile(autoPath);
    return { exists: true, data: new Uint8Array(buf) };
  } catch {
    return { exists: false };
  }
});
