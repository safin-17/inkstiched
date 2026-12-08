import React, { useState } from 'react';
import {
  ArrowRight,
  Brush,
  ChevronDown,
  ChevronUp,
  Circle,
  Diamond,
  Download,
  Eraser,
  Eye,
  Feather,
  FileDown,
  FilePlus2,
  FolderOpen,
  Grid,
  Highlighter,
  ImagePlus,
  Minus,
  MousePointer2,
  MoreHorizontal,
  MoveHorizontal,
  Paintbrush,
  PanelTopClose,
  Pen,
  Pencil,
  Pipette,
  Plus,
  Redo2,
  Ruler,
  Save,
  Shapes,
  Sliders,
  Sparkles,
  Square,
  StickyNote,
  Trash2,
  Triangle,
  Type,
  Undo2,
  Wand2,
} from 'lucide-react';
import { NOTE3_BRUSH_PRESETS, NOTE3_COLOR_PALETTE } from '../engine/brushes';
import type {
  ActiveTool,
  BoardTheme,
  BrushPreset,
  BrushType,
  ShapeKind,
  ShapePreset,
  StudyOverlayMode,
  TabletSettings,
} from '../types/note3';

export type DockPopover = 'brush' | 'eraser' | 'shape' | 'insert' | 'board' | 'more' | null;

interface FloatingDockProps {
  activeTool: ActiveTool;
  activeBrush: BrushType;
  brushPresets: Record<BrushType, BrushPreset>;
  shapePreset: ShapePreset;
  eraserSize: number;
  boardTheme: BoardTheme;
  pageBgColor?: string;
  rulerVisible: boolean;
  studyOverlay: StudyOverlayMode;
  canUndo: boolean;
  canRedo: boolean;
  tabletSettings: TabletSettings;
  openPopover: DockPopover;
  onSetOpenPopover: (p: DockPopover) => void;
  onSelectTool: (t: ActiveTool) => void;
  onSelectBrush: (b: BrushType) => void;
  onUpdateBrushPreset: (b: BrushType, patch: Partial<BrushPreset>) => void;
  onUpdateShapePreset: (patch: Partial<ShapePreset>) => void;
  onSetEraserSize: (size: number) => void;
  onClearPage: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onImport: () => void;
  onSetBoardTheme: (theme: BoardTheme) => void;
  onSetPageBgColor: (color: string, applyAll?: boolean) => void;
  onToggleRuler: () => void;
  onSetStudyOverlay: (mode: StudyOverlayMode) => void;
  onNewNotebook: () => void;
  onSaveNotebook: () => void;
  onOpenNotebook: () => void;
  onExportPdf: () => void;
  onExportPng: () => void;
  onUpdateTabletSettings: (patch: Partial<TabletSettings>) => void;
}

const BRUSH_ICONS: Record<BrushType, React.ReactNode> = {
  'hard-pen': <Pen className="h-4 w-4" />,
  'soft-pen': <Feather className="h-4 w-4" />,
  calligraphy: <Brush className="h-4 w-4" />,
  paintbrush: <Paintbrush className="h-4 w-4" />,
  highlighter: <Highlighter className="h-4 w-4" />,
  pencil: <Pencil className="h-4 w-4" />,
  laser: <Sparkles className="h-4 w-4" />,
  'smart-pen': <Wand2 className="h-4 w-4" />,
};

const SHAPE_OPTIONS: { kind: ShapeKind; label: string; icon: React.ReactNode }[] = [
  { kind: 'line', label: 'Line', icon: <Minus className="h-4 w-4" /> },
  { kind: 'arrow', label: 'Arrow', icon: <ArrowRight className="h-4 w-4" /> },
  { kind: 'double-arrow', label: '2-Way', icon: <MoveHorizontal className="h-4 w-4" /> },
  { kind: 'rect', label: 'Rect', icon: <Square className="h-4 w-4" /> },
  { kind: 'rounded-rect', label: 'Round', icon: <Square className="h-4 w-4 rounded" /> },
  { kind: 'ellipse', label: 'Ellipse', icon: <Circle className="h-4 w-4" /> },
  { kind: 'triangle', label: 'Triangle', icon: <Triangle className="h-4 w-4" /> },
  { kind: 'right-triangle', label: 'Right △', icon: <Triangle className="h-4 w-4 -rotate-90" /> },
  { kind: 'diamond', label: 'Diamond', icon: <Diamond className="h-4 w-4" /> },
  { kind: 'axes', label: 'X/Y Axes', icon: <Plus className="h-4 w-4" /> },
];

