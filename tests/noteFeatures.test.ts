import { describe, expect, it } from 'vitest';
import { filterPages } from '../src/components/PageOverviewDrawer';
import { snapAngleDeg, snapPointToRuler } from '../src/engine/ruler';
import { constrainShapePoint, hitTestShape } from '../src/engine/shapes';
import { packNotebookFile, unpackNotebookFile } from '../src/exporters/exportService';
import { initialNotebookState, isColorDark, notebookReducer } from '../src/store/useNotebookStore';
import { buildCanvasCursor } from '../src/utils/cursors';
import type { PageShapeItem, PageStickyItem, PageTextItem, RulerState } from '../src/types/note3';

describe('Shapes Engine & Hit Testing', () => {
  it('constrains lines to 45° and boxes to 1:1 square when Shift is held', () => {
    const lineSnap = constrainShapePoint('line', 0, 0, 100, 12, true);
    expect(Math.abs(lineSnap.y2)).toBeLessThan(1);

    const rectSnap = constrainShapePoint('rect', 10, 20, 110, 60, true);
    expect(Math.abs(rectSnap.x2 - 10)).toBe(Math.abs(rectSnap.y2 - 20));
  });

  it('hit-tests arrows, rectangles, and coordinate axes', () => {
    const arrow: PageShapeItem = {
      id: 'sh1',
      kind: 'arrow',
      x1: 0,
      y1: 0,
      x2: 100,
      y2: 0,
      color: '#000',
      strokeWidth: 3,
      dashed: false,
      filled: false,
    };
    expect(hitTestShape(arrow, 50, 3, 8)).toBe(true);
    expect(hitTestShape(arrow, 50, 40, 8)).toBe(false);

    const axes: PageShapeItem = {
      id: 'sh2',
      kind: 'axes',
      x1: 100,
      y1: 100,
      x2: 300,
      y2: 300,
      color: '#000',
      strokeWidth: 2,
      dashed: false,
      filled: false,
    };
    expect(hitTestShape(axes, 200, 150, 8)).toBe(true);
    expect(hitTestShape(axes, 120, 120, 8)).toBe(false);
  });
});

describe('Precision Ruler Engine', () => {
  it('magnetically snaps angles within tolerance', () => {
    expect(snapAngleDeg(44.2)).toBe(45);
    expect(snapAngleDeg(-89.1)).toBe(-90);
    expect(snapAngleDeg(12)).toBe(12);
  });

  it('projects nearby stroke points onto the ruler straight edge', () => {
    const ruler: RulerState = {
      visible: true,
      x: 500,
      y: 300,
      angleDeg: 0,
      length: 400,
    };
    const snapped = snapPointToRuler(
      { x: 450, y: 266, pressure: 0.5, tiltX: 0, tiltY: 0, t: 10 },
      ruler,
      20
    );
    expect(snapped.x).toBeCloseTo(450, 5);
    expect(snapped.y).toBeCloseTo(266, 0);

    const outside = snapPointToRuler(
      { x: 450, y: 100, pressure: 0.5, tiltX: 0, tiltY: 0, t: 20 },
      ruler,
      20
    );
    expect(outside.y).toBe(100);
  });
});

describe('Notebook Save/Load Roundtrip, Search & Undo/Redo', () => {
  it('packs and unpacks shapes, text boxes, sticky notes, titles, and bookmarks', async () => {
    let state = initialNotebookState;
    const textItem: PageTextItem = {
      id: 't1',
      text: 'Calculus Lecture Notes',
      x: 50,
      y: 60,
      width: 240,
      height: 80,
      fontSize: 20,
      color: '#0f172a',
      bold: true,
      italic: false,
      align: 'left',
    };
    const stickyItem: PageStickyItem = {
      id: 'st1',
      text: 'Remember formula',
      x: 300,
      y: 120,
      width: 180,
      height: 140,
      color: 'mint',
    };
    const shapeItem: PageShapeItem = {
      id: 'sh1',
      kind: 'ellipse',
      x1: 100,
      y1: 200,
      x2: 220,
      y2: 280,
      color: '#2563eb',
      strokeWidth: 3,
      dashed: false,
      filled: true,
    };

    state = notebookReducer(state, { type: 'ADD_TEXT', item: textItem });
    state = notebookReducer(state, { type: 'ADD_STICKY', item: stickyItem });
    state = notebookReducer(state, { type: 'ADD_SHAPE', shape: shapeItem });
    state = notebookReducer(state, { type: 'RENAME_PAGE', index: 0, title: 'Week 1' });
    state = notebookReducer(state, { type: 'TOGGLE_PAGE_BOOKMARK', index: 0 });

    const bytes = await packNotebookFile(state.title, state.pages, state.activePageIndex);
    const unpacked = await unpackNotebookFile(bytes);

    expect(unpacked.pages[0].title).toBe('Week 1');
    expect(unpacked.pages[0].bookmarked).toBe(true);
    expect(unpacked.pages[0].texts[0].text).toBe('Calculus Lecture Notes');
    expect(unpacked.pages[0].stickies[0].color).toBe('mint');
    expect(unpacked.pages[0].shapes[0].kind).toBe('ellipse');

    // Search filter check
    expect(filterPages(unpacked.pages, 'calculus', false).length).toBe(1);
    expect(filterPages(unpacked.pages, 'formula', true).length).toBe(1);
    expect(filterPages(unpacked.pages, 'nonexistent', false).length).toBe(0);
  });

  it('supports full undo/redo across text, sticky, and selection translation', () => {
    let state = initialNotebookState;
    const textItem: PageTextItem = {
      id: 't1',
      text: 'Hello',
      x: 100,
      y: 100,
      width: 200,
      height: 60,
      fontSize: 18,
      color: '#000',
      bold: false,
      italic: false,
      align: 'left',
    };

    state = notebookReducer(state, { type: 'ADD_TEXT', item: textItem });
    expect(state.pages[0].texts.length).toBe(1);

    state = notebookReducer(state, {
      type: 'SET_SELECTION',
      selection: { strokeIds: [], shapeIds: [], textIds: ['t1'], stickyIds: [], imageIds: [] },
    });
    state = notebookReducer(state, { type: 'TRANSLATE_SELECTION', dx: 50, dy: 25 });
    expect(state.pages[0].texts[0].x).toBe(150);

    state = notebookReducer(state, { type: 'UNDO' });
    expect(state.pages[0].texts[0].x).toBe(100);

    state = notebookReducer(state, { type: 'UNDO' });
    expect(state.pages[0].texts.length).toBe(0);

    state = notebookReducer(state, { type: 'REDO' });
    expect(state.pages[0].texts.length).toBe(1);
  });
});

