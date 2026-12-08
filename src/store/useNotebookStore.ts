import { useCallback, useReducer } from 'react';
import { NOTE3_BRUSH_PRESETS } from '../engine/brushes';
import type {
  ActiveTool,
  BoardTheme,
  BrushPreset,
  BrushType,
  DocumentPage,
  PageImageItem,
  PageShapeItem,
  PageStickyItem,
  PageTextItem,
  RulerState,
  SelectionRef,
  ShapePreset,
  Stroke,
  StudyOverlayMode,
  TabletSettings,
  ViewportTransform,
} from '../types/note3';

export interface PageSnapshot {
  strokes: Stroke[];
  shapes: PageShapeItem[];
  texts: PageTextItem[];
  stickies: PageStickyItem[];
  images: PageImageItem[];
}

interface PageHistory {
  past: PageSnapshot[];
  future: PageSnapshot[];
}

export interface ClipboardData {
  strokes: Stroke[];
  shapes: PageShapeItem[];
  texts: PageTextItem[];
  stickies: PageStickyItem[];
  images: PageImageItem[];
}

export const EMPTY_SELECTION: SelectionRef = {
  strokeIds: [],
  shapeIds: [],
  textIds: [],
  stickyIds: [],
  imageIds: [],
};

export function hasSelection(sel: SelectionRef): boolean {
  return (
    sel.strokeIds.length > 0 ||
    sel.shapeIds.length > 0 ||
    sel.textIds.length > 0 ||
    sel.stickyIds.length > 0 ||
    sel.imageIds.length > 0
  );
}

export interface NotebookState {
  title: string;
  currentFilePath: string | null;
  isDirty: boolean;
  pages: DocumentPage[];
  activePageIndex: number;
  historyByPage: Record<string, PageHistory>;
  activeTool: ActiveTool;
  activeBrush: BrushType;
  brushPresets: Record<BrushType, BrushPreset>;
  shapePreset: ShapePreset;
  eraserSize: number;
  selection: SelectionRef;
  editingItem: { kind: 'text' | 'sticky'; id: string } | null;
  clipboard: ClipboardData | null;
  ruler: RulerState;
  studyOverlay: StudyOverlayMode;
  viewport: ViewportTransform;
  tabletSettings: TabletSettings;
  statusToast: string | null;
}

