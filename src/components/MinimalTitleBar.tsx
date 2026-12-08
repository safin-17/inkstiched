import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  Download,
  FileDown,
  FilePlus2,
  FolderOpen,
  Maximize2,
  Minimize2,
  Minus,
  Save,
  SaveAll,
  Square,
  X,
} from 'lucide-react';
import { AppLogo } from './AppLogo';

export interface RecentNoteFile {
  title: string;
  filePath: string;
  savedAt: number;
}

interface MinimalTitleBarProps {
  title: string;
  isDirty: boolean;
  currentFilePath: string | null;
  recentFiles: RecentNoteFile[];
  menuOpen: boolean;
  onSetMenuOpen: (open: boolean) => void;
  onRenameTitle: (title: string) => void;
  onSave: () => void;
  onSaveAs: () => void;
  onOpenNotebook: () => void;
  onOpenRecent: (filePath: string) => void;
  onExportPdf: () => void;
  onExportPng: () => void;
  onNewNotebook: () => void;
}

export const MinimalTitleBar: React.FC<MinimalTitleBarProps> = ({
  title,
  isDirty,
  currentFilePath,
  recentFiles,
  menuOpen,
  onSetMenuOpen,
  onRenameTitle,
  onSave,
  onSaveAs,
  onOpenNotebook,
  onOpenRecent,
  onExportPdf,
  onExportPng,
  onNewNotebook,
}) => {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(title);

  const handleMin = () => window.note3API?.windowControls.minimize();
  const handleMax = () => window.note3API?.windowControls.toggleMaximize();
  const handleFull = async () => {
    const next = await window.note3API?.windowControls.toggleFullscreen();
    if (typeof next === 'boolean') setIsFullscreen(next);
  };
  const handleClose = () => window.note3API?.windowControls.close();

  const commitTitle = () => {
    setEditingTitle(false);
    const trimmed = draftTitle.trim();
    if (trimmed && trimmed !== title) {
      onRenameTitle(trimmed);
    }
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-40 flex h-11 items-center justify-between px-3">
      {/* Left: App Logo + Editable Title + Direct Save Pill + File Menu */}
      <div className="pointer-events-auto relative flex items-center gap-1.5">
        <div
          className="n3-pill flex items-center gap-2 rounded-full py-1 pl-2 pr-1.5 text-[11px] font-medium tracking-wide text-white/90"
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        >
          <AppLogo className="h-4 w-4 shrink-0" />

          {editingTitle ? (
            <input
              autoFocus
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitTitle();
                if (e.key === 'Escape') setEditingTitle(false);
              }}
              className="w-36 rounded bg-white/15 px-1.5 py-0.5 text-[11px] text-white outline-none"
            />
          ) : (
            <button
              onClick={() => {
                setDraftTitle(title);
                setEditingTitle(true);
              }}
              title={currentFilePath ? `${currentFilePath} (Click to rename)` : 'Click to rename note'}
              className="flex max-w-[180px] items-center gap-1.5 truncate rounded-full px-1.5 py-0.5 text-left hover:bg-white/10"
            >
              <span className="truncate">{title}</span>
              {isDirty && (
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400"
                  title="Unsaved changes"
                />
              )}
            </button>
          )}

          <div className="h-3.5 w-px bg-white/15" />

          {/* Direct Save Button */}
          <button
            onClick={onSave}
            title="Save Note (Ctrl+S)"
            className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium transition ${
              isDirty
                ? 'bg-blue-600 text-white hover:bg-blue-500'
                : 'bg-white/10 text-white/85 hover:bg-white/20'
            }`}
          >
            {isDirty ? <Save className="h-3 w-3" /> : <Check className="h-3 w-3 text-emerald-400" />}
            <span>{isDirty ? 'Save' : 'Saved'}</span>
          </button>

          {/* Notes File Menu Trigger */}
          <button
            onClick={() => onSetMenuOpen(!menuOpen)}
            title="Notes File Menu (Save As, Open, Export)"
            className="flex h-5 w-5 items-center justify-center rounded-full text-white/70 hover:bg-white/15 hover:text-white"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* High-contrast File Menu Popover */}
        {menuOpen && (
          <div
            className="n3-popover absolute left-0 top-10 z-50 w-64 rounded-2xl p-2 text-xs text-white"
            style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
          >
            <button
              onClick={() => {
                onSave();
                onSetMenuOpen(false);
              }}
              className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 hover:bg-white/10"
            >
              <span className="flex items-center gap-2">
                <Save className="h-3.5 w-3.5 text-blue-400" />
                Save
              </span>
              <span className="text-[10px] text-white/45">Ctrl+S</span>
            </button>

            <button
              onClick={() => {
                onSaveAs();
                onSetMenuOpen(false);
              }}
              className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 hover:bg-white/10"
            >
              <span className="flex items-center gap-2">
                <SaveAll className="h-3.5 w-3.5 text-sky-400" />
                Save As...
              </span>
              <span className="text-[10px] text-white/45">Ctrl+Shift+S</span>
            </button>

            <button
              onClick={() => {
                onOpenNotebook();
                onSetMenuOpen(false);
              }}
              className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 hover:bg-white/10"
            >
              <span className="flex items-center gap-2">
                <FolderOpen className="h-3.5 w-3.5 text-amber-400" />
                Open Saved Note...
              </span>
              <span className="text-[10px] text-white/45">Ctrl+Shift+O</span>
            </button>

            <div className="my-1.5 border-t border-white/10" />

            <button
              onClick={() => {
                onExportPdf();
                onSetMenuOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 hover:bg-white/10"
            >
              <FileDown className="h-3.5 w-3.5 text-emerald-400" />
              <span>Export as PDF</span>
            </button>

            <button
              onClick={() => {
                onExportPng();
                onSetMenuOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 hover:bg-white/10"
            >
              <Download className="h-3.5 w-3.5 text-purple-400" />
              <span>Export Page as PNG</span>
            </button>

            <div className="my-1.5 border-t border-white/10" />

            <button
              onClick={() => {
                onNewNotebook();
                onSetMenuOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 hover:bg-white/10"
            >
              <FilePlus2 className="h-3.5 w-3.5 text-white/75" />
              <span>New Notebook</span>
            </button>

            {recentFiles.length > 0 && (
              <>
                <div className="my-1.5 border-t border-white/10" />
                <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-white/45">
                  Recent Saved Notes
                </div>
                {recentFiles.map((rf) => (
                  <button
                    key={rf.filePath}
                    onClick={() => {
                      onOpenRecent(rf.filePath);
                      onSetMenuOpen(false);
                    }}
                    title={rf.filePath}
                    className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left hover:bg-white/10"
                  >
                    <span className="truncate text-white/85">{rf.title}</span>
                  </button>
                ))}
              </>
            )}
          </div>
        )}
      </div>

      {/* Center transparent drag strip */}
      <div
        className="pointer-events-auto h-full flex-1"
        style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
      />

      {/* Right: Minimal floating window controls */}
      <div
        className="n3-pill pointer-events-auto flex items-center gap-1 rounded-full p-1"
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
      >
        <button
          onClick={handleFull}
          title="Toggle Fullscreen (F11)"
          className="flex h-6 w-6 items-center justify-center rounded-full text-white/75 transition hover:bg-white/15 hover:text-white"
        >
          {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>
        <button
          onClick={handleMin}
          title="Minimize"
          className="flex h-6 w-6 items-center justify-center rounded-full text-white/75 transition hover:bg-white/15 hover:text-white"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={handleMax}
          title="Maximize / Restore"
          className="flex h-6 w-6 items-center justify-center rounded-full text-white/75 transition hover:bg-white/15 hover:text-white"
        >
          <Square className="h-3 w-3" />
        </button>
        <button
          onClick={handleClose}
          title="Close"
          className="flex h-6 w-6 items-center justify-center rounded-full text-white/75 transition hover:bg-red-500/85 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
