import { contextBridge, ipcRenderer } from 'electron';

export interface OpenedFileResult {
  canceled: boolean;
  filePath?: string;
  name?: string;
  ext?: string;
  data?: Uint8Array;
}

export interface SaveFileResult {
  canceled: boolean;
  filePath?: string;
}

const note3API = {
  windowControls: {
    minimize: () => ipcRenderer.invoke('win:minimize'),
    toggleMaximize: () => ipcRenderer.invoke('win:toggleMaximize'),
    toggleFullscreen: () => ipcRenderer.invoke('win:toggleFullscreen'),
    close: () => ipcRenderer.invoke('win:close'),
    isMaximized: (): Promise<boolean> => ipcRenderer.invoke('win:isMaximized'),
  },
  openImportDialog: (): Promise<OpenedFileResult> => ipcRenderer.invoke('dialog:openImport'),
  openNotebookDialog: (): Promise<OpenedFileResult> => ipcRenderer.invoke('dialog:openNotebook'),
  saveDialog: (options: {
    title: string;
    defaultPath: string;
    filters: { name: string; extensions: string[] }[];
  }): Promise<SaveFileResult> => ipcRenderer.invoke('dialog:save', options),
  readFileBytes: (filePath: string): Promise<{ name: string; ext: string; data: Uint8Array }> =>
    ipcRenderer.invoke('fs:readFileBytes', filePath),
  writeFileBytes: (filePath: string, data: Uint8Array): Promise<boolean> =>
    ipcRenderer.invoke('fs:writeFileBytes', filePath, data),
  convertPptxToPdf: (
    filePath: string
  ): Promise<{ ok: boolean; pdfBytes?: Uint8Array; error?: string }> =>
    ipcRenderer.invoke('pptx:convertToPdf', filePath),
  convertPptxBytesToPdf: (
    fileName: string,
    bytes: Uint8Array
  ): Promise<{ ok: boolean; pdfBytes?: Uint8Array; error?: string }> =>
    ipcRenderer.invoke('pptx:convertBytesToPdf', fileName, bytes),
  autosave: {
    write: (data: Uint8Array): Promise<boolean> => ipcRenderer.invoke('autosave:write', data),
    read: (): Promise<{ exists: boolean; data?: Uint8Array }> => ipcRenderer.invoke('autosave:read'),
  },
};

contextBridge.exposeInMainWorld('note3API', note3API);