describe('Page Color Customization & Custom Cursors', () => {
  it('detects dark vs light hex colors and applies page bgColor to one or all pages', () => {
    expect(isColorDark('#ffffff')).toBe(false);
    expect(isColorDark('#fdf8ec')).toBe(false);
    expect(isColorDark('#1e3a2f')).toBe(true);
    expect(isColorDark('#0f172a')).toBe(true);

    let state = initialNotebookState;
    state = notebookReducer(state, { type: 'ADD_BLANK_PAGE' });
    expect(state.pages.length).toBe(2);

    // Single page color
    state = notebookReducer(state, {
      type: 'SET_PAGE_BG_COLOR',
      color: '#fdf8ec',
      applyAll: false,
    });
    expect(state.pages[1].bgColor).toBe('#fdf8ec');
    expect(state.pages[0].bgColor).toBeUndefined();

    // Apply to all pages
    state = notebookReducer(state, {
      type: 'SET_PAGE_BG_COLOR',
      color: '#1e3a2f',
      applyAll: true,
    });
    expect(state.pages[0].bgColor).toBe('#1e3a2f');
    expect(state.pages[1].bgColor).toBe('#1e3a2f');
  });

  it('builds valid SVG data-URI cursors for dot, pen, and eraser modes', () => {
    const dotCursor = buildCanvasCursor({
      activeTool: 'brush',
      activeBrush: 'soft-pen',
      brushColor: '#2563eb',
      brushSize: 6,
      eraserSize: 22,
      cursorStyle: 'dot',
    });
    expect(dotCursor).toContain('data:image/svg+xml');
    expect(dotCursor).toContain('crosshair');

    const penCursor = buildCanvasCursor({
      activeTool: 'brush',
      activeBrush: 'hard-pen',
      brushColor: '#dc2626',
      brushSize: 4,
      eraserSize: 22,
      cursorStyle: 'pen',
    });
    expect(penCursor).toContain('data:image/svg+xml');
    expect(penCursor).toContain('2 22');

    const eraserCursor = buildCanvasCursor({
      activeTool: 'eraser-stroke',
      activeBrush: 'soft-pen',
      brushColor: '#000',
      brushSize: 4,
      eraserSize: 24,
      cursorStyle: 'dot',
    });
    expect(eraserCursor).toContain('data:image/svg+xml');
  });

  it('tracks isDirty, SET_TITLE, MARK_SAVED, and currentFilePath lifecycle', () => {
    let state = initialNotebookState;
    expect(state.isDirty).toBe(false);
    expect(state.currentFilePath).toBeNull();

    state = notebookReducer(state, { type: 'SET_TITLE', title: 'Physics 101' });
    expect(state.title).toBe('Physics 101');
    expect(state.isDirty).toBe(true);

    state = notebookReducer(state, {
      type: 'MARK_SAVED',
      filePath: 'C:\\Notes\\Physics 101.note3',
      title: 'Physics 101',
    });
    expect(state.isDirty).toBe(false);
    expect(state.currentFilePath).toBe('C:\\Notes\\Physics 101.note3');

    state = notebookReducer(state, { type: 'NEW_NOTEBOOK' });
    expect(state.isDirty).toBe(false);
    expect(state.currentFilePath).toBeNull();
  });
});
