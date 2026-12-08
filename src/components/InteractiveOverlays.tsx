import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Copy,
  Italic,
  Minus,
  Plus,
  RotateCw,
  Trash2,
  X,
} from 'lucide-react';
import { NOTE3_COLOR_PALETTE } from '../engine/brushes';
import { getSelectionBoundingBox } from '../engine/hitTest';
import { RULER_HEIGHT, snapAngleDeg } from '../engine/ruler';
import { STICKY_COLORS } from '../engine/shapes';
import type {
  DocumentPage,
  PageStickyItem,
  PageTextItem,
  RulerState,
  SelectionRef,
  StickyNoteColor,
  StudyOverlayMode,
  ViewportTransform,
} from '../types/note3';
import { hasSelection } from '../store/useNotebookStore';

interface InteractiveOverlaysProps {
  page: DocumentPage;
  viewport: ViewportTransform;
  editingItem: { kind: 'text' | 'sticky'; id: string } | null;
  selection: SelectionRef;
  ruler: RulerState;
  studyOverlay: StudyOverlayMode;
  onUpdateText: (id: string, patch: Partial<PageTextItem>) => void;
  onUpdateSticky: (id: string, patch: Partial<PageStickyItem>) => void;
  onCloseEditor: () => void;
  onDeleteSelection: (sel: Partial<SelectionRef>) => void;
  onRecolorSelection: (color: string) => void;
  onDuplicateSelection: () => void;
  onUpdateRuler: (patch: Partial<RulerState>) => void;
  onCloseStudyOverlay: () => void;
}

