import type { RulerState, StrokePoint } from '../types/note3';

const MAGNETIC_ANGLES = [0, 30, 45, 60, 90, 120, 135, 150, 180, -30, -45, -60, -90, -120, -135, -150, -180];
export const RULER_HEIGHT = 64;

export function snapAngleDeg(angleDeg: number, toleranceDeg = 3): number {
  let normalized = ((angleDeg + 180) % 360) - 180;
  if (normalized < -180) normalized += 360;
  for (const target of MAGNETIC_ANGLES) {
    if (Math.abs(normalized - target) <= toleranceDeg) {
      return target;
    }
  }
  return normalized;
}

/**
 * Projects a stroke point onto the nearest straight edge (top or bottom)
 * of the Note 3 precision ruler if within `thresholdPx`.
 */
export function snapPointToRuler(
  point: StrokePoint,
  ruler: RulerState,
  thresholdPx = 22
): StrokePoint {
  if (!ruler.visible) return point;

  const rad = (ruler.angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const dx = point.x - ruler.x;
  const dy = point.y - ruler.y;

  // Local coordinates along ruler axis (u) and perpendicular (v)
  const u = dx * cos + dy * sin;
  const v = -dx * sin + dy * cos;

  const halfLen = ruler.length / 2;
  const halfH = RULER_HEIGHT / 2;

  if (u < -halfLen - 16 || u > halfLen + 16) {
    return point;
  }

  const distTop = Math.abs(v - -halfH);
  const distBottom = Math.abs(v - halfH);

  let snappedV: number | null = null;
  if (distTop <= thresholdPx && distTop <= distBottom) {
    snappedV = -halfH - 2;
  } else if (distBottom <= thresholdPx) {
    snappedV = halfH + 2;
  }

  if (snappedV === null) return point;

  const clampedU = Math.max(-halfLen, Math.min(halfLen, u));
  return {
    ...point,
    x: ruler.x + clampedU * cos - snappedV * sin,
    y: ruler.y + clampedU * sin + snappedV * cos,
  };
}
