import type { StrokeBounds, StrokePoint } from '../types/note3';

/**
 * Velocity-adaptive One-Euro low-pass filter for stylus/mouse coordinates.
 * Eliminates high-frequency digitizer jitter at slow speeds while preserving
 * crisp responsiveness during fast strokes.
 */
class LowPassFilter {
  private initialized = false;
  private yPrev = 0;

  reset() {
    this.initialized = false;
    this.yPrev = 0;
  }

  filter(value: number, alpha: number): number {
    if (!this.initialized) {
      this.initialized = true;
      this.yPrev = value;
      return value;
    }
    const clampedAlpha = Math.max(0.001, Math.min(1, alpha));
    const result = clampedAlpha * value + (1 - clampedAlpha) * this.yPrev;
    this.yPrev = result;
    return result;
  }

  last(): number {
    return this.yPrev;
  }

  isInitialized(): boolean {
    return this.initialized;
  }
}

function computeAlpha(cutoff: number, dtSeconds: number): number {
  const tau = 1.0 / (2 * Math.PI * Math.max(0.01, cutoff));
  return 1.0 / (1.0 + tau / dtSeconds);
}

export class OneEuroStrokeFilter {
  private xFilter = new LowPassFilter();
  private yFilter = new LowPassFilter();
  private dxFilter = new LowPassFilter();
  private dyFilter = new LowPassFilter();
  private pFilter = new LowPassFilter();
  private lastTimestampMs = 0;

  private minCutoff: number;
  private beta: number;
  private dCutoff: number;

  /**
   * @param smoothingStrength 0.0 (raw) to 1.0 (very smooth)
   */
  constructor(smoothingStrength = 0.45) {
    const s = Math.max(0, Math.min(1, smoothingStrength));
    // Map smoothingStrength to One-Euro parameters
    this.minCutoff = 3.2 - s * 2.2; // 3.2 Hz (snappy) down to 1.0 Hz (silky)
    this.beta = 0.025 - s * 0.018; // speed coefficient
    this.dCutoff = 1.0;
  }

  updateStrength(smoothingStrength: number) {
    const s = Math.max(0, Math.min(1, smoothingStrength));
    this.minCutoff = 3.2 - s * 2.2;
    this.beta = 0.025 - s * 0.018;
  }

  reset() {
    this.xFilter.reset();
    this.yFilter.reset();
    this.dxFilter.reset();
    this.dyFilter.reset();
    this.pFilter.reset();
    this.lastTimestampMs = 0;
  }

  filterPoint(raw: StrokePoint, pressureSensitivity = 1.0): StrokePoint {
    // Clamp pressure to [0.05, 1.0] and apply sensitivity curve
    const baseP = Math.max(0.05, Math.min(1, Number.isFinite(raw.pressure) ? raw.pressure : 0.5));
    const curvedP = Math.pow(baseP, 1 / Math.max(0.4, pressureSensitivity));

    if (!this.xFilter.isInitialized()) {
      this.lastTimestampMs = raw.t;
      const x0 = this.xFilter.filter(raw.x, 1);
      const y0 = this.yFilter.filter(raw.y, 1);
      const p0 = this.pFilter.filter(curvedP, 1);
      return { ...raw, x: x0, y: y0, pressure: p0 };
    }

    // Prevent division-by-zero / NaN when tablet drivers emit identical coalesced timestamps
    const rawDtMs = raw.t - this.lastTimestampMs;
    const dtSec = Math.max(1 / 240, rawDtMs / 1000);
    this.lastTimestampMs = raw.t;

    const dx = (raw.x - this.xFilter.last()) / dtSec;
    const dy = (raw.y - this.yFilter.last()) / dtSec;

    const dAlpha = computeAlpha(this.dCutoff, dtSec);
    const edx = this.dxFilter.filter(dx, dAlpha);
    const edy = this.dyFilter.filter(dy, dAlpha);

    const speed = Math.hypot(edx, edy);
    const cutoff = this.minCutoff + this.beta * speed;
    const alpha = computeAlpha(cutoff, dtSec);

    const x = this.xFilter.filter(raw.x, alpha);
    const y = this.yFilter.filter(raw.y, alpha);
    const pressure = this.pFilter.filter(curvedP, 0.45);

    return {
      x: Number.isFinite(x) ? x : raw.x,
      y: Number.isFinite(y) ? y : raw.y,
      pressure: Number.isFinite(pressure) ? pressure : curvedP,
      tiltX: raw.tiltX,
      tiltY: raw.tiltY,
      t: raw.t,
    };
  }
}

/**
 * Subdivides a sequence of points using Centripetal Catmull-Rom spline interpolation
 * for buttery-smooth curves without overshoot. Preserves first and last points exactly.
 */
export function interpolateCatmullRom(points: StrokePoint[], subdivisions = 3): StrokePoint[] {
  if (points.length <= 2 || subdivisions <= 1) return points;

  const out: StrokePoint[] = [points[0]];

  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const steps = dist < 2 ? 1 : Math.min(subdivisions, Math.max(2, Math.ceil(dist / 3)));

    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const t2 = t * t;
      const t3 = t2 * t;

      const x =
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const y =
        0.5 *
        (2 * p1.y +
          (-p0.y + p2.y) * t +
          (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
          (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);

      const pressure = p1.pressure + (p2.pressure - p1.pressure) * t;
      const tiltX = p1.tiltX + (p2.tiltX - p1.tiltX) * t;
      const tiltY = p1.tiltY + (p2.tiltY - p1.tiltY) * t;
      const time = p1.t + (p2.t - p1.t) * t;

      out.push({ x, y, pressure, tiltX, tiltY, t: time });
    }
  }

  return out;
}

export function computeStrokeBounds(points: StrokePoint[], padding = 0): StrokeBounds {
  if (points.length === 0) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    minX: minX - padding,
    minY: minY - padding,
    maxX: maxX + padding,
    maxY: maxY + padding,
  };
}
