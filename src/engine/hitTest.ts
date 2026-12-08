import type {
  DocumentPage,
  PageImageItem,
  PageStickyItem,
  PageTextItem,
  SelectionRef,
  Stroke,
  StrokePoint,
} from '../types/note3';
import { getShapeBounds } from './shapes';

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function hitTestStroke(stroke: Stroke, x: number, y: number, radius = 10): boolean {
  const margin = radius + stroke.size * 0.6;
  if (
    x < stroke.bounds.minX - margin ||
    x > stroke.bounds.maxX + margin ||
    y < stroke.bounds.minY - margin ||
    y > stroke.bounds.maxY + margin
  ) {
    return false;
  }

  const pts = stroke.points;
  if (pts.length === 0) return false;
  if (pts.length === 1) {
    return Math.hypot(x - pts[0].x, y - pts[0].y) <= margin;
  }

  for (let i = 1; i < pts.length; i++) {
    if (distToSegment(x, y, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y) <= margin) {
      return true;
    }
  }
  return false;
}

export function hitTestStrokesInEraserPath(
  strokes: Stroke[],
  eraserPoints: StrokePoint[],
  eraserRadius: number
): Set<string> {
  const hitIds = new Set<string>();
  for (const stroke of strokes) {
    for (const ep of eraserPoints) {
      if (hitTestStroke(stroke, ep.x, ep.y, eraserRadius)) {
        hitIds.add(stroke.id);
        break;
      }
    }
  }
  return hitIds;
}

export function hitTestImage(img: PageImageItem, x: number, y: number): boolean {
  return x >= img.x && x <= img.x + img.width && y >= img.y && y <= img.y + img.height;
}

export function hitTestText(item: PageTextItem, x: number, y: number): boolean {
  return x >= item.x && x <= item.x + item.width && y >= item.y && y <= item.y + item.height;
}

export function hitTestSticky(item: PageStickyItem, x: number, y: number): boolean {
  return x >= item.x && x <= item.x + item.width && y >= item.y && y <= item.y + item.height;
}

export function getStrokesBoundingBox(strokes: Stroke[]): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} | null {
  if (strokes.length === 0) return null;
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const s of strokes) {
    minX = Math.min(minX, s.bounds.minX - s.size * 0.5);
    minY = Math.min(minY, s.bounds.minY - s.size * 0.5);
    maxX = Math.max(maxX, s.bounds.maxX + s.size * 0.5);
    maxY = Math.max(maxY, s.bounds.maxY + s.size * 0.5);
  }
  return { minX, minY, maxX, maxY };
}

export function getSelectionBoundingBox(
  page: DocumentPage,
  selection: SelectionRef
): { minX: number; minY: number; maxX: number; maxY: number } | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let any = false;

  const expand = (x1: number, y1: number, x2: number, y2: number) => {
    any = true;
    minX = Math.min(minX, x1);
    minY = Math.min(minY, y1);
    maxX = Math.max(maxX, x2);
    maxY = Math.max(maxY, y2);
  };

  for (const s of page.strokes) {
    if (selection.strokeIds.includes(s.id)) {
      expand(
        s.bounds.minX - s.size * 0.5,
        s.bounds.minY - s.size * 0.5,
        s.bounds.maxX + s.size * 0.5,
        s.bounds.maxY + s.size * 0.5
      );
    }
  }
  for (const sh of page.shapes) {
    if (selection.shapeIds.includes(sh.id)) {
      const b = getShapeBounds(sh);
      expand(b.minX, b.minY, b.maxX, b.maxY);
    }
  }
  for (const t of page.texts) {
    if (selection.textIds.includes(t.id)) {
      expand(t.x, t.y, t.x + t.width, t.y + t.height);
    }
  }
  for (const st of page.stickies) {
    if (selection.stickyIds.includes(st.id)) {
      expand(st.x, st.y, st.x + st.width, st.y + st.height);
    }
  }
  for (const im of page.images) {
    if (selection.imageIds.includes(im.id)) {
      expand(im.x, im.y, im.x + im.width, im.y + im.height);
    }
  }

  return any ? { minX, minY, maxX, maxY } : null;
}