const QUICK_SIZES = [2, 5, 10, 20];

const PAGE_COLORS: { color: string; label: string }[] = [
  { color: '#ffffff', label: 'White' },
  { color: '#fdf8ec', label: 'Warm Cream' },
  { color: '#f4f1ea', label: 'Soft Paper' },
  { color: '#eff6ff', label: 'Pale Sky' },
  { color: '#eef7f2', label: 'Mint' },
  { color: '#f3e8d2', label: 'Sepia' },
  { color: '#1e3a2f', label: 'Note 3 Green' },
  { color: '#0f172a', label: 'Midnight' },
  { color: '#14161a', label: 'Charcoal' },
  { color: '#09090b', label: 'Pitch Black' },
];

const BOARD_THEMES: { id: BoardTheme; label: string; preview: string }[] = [
  { id: 'whiteboard', label: 'Plain', preview: '#ffffff' },
  { id: 'dot-grid', label: 'Dot Grid', preview: '#f1f5f9' },
  { id: 'graph-grid', label: 'Graph', preview: '#e2e8f0' },
  { id: 'ruled', label: 'Ruled', preview: '#eff6ff' },
  { id: 'cornell', label: 'Cornell', preview: '#f8fafc' },
  { id: 'isometric', label: 'Isometric', preview: '#f1f5f9' },
  { id: 'chalkboard', label: 'Chalkboard', preview: '#1e3a2f' },
  { id: 'dark', label: 'Matte Dark', preview: '#14161a' },
];

