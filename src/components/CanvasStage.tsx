import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { drawLaserStroke, renderStroke } from '../engine/brushes';
import {
  getSelectionBoundingBox,
  hitTestImage,
  hitTestSticky,
  hitTestStroke,
  hitTestStrokesInEraserPath,
  hitTestText,
} from '../engine/hitTest';
import { snapPointToRuler } from '../engine/ruler';
import { recognizeSmartShape } from '../engine/shapeRecognizer';
import {
  constrainShapePoint,
  drawStickyItem,
  drawTextItem,
  getShapeBounds,
  hitTestShape,
  renderShape,
} from '../engine/shapes';
import { computeStrokeBounds, OneEuroStrokeFilter } from '../engine/smoothing';
import { drawBoardBackground } from '../exporters/exportService';
import { renderPdfPageToCanvas } from '../importers/pdfImporter';
import { buildCanvasCursor } from '../utils/cursors';
import { EMPTY_SELECTION, hasSelection } from '../store/useNotebookStore';
import type {
  ActiveTool,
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
  StrokePoint,
  TabletSettings,
  ViewportTransform,
} from '../types/note3';

interface CanvasStageProps {
  page: DocumentPage;
  activeTool: ActiveTool;
  activeBrush: BrushType;
  brushPresets: Record<BrushType, BrushPreset>;
  shapePreset: ShapePreset;
  eraserSize: number;
  selection: SelectionRef;
  editingItem: { kind: 'text' | 'sticky'; id: string } | null;
  ruler: RulerState;
  viewport: ViewportTransform;
  tabletSettings: TabletSettings;
  onViewportChange: (vp: ViewportTransform) => void;
  onAddStroke: (stroke: Stroke) => void;
  onAddShape: (shape: PageShapeItem) => void;
  onAddText: (item: PageTextItem) => void;
  onAddSticky: (item: PageStickyItem) => void;
  onUpdateText: (id: string, patch: Partial<PageTextItem>, recordHistory?: boolean) => void;
  onUpdateSticky: (id: string, patch: Partial<PageStickyItem>, recordHistory?: boolean) => void;
  onUpdateImage: (id: string, patch: Partial<PageImageItem>, recordHistory?: boolean) => void;
  onUpdateShape: (id: string, patch: Partial<PageShapeItem>, recordHistory?: boolean) => void;
  onSetEditingItem: (item: { kind: 'text' | 'sticky'; id: string } | null) => void;
  onRemoveItems: (sel: Partial<SelectionRef>) => void;
  onSetSelection: (sel: SelectionRef) => void;
  onTranslateSelection: (dx: number, dy: number) => void;
  onCanvasPointerDown: () => void;
  onToast: (msg: string) => void;
}

