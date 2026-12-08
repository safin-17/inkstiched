import type { BoardTheme, BrushPreset, BrushType, Stroke, StrokePoint } from '../types/note3';
import { interpolateCatmullRom } from './smoothing';

export const NOTE3_BRUSH_PRESETS: Record<BrushType, BrushPreset> = {
  'hard-pen': {
    type: 'hard-pen',
    label: 'Hard Pen',
    description: 'Uniform solid line for crisp notes & equations',
    color: '#1e293b',
    size: 4,
    opacity: 1,
  },
  'soft-pen': {
    type: 'soft-pen',
    label: 'Soft Pen',
    description: 'Pressure & velocity tapered natural ink',
    color: '#2563eb',
    size: 6,
    opacity: 1,
  },
  calligraphy: {
    type: 'calligraphy',
    label: 'Calligraphy',
    description: 'Speed & nib-angle responsive variable width',
    color: '#0f172a',
    size: 9,
    opacity: 1,
  },
  paintbrush: {
    type: 'paintbrush',
    label: 'Paintbrush',
    description: 'Soft organic bristle strokes for illustration',
    color: '#dc2626',
    size: 16,
    opacity: 0.92,
  },
  highlighter: {
    type: 'highlighter',
    label: 'Highlighter',
    description: 'Chisel-tip translucent marker (angle-aware)',
    color: '#facc15',
    size: 24,
    opacity: 0.38,
  },
  pencil: {
    type: 'pencil',
    label: 'Pencil',
    description: 'Textured graphite grain with tilt shading',
    color: '#334155',
    size: 5,
    opacity: 0.85,
  },
  laser: {
    type: 'laser',
    label: 'Laser Pen',
    description: 'Luminous pointer trail that fades away',
    color: '#ef4444',
    size: 7,
    opacity: 1,
  },
  'smart-pen': {
    type: 'smart-pen',
    label: 'Smart Pen',
    description: 'Auto-snaps freehand lines, circles & polygons',
    color: '#059669',
    size: 4,
    opacity: 1,
  },
};

export const NOTE3_COLOR_PALETTE = [
  '#0f172a', // Ink Black
  '#ffffff', // Chalk White
  '#2563eb', // Cobalt Blue
  '#dc2626', // Crimson Red
  '#059669', // Emerald Green
  '#facc15', // Highlighter Yellow
  '#f97316', // Warm Orange
  '#7c3aed', // Royal Violet
  '#06b6d4', // Cyan
  '#ec4899', // Magenta
];

export interface RibbonPolygon {
  left: { x: number; y: number }[];
  right: { x: number; y: number }[];
}

/**
 * Generates a variable-width ribbon polygon from stroke points.
 * Used by Soft Pen and Calligraphy brushes as well as unit tests.
 */
export function buildTaperedRibbon(
  points: StrokePoint[],
  baseSize: number,
  mode: 'soft-pen' | 'calligraphy'
): RibbonPolygon {
  const left: { x: number; y: number }[] = [];
  const right: { x: number; y: number }[] = [];

  if (points.length === 0) return { left, right };

  const nibAngle = -Math.PI / 5; // ~ -36 deg classic calligraphy nib

  for (let i = 0; i < points.length; i++) {
    const prev = points[Math.max(0, i - 1)];
    const curr = points[i];
    const next = points[Math.min(points.length - 1, i + 1)];

    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len;
    const ty = dy / len;
    const nx = -ty;
    const ny = tx;

    const dt = Math.max(1 / 240, (next.t - prev.t) / 1000);
    const vel = len / dt; // px/sec

    let halfWidth: number;
    if (mode === 'soft-pen') {
      const pressureFactor = 0.35 + curr.pressure * 0.95;
      const velFactor = Math.max(0.65, 1.1 - Math.min(vel, 2200) / 5000);
      // Taper gently at very start and end
      const edgeTaper =
        i === 0 || i === points.length - 1
          ? 0.55
          : i === 1 || i === points.length - 2
            ? 0.82
            : 1.0;
      halfWidth = Math.max(0.6, baseSize * 0.5 * pressureFactor * velFactor * edgeTaper);
    } else {
      // Calligraphy: faster = thinner, slower = thicker, plus nib-angle modulation
      const strokeAngle = Math.atan2(dy, dx);
      const nibFactor = 0.45 + 0.65 * Math.abs(Math.sin(strokeAngle - nibAngle));
      const speedFactor = Math.max(0.35, 1.25 - Math.min(vel, 1800) / 2200);
      const pressureFactor = 0.5 + curr.pressure * 0.8;
      halfWidth = Math.max(0.7, baseSize * 0.55 * nibFactor * speedFactor * pressureFactor);
    }

    left.push({ x: curr.x + nx * halfWidth, y: curr.y + ny * halfWidth });
    right.push({ x: curr.x - nx * halfWidth, y: curr.y - ny * halfWidth });
  }

  return { left, right };
}