export const InteractiveOverlays: React.FC<InteractiveOverlaysProps> = ({
  page,
  viewport,
  editingItem,
  selection,
  ruler,
  studyOverlay,
  onUpdateText,
  onUpdateSticky,
  onCloseEditor,
  onDeleteSelection,
  onRecolorSelection,
  onDuplicateSelection,
  onUpdateRuler,
  onCloseStudyOverlay,
}) => {
  const editingText =
    editingItem?.kind === 'text'
      ? page.texts.find((t) => t.id === editingItem.id) ?? null
      : null;
  const editingSticky =
    editingItem?.kind === 'sticky'
      ? page.stickies.find((s) => s.id === editingItem.id) ?? null
      : null;

  const textAreaRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (editingItem) {
      setTimeout(() => textAreaRef.current?.focus(), 20);
    }
  }, [editingItem]);

  // Ruler drag / rotate state
  const rulerDragRef = useRef<{
    mode: 'move' | 'rotate';
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origAngle: number;
  } | null>(null);

  // Study overlay state: spotlight center & radius, curtain height %
  const [spotlight, setSpotlight] = useState({ x: 500, y: 360, r: 150 });
  const [curtainRatio, setCurtainRatio] = useState(0.45);
  const studyDragRef = useRef<'spotlight' | 'curtain' | null>(null);

  const selBox = hasSelection(selection) ? getSelectionBoundingBox(page, selection) : null;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      {/* Inline Text Editor */}
      {editingText && (
        <div
          className="pointer-events-auto absolute"
          style={{
            left: viewport.x + editingText.x * viewport.scale,
            top: viewport.y + editingText.y * viewport.scale,
            width: Math.max(140, editingText.width * viewport.scale),
            minHeight: Math.max(48, editingText.height * viewport.scale),
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {/* Formatting mini-bar */}
          <div className="n3-popover mb-1.5 flex w-max items-center gap-1 rounded-xl px-2 py-1 text-white">
            <button
              onClick={() =>
                onUpdateText(editingText.id, { fontSize: Math.max(10, editingText.fontSize - 2) })
              }
              className="rounded p-1 hover:bg-white/10"
              title="Smaller"
            >
              <Minus className="h-3 w-3" />
            </button>
            <span className="min-w-[24px] text-center text-[11px] tabular-nums">
              {editingText.fontSize}
            </span>
            <button
              onClick={() =>
                onUpdateText(editingText.id, { fontSize: Math.min(72, editingText.fontSize + 2) })
              }
              className="rounded p-1 hover:bg-white/10"
              title="Larger"
            >
              <Plus className="h-3 w-3" />
            </button>
            <div className="mx-0.5 h-4 w-px bg-white/15" />
            <button
              onClick={() => onUpdateText(editingText.id, { bold: !editingText.bold })}
              className={`rounded p-1 ${editingText.bold ? 'bg-blue-600' : 'hover:bg-white/10'}`}
              title="Bold"
            >
              <Bold className="h-3 w-3" />
            </button>
            <button
              onClick={() => onUpdateText(editingText.id, { italic: !editingText.italic })}
              className={`rounded p-1 ${editingText.italic ? 'bg-blue-600' : 'hover:bg-white/10'}`}
              title="Italic"
            >
              <Italic className="h-3 w-3" />
            </button>
            <button
              onClick={() => onUpdateText(editingText.id, { align: 'left' })}
              className={`rounded p-1 ${editingText.align === 'left' ? 'bg-white/20' : 'hover:bg-white/10'}`}
            >
              <AlignLeft className="h-3 w-3" />
            </button>
            <button
              onClick={() => onUpdateText(editingText.id, { align: 'center' })}
              className={`rounded p-1 ${editingText.align === 'center' ? 'bg-white/20' : 'hover:bg-white/10'}`}
            >
              <AlignCenter className="h-3 w-3" />
            </button>
            <button
              onClick={() => onUpdateText(editingText.id, { align: 'right' })}
              className={`rounded p-1 ${editingText.align === 'right' ? 'bg-white/20' : 'hover:bg-white/10'}`}
            >
              <AlignRight className="h-3 w-3" />
            </button>
            <div className="mx-0.5 h-4 w-px bg-white/15" />
            {NOTE3_COLOR_PALETTE.slice(0, 5).map((c) => (
              <button
                key={c}
                onClick={() => onUpdateText(editingText.id, { color: c })}
                className="h-4 w-4 rounded-full border border-white/30"
                style={{ backgroundColor: c }}
              />
            ))}
            <button
              onClick={() => onDeleteSelection({ textIds: [editingText.id] })}
              className="ml-1 rounded p-1 text-red-300 hover:bg-red-500/25"
              title="Delete Text"
            >
              <Trash2 className="h-3 w-3" />
            </button>
            <button
              onClick={onCloseEditor}
              className="rounded p-1 text-white/60 hover:bg-white/10"
              title="Done"
            >
              <X className="h-3 w-3" />
            </button>
          </div>

          <textarea
            ref={textAreaRef}
            value={editingText.text}
            onChange={(e) => onUpdateText(editingText.id, { text: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onCloseEditor();
            }}
            placeholder="Type note..."
            className="w-full resize rounded-lg border-2 border-blue-500 bg-transparent p-2 outline-none"
            style={{
              height: Math.max(54, editingText.height * viewport.scale),
              fontSize: editingText.fontSize * viewport.scale,
              lineHeight: 1.32,
              color: editingText.color,
              fontWeight: editingText.bold ? 700 : 400,
              fontStyle: editingText.italic ? 'italic' : 'normal',
              textAlign: editingText.align,
            }}
          />
        </div>
      )}

      {/* Inline Sticky Note Editor */}
      {editingSticky && (
        <div
          className="pointer-events-auto absolute"
          style={{
            left: viewport.x + editingSticky.x * viewport.scale,
            top: viewport.y + editingSticky.y * viewport.scale,
            width: Math.max(160, editingSticky.width * viewport.scale),
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="n3-popover mb-1.5 flex w-max items-center gap-1.5 rounded-xl px-2 py-1 text-white">
            {(Object.keys(STICKY_COLORS) as StickyNoteColor[]).map((col) => (
              <button
                key={col}
                onClick={() => onUpdateSticky(editingSticky.id, { color: col })}
                className={`h-4 w-4 rounded-full border ${
                  editingSticky.color === col ? 'scale-110 ring-2 ring-white' : 'border-black/20'
                }`}
                style={{ backgroundColor: STICKY_COLORS[col].bg }}
              />
            ))}
            <button
              onClick={() => onDeleteSelection({ stickyIds: [editingSticky.id] })}
              className="ml-1 rounded p-1 text-red-300 hover:bg-red-500/25"
              title="Delete Sticky"
            >
              <Trash2 className="h-3 w-3" />
            </button>
            <button
              onClick={onCloseEditor}
              className="rounded p-1 text-white/60 hover:bg-white/10"
              title="Done"
            >
              <X className="h-3 w-3" />
            </button>
          </div>

          <textarea
            ref={textAreaRef}
            value={editingSticky.text}
            onChange={(e) => onUpdateSticky(editingSticky.id, { text: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onCloseEditor();
            }}
            placeholder="Sticky note..."
            className="w-full resize-none rounded-xl border-2 p-3 shadow-2xl outline-none"
            style={{
              height: Math.max(120, editingSticky.height * viewport.scale),
              backgroundColor: STICKY_COLORS[editingSticky.color].bg,
              borderColor: STICKY_COLORS[editingSticky.color].border,
              color: STICKY_COLORS[editingSticky.color].text,
              fontSize: 15 * viewport.scale,
              lineHeight: 1.4,
            }}
          />
        </div>
      )}

      {/* Selection Quick Action Bar */}
      {selBox && !editingItem && (
        <div
          className="n3-pill pointer-events-auto absolute flex items-center gap-1.5 rounded-full px-2.5 py-1 text-white"
          style={{
            left: Math.max(12, viewport.x + selBox.minX * viewport.scale),
            top: Math.max(46, viewport.y + selBox.minY * viewport.scale - 40),
          }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {(selection.strokeIds.length > 0 || selection.shapeIds.length > 0) && (
            <div className="flex items-center gap-1 pr-1">
              {NOTE3_COLOR_PALETTE.slice(0, 5).map((c) => (
                <button
                  key={c}
                  onClick={() => onRecolorSelection(c)}
                  className="h-4 w-4 rounded-full border border-white/30 transition hover:scale-110"
                  style={{ backgroundColor: c }}
                  title="Recolor Selection"
                />
              ))}
            </div>
          )}
          <button
            onClick={onDuplicateSelection}
            className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] hover:bg-white/15"
            title="Duplicate (Ctrl+D)"
          >
            <Copy className="h-3 w-3" />
          </button>
          <button
            onClick={() => onDeleteSelection(selection)}
            className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] text-red-300 hover:bg-red-500/25"
            title="Delete (Del)"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Precision Draggable & Rotatable Ruler */}
      {ruler.visible && (
        <div
          className="pointer-events-auto absolute flex items-center justify-between rounded-lg border border-sky-300/40 bg-sky-950/55 text-white shadow-2xl backdrop-blur-md"
          style={{
            width: ruler.length * viewport.scale,
            height: RULER_HEIGHT * viewport.scale,
            left: viewport.x + ruler.x * viewport.scale,
            top: viewport.y + ruler.y * viewport.scale,
            transform: `translate(-50%, -50%) rotate(${ruler.angleDeg}deg)`,
            cursor: 'grab',
          }}
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            rulerDragRef.current = {
              mode: 'move',
              startClientX: e.clientX,
              startClientY: e.clientY,
              origX: ruler.x,
              origY: ruler.y,
              origAngle: ruler.angleDeg,
            };
          }}
          onPointerMove={(e) => {
            if (!rulerDragRef.current) return;
            if (rulerDragRef.current.mode === 'move') {
              const dx = (e.clientX - rulerDragRef.current.startClientX) / viewport.scale;
              const dy = (e.clientY - rulerDragRef.current.startClientY) / viewport.scale;
              onUpdateRuler({
                x: rulerDragRef.current.origX + dx,
                y: rulerDragRef.current.origY + dy,
              });
            } else {
              const cx = viewport.x + ruler.x * viewport.scale;
              const cy = viewport.y + ruler.y * viewport.scale;
              const deg = (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI;
              onUpdateRuler({ angleDeg: snapAngleDeg(deg) });
            }
          }}
          onPointerUp={(e) => {
            rulerDragRef.current = null;
            try {
              e.currentTarget.releasePointerCapture(e.pointerId);
            } catch {}
          }}
          onWheel={(e) => {
            e.stopPropagation();
            const delta = e.deltaY > 0 ? 3 : -3;
            onUpdateRuler({ angleDeg: snapAngleDeg(ruler.angleDeg + delta, 1.5) });
          }}
        >
          {/* Tick marks along top edge */}
          <div className="pointer-events-none absolute inset-x-3 top-0 flex justify-between">
            {Array.from({ length: 21 }).map((_, idx) => (
              <span
                key={idx}
                className="w-px bg-sky-200/70"
                style={{ height: idx % 5 === 0 ? 12 : 6 }}
              />
            ))}
          </div>

          <button
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onUpdateRuler({ visible: false })}
            className="ml-2 flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-white/80 hover:bg-red-500/70"
            title="Close Ruler (R)"
          >
            <X className="h-3.5 w-3.5" />
          </button>

          <span className="pointer-events-none rounded-full bg-black/40 px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-sky-100">
            {Math.round(ruler.angleDeg)}° · Draw along edge
          </span>

          {/* Rotate handle */}
          <div
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.parentElement?.setPointerCapture(e.pointerId);
              rulerDragRef.current = {
                mode: 'rotate',
                startClientX: e.clientX,
                startClientY: e.clientY,
                origX: ruler.x,
                origY: ruler.y,
                origAngle: ruler.angleDeg,
              };
            }}
            className="mr-2 flex h-7 w-7 cursor-alias items-center justify-center rounded-full bg-sky-500/80 text-white shadow hover:bg-sky-400"
            title="Drag to Rotate"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </div>
        </div>
      )}

      {/* Spotlight Study Overlay */}
      {studyOverlay === 'spotlight' && (
        <div
          className="pointer-events-auto fixed inset-0 cursor-move"
          style={{
            background: `radial-gradient(circle ${spotlight.r}px at ${spotlight.x}px ${spotlight.y}px, transparent 0%, transparent 96%, rgba(0,0,0,0.82) 100%)`,
          }}
          onPointerDown={(e) => {
            studyDragRef.current = 'spotlight';
            setSpotlight((s) => ({ ...s, x: e.clientX, y: e.clientY }));
          }}
          onPointerMove={(e) => {
            if (studyDragRef.current === 'spotlight') {
              setSpotlight((s) => ({ ...s, x: e.clientX, y: e.clientY }));
            }
          }}
          onPointerUp={() => {
            studyDragRef.current = null;
          }}
          onWheel={(e) => {
            setSpotlight((s) => ({
              ...s,
              r: Math.max(60, Math.min(450, s.r + (e.deltaY < 0 ? 15 : -15))),
            }));
          }}
        >
          <button
            onClick={onCloseStudyOverlay}
            className="fixed right-6 top-14 rounded-full border border-white/20 bg-black/75 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-md hover:bg-white/20"
          >
            Exit Spotlight
          </button>
        </div>
      )}

      {/* Reveal Curtain Study Overlay */}
      {studyOverlay === 'curtain' && (
        <div
          className="pointer-events-auto fixed inset-x-0 bottom-0 flex flex-col items-center border-t-4 border-blue-400 bg-[#0d0f14]/95 shadow-2xl"
          style={{ top: `${Math.round(curtainRatio * 100)}%` }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            studyDragRef.current = 'curtain';
          }}
          onPointerMove={(e) => {
            if (studyDragRef.current === 'curtain') {
              const next = Math.max(0.08, Math.min(0.92, e.clientY / window.innerHeight));
              setCurtainRatio(next);
            }
          }}
          onPointerUp={() => {
            studyDragRef.current = null;
          }}
        >
          <div className="mt-2 flex items-center gap-3 rounded-full border border-white/15 bg-white/10 px-4 py-1 text-xs text-white/85">
            <span>Drag handle to reveal notes</span>
            <button
              onClick={onCloseStudyOverlay}
              onPointerDown={(e) => e.stopPropagation()}
              className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] hover:bg-red-500/70"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