export const CanvasStage: React.FC<CanvasStageProps> = ({
  page,
  activeTool,
  activeBrush,
  brushPresets,
  shapePreset,
  eraserSize,
  selection,
  editingItem,
  ruler,
  viewport,
  tabletSettings,
  onViewportChange,
  onAddStroke,
  onAddShape,
  onAddText,
  onAddSticky,
  onUpdateText,
  onUpdateSticky,
  onUpdateImage,
  onUpdateShape,
  onSetEditingItem,
  onRemoveItems,
  onSetSelection,
  onTranslateSelection,
  onCanvasPointerDown,
  onToast,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement>(null);
  const staticCanvasRef = useRef<HTMLCanvasElement>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement>(null);

  const filterRef = useRef(new OneEuroStrokeFilter(tabletSettings.smoothingStrength));
  const activePointerIdRef = useRef<number | null>(null);
  const lastPenTimeRef = useRef<number>(0);
  const isSpacePressedRef = useRef<boolean>(false);
  const isPanningRef = useRef<boolean>(false);
  const panStartRef = useRef<{ x: number; y: number; vx: number; vy: number }>({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
  });

  const touchPointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; cx: number; cy: number; vp: ViewportTransform } | null>(
    null
  );

  const currentStrokeRef = useRef<{
    points: StrokePoint[];
    mode:
      | 'draw'
      | 'draw-shape'
      | 'erase-stroke'
      | 'erase-area'
      | 'select-drag'
      | 'select-resize'
      | 'select-box';
    brush: BrushType;
    color: string;
    size: number;
    opacity: number;
    dragStart?: { x: number; y: number };
    dragCurrent?: { x: number; y: number };
    shiftKey?: boolean;
    erasedStrokeIds: Set<string>;
    erasedShapeIds: Set<string>;
    resizeTarget?: {
      kind: 'image' | 'text' | 'sticky' | 'shape';
      id: string;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
    };
  } | null>(null);

  const laserStrokesRef = useRef<Stroke[]>([]);
  const laserRafRef = useRef<number | null>(null);

  useEffect(() => {
    filterRef.current.updateStrength(tabletSettings.smoothingStrength);
  }, [tabletSettings.smoothingStrength]);

  const fitPageToContainer = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const scale = Math.min((rect.width - 72) / page.width, (rect.height - 96) / page.height, 1.35);
    const clampedScale = Math.max(0.25, scale);
    onViewportChange({
      x: (rect.width - page.width * clampedScale) / 2,
      y: (rect.height - page.height * clampedScale) / 2 - 12,
      scale: clampedScale,
    });
  }, [page.width, page.height, onViewportChange]);

  const prevPageIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (prevPageIdRef.current === null || prevPageIdRef.current !== page.id) {
      prevPageIdRef.current = page.id;
      fitPageToContainer();
    }
  }, [page.id, fitPageToContainer]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) isSpacePressedRef.current = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') isSpacePressedRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const syncCanvasSizes = useCallback(() => {
    const el = containerRef.current;
    if (!el) return { width: 1, height: 1, dpr: 1 };
    const rect = el.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    for (const ref of [bgCanvasRef, staticCanvasRef, liveCanvasRef]) {
      const c = ref.current;
      if (c && (c.width !== w || c.height !== h)) {
        c.width = w;
        c.height = h;
      }
    }
    return { width: rect.width, height: rect.height, dpr };
  }, []);

  const renderBackgroundLayer = useCallback(async () => {
    const { dpr } = syncCanvasSizes();
    const canvas = bgCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.setTransform(
      dpr * viewport.scale,
      0,
      0,
      dpr * viewport.scale,
      dpr * viewport.x,
      dpr * viewport.y
    );

    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, page.width, page.height);
    ctx.shadowColor = 'transparent';

    drawBoardBackground(ctx, page.background, page.width, page.height, page.bgColor);

    if (page.fallbackSlide) {
      const fs = page.fallbackSlide;
      ctx.fillStyle = fs.backgroundColor || '#ffffff';
      ctx.fillRect(0, 0, page.width, page.height);
      for (const img of fs.images) {
        const el = new Image();
        el.src = img.dataUrl;
        if (el.complete) ctx.drawImage(el, img.x, img.y, img.width, img.height);
        else el.onload = () => renderBackgroundLayer();
      }
      for (const t of fs.texts) {
        ctx.fillStyle = t.color;
        ctx.font = `${t.bold ? '600 ' : ''}${t.fontSize}px "Segoe UI", sans-serif`;
        t.text.split('\n').forEach((line, idx) => {
          ctx.fillText(line, t.x, t.y + (idx + 1) * (t.fontSize * 1.25), t.width);
        });
      }
    }

    for (const item of page.images) {
      const el = new Image();
      el.src = item.dataUrl;
      if (el.complete) ctx.drawImage(el, item.x, item.y, item.width, item.height);
      else el.onload = () => renderBackgroundLayer();
    }

    ctx.restore();

    if (page.pdfRef) {
      const pdfCanvas = await renderPdfPageToCanvas(
        page.pdfRef.sourceId,
        page.pdfRef.pageNumber,
        page.width,
        page.height,
        dpr * viewport.scale
      );
      if (pdfCanvas && bgCanvasRef.current) {
        const bctx = bgCanvasRef.current.getContext('2d');
        if (bctx) {
          bctx.save();
          bctx.setTransform(
            dpr * viewport.scale,
            0,
            0,
            dpr * viewport.scale,
            dpr * viewport.x,
            dpr * viewport.y
          );
          bctx.drawImage(pdfCanvas, 0, 0, page.width, page.height);
          bctx.restore();
        }
      }
    }
  }, [page, viewport, syncCanvasSizes]);

  const renderStaticLayer = useCallback(() => {
    const { dpr } = syncCanvasSizes();
    const canvas = staticCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.setTransform(
      dpr * viewport.scale,
      0,
      0,
      dpr * viewport.scale,
      dpr * viewport.x,
      dpr * viewport.y
    );

    const erasedStrokes = currentStrokeRef.current?.erasedStrokeIds;
    const erasedShapes = currentStrokeRef.current?.erasedShapeIds;

    for (const shape of page.shapes) {
      if (erasedShapes && erasedShapes.has(shape.id)) continue;
      renderShape(ctx, shape);
    }

    for (const stroke of page.strokes) {
      if (stroke.brush === 'laser') continue;
      if (erasedStrokes && erasedStrokes.has(stroke.id)) continue;
      renderStroke(ctx, stroke, {
        boardTheme: page.background,
        viewportTransform: { x: viewport.x, y: viewport.y, scale: viewport.scale, dpr },
      });
    }

    for (const sticky of page.stickies) {
      if (editingItem?.kind === 'sticky' && editingItem.id === sticky.id) continue;
      drawStickyItem(ctx, sticky);
    }

    for (const textItem of page.texts) {
      if (editingItem?.kind === 'text' && editingItem.id === textItem.id) continue;
      drawTextItem(ctx, textItem);
    }

    if (hasSelection(selection)) {
      const bbox = getSelectionBoundingBox(page, selection);
      if (bbox) {
        ctx.save();
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 1.5 / viewport.scale;
        ctx.setLineDash([6 / viewport.scale, 4 / viewport.scale]);
        ctx.strokeRect(
          bbox.minX - 6,
          bbox.minY - 6,
          bbox.maxX - bbox.minX + 12,
          bbox.maxY - bbox.minY + 12
        );
        ctx.setLineDash([]);

        // Draw resize handle on bottom-right if single box item selected
        const totalCount =
          selection.strokeIds.length +
          selection.shapeIds.length +
          selection.textIds.length +
          selection.stickyIds.length +
          selection.imageIds.length;
        if (totalCount === 1 && selection.strokeIds.length === 0) {
          const hs = 8 / viewport.scale;
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#2563eb';
          ctx.fillRect(bbox.maxX + 6 - hs / 2, bbox.maxY + 6 - hs / 2, hs, hs);
          ctx.strokeRect(bbox.maxX + 6 - hs / 2, bbox.maxY + 6 - hs / 2, hs, hs);
        }
        ctx.restore();
      }
    }

    ctx.restore();
  }, [page, selection, editingItem, viewport, syncCanvasSizes]);

  const renderLiveLayer = useCallback(
    (predictedPoints: StrokePoint[] = []) => {
      const canvas = liveCanvasRef.current;
      if (!canvas) return;
      const dpr = window.devicePixelRatio || 1;
      const ctx = canvas.getContext('2d', { desynchronized: true }) || canvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.setTransform(
        dpr * viewport.scale,
        0,
        0,
        dpr * viewport.scale,
        dpr * viewport.x,
        dpr * viewport.y
      );

      const now = Date.now();
      if (laserStrokesRef.current.length > 0) {
        laserStrokesRef.current = laserStrokesRef.current.filter((ls) =>
          drawLaserStroke(ctx, ls, now)
        );
      }

      const active = currentStrokeRef.current;
      if (active) {
        if (active.mode === 'draw' && active.points.length > 0) {
          const allPoints =
            predictedPoints.length > 0 ? active.points.concat(predictedPoints) : active.points;
          renderStroke(
            ctx,
            {
              id: 'live',
              brush: active.brush,
              color: active.color,
              size: active.size,
              opacity: active.opacity,
              points: allPoints,
              bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
              createdAt: now,
            },
            {
              boardTheme: page.background,
              viewportTransform: { x: viewport.x, y: viewport.y, scale: viewport.scale, dpr },
              skipCatmullRom: true,
            }
          );
        } else if (active.mode === 'draw-shape' && active.dragStart && active.dragCurrent) {
          const c = constrainShapePoint(
            shapePreset.kind,
            active.dragStart.x,
            active.dragStart.y,
            active.dragCurrent.x,
            active.dragCurrent.y,
            Boolean(active.shiftKey)
          );
          renderShape(ctx, {
            id: 'live-shape',
            kind: shapePreset.kind,
            x1: active.dragStart.x,
            y1: active.dragStart.y,
            x2: c.x2,
            y2: c.y2,
            color: shapePreset.color,
            strokeWidth: shapePreset.strokeWidth,
            dashed: shapePreset.dashed,
            filled: shapePreset.filled,
          });
        } else if (
          (active.mode === 'erase-area' || active.mode === 'erase-stroke') &&
          active.points.length > 0
        ) {
          const last = active.points[active.points.length - 1];
          ctx.save();
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
          ctx.fillStyle = 'rgba(239, 68, 68, 0.14)';
          ctx.lineWidth = 1.5 / viewport.scale;
          ctx.beginPath();
          ctx.arc(last.x, last.y, eraserSize, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        } else if (active.mode === 'select-box' && active.dragStart && active.dragCurrent) {
          const x = Math.min(active.dragStart.x, active.dragCurrent.x);
          const y = Math.min(active.dragStart.y, active.dragCurrent.y);
          const w = Math.abs(active.dragCurrent.x - active.dragStart.x);
          const h = Math.abs(active.dragCurrent.y - active.dragStart.y);
          ctx.save();
          ctx.strokeStyle = '#3b82f6';
          ctx.fillStyle = 'rgba(59, 130, 246, 0.12)';
          ctx.lineWidth = 1.5 / viewport.scale;
          ctx.fillRect(x, y, w, h);
          ctx.strokeRect(x, y, w, h);
          ctx.restore();
        }
      }

      ctx.restore();
    },
    [viewport, page.background, eraserSize, shapePreset]
  );

  const ensureLaserLoop = useCallback(() => {
    if (laserRafRef.current !== null) return;
    const tick = () => {
      renderLiveLayer();
      if (laserStrokesRef.current.length > 0 || currentStrokeRef.current?.brush === 'laser') {
        laserRafRef.current = requestAnimationFrame(tick);
      } else {
        laserRafRef.current = null;
      }
    };
    laserRafRef.current = requestAnimationFrame(tick);
  }, [renderLiveLayer]);

  useEffect(() => {
    renderBackgroundLayer();
  }, [renderBackgroundLayer]);

  useEffect(() => {
    renderStaticLayer();
  }, [renderStaticLayer]);

  useEffect(() => {
    const onResize = () => {
      renderBackgroundLayer();
      renderStaticLayer();
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      if (laserRafRef.current !== null) cancelAnimationFrame(laserRafRef.current);
    };
  }, [renderBackgroundLayer, renderStaticLayer]);

  const screenToCanvas = useCallback(
    (clientX: number, clientY: number) => {
      const rect = liveCanvasRef.current!.getBoundingClientRect();
      return {
        x: (clientX - rect.left - viewport.x) / viewport.scale,
        y: (clientY - rect.top - viewport.y) / viewport.scale,
      };
    },
    [viewport]
  );

  const toStrokePoint = useCallback(
    (evt: PointerEvent | React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
      const pt = screenToCanvas(evt.clientX, evt.clientY);
      const raw: StrokePoint = {
        x: pt.x,
        y: pt.y,
        pressure: evt.pointerType === 'pen' ? evt.pressure || 0.5 : 0.55,
        tiltX: evt.tiltX || 0,
        tiltY: evt.tiltY || 0,
        t: evt.timeStamp || performance.now(),
      };
      return ruler.visible ? snapPointToRuler(raw, ruler) : raw;
    },
    [screenToCanvas, ruler]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    onCanvasPointerDown();

    if (editingItem) {
      onSetEditingItem(null);
    }

    if (e.pointerType === 'pen') {
      lastPenTimeRef.current = performance.now();
    }

    if (
      tabletSettings.palmRejection &&
      e.pointerType === 'touch' &&
      (activePointerIdRef.current !== null || performance.now() - lastPenTimeRef.current < 450)
    ) {
      return;
    }

    if (e.pointerType === 'touch') {
      touchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touchPointersRef.current.size === 2) {
        currentStrokeRef.current = null;
        activePointerIdRef.current = null;
        const pts = Array.from(touchPointersRef.current.values());
        pinchStartRef.current = {
          dist: Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y),
          cx: (pts[0].x + pts[1].x) / 2,
          cy: (pts[0].y + pts[1].y) / 2,
          vp: { ...viewport },
        };
        renderLiveLayer();
        return;
      }
    }

    if (e.button === 1 || isSpacePressedRef.current) {
      isPanningRef.current = true;
      panStartRef.current = { x: e.clientX, y: e.clientY, vx: viewport.x, vy: viewport.y };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (activePointerIdRef.current !== null) return;
    const pos = screenToCanvas(e.clientX, e.clientY);

    // Click to place Text Box
    if (activeTool === 'text') {
      const isDark = page.background === 'chalkboard' || page.background === 'dark';
      onAddText({
        id: `text-${Date.now()}`,
        text: '',
        x: pos.x,
        y: pos.y,
        width: 240,
        height: 80,
        fontSize: 20,
        color: isDark ? '#ffffff' : '#0f172a',
        bold: false,
        italic: false,
        align: 'left',
      });
      return;
    }

    // Click to place Sticky Note
    if (activeTool === 'sticky') {
      onAddSticky({
        id: `sticky-${Date.now()}`,
        text: '',
        x: pos.x - 90,
        y: pos.y - 70,
        width: 190,
        height: 150,
        color: 'yellow',
      });
      return;
    }

    activePointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);

    const isTailEraser =
      tabletSettings.tailEraserEnabled &&
      e.pointerType === 'pen' &&
      ((e.buttons & 32) !== 0 || e.button === 5);

    if (isTailEraser || activeTool === 'eraser-stroke' || activeTool === 'eraser-area') {
      const mode = isTailEraser || activeTool === 'eraser-stroke' ? 'erase-stroke' : 'erase-area';
      const pt = toStrokePoint(e);
      const hitStrokeIds = hitTestStrokesInEraserPath(page.strokes, [pt], eraserSize);
      const hitShapeIds = new Set(
        page.shapes.filter((sh) => hitTestShape(sh, pt.x, pt.y, eraserSize)).map((sh) => sh.id)
      );
      currentStrokeRef.current = {
        points: [pt],
        mode,
        brush: activeBrush,
        color: '#ef4444',
        size: eraserSize,
        opacity: 1,
        erasedStrokeIds: hitStrokeIds,
        erasedShapeIds: hitShapeIds,
      };
      if (hitStrokeIds.size > 0 || hitShapeIds.size > 0) renderStaticLayer();
      renderLiveLayer();
      return;
    }

    if (activeTool === 'shape') {
      currentStrokeRef.current = {
        points: [],
        mode: 'draw-shape',
        brush: activeBrush,
        color: shapePreset.color,
        size: shapePreset.strokeWidth,
        opacity: 1,
        dragStart: pos,
        dragCurrent: pos,
        shiftKey: e.shiftKey,
        erasedStrokeIds: new Set(),
        erasedShapeIds: new Set(),
      };
      renderLiveLayer();
      return;
    }

    if (activeTool === 'select') {
      // Check resize handle first
      if (hasSelection(selection)) {
        const bbox = getSelectionBoundingBox(page, selection);
        const totalCount =
          selection.strokeIds.length +
          selection.shapeIds.length +
          selection.textIds.length +
          selection.stickyIds.length +
          selection.imageIds.length;
        if (
          bbox &&
          totalCount === 1 &&
          selection.strokeIds.length === 0 &&
          Math.hypot(pos.x - (bbox.maxX + 6), pos.y - (bbox.maxY + 6)) <= 14 / viewport.scale
        ) {
          let resizeTarget: NonNullable<typeof currentStrokeRef.current>['resizeTarget'];
          if (selection.imageIds[0]) {
            const im = page.images.find((x) => x.id === selection.imageIds[0]);
            if (im) resizeTarget = { kind: 'image', id: im.id, origX: im.x, origY: im.y, origW: im.width, origH: im.height };
          } else if (selection.textIds[0]) {
            const tx = page.texts.find((x) => x.id === selection.textIds[0]);
            if (tx) resizeTarget = { kind: 'text', id: tx.id, origX: tx.x, origY: tx.y, origW: tx.width, origH: tx.height };
          } else if (selection.stickyIds[0]) {
            const st = page.stickies.find((x) => x.id === selection.stickyIds[0]);
            if (st) resizeTarget = { kind: 'sticky', id: st.id, origX: st.x, origY: st.y, origW: st.width, origH: st.height };
          } else if (selection.shapeIds[0]) {
            const sh = page.shapes.find((x) => x.id === selection.shapeIds[0]);
            if (sh) resizeTarget = { kind: 'shape', id: sh.id, origX: sh.x1, origY: sh.y1, origW: sh.x2 - sh.x1, origH: sh.y2 - sh.y1 };
          }

          if (resizeTarget) {
            currentStrokeRef.current = {
              points: [],
              mode: 'select-resize',
              brush: activeBrush,
              color: '#3b82f6',
              size: 2,
              opacity: 1,
              dragStart: pos,
              dragCurrent: pos,
              resizeTarget,
              erasedStrokeIds: new Set(),
              erasedShapeIds: new Set(),
            };
            return;
          }
        }
      }

      // Hit test top-most object (texts -> stickies -> shapes -> strokes -> images)
      const hitText = [...page.texts].reverse().find((t) => hitTestText(t, pos.x, pos.y));
      const hitSticky = !hitText
        ? [...page.stickies].reverse().find((st) => hitTestSticky(st, pos.x, pos.y))
        : undefined;
      const hitShape =
        !hitText && !hitSticky
          ? [...page.shapes].reverse().find((sh) => hitTestShape(sh, pos.x, pos.y, 10))
          : undefined;
      const hitStroke =
        !hitText && !hitSticky && !hitShape
          ? [...page.strokes].reverse().find((s) => hitTestStroke(s, pos.x, pos.y, 10))
          : undefined;
      const hitImg =
        !hitText && !hitSticky && !hitShape && !hitStroke
          ? [...page.images].reverse().find((im) => hitTestImage(im, pos.x, pos.y))
          : undefined;

      const hitAny = hitText || hitSticky || hitShape || hitStroke || hitImg;

      if (hitAny) {
        const alreadySelected =
          (hitText && selection.textIds.includes(hitText.id)) ||
          (hitSticky && selection.stickyIds.includes(hitSticky.id)) ||
          (hitShape && selection.shapeIds.includes(hitShape.id)) ||
          (hitStroke && selection.strokeIds.includes(hitStroke.id)) ||
          (hitImg && selection.imageIds.includes(hitImg.id));

        if (!alreadySelected) {
          onSetSelection({
            strokeIds: hitStroke ? [hitStroke.id] : [],
            shapeIds: hitShape ? [hitShape.id] : [],
            textIds: hitText ? [hitText.id] : [],
            stickyIds: hitSticky ? [hitSticky.id] : [],
            imageIds: hitImg ? [hitImg.id] : [],
          });
        }

        currentStrokeRef.current = {
          points: [],
          mode: 'select-drag',
          brush: activeBrush,
          color: '#3b82f6',
          size: 2,
          opacity: 1,
          dragStart: pos,
          dragCurrent: pos,
          erasedStrokeIds: new Set(),
          erasedShapeIds: new Set(),
        };
        return;
      }

      // Check if clicking inside multi-selection bounding box
      if (hasSelection(selection)) {
        const bbox = getSelectionBoundingBox(page, selection);
        if (
          bbox &&
          pos.x >= bbox.minX - 10 &&
          pos.x <= bbox.maxX + 10 &&
          pos.y >= bbox.minY - 10 &&
          pos.y <= bbox.maxY + 10
        ) {
          currentStrokeRef.current = {
            points: [],
            mode: 'select-drag',
            brush: activeBrush,
            color: '#3b82f6',
            size: 2,
            opacity: 1,
            dragStart: pos,
            dragCurrent: pos,
            erasedStrokeIds: new Set(),
            erasedShapeIds: new Set(),
          };
          return;
        }
      }

      onSetSelection(EMPTY_SELECTION);
      currentStrokeRef.current = {
        points: [],
        mode: 'select-box',
        brush: activeBrush,
        color: '#3b82f6',
        size: 2,
        opacity: 1,
        dragStart: pos,
        dragCurrent: pos,
        erasedStrokeIds: new Set(),
        erasedShapeIds: new Set(),
      };
      renderLiveLayer();
      return;
    }

    // Drawing mode
    filterRef.current.reset();
    const preset = brushPresets[activeBrush];
    const firstRaw = toStrokePoint(e);
    const filtered = filterRef.current.filterPoint(firstRaw, tabletSettings.pressureSensitivity);

    currentStrokeRef.current = {
      points: [filtered],
      mode: 'draw',
      brush: activeBrush,
      color: preset.color,
      size: preset.size,
      opacity: preset.opacity,
      erasedStrokeIds: new Set(),
      erasedShapeIds: new Set(),
    };

    if (activeBrush === 'laser') ensureLaserLoop();
    renderLiveLayer();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'pen') lastPenTimeRef.current = performance.now();

    if (e.pointerType === 'touch' && touchPointersRef.current.has(e.pointerId)) {
      touchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touchPointersRef.current.size === 2 && pinchStartRef.current) {
        const pts = Array.from(touchPointersRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const cx = (pts[0].x + pts[1].x) / 2;
        const cy = (pts[0].y + pts[1].y) / 2;
        const ratio = dist / Math.max(10, pinchStartRef.current.dist);
        const nextScale = Math.max(0.25, Math.min(4.5, pinchStartRef.current.vp.scale * ratio));
        const rect = liveCanvasRef.current!.getBoundingClientRect();
        const originX = pinchStartRef.current.cx - rect.left;
        const originY = pinchStartRef.current.cy - rect.top;
        const worldX = (originX - pinchStartRef.current.vp.x) / pinchStartRef.current.vp.scale;
        const worldY = (originY - pinchStartRef.current.vp.y) / pinchStartRef.current.vp.scale;

        onViewportChange({
          scale: nextScale,
          x: cx - rect.left - worldX * nextScale,
          y: cy - rect.top - worldY * nextScale,
        });
        return;
      }
    }

    if (isPanningRef.current) {
      onViewportChange({
        ...viewport,
        x: panStartRef.current.vx + (e.clientX - panStartRef.current.x),
        y: panStartRef.current.vy + (e.clientY - panStartRef.current.y),
      });
      return;
    }

    if (activePointerIdRef.current !== e.pointerId || !currentStrokeRef.current) return;
    const active = currentStrokeRef.current;

    if (active.mode === 'erase-stroke' || active.mode === 'erase-area') {
      const pt = toStrokePoint(e);
      active.points.push(pt);
      let changed = false;
      for (const id of hitTestStrokesInEraserPath(page.strokes, [pt], eraserSize)) {
        if (!active.erasedStrokeIds.has(id)) {
          active.erasedStrokeIds.add(id);
          changed = true;
        }
      }
      for (const sh of page.shapes) {
        if (hitTestShape(sh, pt.x, pt.y, eraserSize) && !active.erasedShapeIds.has(sh.id)) {
          active.erasedShapeIds.add(sh.id);
          changed = true;
        }
      }
      if (changed) renderStaticLayer();
      renderLiveLayer();
      return;
    }

    if (active.mode === 'draw-shape') {
      active.dragCurrent = screenToCanvas(e.clientX, e.clientY);
      active.shiftKey = e.shiftKey;
      renderLiveLayer();
      return;
    }

    if (active.mode === 'select-resize' && active.resizeTarget && active.dragStart) {
      const cur = screenToCanvas(e.clientX, e.clientY);
      const dx = cur.x - active.dragStart.x;
      const dy = cur.y - active.dragStart.y;
      const rt = active.resizeTarget;
      const newW = Math.max(40, rt.origW + dx);
      const newH = Math.max(30, rt.origH + dy);
      if (rt.kind === 'image') onUpdateImage(rt.id, { width: newW, height: newH }, false);
      else if (rt.kind === 'text') onUpdateText(rt.id, { width: newW, height: newH }, false);
      else if (rt.kind === 'sticky') onUpdateSticky(rt.id, { width: newW, height: newH }, false);
      else if (rt.kind === 'shape') onUpdateShape(rt.id, { x2: rt.origX + rt.origW + dx, y2: rt.origY + rt.origH + dy }, false);
      return;
    }

    if (active.mode === 'select-box' || active.mode === 'select-drag') {
      active.dragCurrent = screenToCanvas(e.clientX, e.clientY);
      renderLiveLayer();
      return;
    }

    const nativeEvent = e.nativeEvent as PointerEvent;
    const coalesced = nativeEvent.getCoalescedEvents ? nativeEvent.getCoalescedEvents() : [];
    const rawEvents = coalesced.length > 0 ? coalesced : [nativeEvent];

    for (const ce of rawEvents) {
      const rawPt = toStrokePoint(ce);
      const smoothed = filterRef.current.filterPoint(rawPt, tabletSettings.pressureSensitivity);
      const last = active.points[active.points.length - 1];
      if (!last || Math.hypot(smoothed.x - last.x, smoothed.y - last.y) >= 0.7) {
        active.points.push(smoothed);
      }
    }

    let predicted: StrokePoint[] = [];
    if (tabletSettings.predictionEnabled && nativeEvent.getPredictedEvents) {
      const predEvents = nativeEvent.getPredictedEvents();
      if (predEvents.length > 0) {
        predicted = predEvents.slice(0, 2).map((pe) => toStrokePoint(pe));
      }
    }

    renderLiveLayer(predicted);
  };

  const finishPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch') {
      touchPointersRef.current.delete(e.pointerId);
      if (touchPointersRef.current.size < 2) pinchStartRef.current = null;
    }

    if (isPanningRef.current) {
      isPanningRef.current = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {}
      return;
    }

    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}

    const active = currentStrokeRef.current;
    currentStrokeRef.current = null;
    if (!active) return;

    if (active.mode === 'erase-stroke' || active.mode === 'erase-area') {
      if (active.erasedStrokeIds.size > 0 || active.erasedShapeIds.size > 0) {
        onRemoveItems({
          strokeIds: Array.from(active.erasedStrokeIds),
          shapeIds: Array.from(active.erasedShapeIds),
        });
      }
      renderLiveLayer();
      return;
    }

    if (active.mode === 'draw-shape' && active.dragStart && active.dragCurrent) {
      const c = constrainShapePoint(
        shapePreset.kind,
        active.dragStart.x,
        active.dragStart.y,
        active.dragCurrent.x,
        active.dragCurrent.y,
        Boolean(active.shiftKey)
      );
      if (Math.hypot(c.x2 - active.dragStart.x, c.y2 - active.dragStart.y) > 8) {
        onAddShape({
          id: `shape-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          kind: shapePreset.kind,
          x1: active.dragStart.x,
          y1: active.dragStart.y,
          x2: c.x2,
          y2: c.y2,
          color: shapePreset.color,
          strokeWidth: shapePreset.strokeWidth,
          dashed: shapePreset.dashed,
          filled: shapePreset.filled,
        });
      }
      renderLiveLayer();
      return;
    }

    if (active.mode === 'select-drag' && active.dragStart && active.dragCurrent) {
      const dx = active.dragCurrent.x - active.dragStart.x;
      const dy = active.dragCurrent.y - active.dragStart.y;
      if (Math.hypot(dx, dy) > 2 && hasSelection(selection)) {
        onTranslateSelection(dx, dy);
      }
      renderLiveLayer();
      return;
    }

    if (active.mode === 'select-box' && active.dragStart && active.dragCurrent) {
      const minX = Math.min(active.dragStart.x, active.dragCurrent.x);
      const maxX = Math.max(active.dragStart.x, active.dragCurrent.x);
      const minY = Math.min(active.dragStart.y, active.dragCurrent.y);
      const maxY = Math.max(active.dragStart.y, active.dragCurrent.y);
      if (maxX - minX > 6 || maxY - minY > 6) {
        const strokeIds = page.strokes
          .filter(
            (s) =>
              s.bounds.maxX >= minX &&
              s.bounds.minX <= maxX &&
              s.bounds.maxY >= minY &&
              s.bounds.minY <= maxY
          )
          .map((s) => s.id);
        const shapeIds = page.shapes
          .filter((sh) => {
            const b = getShapeBounds(sh);
            return b.maxX >= minX && b.minX <= maxX && b.maxY >= minY && b.minY <= maxY;
          })
          .map((sh) => sh.id);
        const textIds = page.texts
          .filter((t) => t.x + t.width >= minX && t.x <= maxX && t.y + t.height >= minY && t.y <= maxY)
          .map((t) => t.id);
        const stickyIds = page.stickies
          .filter((st) => st.x + st.width >= minX && st.x <= maxX && st.y + st.height >= minY && st.y <= maxY)
          .map((st) => st.id);
        const imageIds = page.images
          .filter((im) => im.x + im.width >= minX && im.x <= maxX && im.y + im.height >= minY && im.y <= maxY)
          .map((im) => im.id);
        onSetSelection({ strokeIds, shapeIds, textIds, stickyIds, imageIds });
      }
      renderLiveLayer();
      return;
    }

    if (active.mode === 'draw' && active.points.length > 0) {
      const now = Date.now();
      if (active.brush === 'laser') {
        laserStrokesRef.current.push({
          id: `laser-${now}`,
          brush: 'laser',
          color: active.color,
          size: active.size,
          opacity: 1,
          points: active.points,
          bounds: computeStrokeBounds(active.points, active.size),
          createdAt: now,
        });
        ensureLaserLoop();
        renderLiveLayer();
        return;
      }

      let finalPoints = active.points;
      let isSmartShape = false;
      let shapeLabel: string | undefined;
      let rawPoints: StrokePoint[] | undefined;

      if (active.brush === 'smart-pen') {
        const recognized = recognizeSmartShape(active.points);
        if (recognized) {
          rawPoints = active.points;
          finalPoints = recognized.points;
          isSmartShape = true;
          shapeLabel = recognized.label;
          onToast(`Smart Pen snapped: ${recognized.label}`);
        }
      }

      onAddStroke({
        id: `stroke-${now}-${Math.random().toString(36).slice(2, 7)}`,
        brush: active.brush,
        color: active.color,
        size: active.size,
        opacity: active.opacity,
        points: finalPoints,
        bounds: computeStrokeBounds(finalPoints, active.size),
        isSmartShape,
        shapeLabel,
        rawPoints,
        createdAt: now,
      });
      renderLiveLayer();
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pos = screenToCanvas(e.clientX, e.clientY);
    const hitText = [...page.texts].reverse().find((t) => hitTestText(t, pos.x, pos.y));
    if (hitText) {
      onSetEditingItem({ kind: 'text', id: hitText.id });
      return;
    }
    const hitSticky = [...page.stickies].reverse().find((st) => hitTestSticky(st, pos.x, pos.y));
    if (hitSticky) {
      onSetEditingItem({ kind: 'sticky', id: hitSticky.id });
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const rect = liveCanvasRef.current!.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const zoomFactor = e.deltaY < 0 ? 1.09 : 0.92;
    const nextScale = Math.max(0.25, Math.min(4.5, viewport.scale * zoomFactor));
    const worldX = (mx - viewport.x) / viewport.scale;
    const worldY = (my - viewport.y) / viewport.scale;
    onViewportChange({
      scale: nextScale,
      x: mx - worldX * nextScale,
      y: my - worldY * nextScale,
    });
  };

  const canvasCursor = useMemo(() => {
    const preset = brushPresets[activeBrush];
    return buildCanvasCursor({
      activeTool,
      activeBrush,
      brushColor: preset.color,
      brushSize: preset.size,
      eraserSize,
      cursorStyle: tabletSettings.cursorStyle ?? 'dot',
    });
  }, [activeTool, activeBrush, brushPresets, eraserSize, tabletSettings.cursorStyle]);

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden bg-[#18191d]"
      style={{ touchAction: 'none' }}
    >
      <canvas ref={bgCanvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />
      <canvas ref={staticCanvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />
      <canvas
        ref={liveCanvasRef}
        className="absolute inset-0 h-full w-full"
        style={{ touchAction: 'none', cursor: canvasCursor }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPointer}
        onPointerCancel={finishPointer}
        onDoubleClick={handleDoubleClick}
        onWheel={handleWheel}
        onContextMenu={(e) => e.preventDefault()}
      />
    </div>
  );
};