function drawRibbonPolygon(ctx: CanvasRenderingContext2D, ribbon: RibbonPolygon, color: string) {
  if (ribbon.left.length === 0) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(ribbon.left[0].x, ribbon.left[0].y);
  for (let i = 1; i < ribbon.left.length; i++) {
    ctx.lineTo(ribbon.left[i].x, ribbon.left[i].y);
  }
  for (let i = ribbon.right.length - 1; i >= 0; i--) {
    ctx.lineTo(ribbon.right[i].x, ribbon.right[i].y);
  }
  ctx.closePath();
  ctx.fill();
}

function drawHardPen(ctx: CanvasRenderingContext2D, pts: StrokePoint[], color: string, size: number) {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = size;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, size * 0.5, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) * 0.5;
    const my = (pts[i].y + pts[i + 1].y) * 0.5;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
}

function drawPaintbrush(ctx: CanvasRenderingContext2D, pts: StrokePoint[], color: string, size: number) {
  // Multi-bristle organic tapered strands + soft core
  ctx.save();
  const ribbon = buildTaperedRibbon(pts, size * 0.9, 'soft-pen');
  ctx.globalAlpha *= 0.65;
  ctx.shadowColor = color;
  ctx.shadowBlur = Math.max(2, size * 0.28);
  drawRibbonPolygon(ctx, ribbon, color);

  // Bristle strands offset perpendicular to stroke
  ctx.shadowBlur = 0;
  const offsets = [-0.32, -0.14, 0.14, 0.32];
  for (let b = 0; b < offsets.length; b++) {
    ctx.globalAlpha = 0.28;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, size * 0.18);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const ox = pts[i].x + nx * size * offsets[b] * (0.6 + pts[i].pressure * 0.6);
      const oy = pts[i].y + ny * size * offsets[b] * (0.6 + pts[i].pressure * 0.6);
      if (i === 0) ctx.moveTo(ox, oy);
      else ctx.lineTo(ox, oy);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawChiselHighlighterPath(ctx: CanvasRenderingContext2D, pts: StrokePoint[], color: string, size: number) {
  // Note 3 Manual 3.1.7: Highlighter width varies dynamically by lateral vs vertical angle
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';

  if (pts.length === 1) {
    ctx.save();
    ctx.translate(pts[0].x, pts[0].y);
    ctx.rotate(-Math.PI / 6);
    ctx.fillRect(-size * 0.18, -size * 0.5, size * 0.36, size);
    ctx.restore();
    return;
  }

  // Draw chisel ribbon using a fixed-angle chisel vector
  const chiselAngle = Math.PI / 2 - Math.PI / 8;
  const cx = Math.cos(chiselAngle) * (size * 0.5);
  const cy = Math.sin(chiselAngle) * (size * 0.5);

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    ctx.beginPath();
    ctx.moveTo(a.x - cx, a.y - cy);
    ctx.lineTo(a.x + cx, a.y + cy);
    ctx.lineTo(b.x + cx, b.y + cy);
    ctx.lineTo(b.x - cx, b.y - cy);
    ctx.closePath();
    ctx.fill();
  }
}

function drawPencil(ctx: CanvasRenderingContext2D, pts: StrokePoint[], color: string, size: number) {
  ctx.save();
  ctx.fillStyle = color;
  const baseAlpha = ctx.globalAlpha;

  // Deterministic pseudo-random grain per point index so strokes never shimmer during redraw
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const prev = i > 0 ? pts[i - 1] : p;
    const dist = Math.hypot(p.x - prev.x, p.y - prev.y);
    const steps = Math.max(1, Math.ceil(dist / 2));

    const tiltMag = Math.min(1, Math.hypot(p.tiltX, p.tiltY) / 60);
    const radius = Math.max(0.8, size * (0.45 + p.pressure * 0.45 + tiltMag * 0.5));

    for (let s = 0; s < steps; s++) {
      const u = steps === 1 ? 1 : s / steps;
      const x = prev.x + (p.x - prev.x) * u;
      const y = prev.y + (p.y - prev.y) * u;

      // 4 deterministic micro-grains per stamp
      for (let g = 0; g < 4; g++) {
        const seed = Math.sin((i * 17 + s * 31 + g * 53) * 12.9898) * 43758.5453;
        const r1 = seed - Math.floor(seed);
        const r2 = ((seed * 1.37) - Math.floor(seed * 1.37));
        const angle = r1 * Math.PI * 2;
        const rad = Math.sqrt(r2) * radius;
        ctx.globalAlpha = baseAlpha * (0.18 + p.pressure * 0.45) * (0.55 + r1 * 0.45);
        ctx.fillRect(x + Math.cos(angle) * rad, y + Math.sin(angle) * rad, 1.4, 1.4);
      }
    }
  }
  ctx.restore();
}