export function createBlankPage(background: BoardTheme = 'whiteboard'): DocumentPage {
  return {
    id: `page-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    width: 1280,
    height: 720,
    background,
    strokes: [],
    shapes: [],
    texts: [],
    stickies: [],
    images: [],
  };
}

function takeSnapshot(page: DocumentPage): PageSnapshot {
  return {
    strokes: page.strokes,
    shapes: page.shapes,
    texts: page.texts,
    stickies: page.stickies,
    images: page.images,
  };
}

function applySnapshot(page: DocumentPage, snap: PageSnapshot): DocumentPage {
  return {
    ...page,
    strokes: snap.strokes,
    shapes: snap.shapes,
    texts: snap.texts,
    stickies: snap.stickies,
    images: snap.images,
  };
}

function pushHistory(
  historyByPage: Record<string, PageHistory>,
  page: DocumentPage
): Record<string, PageHistory> {
  const existing = historyByPage[page.id] ?? { past: [], future: [] };
  const nextPast = [...existing.past.slice(-39), takeSnapshot(page)];
  return {
    ...historyByPage,
    [page.id]: { past: nextPast, future: [] },
  };
}

const initialPage = createBlankPage('whiteboard');

export const initialNotebookState: NotebookState = {
  title: 'Untitled Note',
  currentFilePath: null,
  isDirty: false,
  pages: [initialPage],
  activePageIndex: 0,
  historyByPage: {},
  activeTool: 'brush',
  activeBrush: 'soft-pen',
  brushPresets: structuredClone(NOTE3_BRUSH_PRESETS),
  shapePreset: {
    kind: 'rect',
    color: '#2563eb',
    strokeWidth: 3,
    dashed: false,
    filled: false,
  },
  eraserSize: 22,
  selection: EMPTY_SELECTION,
  editingItem: null,
  clipboard: null,
  ruler: {
    visible: false,
    x: 640,
    y: 360,
    angleDeg: 0,
    length: 560,
  },
  studyOverlay: 'none',
  viewport: { x: 0, y: 0, scale: 1 },
  tabletSettings: {
    smoothingStrength: 0.45,
    pressureSensitivity: 1.0,
    palmRejection: true,
    tailEraserEnabled: true,
    predictionEnabled: true,
    cursorStyle: 'dot',
  },
  statusToast: null,
};

export function isColorDark(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum < 0.45;
}

export type NotebookAction =
  | { type: 'SET_TOOL'; tool: ActiveTool }
  | { type: 'SET_BRUSH'; brush: BrushType }
  | { type: 'UPDATE_BRUSH_PRESET'; brush: BrushType; patch: Partial<BrushPreset> }
  | { type: 'UPDATE_SHAPE_PRESET'; patch: Partial<ShapePreset> }
  | { type: 'SET_ERASER_SIZE'; size: number }
  | { type: 'ADD_STROKE'; stroke: Stroke }
  | { type: 'ADD_SHAPE'; shape: PageShapeItem }
  | { type: 'ADD_TEXT'; item: PageTextItem; editImmediately?: boolean }
  | { type: 'UPDATE_TEXT'; id: string; patch: Partial<PageTextItem>; recordHistory?: boolean }
  | { type: 'ADD_STICKY'; item: PageStickyItem; editImmediately?: boolean }
  | { type: 'UPDATE_STICKY'; id: string; patch: Partial<PageStickyItem>; recordHistory?: boolean }
  | { type: 'UPDATE_IMAGE'; id: string; patch: Partial<PageImageItem>; recordHistory?: boolean }
  | { type: 'UPDATE_SHAPE'; id: string; patch: Partial<PageShapeItem>; recordHistory?: boolean }
  | { type: 'SET_EDITING_ITEM'; item: { kind: 'text' | 'sticky'; id: string } | null }
  | { type: 'REMOVE_ITEMS'; selection: Partial<SelectionRef> }
  | { type: 'SET_SELECTION'; selection: SelectionRef }
  | { type: 'TRANSLATE_SELECTION'; dx: number; dy: number }
  | { type: 'RECOLOR_SELECTION'; color: string }
  | { type: 'COPY_SELECTION' }
  | { type: 'CUT_SELECTION' }
  | { type: 'PASTE_CLIPBOARD' }
  | { type: 'DUPLICATE_SELECTION' }
  | { type: 'CLEAR_PAGE' }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'SET_BOARD_THEME'; theme: BoardTheme }
  | { type: 'SET_PAGE_BG_COLOR'; color: string; applyAll?: boolean }
  | { type: 'ADD_BLANK_PAGE'; afterIndex?: number }
  | { type: 'INSERT_PAGES'; pages: DocumentPage[]; title?: string }
  | { type: 'ADD_IMAGE_ITEM'; item: PageImageItem }
  | { type: 'SET_ACTIVE_PAGE'; index: number }
  | { type: 'DELETE_PAGE'; index: number }
  | { type: 'DUPLICATE_PAGE'; index: number }
  | { type: 'TOGGLE_PAGE_BOOKMARK'; index: number }
  | { type: 'RENAME_PAGE'; index: number; title: string }
  | { type: 'MOVE_PAGE'; fromIndex: number; toIndex: number }
  | { type: 'NEW_NOTEBOOK' }
  | { type: 'SET_TITLE'; title: string }
  | { type: 'MARK_SAVED'; filePath: string; title?: string }
  | {
      type: 'LOAD_NOTEBOOK';
      title: string;
      pages: DocumentPage[];
      activePageIndex: number;
      filePath?: string | null;
    }
  | { type: 'SET_RULER'; patch: Partial<RulerState> }
  | { type: 'SET_STUDY_OVERLAY'; mode: StudyOverlayMode }
  | { type: 'SET_VIEWPORT'; viewport: ViewportTransform }
  | { type: 'UPDATE_TABLET_SETTINGS'; patch: Partial<TabletSettings> }
  | { type: 'SET_TOAST'; message: string | null };

export function notebookReducer(state: NotebookState, action: NotebookAction): NotebookState {
  const activePage = state.pages[state.activePageIndex];

  switch (action.type) {
    case 'SET_TOOL':
      return { ...state, activeTool: action.tool, selection: EMPTY_SELECTION, editingItem: null };

    case 'SET_BRUSH':
      return {
        ...state,
        activeTool: 'brush',
        activeBrush: action.brush,
        selection: EMPTY_SELECTION,
        editingItem: null,
      };

    case 'UPDATE_BRUSH_PRESET':
      return {
        ...state,
        brushPresets: {
          ...state.brushPresets,
          [action.brush]: { ...state.brushPresets[action.brush], ...action.patch },
        },
      };

    case 'UPDATE_SHAPE_PRESET':
      return {
        ...state,
        shapePreset: { ...state.shapePreset, ...action.patch },
      };

    case 'SET_ERASER_SIZE':
      return { ...state, eraserSize: action.size };

    case 'ADD_STROKE': {
      if (!activePage) return state;
      const nextHistory = pushHistory(state.historyByPage, activePage);
      const nextPages = state.pages.map((p, i) =>
        i === state.activePageIndex ? { ...p, strokes: [...p.strokes, action.stroke] } : p
      );
      return { ...state, pages: nextPages, historyByPage: nextHistory, isDirty: true };
    }

    case 'ADD_SHAPE': {
      if (!activePage) return state;
      const nextHistory = pushHistory(state.historyByPage, activePage);
      const nextPages = state.pages.map((p, i) =>
        i === state.activePageIndex ? { ...p, shapes: [...p.shapes, action.shape] } : p
      );
      return { ...state, pages: nextPages, historyByPage: nextHistory, isDirty: true };
    }

    case 'ADD_TEXT': {
      if (!activePage) return state;
      const nextHistory = pushHistory(state.historyByPage, activePage);
      const nextPages = state.pages.map((p, i) =>
        i === state.activePageIndex ? { ...p, texts: [...p.texts, action.item] } : p
      );
      return {
        ...state,
        pages: nextPages,
        historyByPage: nextHistory,
        isDirty: true,
        editingItem: action.editImmediately ? { kind: 'text', id: action.item.id } : state.editingItem,
      };
    }

    case 'UPDATE_TEXT': {
      if (!activePage) return state;
      const nextHistory = action.recordHistory
        ? pushHistory(state.historyByPage, activePage)
        : state.historyByPage;
      const nextPages = state.pages.map((p, i) =>
        i === state.activePageIndex
          ? {
              ...p,
              texts: p.texts.map((t) => (t.id === action.id ? { ...t, ...action.patch } : t)),
            }
          : p
      );
      return { ...state, pages: nextPages, historyByPage: nextHistory, isDirty: true };
    }

    case 'ADD_STICKY': {
      if (!activePage) return state;
      const nextHistory = pushHistory(state.historyByPage, activePage);
      const nextPages = state.pages.map((p, i) =>
        i === state.activePageIndex ? { ...p, stickies: [...p.stickies, action.item] } : p
      );
      return {
        ...state,
        pages: nextPages,
        historyByPage: nextHistory,
        isDirty: true,
        editingItem: action.editImmediately
          ? { kind: 'sticky', id: action.item.id }
          : state.editingItem,
      };
    }

    case 'UPDATE_STICKY': {
      if (!activePage) return state;
      const nextHistory = action.recordHistory
        ? pushHistory(state.historyByPage, activePage)
        : state.historyByPage;
      const nextPages = state.pages.map((p, i) =>
        i === state.activePageIndex
          ? {
              ...p,
              stickies: p.stickies.map((s) =>
                s.id === action.id ? { ...s, ...action.patch } : s
              ),
            }
          : p
      );
      return { ...state, pages: nextPages, historyByPage: nextHistory, isDirty: true };
    }

    case 'UPDATE_IMAGE': {
      if (!activePage) return state;
      const nextHistory = action.recordHistory
        ? pushHistory(state.historyByPage, activePage)
        : state.historyByPage;
      const nextPages = state.pages.map((p, i) =>
        i === state.activePageIndex
          ? {
              ...p,
              images: p.images.map((im) =>
                im.id === action.id ? { ...im, ...action.patch } : im
              ),
            }
          : p
      );
      return { ...state, pages: nextPages, historyByPage: nextHistory, isDirty: true };
    }

    case 'UPDATE_SHAPE': {
      if (!activePage) return state;
      const nextHistory = action.recordHistory
        ? pushHistory(state.historyByPage, activePage)
        : state.historyByPage;
      const nextPages = state.pages.map((p, i) =>
        i === state.activePageIndex
          ? {
              ...p,
              shapes: p.shapes.map((sh) =>
                sh.id === action.id ? { ...sh, ...action.patch } : sh
              ),
            }
          : p
      );
      return { ...state, pages: nextPages, historyByPage: nextHistory, isDirty: true };
    }

    case 'SET_EDITING_ITEM':
      return { ...state, editingItem: action.item };

    case 'REMOVE_ITEMS': {
      if (!activePage) return state;
      const sSet = new Set(action.selection.strokeIds ?? []);
      const shSet = new Set(action.selection.shapeIds ?? []);
      const tSet = new Set(action.selection.textIds ?? []);
      const stSet = new Set(action.selection.stickyIds ?? []);
      const imSet = new Set(action.selection.imageIds ?? []);
      if (sSet.size + shSet.size + tSet.size + stSet.size + imSet.size === 0) return state;

      const nextHistory = pushHistory(state.historyByPage, activePage);
      const nextPages = state.pages.map((p, i) =>
        i === state.activePageIndex
          ? {
              ...p,
              strokes: p.strokes.filter((x) => !sSet.has(x.id)),
              shapes: p.shapes.filter((x) => !shSet.has(x.id)),
              texts: p.texts.filter((x) => !tSet.has(x.id)),
              stickies: p.stickies.filter((x) => !stSet.has(x.id)),
              images: p.images.filter((x) => !imSet.has(x.id)),
            }
          : p
      );

      const editingRemoved =
        state.editingItem &&
        ((state.editingItem.kind === 'text' && tSet.has(state.editingItem.id)) ||
          (state.editingItem.kind === 'sticky' && stSet.has(state.editingItem.id)));

      return {
        ...state,
        pages: nextPages,
        historyByPage: nextHistory,
        isDirty: true,
        editingItem: editingRemoved ? null : state.editingItem,
        selection: {
          strokeIds: state.selection.strokeIds.filter((id) => !sSet.has(id)),
          shapeIds: state.selection.shapeIds.filter((id) => !shSet.has(id)),
          textIds: state.selection.textIds.filter((id) => !tSet.has(id)),
          stickyIds: state.selection.stickyIds.filter((id) => !stSet.has(id)),
          imageIds: state.selection.imageIds.filter((id) => !imSet.has(id)),
        },
      };
    }

    case 'SET_SELECTION':
      return { ...state, selection: action.selection };

    case 'TRANSLATE_SELECTION': {
      if (!activePage || !hasSelection(state.selection)) return state;
      const sSet = new Set(state.selection.strokeIds);
      const shSet = new Set(state.selection.shapeIds);
      const tSet = new Set(state.selection.textIds);
      const stSet = new Set(state.selection.stickyIds);
      const imSet = new Set(state.selection.imageIds);

      const nextHistory = pushHistory(state.historyByPage, activePage);
      const nextPages = state.pages.map((p, i) => {
        if (i !== state.activePageIndex) return p;
        return {
          ...p,
          strokes: p.strokes.map((s) =>
            sSet.has(s.id)
              ? {
                  ...s,
                  points: s.points.map((pt) => ({
                    ...pt,
                    x: pt.x + action.dx,
                    y: pt.y + action.dy,
                  })),
                  bounds: {
                    minX: s.bounds.minX + action.dx,
                    minY: s.bounds.minY + action.dy,
                    maxX: s.bounds.maxX + action.dx,
                    maxY: s.bounds.maxY + action.dy,
                  },
                }
              : s
          ),
          shapes: p.shapes.map((sh) =>
            shSet.has(sh.id)
              ? {
                  ...sh,
                  x1: sh.x1 + action.dx,
                  y1: sh.y1 + action.dy,
                  x2: sh.x2 + action.dx,
                  y2: sh.y2 + action.dy,
                }
              : sh
          ),
          texts: p.texts.map((t) =>
            tSet.has(t.id) ? { ...t, x: t.x + action.dx, y: t.y + action.dy } : t
          ),
          stickies: p.stickies.map((st) =>
            stSet.has(st.id) ? { ...st, x: st.x + action.dx, y: st.y + action.dy } : st
          ),
          images: p.images.map((im) =>
            imSet.has(im.id) ? { ...im, x: im.x + action.dx, y: im.y + action.dy } : im
          ),
        };
      });
      return { ...state, pages: nextPages, historyByPage: nextHistory, isDirty: true };
    }

    case 'RECOLOR_SELECTION': {
      if (!activePage) return state;
      const sSet = new Set(state.selection.strokeIds);
      const shSet = new Set(state.selection.shapeIds);
      if (sSet.size + shSet.size === 0) return state;
      const nextHistory = pushHistory(state.historyByPage, activePage);
      const nextPages = state.pages.map((p, i) =>
        i === state.activePageIndex
          ? {
              ...p,
              strokes: p.strokes.map((s) => (sSet.has(s.id) ? { ...s, color: action.color } : s)),
              shapes: p.shapes.map((sh) =>
                shSet.has(sh.id) ? { ...sh, color: action.color } : sh
              ),
            }
          : p
      );
      return { ...state, pages: nextPages, historyByPage: nextHistory, isDirty: true };
    }

    case 'COPY_SELECTION': {
      if (!activePage || !hasSelection(state.selection)) return state;
      const sSet = new Set(state.selection.strokeIds);
      const shSet = new Set(state.selection.shapeIds);
      const tSet = new Set(state.selection.textIds);
      const stSet = new Set(state.selection.stickyIds);
      const imSet = new Set(state.selection.imageIds);
      return {
        ...state,
        clipboard: structuredClone({
          strokes: activePage.strokes.filter((x) => sSet.has(x.id)),
          shapes: activePage.shapes.filter((x) => shSet.has(x.id)),
          texts: activePage.texts.filter((x) => tSet.has(x.id)),
          stickies: activePage.stickies.filter((x) => stSet.has(x.id)),
          images: activePage.images.filter((x) => imSet.has(x.id)),
        }),
      };
    }

    case 'CUT_SELECTION': {
      const copied = notebookReducer(state, { type: 'COPY_SELECTION' });
      return notebookReducer(copied, { type: 'REMOVE_ITEMS', selection: state.selection });
    }

    case 'PASTE_CLIPBOARD': {
      if (!activePage || !state.clipboard) return state;
      const clip = state.clipboard;
      const offset = 28;
      const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      const newStrokes = clip.strokes.map((s) => ({
        ...structuredClone(s),
        id: `stroke-${uid()}`,
        points: s.points.map((pt) => ({ ...pt, x: pt.x + offset, y: pt.y + offset })),
        bounds: {
          minX: s.bounds.minX + offset,
          minY: s.bounds.minY + offset,
          maxX: s.bounds.maxX + offset,
          maxY: s.bounds.maxY + offset,
        },
      }));
      const newShapes = clip.shapes.map((sh) => ({
        ...sh,
        id: `shape-${uid()}`,
        x1: sh.x1 + offset,
        y1: sh.y1 + offset,
        x2: sh.x2 + offset,
        y2: sh.y2 + offset,
      }));
      const newTexts = clip.texts.map((t) => ({
        ...t,
        id: `text-${uid()}`,
        x: t.x + offset,
        y: t.y + offset,
      }));
      const newStickies = clip.stickies.map((st) => ({
        ...st,
        id: `sticky-${uid()}`,
        x: st.x + offset,
        y: st.y + offset,
      }));
      const newImages = clip.images.map((im) => ({
        ...im,
        id: `img-${uid()}`,
        x: im.x + offset,
        y: im.y + offset,
      }));

      const nextHistory = pushHistory(state.historyByPage, activePage);
      const nextPages = state.pages.map((p, i) =>
        i === state.activePageIndex
          ? {
              ...p,
              strokes: [...p.strokes, ...newStrokes],
              shapes: [...p.shapes, ...newShapes],
              texts: [...p.texts, ...newTexts],
              stickies: [...p.stickies, ...newStickies],
              images: [...p.images, ...newImages],
            }
          : p
      );

      return {
        ...state,
        pages: nextPages,
        historyByPage: nextHistory,
        isDirty: true,
        selection: {
          strokeIds: newStrokes.map((x) => x.id),
          shapeIds: newShapes.map((x) => x.id),
          textIds: newTexts.map((x) => x.id),
          stickyIds: newStickies.map((x) => x.id),
          imageIds: newImages.map((x) => x.id),
        },
      };
    }

    case 'DUPLICATE_SELECTION': {
      const copied = notebookReducer(state, { type: 'COPY_SELECTION' });
      return notebookReducer(copied, { type: 'PASTE_CLIPBOARD' });
    }

    case 'CLEAR_PAGE': {
      if (!activePage) return state;
      const isEmpty =
        activePage.strokes.length === 0 &&
        activePage.shapes.length === 0 &&
        activePage.texts.length === 0 &&
        activePage.stickies.length === 0;
      if (isEmpty) return state;
      const nextHistory = pushHistory(state.historyByPage, activePage);
      const nextPages = state.pages.map((p, i) =>
        i === state.activePageIndex
          ? { ...p, strokes: [], shapes: [], texts: [], stickies: [] }
          : p
      );
      return {
        ...state,
        pages: nextPages,
        historyByPage: nextHistory,
        isDirty: true,
        selection: EMPTY_SELECTION,
        editingItem: null,
      };
    }

    case 'UNDO': {
      if (!activePage) return state;
      const hist = state.historyByPage[activePage.id];
      if (!hist || hist.past.length === 0) return state;
      const previous = hist.past[hist.past.length - 1];
      const nextPast = hist.past.slice(0, -1);
      const nextFuture = [takeSnapshot(activePage), ...hist.future.slice(0, 39)];
      const nextPages = state.pages.map((p, i) =>
        i === state.activePageIndex ? applySnapshot(p, previous) : p
      );
      return {
        ...state,
        pages: nextPages,
        historyByPage: {
          ...state.historyByPage,
          [activePage.id]: { past: nextPast, future: nextFuture },
        },
        selection: EMPTY_SELECTION,
        editingItem: null,
      };
    }

    case 'REDO': {
      if (!activePage) return state;
      const hist = state.historyByPage[activePage.id];
      if (!hist || hist.future.length === 0) return state;
      const next = hist.future[0];
      const nextFuture = hist.future.slice(1);
      const nextPast = [...hist.past.slice(-39), takeSnapshot(activePage)];
      const nextPages = state.pages.map((p, i) =>
        i === state.activePageIndex ? applySnapshot(p, next) : p
      );
      return {
        ...state,
        pages: nextPages,
        historyByPage: {
          ...state.historyByPage,
          [activePage.id]: { past: nextPast, future: nextFuture },
        },
        selection: EMPTY_SELECTION,
        editingItem: null,
      };
    }

    case 'SET_BOARD_THEME': {
      if (!activePage) return state;
      const nextPages = state.pages.map((p, i) => {
        if (i !== state.activePageIndex) return p;
        const nextBgColor =
          action.theme === 'chalkboard'
            ? '#1e3a2f'
            : action.theme === 'dark'
              ? '#14161a'
              : action.theme === 'whiteboard'
                ? '#ffffff'
                : p.bgColor;
        return { ...p, background: action.theme, bgColor: nextBgColor };
      });
      const isDark =
        action.theme === 'chalkboard' ||
        action.theme === 'dark' ||
        (activePage.bgColor ? isColorDark(activePage.bgColor) : false);
      const currentPreset = state.brushPresets[state.activeBrush];
      let nextPresets = state.brushPresets;
      if (isDark && (currentPreset.color === '#0f172a' || currentPreset.color === '#1e293b')) {
        nextPresets = {
          ...state.brushPresets,
          [state.activeBrush]: { ...currentPreset, color: '#ffffff' },
        };
      } else if (!isDark && currentPreset.color === '#ffffff') {
        nextPresets = {
          ...state.brushPresets,
          [state.activeBrush]: { ...currentPreset, color: '#0f172a' },
        };
      }
      return { ...state, pages: nextPages, brushPresets: nextPresets, isDirty: true };
    }

    case 'SET_PAGE_BG_COLOR': {
      if (!activePage) return state;
      const isDark = isColorDark(action.color);
      const nextPages = state.pages.map((p, i) => {
        if (!action.applyAll && i !== state.activePageIndex) return p;
        const nextTheme =
          p.background === 'chalkboard' || p.background === 'dark' ? 'whiteboard' : p.background;
        return { ...p, background: nextTheme, bgColor: action.color };
      });
      const currentPreset = state.brushPresets[state.activeBrush];
      let nextPresets = state.brushPresets;
      if (isDark && (currentPreset.color === '#0f172a' || currentPreset.color === '#1e293b')) {
        nextPresets = {
          ...state.brushPresets,
          [state.activeBrush]: { ...currentPreset, color: '#ffffff' },
        };
      } else if (!isDark && currentPreset.color === '#ffffff') {
        nextPresets = {
          ...state.brushPresets,
          [state.activeBrush]: { ...currentPreset, color: '#0f172a' },
        };
      }
      return { ...state, pages: nextPages, brushPresets: nextPresets, isDirty: true };
    }

    case 'ADD_BLANK_PAGE': {
      const insertAt =
        action.afterIndex !== undefined ? action.afterIndex + 1 : state.activePageIndex + 1;
      const theme = activePage?.background ?? 'whiteboard';
      const newPage = createBlankPage(theme);
      const nextPages = [
        ...state.pages.slice(0, insertAt),
        newPage,
        ...state.pages.slice(insertAt),
      ];
      return {
        ...state,
        pages: nextPages,
        activePageIndex: insertAt,
        isDirty: true,
        selection: EMPTY_SELECTION,
        editingItem: null,
      };
    }

    case 'INSERT_PAGES': {
      if (action.pages.length === 0) return state;
      const normalized = action.pages.map((p) => ({
        ...p,
        shapes: p.shapes ?? [],
        texts: p.texts ?? [],
        stickies: p.stickies ?? [],
      }));
      const isSingleEmpty =
        state.pages.length === 1 &&
        state.pages[0].strokes.length === 0 &&
        state.pages[0].shapes.length === 0 &&
        state.pages[0].texts.length === 0 &&
        state.pages[0].stickies.length === 0 &&
        state.pages[0].images.length === 0 &&
        !state.pages[0].pdfRef &&
        !state.pages[0].fallbackSlide;

      if (isSingleEmpty) {
        return {
          ...state,
          title: action.title ?? state.title,
          pages: normalized,
          activePageIndex: 0,
          isDirty: true,
          selection: EMPTY_SELECTION,
          editingItem: null,
        };
      }

      const insertAt = state.activePageIndex + 1;
      const nextPages = [
        ...state.pages.slice(0, insertAt),
        ...normalized,
        ...state.pages.slice(insertAt),
      ];
      return {
        ...state,
        title: action.title ?? state.title,
        pages: nextPages,
        activePageIndex: insertAt,
        isDirty: true,
        selection: EMPTY_SELECTION,
        editingItem: null,
      };
    }

    case 'ADD_IMAGE_ITEM': {
      if (!activePage) return state;
      const nextHistory = pushHistory(state.historyByPage, activePage);
      const nextPages = state.pages.map((p, i) =>
        i === state.activePageIndex ? { ...p, images: [...p.images, action.item] } : p
      );
      return { ...state, pages: nextPages, historyByPage: nextHistory, isDirty: true };
    }

    case 'SET_ACTIVE_PAGE': {
      const idx = Math.max(0, Math.min(state.pages.length - 1, action.index));
      return { ...state, activePageIndex: idx, selection: EMPTY_SELECTION, editingItem: null };
    }

    case 'DELETE_PAGE': {
      if (state.pages.length <= 1) {
        return {
          ...state,
          pages: [createBlankPage(activePage?.background ?? 'whiteboard')],
          activePageIndex: 0,
          isDirty: true,
          selection: EMPTY_SELECTION,
          editingItem: null,
        };
      }
      const nextPages = state.pages.filter((_, i) => i !== action.index);
      const nextIndex = Math.min(state.activePageIndex, nextPages.length - 1);
      return {
        ...state,
        pages: nextPages,
        activePageIndex: nextIndex,
        isDirty: true,
        selection: EMPTY_SELECTION,
        editingItem: null,
      };
    }

    case 'DUPLICATE_PAGE': {
      const src = state.pages[action.index];
      if (!src) return state;
      const copy: DocumentPage = {
        ...structuredClone(src),
        id: `page-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      };
      const nextPages = [
        ...state.pages.slice(0, action.index + 1),
        copy,
        ...state.pages.slice(action.index + 1),
      ];
      return { ...state, pages: nextPages, activePageIndex: action.index + 1, isDirty: true };
    }

    case 'TOGGLE_PAGE_BOOKMARK': {
      const nextPages = state.pages.map((p, i) =>
        i === action.index ? { ...p, bookmarked: !p.bookmarked } : p
      );
      return { ...state, pages: nextPages, isDirty: true };
    }

    case 'RENAME_PAGE': {
      const nextPages = state.pages.map((p, i) =>
        i === action.index ? { ...p, title: action.title } : p
      );
      return { ...state, pages: nextPages, isDirty: true };
    }

    case 'MOVE_PAGE': {
      const { fromIndex, toIndex } = action;
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= state.pages.length ||
        toIndex >= state.pages.length
      ) {
        return state;
      }
      const nextPages = [...state.pages];
      const [moved] = nextPages.splice(fromIndex, 1);
      nextPages.splice(toIndex, 0, moved);
      let nextActive = state.activePageIndex;
      if (state.activePageIndex === fromIndex) {
        nextActive = toIndex;
      } else if (fromIndex < state.activePageIndex && toIndex >= state.activePageIndex) {
        nextActive -= 1;
      } else if (fromIndex > state.activePageIndex && toIndex <= state.activePageIndex) {
        nextActive += 1;
      }
      return { ...state, pages: nextPages, activePageIndex: nextActive, isDirty: true };
    }

    case 'SET_TITLE':
      return { ...state, title: action.title || 'Untitled Note', isDirty: true };

    case 'MARK_SAVED':
      return {
        ...state,
        currentFilePath: action.filePath,
        title: action.title ?? state.title,
        isDirty: false,
      };

    case 'NEW_NOTEBOOK':
      return {
        ...state,
        title: 'Untitled Note',
        currentFilePath: null,
        isDirty: false,
        pages: [createBlankPage('whiteboard')],
        activePageIndex: 0,
        historyByPage: {},
        selection: EMPTY_SELECTION,
        editingItem: null,
      };

    case 'LOAD_NOTEBOOK': {
      const pages =
        action.pages.length > 0
          ? action.pages.map((p) => ({
              ...p,
              shapes: p.shapes ?? [],
              texts: p.texts ?? [],
              stickies: p.stickies ?? [],
              images: p.images ?? [],
              strokes: p.strokes ?? [],
            }))
          : [createBlankPage('whiteboard')];
      return {
        ...state,
        title: action.title,
        currentFilePath: action.filePath !== undefined ? action.filePath : null,
        isDirty: false,
        pages,
        activePageIndex: Math.max(0, Math.min(pages.length - 1, action.activePageIndex)),
        historyByPage: {},
        selection: EMPTY_SELECTION,
        editingItem: null,
      };
    }

    case 'SET_RULER':
      return { ...state, ruler: { ...state.ruler, ...action.patch } };

    case 'SET_STUDY_OVERLAY':
      return { ...state, studyOverlay: action.mode };

    case 'SET_VIEWPORT':
      return { ...state, viewport: action.viewport };

    case 'UPDATE_TABLET_SETTINGS':
      return { ...state, tabletSettings: { ...state.tabletSettings, ...action.patch } };

    case 'SET_TOAST':
      return { ...state, statusToast: action.message };

    default:
      return state;
  }
}

export function useNotebookStore() {
  const [state, dispatch] = useReducer(notebookReducer, initialNotebookState);

  const activePage = state.pages[state.activePageIndex];
  const activeHistory = activePage ? state.historyByPage[activePage.id] : undefined;

  const showToast = useCallback((message: string) => {
    dispatch({ type: 'SET_TOAST', message });
    setTimeout(() => {
      dispatch({ type: 'SET_TOAST', message: null });
    }, 2600);
  }, []);

  return {
    state,
    activePage,
    canUndo: (activeHistory?.past.length ?? 0) > 0,
    canRedo: (activeHistory?.future.length ?? 0) > 0,
    dispatch,
    showToast,
  };
}
