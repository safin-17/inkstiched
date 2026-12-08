import type { ActiveTool, BrushType } from '../types/note3';

export interface CursorOptions {
  activeTool: ActiveTool;
  activeBrush: BrushType;
  brushColor: string;
  brushSize: number;
  eraserSize: number;
  cursorStyle: 'dot' | 'pen';
}

function encodeSvgCursor(svg: string, hotX: number, hotY: number, fallback: string): string {
  const encoded = encodeURIComponent(svg.replace(/\s+/g, ' ').trim());
  return `url("data:image/svg+xml,${encoded}") ${hotX} ${hotY}, ${fallback}`;
}

/**
 * Generates a crisp, zero-latency hardware SVG cursor for drawing & erasing.
 */
export function buildCanvasCursor(opts: CursorOptions): string {
  if (opts.activeTool === 'select') return 'default';
  if (opts.activeTool === 'text') return 'text';
  if (opts.activeTool === 'shape' || opts.activeTool === 'sticky') return 'crosshair';

  if (opts.activeTool === 'eraser-stroke' || opts.activeTool === 'eraser-area') {
    const r = Math.max(6, Math.min(18, Math.round(opts.eraserSize * 0.55)));
    const box = r * 2 + 6;
    const c = Math.round(box / 2);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${box}" height="${box}" viewBox="0 0 ${box} ${box}"><circle cx="${c}" cy="${c}" r="${r}" fill="rgba(239,68,68,0.12)" stroke="#ffffff" stroke-width="2"/><circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="#ef4444" stroke-width="1.2"/></svg>`;
    return encodeSvgCursor(svg, c, c, 'crosshair');
  }

  // Brush mode
  if (opts.activeBrush === 'laser') {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20"><circle cx="10" cy="10" r="6" fill="${opts.brushColor}" fill-opacity="0.35"/><circle cx="10" cy="10" r="3.2" fill="#ffffff" stroke="${opts.brushColor}" stroke-width="1.8"/></svg>`;
    return encodeSvgCursor(svg, 10, 10, 'crosshair');
  }

  if (opts.cursorStyle === 'pen') {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path d="M3 21l2.2-5.8L16.8 3.6a1.8 1.8 0 0 1 2.6 0l1 1a1.8 1.8 0 0 1 0 2.6L8.8 18.8 3 21z" fill="#ffffff" stroke="#0f172a" stroke-width="1.5" stroke-linejoin="round"/><circle cx="3" cy="21" r="1.8" fill="${opts.brushColor}" stroke="#ffffff" stroke-width="0.8"/></svg>`;
    return encodeSvgCursor(svg, 2, 22, 'crosshair');
  }

  // Default: small precision dot with dual contrast rings (visible on both white & dark pages)
  const dotR = Math.max(2.5, Math.min(6.5, 2.2 + opts.brushSize * 0.14));
  const box = 20;
  const c = 10;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${box}" height="${box}" viewBox="0 0 ${box} ${box}"><circle cx="${c}" cy="${c}" r="${dotR + 1.4}" fill="none" stroke="#0f172a" stroke-width="1.3" stroke-opacity="0.65"/><circle cx="${c}" cy="${c}" r="${dotR + 0.5}" fill="none" stroke="#ffffff" stroke-width="1.2"/><circle cx="${c}" cy="${c}" r="${dotR}" fill="${opts.brushColor}"/></svg>`;
  return encodeSvgCursor(svg, c, c, 'crosshair');
}