export function drawLaserStroke(
  ctx: CanvasRenderingContext2D,
  stroke: Stroke,
  nowMs: number,
  fadeDurationMs = 1800
): boolean {
  const age = nowMs - stroke.createdAt;
  if (age >= fadeDurationMs) return false;

  const alpha = Math.max(0, 1 - Math.pow(age / fadeDurationMs, 1.6));
  const pts = stroke.points;
  if (pts.length === 0) return false;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Outer glow
  ctx.strokeStyle = stroke.color;
  ctx.shadowColor = stroke.color;
  ctx.shadowBlur = stroke.size * 2.2;
  ctx.lineWidth = stroke.size * 1.4;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.stroke();

  // Bright white-hot inner core
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.5, stroke.size * 0.42);
  ctx.stroke();
  ctx.restore();
  return true;
}

// Reusable scratch canvas for uniform-alpha highlighter compositing (prevents overlap blotching)
let highlighterScratch: HTMLCanvasElement | null = null;

function getHighlighterScratch(width: number, height: number): HTMLCanvasElement {
  if (!highlighterScratch) {
    highlighterScratch = document.createElement('canvas');
  }
  if (highlighterScratch.width !== width || highlighterScratch.height !== height) {
    highlighterScratch.width = Math.max(1, width);
    highlighterScratch.height = Math.max(1, height);
  }
  return highlighterScratch;
}

export function isDarkBoard(theme: BoardTheme): boolean {
  return theme === 'chalkboard' || theme === 'dark';
}

export function renderStroke(
  ctx: CanvasRenderingContext2D,
  stroke: Stroke,
  options?: {
    boardTheme?: BoardTheme;
    viewportTransform?: { x: number; y: number; scale: number; dpr: number };
    skipCatmullRom?: boolean;
  }
) {
  if (stroke.points.length === 0) return;

  const shouldSmooth =
    !options?.skipCatmullRom &&
    !stroke.isSmartShape &&
    stroke.brush !== 'pencil' &&
    stroke.points.length > 2;
  const pts = shouldSmooth ? interpolateCatmullRom(stroke.points, 2) : stroke.points;

  if (stroke.brush === 'highlighter') {
    const canvas = ctx.canvas;
    const vt = options?.viewportTransform;
    if (canvas && canvas.width > 0 && canvas.height > 0) {
      const scratch = getHighlighterScratch(canvas.width, canvas.height);
      const sctx = scratch.getContext('2d');
      if (sctx) {
        sctx.setTransform(1, 0, 0, 1, 0, 0);
        sctx.clearRect(0, 0, scratch.width, scratch.height);
        if (vt) {
          sctx.setTransform(vt.dpr * vt.scale, 0, 0, vt.dpr * vt.scale, vt.dpr * vt.x, vt.dpr * vt.y);
        } else {
          sctx.setTransform(ctx.getTransform());
        }
        drawChiselHighlighterPath(sctx, pts, stroke.color, stroke.size);

        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = stroke.opacity;
        ctx.globalCompositeOperation =
          options?.boardTheme && isDarkBoard(options.boardTheme) ? 'screen' : 'multiply';
        ctx.drawImage(scratch, 0, 0);
        ctx.restore();
        return;
      }
    }
    ctx.save();
    ctx.globalAlpha = stroke.opacity;
    drawChiselHighlighterPath(ctx, pts, stroke.color, stroke.size);
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.globalAlpha = stroke.opacity;

  switch (stroke.brush) {
    case 'hard-pen':
    case 'smart-pen':
      drawHardPen(ctx, pts, stroke.color, stroke.size);
      break;
    case 'soft-pen': {
      if (pts.length === 1) {
        drawHardPen(ctx, pts, stroke.color, stroke.size * 0.7);
      } else {
        const ribbon = buildTaperedRibbon(pts, stroke.size, 'soft-pen');
        drawRibbonPolygon(ctx, ribbon, stroke.color);
      }
      break;
    }
    case 'calligraphy': {
      if (pts.length === 1) {
        drawHardPen(ctx, pts, stroke.color, stroke.size * 0.75);
      } else {
        const ribbon = buildTaperedRibbon(pts, stroke.size, 'calligraphy');
        drawRibbonPolygon(ctx, ribbon, stroke.color);
      }
      break;
    }
    case 'paintbrush':
      drawPaintbrush(ctx, pts, stroke.color, stroke.size);
      break;
    case 'pencil':
      drawPencil(ctx, pts, stroke.color, stroke.size);
      break;
    case 'laser':
      drawLaserStroke(ctx, stroke, Date.now());
      break;
  }

  ctx.restore();
}