export const FloatingDock: React.FC<FloatingDockProps> = ({
  activeTool,
  activeBrush,
  brushPresets,
  shapePreset,
  eraserSize,
  boardTheme,
  pageBgColor,
  rulerVisible,
  studyOverlay,
  canUndo,
  canRedo,
  tabletSettings,
  openPopover,
  onSetOpenPopover,
  onSelectTool,
  onSelectBrush,
  onUpdateBrushPreset,
  onUpdateShapePreset,
  onSetEraserSize,
  onClearPage,
  onUndo,
  onRedo,
  onImport,
  onSetBoardTheme,
  onSetPageBgColor,
  onToggleRuler,
  onSetStudyOverlay,
  onNewNotebook,
  onSaveNotebook,
  onOpenNotebook,
  onExportPdf,
  onExportPng,
  onUpdateTabletSettings,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const currentPreset = brushPresets[activeBrush];

  const handleEyedropper = async () => {
    if ('EyeDropper' in window) {
      try {
        // @ts-expect-error EyeDropper API in Chromium
        const dropper = new window.EyeDropper();
        const res = await dropper.open();
        if (res?.sRGBHex) {
          onUpdateBrushPreset(activeBrush, { color: res.sRGBHex });
        }
      } catch {
        // cancelled
      }
    }
  };

  if (collapsed) {
    return (
      <div className="fixed bottom-4 left-1/2 z-30 -translate-x-1/2">
        <button
          onClick={() => setCollapsed(false)}
          className="flex items-center gap-1.5 rounded-full border border-white/15 bg-[#1b1d23]/85 px-3.5 py-2 text-xs font-medium text-white/85 shadow-2xl backdrop-blur-xl transition hover:bg-[#252830]"
        >
          <ChevronUp className="h-3.5 w-3.5" />
          <span>Tools</span>
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-4 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center gap-2.5">
      {/* Popover: Brush Styles (Note 3 8-Brush Suite) */}
      {openPopover === 'brush' && (
        <div className="n3-popover w-[344px] rounded-2xl p-3.5 text-white">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wide text-white/95">
              {NOTE3_BRUSH_PRESETS[activeBrush].label}
            </span>
            <span className="text-[11px] text-white/60">
              {NOTE3_BRUSH_PRESETS[activeBrush].description}
            </span>
          </div>

          <div className="mb-3 grid grid-cols-4 gap-1.5">
            {(Object.keys(NOTE3_BRUSH_PRESETS) as BrushType[]).map((bKey) => {
              const preset = NOTE3_BRUSH_PRESETS[bKey];
              const isSelected = activeBrush === bKey && activeTool === 'brush';
              return (
                <button
                  key={bKey}
                  onClick={() => onSelectBrush(bKey)}
                  className={`flex flex-col items-center gap-1 rounded-xl px-1.5 py-2 text-[10px] font-medium transition ${
                    isSelected
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                      : 'bg-white/10 text-white/80 hover:bg-white/20 hover:text-white'
                  }`}
                >
                  {BRUSH_ICONS[bKey]}
                  <span className="truncate">{preset.label}</span>
                </button>
              );
            })}
          </div>

          <div className="mb-3 flex items-center gap-2">
            <div className="flex items-center gap-1">
              {QUICK_SIZES.map((sz) => (
                <button
                  key={sz}
                  onClick={() => onUpdateBrushPreset(activeBrush, { size: sz })}
                  className={`flex h-7 w-7 items-center justify-center rounded-lg transition ${
                    Math.abs(currentPreset.size - sz) < 1.5
                      ? 'bg-white/20 ring-1 ring-blue-400'
                      : 'bg-white/5 hover:bg-white/10'
                  }`}
                  title={`${sz}px`}
                >
                  <span
                    className="rounded-full bg-white"
                    style={{ width: Math.min(16, sz + 2), height: Math.min(16, sz + 2) }}
                  />
                </button>
              ))}
            </div>
            <input
              type="range"
              min={1}
              max={42}
              value={currentPreset.size}
              onChange={(e) =>
                onUpdateBrushPreset(activeBrush, { size: Number(e.target.value) })
              }
              className="h-1.5 flex-1 cursor-pointer accent-blue-500"
            />
            <span className="w-7 text-right text-[11px] tabular-nums text-white/70">
              {currentPreset.size}
            </span>
          </div>

          <div className="flex items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {NOTE3_COLOR_PALETTE.map((c) => (
                <button
                  key={c}
                  onClick={() => onUpdateBrushPreset(activeBrush, { color: c })}
                  className={`h-6 w-6 rounded-full border transition ${
                    currentPreset.color.toLowerCase() === c.toLowerCase()
                      ? 'scale-110 border-blue-400 ring-2 ring-blue-400/50'
                      : 'border-white/25 hover:scale-105'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <div className="flex items-center gap-1">
              <label
                className="flex h-6 w-6 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-white/25 bg-gradient-to-tr from-pink-500 via-yellow-400 to-cyan-400"
                title="Custom Color"
              >
                <input
                  type="color"
                  value={currentPreset.color}
                  onChange={(e) =>
                    onUpdateBrushPreset(activeBrush, { color: e.target.value })
                  }
                  className="h-8 w-8 cursor-pointer opacity-0"
                />
              </label>
              {'EyeDropper' in window && (
                <button
                  onClick={handleEyedropper}
                  title="Eyedropper"
                  className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-white/80 hover:bg-white/20"
                >
                  <Pipette className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Popover: Shapes */}
      {openPopover === 'shape' && (
        <div className="n3-popover w-80 rounded-2xl p-3.5 text-white">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-white/95">Shapes</span>
            <span className="text-[10px] text-white/60">Hold Shift for square / 45°</span>
          </div>
          <div className="mb-3 grid grid-cols-5 gap-1.5">
            {SHAPE_OPTIONS.map((opt) => (
              <button
                key={opt.kind}
                onClick={() => {
                  onUpdateShapePreset({ kind: opt.kind });
                  onSelectTool('shape');
                }}
                className={`flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-[10px] transition ${
                  shapePreset.kind === opt.kind && activeTool === 'shape'
                    ? 'bg-blue-600 text-white'
                    : 'bg-white/10 text-white/80 hover:bg-white/20'
                }`}
              >
                {opt.icon}
                <span className="truncate">{opt.label}</span>
              </button>
            ))}
          </div>

          <div className="mb-2.5 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => onUpdateShapePreset({ dashed: !shapePreset.dashed })}
                className={`rounded-lg px-2 py-1 text-[11px] ${
                  shapePreset.dashed ? 'bg-blue-600 text-white' : 'bg-white/10 text-white/80'
                }`}
              >
                Dashed
              </button>
              <button
                onClick={() => onUpdateShapePreset({ filled: !shapePreset.filled })}
                className={`rounded-lg px-2 py-1 text-[11px] ${
                  shapePreset.filled ? 'bg-blue-600 text-white' : 'bg-white/10 text-white/80'
                }`}
              >
                Fill
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="range"
                min={1}
                max={12}
                value={shapePreset.strokeWidth}
                onChange={(e) => onUpdateShapePreset({ strokeWidth: Number(e.target.value) })}
                className="h-1 w-20 accent-blue-500"
              />
              <span className="w-5 text-right text-[11px] tabular-nums text-white/70">
                {shapePreset.strokeWidth}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {NOTE3_COLOR_PALETTE.slice(0, 8).map((c) => (
              <button
                key={c}
                onClick={() => onUpdateShapePreset({ color: c })}
                className={`h-5 w-5 rounded-full border ${
                  shapePreset.color.toLowerCase() === c.toLowerCase()
                    ? 'scale-110 border-blue-400 ring-2 ring-blue-400/50'
                    : 'border-white/25'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>
      )}

      {/* Popover: Eraser */}
      {openPopover === 'eraser' && (
        <div className="n3-popover w-64 rounded-2xl p-3 text-white">
          <div className="mb-2 grid grid-cols-2 gap-1.5">
            <button
              onClick={() => onSelectTool('eraser-stroke')}
              className={`rounded-xl px-2.5 py-2 text-xs font-medium transition ${
                activeTool === 'eraser-stroke'
                  ? 'bg-red-500/85 text-white'
                  : 'bg-white/10 text-white/80 hover:bg-white/20'
              }`}
            >
              Stroke Eraser
            </button>
            <button
              onClick={() => onSelectTool('eraser-area')}
              className={`rounded-xl px-2.5 py-2 text-xs font-medium transition ${
                activeTool === 'eraser-area'
                  ? 'bg-red-500/85 text-white'
                  : 'bg-white/10 text-white/80 hover:bg-white/20'
              }`}
            >
              Area Eraser
            </button>
          </div>
          <div className="mb-2.5 flex items-center gap-2">
            <span className="text-[11px] text-white/60">Size</span>
            <input
              type="range"
              min={8}
              max={64}
              value={eraserSize}
              onChange={(e) => onSetEraserSize(Number(e.target.value))}
              className="h-1.5 flex-1 cursor-pointer accent-red-500"
            />
            <span className="w-6 text-right text-[11px] tabular-nums text-white/70">
              {eraserSize}
            </span>
          </div>
          <button
            onClick={() => {
              onClearPage();
              onSetOpenPopover(null);
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-red-500/15 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-500/30"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Page Notes
          </button>
        </div>
      )}

      {/* Popover: Insert / Import */}
      {openPopover === 'insert' && (
        <div className="n3-popover w-56 rounded-2xl p-2.5 text-white">
          <button
            onClick={() => {
              onSetOpenPopover(null);
              onImport();
            }}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs hover:bg-white/10"
          >
            <ImagePlus className="h-4 w-4 text-blue-400" />
            <span>Import PDF / PPTX / Image</span>
          </button>
          <button
            onClick={() => {
              onSelectTool('sticky');
              onSetOpenPopover(null);
            }}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs hover:bg-white/10"
          >
            <StickyNote className="h-4 w-4 text-yellow-400" />
            <span>Place Sticky Note (N)</span>
          </button>
        </div>
      )}

      {/* Popover: Page Color & Paper Surface */}
      {openPopover === 'board' && (
        <div className="n3-popover w-80 rounded-2xl p-3.5 text-white">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-white/90">Page Color</span>
            <button
              onClick={() => {
                const activeColor =
                  pageBgColor ??
                  (boardTheme === 'chalkboard'
                    ? '#1e3a2f'
                    : boardTheme === 'dark'
                      ? '#14161a'
                      : '#ffffff');
                onSetPageBgColor(activeColor, true);
              }}
              className="rounded-lg bg-white/10 px-2 py-0.5 text-[10px] font-medium text-white/80 hover:bg-white/20"
            >
              Apply to All
            </button>
          </div>
          <div className="mb-3 flex flex-wrap items-center gap-1.5">
            {PAGE_COLORS.map((pc) => {
              const currentHex =
                pageBgColor ??
                (boardTheme === 'chalkboard'
                  ? '#1e3a2f'
                  : boardTheme === 'dark'
                    ? '#14161a'
                    : '#ffffff');
              const isSelected = currentHex.toLowerCase() === pc.color.toLowerCase();
              return (
                <button
                  key={pc.color}
                  onClick={() => onSetPageBgColor(pc.color, false)}
                  title={pc.label}
                  className={`h-6 w-6 rounded-full border transition ${
                    isSelected
                      ? 'scale-110 border-blue-400 ring-2 ring-blue-400/60'
                      : 'border-white/30 hover:scale-105'
                  }`}
                  style={{ backgroundColor: pc.color }}
                />
              );
            })}
            <label
              className="flex h-6 w-6 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-white/30 bg-gradient-to-tr from-pink-500 via-yellow-400 to-cyan-400"
              title="Custom Page Color"
            >
              <input
                type="color"
                value={pageBgColor ?? '#ffffff'}
                onChange={(e) => onSetPageBgColor(e.target.value, false)}
                className="h-8 w-8 cursor-pointer opacity-0"
              />
            </label>
          </div>

          <div className="mb-2 text-xs font-semibold text-white/90">Paper Pattern</div>
          <div className="grid grid-cols-4 gap-1.5">
            {BOARD_THEMES.map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  onSetBoardTheme(t.id);
                  onSetOpenPopover(null);
                }}
                className={`flex flex-col items-center gap-1 rounded-xl p-1.5 text-[10px] transition ${
                  boardTheme === t.id
                    ? 'bg-blue-600/40 ring-1 ring-blue-400'
                    : 'bg-white/10 hover:bg-white/20'
                }`}
              >
                <span
                  className="h-5 w-full rounded-md border border-white/25"
                  style={{ backgroundColor: t.preview }}
                />
                <span className="truncate text-white/85">{t.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Popover: More (Tools, File, Tablet Settings) */}
      {openPopover === 'more' && (
        <div className="n3-popover w-72 rounded-2xl p-3.5 text-white">
          <div className="mb-2 text-[11px] font-semibold text-white/85">Study & Presentation</div>
          <div className="mb-3 grid grid-cols-3 gap-1.5">
            <button
              onClick={() => {
                onToggleRuler();
                onSetOpenPopover(null);
              }}
              className={`flex flex-col items-center gap-1 rounded-xl px-2 py-2 text-[10px] ${
                rulerVisible ? 'bg-sky-600 text-white' : 'bg-white/10 text-white/85 hover:bg-white/20'
              }`}
            >
              <Ruler className="h-3.5 w-3.5" />
              Ruler (R)
            </button>
            <button
              onClick={() => {
                onSetStudyOverlay(studyOverlay === 'spotlight' ? 'none' : 'spotlight');
                onSetOpenPopover(null);
              }}
              className={`flex flex-col items-center gap-1 rounded-xl px-2 py-2 text-[10px] ${
                studyOverlay === 'spotlight'
                  ? 'bg-amber-600 text-white'
                  : 'bg-white/10 text-white/85 hover:bg-white/20'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              Spotlight
            </button>
            <button
              onClick={() => {
                onSetStudyOverlay(studyOverlay === 'curtain' ? 'none' : 'curtain');
                onSetOpenPopover(null);
              }}
              className={`flex flex-col items-center gap-1 rounded-xl px-2 py-2 text-[10px] ${
                studyOverlay === 'curtain'
                  ? 'bg-blue-600 text-white'
                  : 'bg-white/10 text-white/85 hover:bg-white/20'
              }`}
            >
              <PanelTopClose className="h-3.5 w-3.5" />
              Curtain
            </button>
          </div>

          <div className="mb-2.5 grid grid-cols-2 gap-1.5 border-t border-white/10 pt-2.5">
            <button
              onClick={() => {
                onNewNotebook();
                onSetOpenPopover(null);
              }}
              className="flex items-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-2 text-xs hover:bg-white/20"
            >
              <FilePlus2 className="h-3.5 w-3.5 text-sky-400" />
              New Note
            </button>
            <button
              onClick={() => {
                onOpenNotebook();
                onSetOpenPopover(null);
              }}
              className="flex items-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-2 text-xs hover:bg-white/20"
            >
              <FolderOpen className="h-3.5 w-3.5 text-amber-400" />
              Open .note3
            </button>
            <button
              onClick={() => {
                onSaveNotebook();
                onSetOpenPopover(null);
              }}
              className="flex items-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-2 text-xs hover:bg-white/20"
            >
              <Save className="h-3.5 w-3.5 text-blue-400" />
              Save .note3
            </button>
            <button
              onClick={() => {
                onExportPdf();
                onSetOpenPopover(null);
              }}
              className="flex items-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-2 text-xs hover:bg-white/20"
            >
              <FileDown className="h-3.5 w-3.5 text-emerald-400" />
              Export PDF
            </button>
            <button
              onClick={() => {
                onExportPng();
                onSetOpenPopover(null);
              }}
              className="col-span-2 flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-2 text-xs hover:bg-white/20"
            >
              <Download className="h-3.5 w-3.5 text-purple-400" />
              Export Current Page PNG
            </button>
          </div>

          <div className="border-t border-white/10 pt-2.5">
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-white/80">
              <Sliders className="h-3.5 w-3.5 text-blue-400" />
              Graphics Tablet Tuning
            </div>

            <div className="mb-2 flex items-center justify-between gap-2 text-[11px]">
              <span className="text-white/65">Smoothing</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(tabletSettings.smoothingStrength * 100)}
                onChange={(e) =>
                  onUpdateTabletSettings({ smoothingStrength: Number(e.target.value) / 100 })
                }
                className="h-1 w-28 accent-blue-500"
              />
              <span className="w-7 text-right tabular-nums text-white/70">
                {Math.round(tabletSettings.smoothingStrength * 100)}%
              </span>
            </div>

            <div className="mb-2 flex items-center justify-between gap-2 text-[11px]">
              <span className="text-white/65">Pressure</span>
              <input
                type="range"
                min={50}
                max={180}
                value={Math.round(tabletSettings.pressureSensitivity * 100)}
                onChange={(e) =>
                  onUpdateTabletSettings({ pressureSensitivity: Number(e.target.value) / 100 })
                }
                className="h-1 w-28 accent-blue-500"
              />
              <span className="w-7 text-right tabular-nums text-white/70">
                {tabletSettings.pressureSensitivity.toFixed(1)}x
              </span>
            </div>

            <div className="mb-2 flex items-center justify-between text-[11px] text-white/80">
              <span className="text-white/65">Pointer</span>
              <div className="flex items-center gap-1 rounded-lg bg-white/10 p-0.5">
                <button
                  onClick={() => onUpdateTabletSettings({ cursorStyle: 'dot' })}
                  className={`rounded-md px-2 py-0.5 text-[10px] font-medium transition ${
                    (tabletSettings.cursorStyle ?? 'dot') === 'dot'
                      ? 'bg-blue-600 text-white'
                      : 'text-white/70 hover:text-white'
                  }`}
                >
                  Small Dot
                </button>
                <button
                  onClick={() => onUpdateTabletSettings({ cursorStyle: 'pen' })}
                  className={`rounded-md px-2 py-0.5 text-[10px] font-medium transition ${
                    tabletSettings.cursorStyle === 'pen'
                      ? 'bg-blue-600 text-white'
                      : 'text-white/70 hover:text-white'
                  }`}
                >
                  Small Pen
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-white/80">
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={tabletSettings.palmRejection}
                  onChange={(e) => onUpdateTabletSettings({ palmRejection: e.target.checked })}
                  className="accent-blue-500"
                />
                Palm Rejection
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={tabletSettings.tailEraserEnabled}
                  onChange={(e) =>
                    onUpdateTabletSettings({ tailEraserEnabled: e.target.checked })
                  }
                  className="accent-blue-500"
                />
                Tail Eraser
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Primary Floating Minimal Pill Toolbar */}
      <div className="n3-dock flex items-center gap-1 rounded-2xl px-2 py-1.5">
        <button
          onClick={() => {
            onSelectTool('select');
            onSetOpenPopover(null);
          }}
          title="Select / Move (V)"
          className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
            activeTool === 'select'
              ? 'bg-blue-600 text-white'
              : 'text-white/75 hover:bg-white/10 hover:text-white'
          }`}
        >
          <MousePointer2 className="h-4 w-4" />
        </button>

        <button
          onClick={() => {
            if (activeTool !== 'brush') onSelectTool('brush');
            onSetOpenPopover(openPopover === 'brush' ? null : 'brush');
          }}
          title={`${NOTE3_BRUSH_PRESETS[activeBrush].label} (B)`}
          className={`relative flex h-9 items-center gap-1.5 rounded-xl px-2.5 transition ${
            activeTool === 'brush'
              ? 'bg-blue-600 text-white shadow-md shadow-blue-600/25'
              : 'text-white/75 hover:bg-white/10 hover:text-white'
          }`}
        >
          {BRUSH_ICONS[activeBrush]}
          <span
            className="h-2.5 w-2.5 rounded-full border border-white/50"
            style={{ backgroundColor: currentPreset.color }}
          />
        </button>

        <button
          onClick={() => {
            if (activeTool !== 'eraser-stroke' && activeTool !== 'eraser-area') {
              onSelectTool('eraser-stroke');
            }
            onSetOpenPopover(openPopover === 'eraser' ? null : 'eraser');
          }}
          title="Eraser (E)"
          className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
            activeTool === 'eraser-stroke' || activeTool === 'eraser-area'
              ? 'bg-red-500/90 text-white'
              : 'text-white/75 hover:bg-white/10 hover:text-white'
          }`}
        >
          <Eraser className="h-4 w-4" />
        </button>

        <button
          onClick={() => {
            onSelectTool('text');
            onSetOpenPopover(null);
          }}
          title="Text Box (T)"
          className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
            activeTool === 'text'
              ? 'bg-blue-600 text-white'
              : 'text-white/75 hover:bg-white/10 hover:text-white'
          }`}
        >
          <Type className="h-4 w-4" />
        </button>

        <button
          onClick={() => {
            if (activeTool !== 'shape') onSelectTool('shape');
            onSetOpenPopover(openPopover === 'shape' ? null : 'shape');
          }}
          title="Shapes (S)"
          className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
            activeTool === 'shape'
              ? 'bg-blue-600 text-white'
              : 'text-white/75 hover:bg-white/10 hover:text-white'
          }`}
        >
          <Shapes className="h-4 w-4" />
        </button>

        <div className="mx-0.5 h-5 w-px bg-white/15" />

        <button
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo (Ctrl+Z)"
          className="flex h-9 w-9 items-center justify-center rounded-xl text-white/75 transition hover:bg-white/10 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <Undo2 className="h-4 w-4" />
        </button>

        <button
          onClick={onRedo}
          disabled={!canRedo}
          title="Redo (Ctrl+Y)"
          className="flex h-9 w-9 items-center justify-center rounded-xl text-white/75 transition hover:bg-white/10 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <Redo2 className="h-4 w-4" />
        </button>

        <div className="mx-0.5 h-5 w-px bg-white/15" />

        <button
          onClick={() => onSetOpenPopover(openPopover === 'insert' ? null : 'insert')}
          title="Insert Sticky / Import PDF, PPTX, Image"
          className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
            openPopover === 'insert' || activeTool === 'sticky'
              ? 'bg-white/15 text-white'
              : 'text-white/75 hover:bg-white/10 hover:text-white'
          }`}
        >
          <ImagePlus className="h-4 w-4" />
        </button>

        <button
          onClick={() => onSetOpenPopover(openPopover === 'board' ? null : 'board')}
          title="Paper & Board Surface"
          className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
            openPopover === 'board'
              ? 'bg-white/15 text-white'
              : 'text-white/75 hover:bg-white/10 hover:text-white'
          }`}
        >
          <Grid className="h-4 w-4" />
        </button>

        <button
          onClick={() => onSetOpenPopover(openPopover === 'more' ? null : 'more')}
          title="Ruler, Study Tools, Save & Export"
          className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
            openPopover === 'more' || rulerVisible || studyOverlay !== 'none'
              ? 'bg-white/15 text-white'
              : 'text-white/75 hover:bg-white/10 hover:text-white'
          }`}
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>

        <button
          onClick={() => {
            onSetOpenPopover(null);
            setCollapsed(true);
          }}
          title="Minimize Toolbar"
          className="flex h-9 w-7 items-center justify-center rounded-xl text-white/50 transition hover:bg-white/10 hover:text-white"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
