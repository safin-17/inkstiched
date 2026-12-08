import type { RecognizedShapeResult, StrokePoint } from '../types/note3';

function pointToLineDist(p: StrokePoint, a: StrokePoint, b: StrokePoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function rdpSimplify(points: StrokePoint[], epsilon: number): StrokePoint[] {
  if (points.length <= 2) return points;
  let maxDist = 0;
  let index = 0;
  const first = points[0];
  const last = points[points.length - 1];
  for (let i = 1; i < points.length - 1; i++) {
    const d = pointToLineDist(points[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  }
  if (maxDist > epsilon) {
    const left = rdpSimplify(points.slice(0, index + 1), epsilon);
    const right = rdpSimplify(points.slice(index), epsilon);
    return left.slice(0, -1).concat(right);
  }
  return [first, last];
}

function makePoint(x: number, y: number, pressure = 0.6, t = 0): StrokePoint {
  return { x, y, pressure, tiltX: 0, tiltY: 0, t };
}

function sampleSegment(a: StrokePoint, b: StrokePoint, steps = 16): StrokePoint[] {
  const out: StrokePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    out.push(
      makePoint(
        a.x + (b.x - a.x) * u,
        a.y + (b.y - a.y) * u,
        0.65,
        a.t + (b.t - a.t) * u
      )
    );
  }
  return out;
}

function samplePolygon(vertices: StrokePoint[]): StrokePoint[] {
  const out: StrokePoint[] = [];
  for (let i = 0; i < vertices.length - 1; i++) {
    const seg = sampleSegment(vertices[i], vertices[i + 1], 14);
    if (i > 0) seg.shift();
    out.push(...seg);
  }
  return out;
}

function polygonArea(pts: StrokePoint[]): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    area += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  return Math.abs(area) * 0.5;
}

function pathLength(pts: StrokePoint[]): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  }
  return len;
}

/**
 * Recognizes geometric shapes from a freehand Smart Pen stroke:
 * Line, Arrow, Circle, Ellipse, Rectangle, Triangle.
 * Returns null if the stroke looks like freehand handwriting/scribble.
 */
export function recognizeSmartShape(points: StrokePoint[]): RecognizedShapeResult | null {
  if (points.length < 4) return null;

  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }

  const width = maxX - minX;
  const height = maxY - minY;
  const diag = Math.hypot(width, height);
  if (diag < 24) return null;

  const totalLen = pathLength(points);
  const start = points[0];
  const end = points[points.length - 1];
  const endToEnd = Math.hypot(end.x - start.x, end.y - start.y);

  // 1. Straight Line check: total path length is very close to end-to-end distance
  if (endToEnd > 24 && totalLen / endToEnd < 1.12) {
    let maxDev = 0;
    for (const p of points) {
      maxDev = Math.max(maxDev, pointToLineDist(p, start, end));
    }
    if (maxDev < Math.max(10, endToEnd * 0.08)) {
      return {
        label: 'Line',
        points: sampleSegment(start, end, 20),
      };
    }
  }

  // Closed-shape threshold
  const closureDist = Math.hypot(end.x - start.x, end.y - start.y);
  const isClosed = closureDist < Math.max(36, diag * 0.28);

  if (!isClosed) {
    return null;
  }

  // 2. Circle / Ellipse check via radial variance around bounding center
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const rx = Math.max(1, width / 2);
  const ry = Math.max(1, height / 2);

  let normErrSum = 0;
  for (const p of points) {
    const nx = (p.x - cx) / rx;
    const ny = (p.y - cy) / ry;
    const r = Math.hypot(nx, ny);
    normErrSum += Math.abs(r - 1);
  }
  const meanEllipseErr = normErrSum / points.length;

  // Also check polygon area vs ellipse area
  const polyArea = polygonArea(points);
  const ellipseArea = Math.PI * rx * ry;
  const areaRatio = ellipseArea > 0 ? polyArea / ellipseArea : 0;

  if (meanEllipseErr < 0.16 && areaRatio > 0.72 && areaRatio < 1.25) {
    const aspect = Math.min(rx, ry) / Math.max(rx, ry);
    const isCircle = aspect > 0.82;
    const finalRx = isCircle ? (rx + ry) / 2 : rx;
    const finalRy = isCircle ? (rx + ry) / 2 : ry;
    const out: StrokePoint[] = [];
    const steps = 64;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      out.push(makePoint(cx + Math.cos(a) * finalRx, cy + Math.sin(a) * finalRy, 0.65, i * 10));
    }
    return {
      label: isCircle ? 'Circle' : 'Ellipse',
      points: out,
    };
  }

  // 3. Polygon simplification for Triangle / Rectangle
  const simplified = rdpSimplify(points, Math.max(12, diag * 0.06));
  // Remove closing duplicate if near first
  const corners = [...simplified];
  if (corners.length > 2 && Math.hypot(corners[corners.length - 1].x - corners[0].x, corners[corners.length - 1].y - corners[0].y) < Math.max(30, diag * 0.22)) {
    corners.pop();
  }

  if (corners.length === 3) {
    return {
      label: 'Triangle',
      points: samplePolygon([corners[0], corners[1], corners[2], corners[0]]),
    };
  }

  if (corners.length === 4) {
    // Check if corners roughly align with an axis-aligned rectangle
    const rectArea = width * height;
    if (rectArea > 0 && polyArea / rectArea > 0.68) {
      const tl = makePoint(minX, minY, 0.65);
      const tr = makePoint(maxX, minY, 0.65);
      const br = makePoint(maxX, maxY, 0.65);
      const bl = makePoint(minX, maxY, 0.65);
      return {
        label: 'Rectangle',
        points: samplePolygon([tl, tr, br, bl, tl]),
      };
    }
    return {
      label: 'Quad',
      points: samplePolygon([corners[0], corners[1], corners[2], corners[3], corners[0]]),
    };
  }

  return null;
}
