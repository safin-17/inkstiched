import React from 'react';
import { ChevronLeft, ChevronRight, Layers, Plus, ZoomIn, ZoomOut } from 'lucide-react';
import type { ViewportTransform } from '../types/note3';

interface CornerHUDProps {
  pageIndex: number;
  pageCount: number;
  viewport: ViewportTransform;
  onPrevPage: () => void;
  onNextPage: () => void;
  onAddPage: () => void;
  onToggleOverview: () => void;
  onZoomChange: (scale: number) => void;
  onFitPage: () => void;
}

export const CornerHUD: React.FC<CornerHUDProps> = ({
  pageIndex,
  pageCount,
  viewport,
  onPrevPage,
  onNextPage,
  onAddPage,
  onToggleOverview,
  onZoomChange,
  onFitPage,
}) => {
  return (
    <>
      {/* Bottom-left minimal zoom pill */}
      <div className="n3-pill fixed bottom-4 left-4 z-20 flex items-center gap-1 rounded-full px-2 py-1 text-xs text-white/85">
        <button
          onClick={() => onZoomChange(Math.max(0.25, viewport.scale / 1.15))}
          title="Zoom Out"
          className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-white/10"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={onFitPage}
          title="Reset / Fit Page"
          className="min-w-[42px] rounded-full px-1.5 py-0.5 text-center text-[11px] font-medium tabular-nums hover:bg-white/10"
        >
          {Math.round(viewport.scale * 100)}%
        </button>
        <button
          onClick={() => onZoomChange(Math.min(4.5, viewport.scale * 1.15))}
          title="Zoom In"
          className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-white/10"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Bottom-right minimal page navigation pill */}
      <div className="n3-pill fixed bottom-4 right-4 z-20 flex items-center gap-1 rounded-full px-2 py-1 text-xs text-white/85">
        <button
          onClick={onToggleOverview}
          title="All Pages"
          className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-white/10"
        >
          <Layers className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={onPrevPage}
          disabled={pageIndex === 0}
          title="Previous Page (PageUp)"
          className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-30"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
        <span className="px-1.5 text-[11px] font-medium tabular-nums">
          {pageIndex + 1} / {pageCount}
        </span>
        <button
          onClick={onNextPage}
          disabled={pageIndex >= pageCount - 1}
          title="Next Page (PageDown)"
          className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-30"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={onAddPage}
          title="Add Blank Page"
          className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-white hover:bg-blue-600"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
    </>
  );
};
