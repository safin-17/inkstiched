import type {
  PageShapeItem,
  PageStickyItem,
  PageTextItem,
  ShapeKind,
  StickyNoteColor,
} from '../types/note3';

export const STICKY_COLORS: Record<
  StickyNoteColor,
  { bg: string; border: string; fold: string; text: string }
> = {
  yellow: { bg: '#fef08a', border: '#eab308', fold: '#fde047', text: '#422006' },
  mint: { bg: '#bbf7d0', border: '#22c55e', fold: '#86efac', text: '#052e16' },
  sky: { bg: '#bae6fd', border: '#0ea5e9', fold: '#7dd3fc', text: '#082f49' },
  rose: { bg: '#fecdd3', border: '#f43f5e', fold: '#fda4af', text: '#4c0519' },
  lavender: { bg: '#e9d5ff', border: '#a855f7', fold: '#d8b4fe', text: '#3b0764' },
};

export function constrainShapePoint(
  kind: ShapeKind,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  shiftKey: boolean
): { x2: number; y2: number } {
  if (!shiftKey) return { x2, y2 };

  const dx = x2 - x1;
  const dy = y2 - y1;

  if (kind === 'line' || kind === 'arrow' || kind === 'double-arrow') {
    const angle = Math.atan2(dy, dx);
    const snapped = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
    const dist = Math.hypot(dx, dy);
    return {
      x2: x1 + Math.cos(snapped) * dist,
      y2: y1 + Math.sin(snapped) * dist,
    };
  }

  // Lock aspect ratio 1:1 for boxes/ellipses/triangles/diamonds/axes
  const side = Math.max(Math.abs(dx), Math.abs(dy));
  return {
    x2: x1 + (dx >= 0 ? side : -side),
    y2: y1 + (dy >= 0 ? side : -side),
  };
}

export function getShapeBounds(shape: PageShapeItem): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  const pad = Math.max(4, shape.strokeWidth);
  return {
    minX: Math.min(shape.x1, shape.x2) - pad,
    minY: Math.min(shape.y1, shape.y2) - pad,
    maxX: Math.max(shape.x1, shape.x2) + pad,
    maxY: Math.max(shape.y1, shape.y2) + pad,
  };
}

function drawArrowhead(
  ctx: CanvasRenderingContext2D,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  size: number
) {
  const angle = Math.atan2(toY - fromY, toX - fromX);
  const headLen = Math.max(10, size * 3.5);
  ctx.beginPath();
  ctx.moveTo(toX, toY);
  ctx.lineTo(
    toX - headLen * Math.cos(angle - Math.PI / 6),
    toY - headLen * Math.sin(angle - Math.PI / 6)
  );
  ctx.moveTo(toX, toY);
  ctx.lineTo(
    toX - headLen * Math.cos(angle + Math.PI / 6),
    toY - headLen * Math.sin(angle + Math.PI / 6)
  );
  ctx.stroke();
}

