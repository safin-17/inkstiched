import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CanvasStage } from './components/CanvasStage';
import { CornerHUD } from './components/CornerHUD';
import { FloatingDock, type DockPopover } from './components/FloatingDock';
import { InteractiveOverlays } from './components/InteractiveOverlays';
import { MinimalTitleBar, type RecentNoteFile } from './components/MinimalTitleBar';
import { PageOverviewDrawer } from './components/PageOverviewDrawer';
import {
  exportPagesToPdfBytes,
  exportPageToPngBytes,
  packNotebookFile,
  unpackNotebookFile,
} from './exporters/exportService';
import { registerPdfSource } from './importers/pdfImporter';
import { importPptxDocument } from './importers/pptxImporter';
import { hasSelection, useNotebookStore } from './store/useNotebookStore';

const RECENT_STORAGE_KEY = 'note3_recent_files';

function loadRecentFiles(): RecentNoteFile[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const { state, activePage, canUndo, canRedo, dispatch, showToast } = useNotebookStore();
  const [openPopover, setOpenPopover] = useState<DockPopover>(null);
  const [fileMenuOpen, setFileMenuOpen] = useState(false);
  const [recentFiles, setRecentFiles] = useState<RecentNoteFile[]>(loadRecentFiles);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const autosaveRestoredRef = useRef(false);

  const pushRecentFile = useCallback((filePath: string, title: string) => {
    setRecentFiles((prev) => {
      const next = [
        { title, filePath, savedAt: Date.now() },
        ...prev.filter((r) => r.filePath !== filePath),
      ].slice(0, 5);
      try {
        localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  // Startup auto-save recovery
  useEffect(() => {
    if (autosaveRestoredRef.current) return;
    autosaveRestoredRef.current = true;
    const api = window.note3API;
    if (!api?.autosave) return;

    api.autosave
      .read()
      .then(async (res) => {
        if (res.exists && res.data && res.data.byteLength > 0) {
          const manifest = await unpackNotebookFile(res.data);
          const hasContent = manifest.pages.some(
            (p) =>
              p.strokes.length > 0 ||
              (p.shapes?.length ?? 0) > 0 ||
              (p.texts?.length ?? 0) > 0 ||
              (p.stickies?.length ?? 0) > 0 ||
              p.images.length > 0 ||
              Boolean(p.pdfRef) ||
              Boolean(p.fallbackSlide)
          );
          if (hasContent) {
            dispatch({
              type: 'LOAD_NOTEBOOK',
              title: manifest.title,
              pages: manifest.pages,
              activePageIndex: manifest.activePageIndex,
            });
            showToast('Restored previous session');
          }
        }
      })
      .catch(() => {});
  }, [dispatch, showToast]);

  // Debounced auto-save (every 2.5s after changes)
  useEffect(() => {
    const api = window.note3API;
    if (!api?.autosave) return;
    const timer = setTimeout(async () => {
      try {
        const bytes = await packNotebookFile(state.title, state.pages, state.activePageIndex);
        if (bytes.byteLength < 25 * 1024 * 1024) {
          await api.autosave.write(bytes);
        }
      } catch {
        // Ignore silent autosave errors
      }
    }, 2500);
    return () => clearTimeout(timer);
  }, [state.title, state.pages, state.activePageIndex]);

  const insertImageBytes = useCallback(
    async (name: string, mime: string, bytes: Uint8Array) => {
      const blob = new Blob([bytes as unknown as BlobPart], { type: mime });
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.readAsDataURL(blob);
      });
      const dims = await new Promise<{ w: number; h: number }>((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
        img.onerror = () => resolve({ w: 600, h: 400 });
        img.src = dataUrl;
      });
      const maxW = activePage.width * 0.65;
      const scale = Math.min(1, maxW / dims.w);
      const w = Math.round(dims.w * scale);
      const h = Math.round(dims.h * scale);
      dispatch({
        type: 'ADD_IMAGE_ITEM',
        item: {
          id: `img-${Date.now()}`,
          dataUrl,
          x: Math.round((activePage.width - w) / 2),
          y: Math.round((activePage.height - h) / 2),
          width: w,
          height: h,
        },
      });
      showToast(`Inserted ${name}`);
    },
    [activePage, dispatch, showToast]
  );

  const processImportedBytes = useCallback(
    async (name: string, ext: string, bytes: Uint8Array, filePath?: string) => {
      const lowerExt = ext.toLowerCase();
      const sourceId = `src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      try {
        if (lowerExt === '.pdf') {
          showToast(`Importing ${name}...`);
          const pages = await registerPdfSource(sourceId, bytes);
          dispatch({
            type: 'INSERT_PAGES',
            pages,
            title: name.replace(/\.pdf$/i, ''),
          });
          showToast(`Imported ${pages.length} PDF page${pages.length === 1 ? '' : 's'}`);
        } else if (lowerExt === '.pptx' || lowerExt === '.ppt') {
          showToast(`Converting ${name}...`);
          const { pages, usedFallback } = await importPptxDocument({
            sourceId,
            fileName: name,
            filePath,
            bytes,
          });
          dispatch({
            type: 'INSERT_PAGES',
            pages,
            title: name.replace(/\.(pptx|ppt)$/i, ''),
          });
          showToast(
            usedFallback
              ? `Imported ${pages.length} slides (built-in renderer)`
              : `Imported ${pages.length} slides via PowerPoint`
          );
        } else if (['.png', '.jpg', '.jpeg', '.webp'].includes(lowerExt)) {
          const mime =
            lowerExt === '.png'
              ? 'image/png'
              : lowerExt === '.webp'
                ? 'image/webp'
                : 'image/jpeg';
          await insertImageBytes(name, mime, bytes);
        } else if (lowerExt === '.note3') {
          const manifest = await unpackNotebookFile(bytes);
          dispatch({
            type: 'LOAD_NOTEBOOK',
            title: manifest.title,
            pages: manifest.pages,
            activePageIndex: manifest.activePageIndex,
            filePath: filePath ?? null,
          });
          if (filePath) pushRecentFile(filePath, manifest.title);
          showToast(`Opened ${name}`);
        }
      } catch (err) {
        showToast(`Import failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    },
    [dispatch, insertImageBytes, pushRecentFile, showToast]
  );

  const handleImportDialog = useCallback(async () => {
    if (window.note3API) {
      const res = await window.note3API.openImportDialog();
      if (!res.canceled && res.data && res.name && res.ext) {
        await processImportedBytes(res.name, res.ext, res.data, res.filePath);
      }
      return;
    }

    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.pdf,.pptx,.ppt,.png,.jpg,.jpeg,.webp,.note3';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      const bytes = new Uint8Array(await file.arrayBuffer());
      const ext = '.' + (file.name.split('.').pop() || '');
      await processImportedBytes(file.name, ext, bytes);
    };
    input.click();
  }, [processImportedBytes]);

  const handleSaveNotebook = useCallback(
    async (forceSaveAs = false) => {
      try {
        const bytes = await packNotebookFile(state.title, state.pages, state.activePageIndex);
        if (window.note3API) {
          if (!forceSaveAs && state.currentFilePath) {
            await window.note3API.writeFileBytes(state.currentFilePath, bytes);
            dispatch({ type: 'MARK_SAVED', filePath: state.currentFilePath });
            pushRecentFile(state.currentFilePath, state.title);
            showToast('Saved');
            return;
          }
          const res = await window.note3API.saveDialog({
            title: forceSaveAs ? 'Save Note As' : 'Save Inkstiched Notebook',
            defaultPath: `${state.title}.note3`,
            filters: [{ name: 'Inkstiched Notebook', extensions: ['note3'] }],
          });
          if (!res.canceled && res.filePath) {
            await window.note3API.writeFileBytes(res.filePath, bytes);
            const baseName = res.filePath.split(/[/\\]/).pop()?.replace(/\.note3$/i, '') || state.title;
            dispatch({ type: 'MARK_SAVED', filePath: res.filePath, title: baseName });
            pushRecentFile(res.filePath, baseName);
            showToast(`Saved ${baseName}.note3`);
          }
          return;
        }

        // Browser fallback download
        const blob = new Blob([bytes as unknown as BlobPart], { type: 'application/zip' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${state.title}.note3`;
        a.click();
        URL.revokeObjectURL(url);
        showToast(`Downloaded ${state.title}.note3`);
      } catch (err) {
        showToast(`Save failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    },
    [state.title, state.pages, state.activePageIndex, state.currentFilePath, dispatch, pushRecentFile, showToast]
  );

  const handleOpenNotebook = useCallback(async () => {
    if (!window.note3API) return;
    const res = await window.note3API.openNotebookDialog();
    if (!res.canceled && res.data && res.name) {
      await processImportedBytes(res.name, '.note3', res.data, res.filePath);
    }
  }, [processImportedBytes]);

  const handleOpenRecentFile = useCallback(
    async (filePath: string) => {
      if (!window.note3API) return;
      try {
        const res = await window.note3API.readFileBytes(filePath);
        await processImportedBytes(res.name, '.note3', res.data, filePath);
      } catch {
        setRecentFiles((prev) => {
          const next = prev.filter((r) => r.filePath !== filePath);
          try {
            localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
          } catch {}
          return next;
        });
        showToast('File not found (removed from recent list)');
      }
    },
    [processImportedBytes, showToast]
  );

  const handleExportPdf = useCallback(async () => {
    try {
      showToast('Exporting annotated PDF...');
      const bytes = await exportPagesToPdfBytes(state.pages);
      if (window.note3API) {
        const res = await window.note3API.saveDialog({
          title: 'Export Annotated PDF',
          defaultPath: `${state.title}-annotated.pdf`,
          filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
        });
        if (!res.canceled && res.filePath) {
          await window.note3API.writeFileBytes(res.filePath, bytes);
          showToast('Exported PDF successfully');
        }
      }
    } catch (err) {
      showToast(`Export failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }, [state.pages, state.title, showToast]);

  const handleExportPng = useCallback(async () => {
    try {
      const bytes = await exportPageToPngBytes(activePage);
      if (window.note3API) {
        const res = await window.note3API.saveDialog({
          title: 'Export Page as PNG',
          defaultPath: `${state.title}-page-${state.activePageIndex + 1}.png`,
          filters: [{ name: 'PNG Image', extensions: ['png'] }],
        });
        if (!res.canceled && res.filePath) {
          await window.note3API.writeFileBytes(res.filePath, bytes);
          showToast('Exported PNG');
        }
      }
    } catch (err) {
      showToast(`PNG export failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }, [activePage, state.title, state.activePageIndex, showToast]);

  // Windows Clipboard image paste (screenshots, copied images)
  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      if (state.editingItem) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            const bytes = new Uint8Array(await blob.arrayBuffer());
            await insertImageBytes('Pasted Image', item.type, bytes);
            return;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [state.editingItem, insertImageBytes]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'TEXTAREA' || target?.tagName === 'INPUT' || state.editingItem !== null;

      if (e.ctrlKey && e.key.toLowerCase() === 'z' && !e.shiftKey && !isTyping) {
        e.preventDefault();
        dispatch({ type: 'UNDO' });
      } else if (
        ((e.ctrlKey && e.key.toLowerCase() === 'y') ||
          (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'z')) &&
        !isTyping
      ) {
        e.preventDefault();
        dispatch({ type: 'REDO' });
      } else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        handleOpenNotebook();
      } else if (e.ctrlKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        handleImportDialog();
      } else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveNotebook(true);
      } else if (e.ctrlKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveNotebook(false);
      } else if (e.ctrlKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setOverviewOpen(true);
      } else if (e.ctrlKey && e.key.toLowerCase() === 'c' && !isTyping) {
        if (hasSelection(state.selection)) {
          e.preventDefault();
          dispatch({ type: 'COPY_SELECTION' });
          showToast('Copied selection');
        }
      } else if (e.ctrlKey && e.key.toLowerCase() === 'x' && !isTyping) {
        if (hasSelection(state.selection)) {
          e.preventDefault();
          dispatch({ type: 'CUT_SELECTION' });
        }
      } else if (e.ctrlKey && e.key.toLowerCase() === 'v' && !isTyping) {
        if (state.clipboard) {
          e.preventDefault();
          dispatch({ type: 'PASTE_CLIPBOARD' });
        }
      } else if (e.ctrlKey && e.key.toLowerCase() === 'd' && !isTyping) {
        if (hasSelection(state.selection)) {
          e.preventDefault();
          dispatch({ type: 'DUPLICATE_SELECTION' });
        }
      } else if (e.key === 'F11') {
        e.preventDefault();
        window.note3API?.windowControls.toggleFullscreen();
      } else if (!e.ctrlKey && !e.altKey && !isTyping) {
        switch (e.key.toLowerCase()) {
          case 'b':
            dispatch({ type: 'SET_TOOL', tool: 'brush' });
            break;
          case 'e':
            dispatch({ type: 'SET_TOOL', tool: 'eraser-stroke' });
            break;
          case 'v':
            dispatch({ type: 'SET_TOOL', tool: 'select' });
            break;
          case 't':
            dispatch({ type: 'SET_TOOL', tool: 'text' });
            break;
          case 's':
            dispatch({ type: 'SET_TOOL', tool: 'shape' });
            break;
          case 'n':
            dispatch({ type: 'SET_TOOL', tool: 'sticky' });
            break;
          case 'r':
            dispatch({ type: 'SET_RULER', patch: { visible: !state.ruler.visible } });
            break;
          case 'l':
            dispatch({ type: 'SET_BRUSH', brush: 'laser' });
            break;
          case 'delete':
          case 'backspace':
            if (hasSelection(state.selection)) {
              dispatch({ type: 'REMOVE_ITEMS', selection: state.selection });
            }
            break;
          case 'pageup':
            dispatch({ type: 'SET_ACTIVE_PAGE', index: state.activePageIndex - 1 });
            break;
          case 'pagedown':
            dispatch({ type: 'SET_ACTIVE_PAGE', index: state.activePageIndex + 1 });
            break;
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    dispatch,
    handleImportDialog,
    handleOpenNotebook,
    handleSaveNotebook,
    state.selection,
    state.clipboard,
    state.editingItem,
    state.activePageIndex,
    state.ruler.visible,
    showToast,
  ]);

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const filePath = (file as File & { path?: string }).path;
    const ext = '.' + (file.name.split('.').pop() || '');
    const bytes = new Uint8Array(await file.arrayBuffer());
    await processImportedBytes(file.name, ext, bytes, filePath);
  };

  return (
    <div
      className="relative h-screen w-screen overflow-hidden bg-[#18191d] select-none"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={() => setIsDraggingOver(false)}
      onDrop={handleDrop}
    >
      <MinimalTitleBar
        title={state.title}
        isDirty={state.isDirty}
        currentFilePath={state.currentFilePath}
        recentFiles={recentFiles}
        menuOpen={fileMenuOpen}
        onSetMenuOpen={setFileMenuOpen}
        onRenameTitle={(title) => dispatch({ type: 'SET_TITLE', title })}
        onSave={() => handleSaveNotebook(false)}
        onSaveAs={() => handleSaveNotebook(true)}
        onOpenNotebook={handleOpenNotebook}
        onOpenRecent={handleOpenRecentFile}
        onExportPdf={handleExportPdf}
        onExportPng={handleExportPng}
        onNewNotebook={() => {
          dispatch({ type: 'NEW_NOTEBOOK' });
          showToast('New notebook');
        }}
      />

      {activePage && (
        <CanvasStage
          page={activePage}
          activeTool={state.activeTool}
          activeBrush={state.activeBrush}
          brushPresets={state.brushPresets}
          shapePreset={state.shapePreset}
          eraserSize={state.eraserSize}
          selection={state.selection}
          editingItem={state.editingItem}
          ruler={state.ruler}
          viewport={state.viewport}
          tabletSettings={state.tabletSettings}
          onViewportChange={(vp) => dispatch({ type: 'SET_VIEWPORT', viewport: vp })}
          onAddStroke={(stroke) => dispatch({ type: 'ADD_STROKE', stroke })}
          onAddShape={(shape) => dispatch({ type: 'ADD_SHAPE', shape })}
          onAddText={(item) => dispatch({ type: 'ADD_TEXT', item, editImmediately: true })}
          onAddSticky={(item) => dispatch({ type: 'ADD_STICKY', item, editImmediately: true })}
          onUpdateText={(id, patch, recordHistory) =>
            dispatch({ type: 'UPDATE_TEXT', id, patch, recordHistory })
          }
          onUpdateSticky={(id, patch, recordHistory) =>
            dispatch({ type: 'UPDATE_STICKY', id, patch, recordHistory })
          }
          onUpdateImage={(id, patch, recordHistory) =>
            dispatch({ type: 'UPDATE_IMAGE', id, patch, recordHistory })
          }
          onUpdateShape={(id, patch, recordHistory) =>
            dispatch({ type: 'UPDATE_SHAPE', id, patch, recordHistory })
          }
          onSetEditingItem={(item) => dispatch({ type: 'SET_EDITING_ITEM', item })}
          onRemoveItems={(selection) => dispatch({ type: 'REMOVE_ITEMS', selection })}
          onSetSelection={(selection) => dispatch({ type: 'SET_SELECTION', selection })}
          onTranslateSelection={(dx, dy) => dispatch({ type: 'TRANSLATE_SELECTION', dx, dy })}
          onCanvasPointerDown={() => {
            if (openPopover !== null) setOpenPopover(null);
            if (fileMenuOpen) setFileMenuOpen(false);
          }}
          onToast={showToast}
        />
      )}

      {activePage && (
        <InteractiveOverlays
          page={activePage}
          viewport={state.viewport}
          editingItem={state.editingItem}
          selection={state.selection}
          ruler={state.ruler}
          studyOverlay={state.studyOverlay}
          onUpdateText={(id, patch) =>
            dispatch({ type: 'UPDATE_TEXT', id, patch, recordHistory: false })
          }
          onUpdateSticky={(id, patch) =>
            dispatch({ type: 'UPDATE_STICKY', id, patch, recordHistory: false })
          }
          onCloseEditor={() => dispatch({ type: 'SET_EDITING_ITEM', item: null })}
          onDeleteSelection={(sel) => dispatch({ type: 'REMOVE_ITEMS', selection: sel })}
          onRecolorSelection={(color) => dispatch({ type: 'RECOLOR_SELECTION', color })}
          onDuplicateSelection={() => dispatch({ type: 'DUPLICATE_SELECTION' })}
          onUpdateRuler={(patch) => dispatch({ type: 'SET_RULER', patch })}
          onCloseStudyOverlay={() => dispatch({ type: 'SET_STUDY_OVERLAY', mode: 'none' })}
        />
      )}

      <FloatingDock
        activeTool={state.activeTool}
        activeBrush={state.activeBrush}
        brushPresets={state.brushPresets}
        shapePreset={state.shapePreset}
        eraserSize={state.eraserSize}
        boardTheme={activePage?.background ?? 'whiteboard'}
        pageBgColor={activePage?.bgColor}
        rulerVisible={state.ruler.visible}
        studyOverlay={state.studyOverlay}
        canUndo={canUndo}
        canRedo={canRedo}
        tabletSettings={state.tabletSettings}
        openPopover={openPopover}
        onSetOpenPopover={setOpenPopover}
        onSelectTool={(t) => dispatch({ type: 'SET_TOOL', tool: t })}
        onSelectBrush={(b) => dispatch({ type: 'SET_BRUSH', brush: b })}
        onUpdateBrushPreset={(b, patch) =>
          dispatch({ type: 'UPDATE_BRUSH_PRESET', brush: b, patch })
        }
        onUpdateShapePreset={(patch) => dispatch({ type: 'UPDATE_SHAPE_PRESET', patch })}
        onSetEraserSize={(size) => dispatch({ type: 'SET_ERASER_SIZE', size })}
        onClearPage={() => dispatch({ type: 'CLEAR_PAGE' })}
        onUndo={() => dispatch({ type: 'UNDO' })}
        onRedo={() => dispatch({ type: 'REDO' })}
        onImport={handleImportDialog}
        onSetBoardTheme={(theme) => dispatch({ type: 'SET_BOARD_THEME', theme })}
        onSetPageBgColor={(color, applyAll) =>
          dispatch({ type: 'SET_PAGE_BG_COLOR', color, applyAll })
        }
        onToggleRuler={() =>
          dispatch({ type: 'SET_RULER', patch: { visible: !state.ruler.visible } })
        }
        onSetStudyOverlay={(mode) => dispatch({ type: 'SET_STUDY_OVERLAY', mode })}
        onNewNotebook={() => {
          dispatch({ type: 'NEW_NOTEBOOK' });
          showToast('New notebook');
        }}
        onSaveNotebook={handleSaveNotebook}
        onOpenNotebook={handleOpenNotebook}
        onExportPdf={handleExportPdf}
        onExportPng={handleExportPng}
        onUpdateTabletSettings={(patch) => dispatch({ type: 'UPDATE_TABLET_SETTINGS', patch })}
      />

      <CornerHUD
        pageIndex={state.activePageIndex}
        pageCount={state.pages.length}
        viewport={state.viewport}
        onPrevPage={() =>
          dispatch({ type: 'SET_ACTIVE_PAGE', index: state.activePageIndex - 1 })
        }
        onNextPage={() =>
          dispatch({ type: 'SET_ACTIVE_PAGE', index: state.activePageIndex + 1 })
        }
        onAddPage={() => dispatch({ type: 'ADD_BLANK_PAGE' })}
        onToggleOverview={() => setOverviewOpen((v) => !v)}
        onZoomChange={(scale) =>
          dispatch({ type: 'SET_VIEWPORT', viewport: { ...state.viewport, scale } })
        }
        onFitPage={() => {
          const rect = document.body.getBoundingClientRect();
          const s = Math.min(
            (rect.width - 72) / activePage.width,
            (rect.height - 96) / activePage.height,
            1.35
          );
          const scale = Math.max(0.25, s);
          dispatch({
            type: 'SET_VIEWPORT',
            viewport: {
              scale,
              x: (rect.width - activePage.width * scale) / 2,
              y: (rect.height - activePage.height * scale) / 2 - 12,
            },
          });
        }}
      />

      <PageOverviewDrawer
        open={overviewOpen}
        pages={state.pages}
        activePageIndex={state.activePageIndex}
        onClose={() => setOverviewOpen(false)}
        onSelectPage={(idx) => dispatch({ type: 'SET_ACTIVE_PAGE', index: idx })}
        onDuplicatePage={(idx) => dispatch({ type: 'DUPLICATE_PAGE', index: idx })}
        onDeletePage={(idx) => dispatch({ type: 'DELETE_PAGE', index: idx })}
        onToggleBookmark={(idx) => dispatch({ type: 'TOGGLE_PAGE_BOOKMARK', index: idx })}
        onRenamePage={(idx, title) => dispatch({ type: 'RENAME_PAGE', index: idx, title })}
        onMovePage={(fromIndex, toIndex) => dispatch({ type: 'MOVE_PAGE', fromIndex, toIndex })}
      />

      {state.statusToast && (
        <div className="pointer-events-none fixed left-1/2 top-12 z-50 -translate-x-1/2 rounded-full border border-white/15 bg-black/75 px-4 py-1.5 text-xs font-medium text-white shadow-xl backdrop-blur-xl">
          {state.statusToast}
        </div>
      )}

      {isDraggingOver && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-blue-600/20 backdrop-blur-sm">
          <div className="rounded-2xl border-2 border-dashed border-blue-400 bg-[#18191d]/90 px-8 py-5 text-sm font-medium text-white shadow-2xl">
            Drop PDF, PowerPoint (.pptx), Image, or .note3 file
          </div>
        </div>
      )}
    </div>
  );
}
