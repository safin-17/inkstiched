/// <reference types="vite/client" />

declare module '*.mjs?url' {
  const src: string;
  export default src;
}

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

export interface Note3ElectronAPI {
  windowControls: {
    minimize: () => Promise<void>;
    toggleMaximize: () => Promise<boolean>;
    toggleFullscreen: () => Promise<boolean>;
    close: () => Promise<void>;
    isMaximized: () => Promise<boolean>;
  };
  openImportDialog: () => Promise<OpenedFileResult>;
  openNotebookDialog: () => Promise<OpenedFileResult>;
  saveDialog: (options: {
    title: string;
    defaultPath: string;
    filters: { name: string; extensions: string[] }[];
  }) => Promise<SaveFileResult>;
  readFileBytes: (filePath: string) => Promise<{ name: string; ext: string; data: Uint8Array }>;
  writeFileBytes: (filePath: string, data: Uint8Array) => Promise<boolean>;
  convertPptxToPdf: (
    filePath: string
  ) => Promise<{ ok: boolean; pdfBytes?: Uint8Array; error?: string }>;
  convertPptxBytesToPdf: (
    fileName: string,
    bytes: Uint8Array
  ) => Promise<{ ok: boolean; pdfBytes?: Uint8Array; error?: string }>;
  autosave: {
    write: (data: Uint8Array) => Promise<boolean>;
    read: () => Promise<{ exists: boolean; data?: Uint8Array }>;
  };
}

declare global {
  interface Window {
    note3API?: Note3ElectronAPI;
  }
}

export {};