export function renderShape(ctx: CanvasRenderingContext2D, shape: PageShapeItem) {
  ctx.save();
  ctx.strokeStyle = shape.color;
  ctx.lineWidth = shape.strokeWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (shape.dashed) {
    ctx.setLineDash([shape.strokeWidth * 3, shape.strokeWidth * 2.2]);
  }

  const minX = Math.min(shape.x1, shape.x2);
  const minY = Math.min(shape.y1, shape.y2);
  const w = Math.abs(shape.x2 - shape.x1);
  const h = Math.abs(shape.y2 - shape.y1);

  const fillIfNeeded = () => {
    if (shape.filled) {
      ctx.save();
      ctx.globalAlpha *= 0.16;
      ctx.fillStyle = shape.color;
      ctx.fill();
      ctx.restore();
    }
  };

  switch (shape.kind) {
    case 'line': {
      ctx.beginPath();
      ctx.moveTo(shape.x1, shape.y1);
      ctx.lineTo(shape.x2, shape.y2);
      ctx.stroke();
      break;
    }
    case 'arrow': {
      ctx.beginPath();
      ctx.moveTo(shape.x1, shape.y1);
      ctx.lineTo(shape.x2, shape.y2);
      ctx.stroke();
      ctx.setLineDash([]);
      drawArrowhead(ctx, shape.x1, shape.y1, shape.x2, shape.y2, shape.strokeWidth);
      break;
    }
    case 'double-arrow': {
      ctx.beginPath();
      ctx.moveTo(shape.x1, shape.y1);
      ctx.lineTo(shape.x2, shape.y2);
      ctx.stroke();
      ctx.setLineDash([]);
      drawArrowhead(ctx, shape.x1, shape.y1, shape.x2, shape.y2, shape.strokeWidth);
      drawArrowhead(ctx, shape.x2, shape.y2, shape.x1, shape.y1, shape.strokeWidth);
      break;
    }
    case 'rect': {
      ctx.beginPath();
      ctx.rect(minX, minY, w, h);
      fillIfNeeded();
      ctx.stroke();
      break;
    }
    case 'rounded-rect': {
      const r = Math.min(18, w * 0.2, h * 0.2);
      ctx.beginPath();
      ctx.roundRect(minX, minY, w, h, r);
      fillIfNeeded();
      ctx.stroke();
      break;
    }
    case 'ellipse': {
      ctx.beginPath();
      ctx.ellipse(minX + w / 2, minY + h / 2, Math.max(1, w / 2), Math.max(1, h / 2), 0, 0, Math.PI * 2);
      fillIfNeeded();
      ctx.stroke();
      break;
    }
    case 'triangle': {
      ctx.beginPath();
      ctx.moveTo(minX + w / 2, minY);
      ctx.lineTo(minX + w, minY + h);
      ctx.lineTo(minX, minY + h);
      ctx.closePath();
      fillIfNeeded();
      ctx.stroke();
      break;
    }
    case 'right-triangle': {
      ctx.beginPath();
      ctx.moveTo(minX, minY);
      ctx.lineTo(minX + w, minY + h);
      ctx.lineTo(minX, minY + h);
      ctx.closePath();
      fillIfNeeded();
      ctx.stroke();
      break;
    }
    case 'diamond': {
      ctx.beginPath();
      ctx.moveTo(minX + w / 2, minY);
      ctx.lineTo(minX + w, minY + h / 2);
      ctx.lineTo(minX + w / 2, minY + h);
      ctx.lineTo(minX, minY + h / 2);
      ctx.closePath();
      fillIfNeeded();
      ctx.stroke();
      break;
    }
    case 'axes': {
      const cx = minX + w / 2;
      const cy = minY + h / 2;
      ctx.beginPath();
      // Y-axis
      ctx.moveTo(cx, minY + h);
      ctx.lineTo(cx, minY);
      // X-axis
      ctx.moveTo(minX, cy);
      ctx.lineTo(minX + w, cy);
      // Tick marks
      const tickStep = Math.max(20, Math.min(w, h) / 6);
      for (let tx = tickStep; tx < w / 2 - 12; tx += tickStep) {
        ctx.moveTo(cx + tx, cy - 4);
        ctx.lineTo(cx + tx, cy + 4);
        ctx.moveTo(cx - tx, cy - 4);
        ctx.lineTo(cx - tx, cy + 4);
      }
      for (let ty = tickStep; ty < h / 2 - 12; ty += tickStep) {
        ctx.moveTo(cx - 4, cy + ty);
        ctx.lineTo(cx + 4, cy + ty);
        ctx.moveTo(cx - 4, cy - ty);
        ctx.lineTo(cx + 4, cy - ty);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      drawArrowhead(ctx, cx, minY + h, cx, minY, shape.strokeWidth);
      drawArrowhead(ctx, minX, cy, minX + w, cy, shape.strokeWidth);
      break;
    }
  }

  ctx.restore();
}

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function hitTestShape(shape: PageShapeItem, x: number, y: number, radius = 10): boolean {
  const margin = radius + shape.strokeWidth * 0.6;
  const bounds = getShapeBounds(shape);
  if (
    x < bounds.minX - margin ||
    x > bounds.maxX + margin ||
    y < bounds.minY - margin ||
    y > bounds.maxY + margin
  ) {
    return false;
  }

  if (shape.kind === 'line' || shape.kind === 'arrow' || shape.kind === 'double-arrow') {
    return distToSegment(x, y, shape.x1, shape.y1, shape.x2, shape.y2) <= margin;
  }

  const minX = Math.min(shape.x1, shape.x2);
  const minY = Math.min(shape.y1, shape.y2);
  const maxX = Math.max(shape.x1, shape.x2);
  const maxY = Math.max(shape.y1, shape.y2);

  if (shape.filled) {
    return x >= minX - margin && x <= maxX + margin && y >= minY - margin && y <= maxY + margin;
  }

  if (shape.kind === 'axes') {
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    return (
      distToSegment(x, y, cx, minY, cx, maxY) <= margin ||
      distToSegment(x, y, minX, cy, maxX, cy) <= margin
    );
  }

  if (shape.kind === 'ellipse') {
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const rx = Math.max(1, (maxX - minX) / 2);
    const ry = Math.max(1, (maxY - minY) / 2);
    const norm = Math.hypot((x - cx) / rx, (y - cy) / ry);
    return Math.abs(norm - 1) * Math.min(rx, ry) <= margin;
  }

  // Edge hit test for polygon/box shapes
  const nearLeft = distToSegment(x, y, minX, minY, minX, maxY) <= margin;
  const nearRight = distToSegment(x, y, maxX, minY, maxX, maxY) <= margin;
  const nearTop = distToSegment(x, y, minX, minY, maxX, minY) <= margin;
  const nearBottom = distToSegment(x, y, minX, maxY, maxX, maxY) <= margin;
  return nearLeft || nearRight || nearTop || nearBottom;
}

function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    const words = para.split(' ');
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth || !current) {
        current = test;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

export function drawTextItem(ctx: CanvasRenderingContext2D, item: PageTextItem) {
  if (!item.text.trim()) return;
  ctx.save();
  ctx.fillStyle = item.color;
  ctx.font = `${item.italic ? 'italic ' : ''}${item.bold ? '700 ' : '400 '}${item.fontSize}px "Segoe UI Variable", "Segoe UI", sans-serif`;
  ctx.textBaseline = 'top';
  ctx.textAlign = item.align;

  const pad = 8;
  const maxW = Math.max(24, item.width - pad * 2);
  const lines = wrapTextLines(ctx, item.text, maxW);
  const lineH = item.fontSize * 1.32;

  const anchorX =
    item.align === 'center'
      ? item.x + item.width / 2
      : item.align === 'right'
        ? item.x + item.width - pad
        : item.x + pad;

  lines.forEach((line, idx) => {
    const y = item.y + pad + idx * lineH;
    if (y + item.fontSize <= item.y + item.height + 24) {
      ctx.fillText(line, anchorX, y, maxW);
    }
  });
  ctx.restore();
}

export function drawStickyItem(ctx: CanvasRenderingContext2D, item: PageStickyItem) {
  const palette = STICKY_COLORS[item.color] ?? STICKY_COLORS.yellow;
  ctx.save();

  const r = 10;
  const foldSize = 18;

  // Soft shadow
  ctx.shadowColor = 'rgba(0,0,0,0.22)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;

  // Card body with corner fold
  ctx.fillStyle = palette.bg;
  ctx.beginPath();
  ctx.moveTo(item.x + r, item.y);
  ctx.lineTo(item.x + item.width - foldSize, item.y);
  ctx.lineTo(item.x + item.width, item.y + foldSize);
  ctx.lineTo(item.x + item.width, item.y + item.height - r);
  ctx.quadraticCurveTo(item.x + item.width, item.y + item.height, item.x + item.width - r, item.y + item.height);
  ctx.lineTo(item.x + r, item.y + item.height);
  ctx.quadraticCurveTo(item.x, item.y + item.height, item.x, item.y + item.height - r);
  ctx.lineTo(item.x, item.y + r);
  ctx.quadraticCurveTo(item.x, item.y, item.x + r, item.y);
  ctx.closePath();
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1.25;
  ctx.stroke();

  // Fold flap
  ctx.fillStyle = palette.fold;
  ctx.beginPath();
  ctx.moveTo(item.x + item.width - foldSize, item.y);
  ctx.lineTo(item.x + item.width - foldSize, item.y + foldSize);
  ctx.lineTo(item.x + item.width, item.y + foldSize);
  ctx.closePath();
  ctx.fill();

  // Wrapped text
  if (item.text.trim()) {
    ctx.fillStyle = palette.text;
    ctx.font = '500 15px "Segoe UI Variable", "Segoe UI", sans-serif';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    const pad = 14;
    const maxW = Math.max(40, item.width - pad * 2);
    const lines = wrapTextLines(ctx, item.text, maxW);
    lines.forEach((line, idx) => {
      const y = item.y + pad + idx * 21;
      if (y + 16 <= item.y + item.height - 8) {
        ctx.fillText(line, item.x + pad, y, maxW);
      }
    });
  }

  ctx.restore();
}
