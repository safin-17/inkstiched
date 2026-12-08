import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Copy, Search, Star, Trash2, X } from 'lucide-react';
import type { DocumentPage } from '../types/note3';

interface PageOverviewDrawerProps {
  open: boolean;
  pages: DocumentPage[];
  activePageIndex: number;
  onClose: () => void;
  onSelectPage: (index: number) => void;
  onDuplicatePage: (index: number) => void;
  onDeletePage: (index: number) => void;
  onToggleBookmark: (index: number) => void;
  onRenamePage: (index: number, title: string) => void;
  onMovePage: (fromIndex: number, toIndex: number) => void;
}

export function filterPages(
  pages: DocumentPage[],
  query: string,
  bookmarkedOnly: boolean
): { page: DocumentPage; index: number }[] {
  const q = query.trim().toLowerCase();
  return pages
    .map((page, index) => ({ page, index }))
    .filter(({ page, index }) => {
      if (bookmarkedOnly && !page.bookmarked) return false;
      if (!q) return true;
      const titleMatch = (page.title ?? `Page ${index + 1}`).toLowerCase().includes(q);
      const textMatch = (page.texts ?? []).some((t) => t.text.toLowerCase().includes(q));
      const stickyMatch = (page.stickies ?? []).some((s) => s.text.toLowerCase().includes(q));
      return titleMatch || textMatch || stickyMatch;
    });
}

export const PageOverviewDrawer: React.FC<PageOverviewDrawerProps> = ({
  open,
  pages,
  activePageIndex,
  onClose,
  onSelectPage,
  onDuplicatePage,
  onDeletePage,
  onToggleBookmark,
  onRenamePage,
  onMovePage,
}) => {
  const [query, setQuery] = useState('');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  if (!open) return null;

  const filtered = filterPages(pages, query, bookmarkedOnly);

  return (
    <div className="n3-popover fixed inset-y-0 right-0 z-40 flex w-80 flex-col border-l border-white/15 text-white">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <span className="text-xs font-semibold tracking-wide text-white/90">
          Pages ({pages.length})
        </span>
        <button
          onClick={onClose}
          className="flex h-7 w-7 items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Search & Bookmark Filter */}
      <div className="flex items-center gap-1.5 border-b border-white/10 px-3 py-2">
        <div className="flex flex-1 items-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-1.5">
          <Search className="h-3.5 w-3.5 text-white/50" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search notes & titles..."
            className="w-full bg-transparent text-xs text-white placeholder-white/40 outline-none"
          />
          {query && (
            <button onClick={() => setQuery('')} className="text-white/50 hover:text-white">
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
        <button
          onClick={() => setBookmarkedOnly((v) => !v)}
          title="Filter Bookmarked Pages"
          className={`flex h-8 w-8 items-center justify-center rounded-xl transition ${
            bookmarkedOnly ? 'bg-amber-500/25 text-amber-300' : 'bg-white/10 text-white/60 hover:text-white'
          }`}
        >
          <Star className={`h-3.5 w-3.5 ${bookmarkedOnly ? 'fill-amber-300' : ''}`} />
        </button>
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
        {filtered.length === 0 && (
          <div className="py-8 text-center text-xs text-white/50">No matching pages</div>
        )}
        {filtered.map(({ page: p, index: idx }) => {
          const isActive = idx === activePageIndex;
          const bgPreview =
            p.bgColor ??
            (p.background === 'chalkboard'
              ? '#1e3a2f'
              : p.background === 'dark'
                ? '#14161a'
                : '#ffffff');
          const displayTitle =
            p.title ||
            (p.pdfRef
              ? `Slide / PDF ${p.pdfRef.pageNumber}`
              : p.fallbackSlide
                ? `Slide ${idx + 1}`
                : `Page ${idx + 1}`);

          return (
            <div
              key={p.id}
              onClick={() => onSelectPage(idx)}
              className={`group relative cursor-pointer rounded-xl border p-2 transition ${
                isActive
                  ? 'border-blue-500 bg-blue-500/15'
                  : 'border-white/10 bg-white/5 hover:border-white/25'
              }`}
            >
              {/* Miniature SVG preview of strokes/shapes/stickies */}
              <div
                className="relative h-28 w-full overflow-hidden rounded-lg border border-black/20"
                style={{ backgroundColor: bgPreview }}
              >
                <svg
                  viewBox={`0 0 ${p.width} ${p.height}`}
                  className="h-full w-full"
                  preserveAspectRatio="xMidYMid meet"
                >
                  {(p.shapes ?? []).map((sh) => (
                    <rect
                      key={sh.id}
                      x={Math.min(sh.x1, sh.x2)}
                      y={Math.min(sh.y1, sh.y2)}
                      width={Math.max(4, Math.abs(sh.x2 - sh.x1))}
                      height={Math.max(4, Math.abs(sh.y2 - sh.y1))}
                      fill="none"
                      stroke={sh.color}
                      strokeWidth={Math.max(4, sh.strokeWidth * 2)}
                    />
                  ))}
                  {p.strokes.map((s) =>
                    s.points.length > 1 ? (
                      <polyline
                        key={s.id}
                        fill="none"
                        stroke={s.color}
                        strokeWidth={Math.max(4, s.size * 1.5)}
                        strokeLinecap="round"
                        points={s.points
                          .filter((_, pi) => pi % 3 === 0 || pi === s.points.length - 1)
                          .map((pt) => `${pt.x},${pt.y}`)
                          .join(' ')}
                      />
                    ) : null
                  )}
                  {(p.stickies ?? []).map((st) => (
                    <rect
                      key={st.id}
                      x={st.x}
                      y={st.y}
                      width={st.width}
                      height={st.height}
                      rx={10}
                      fill="#fef08a"
                      stroke="#eab308"
                      strokeWidth={4}
                    />
                  ))}
                </svg>

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleBookmark(idx);
                  }}
                  title="Bookmark Page"
                  className="absolute right-1.5 top-1.5 rounded-full bg-black/50 p-1 text-white/80 hover:bg-black/75"
                >
                  <Star
                    className={`h-3 w-3 ${p.bookmarked ? 'fill-amber-400 text-amber-400' : ''}`}
                  />
                </button>
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-1 px-1 text-[11px] text-white/80">
                {editingIndex === idx ? (
                  <input
                    autoFocus
                    value={draftTitle}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    onBlur={() => {
                      onRenamePage(idx, draftTitle.trim());
                      setEditingIndex(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        onRenamePage(idx, draftTitle.trim());
                        setEditingIndex(null);
                      }
                    }}
                    className="w-32 rounded bg-white/15 px-1.5 py-0.5 text-[11px] text-white outline-none"
                  />
                ) : (
                  <span
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setEditingIndex(idx);
                      setDraftTitle(p.title ?? '');
                    }}
                    title="Double-click to rename"
                    className="truncate font-medium"
                  >
                    #{idx + 1} · {displayTitle}
                  </span>
                )}

                <div className="flex items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onMovePage(idx, idx - 1);
                    }}
                    disabled={idx === 0}
                    title="Move Up"
                    className="rounded p-1 hover:bg-white/15 disabled:opacity-30"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onMovePage(idx, idx + 1);
                    }}
                    disabled={idx === pages.length - 1}
                    title="Move Down"
                    className="rounded p-1 hover:bg-white/15 disabled:opacity-30"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDuplicatePage(idx);
                    }}
                    title="Duplicate Page"
                    className="rounded p-1 hover:bg-white/15"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeletePage(idx);
                    }}
                    title="Delete Page"
                    className="rounded p-1 text-red-300 hover:bg-red-500/25"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
