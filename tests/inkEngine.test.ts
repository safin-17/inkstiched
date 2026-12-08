import { describe, expect, it } from 'vitest';
import { buildTaperedRibbon, NOTE3_BRUSH_PRESETS } from '../src/engine/brushes';
import { hitTestStroke, hitTestStrokesInEraserPath } from '../src/engine/hitTest';
import { recognizeSmartShape } from '../src/engine/shapeRecognizer';
import {
  computeStrokeBounds,
  interpolateCatmullRom,
  OneEuroStrokeFilter,
} from '../src/engine/smoothing';
import type { Stroke, StrokePoint } from '../src/types/note3';

function pt(x: number, y: number, t = 0, pressure = 0.6): StrokePoint {
  return { x, y, pressure, tiltX: 0, tiltY: 0, t };
}

describe('OneEuroStrokeFilter & Catmull-Rom smoothing', () => {
  it('handles duplicate/zero timestamps without producing NaN', () => {
    const filter = new OneEuroStrokeFilter(0.5);
    const p1 = filter.filterPoint(pt(100, 100, 1000, 0.5));
    const p2 = filter.filterPoint(pt(105, 102, 1000, 0.7)); // exact same timestamp
    const p3 = filter.filterPoint(pt(110, 104, 1000, 0.8));

    for (const p of [p1, p2, p3]) {
      expect(Number.isFinite(p.x)).toBe(true);
      expect(Number.isFinite(p.y)).toBe(true);
      expect(Number.isFinite(p.pressure)).toBe(true);
    }
  });

  it('dampens high-frequency jitter while tracking overall path', () => {
    const filter = new OneEuroStrokeFilter(0.7);
    const raw: StrokePoint[] = [];
    const filtered: StrokePoint[] = [];
    for (let i = 0; i < 25; i++) {
      const jitter = (i % 2 === 0 ? 1 : -1) * 4;
      const r = pt(i * 4, 100 + jitter, i * 16, 0.5);
      raw.push(r);
      filtered.push(filter.filterPoint(r));
    }

    const rawVar = raw.reduce((acc, p) => acc + Math.abs(p.y - 100), 0) / raw.length;
    const filteredVar =
      filtered.reduce((acc, p) => acc + Math.abs(p.y - 100), 0) / filtered.length;
    expect(filteredVar).toBeLessThan(rawVar);
  });

  it('interpolates Catmull-Rom curves and preserves endpoints', () => {
    const input = [pt(0, 0, 0), pt(20, 30, 16), pt(50, 10, 32), pt(80, 40, 48)];
    const out = interpolateCatmullRom(input, 3);
    expect(out.length).toBeGreaterThan(input.length);
    expect(out[0].x).toBe(0);
    expect(out[0].y).toBe(0);
    expect(out[out.length - 1].x).toBeCloseTo(80, 5);
    expect(out[out.length - 1].y).toBeCloseTo(40, 5);
  });
});

describe('Note 3 Brush Suite & Tapered Ribbons', () => {
  it('defines all 8 Note 3 brushes', () => {
    const keys = Object.keys(NOTE3_BRUSH_PRESETS);
    expect(keys).toEqual([
      'hard-pen',
      'soft-pen',
      'calligraphy',
      'paintbrush',
      'highlighter',
      'pencil',
      'laser',
      'smart-pen',
    ]);
  });

  it('builds valid variable-width ribbon polygons for Soft Pen and Calligraphy', () => {
    const pts = [
      pt(0, 0, 0, 0.2),
      pt(20, 10, 20, 0.6),
      pt(45, 25, 40, 0.9),
      pt(70, 30, 60, 0.4),
    ];
    const soft = buildTaperedRibbon(pts, 10, 'soft-pen');
    expect(soft.left.length).toBe(pts.length);
    expect(soft.right.length).toBe(pts.length);

    const calli = buildTaperedRibbon(pts, 12, 'calligraphy');
    expect(calli.left.length).toBe(pts.length);
    expect(calli.right.length).toBe(pts.length);
  });
});

describe('Smart Pen Shape Recognizer', () => {
  it('recognizes a straight line', () => {
    const pts: StrokePoint[] = [];
    for (let i = 0; i <= 20; i++) {
      pts.push(pt(100 + i * 10, 200 + i * 2 + (i % 2), i * 15));
    }
    const res = recognizeSmartShape(pts);
    expect(res?.label).toBe('Line');
  });

  it('recognizes a circle', () => {
    const pts: StrokePoint[] = [];
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      pts.push(pt(300 + Math.cos(a) * 80, 300 + Math.sin(a) * 80, i * 15));
    }
    const res = recognizeSmartShape(pts);
    expect(res?.label).toBe('Circle');
  });

  it('recognizes a rectangle', () => {
    const pts: StrokePoint[] = [
      pt(100, 100, 0),
      pt(200, 100, 10),
      pt(300, 100, 20),
      pt(300, 180, 30),
      pt(300, 250, 40),
      pt(200, 250, 50),
      pt(100, 250, 60),
      pt(100, 180, 70),
      pt(102, 102, 80),
    ];
    const res = recognizeSmartShape(pts);
    expect(res?.label).toBe('Rectangle');
  });
});

describe('Hit Testing for Eraser & Select', () => {
  it('detects hits accurately on stroke segments', () => {
    const points = [pt(10, 10, 0), pt(100, 10, 10)];
    const stroke: Stroke = {
      id: 's1',
      brush: 'hard-pen',
      color: '#000',
      size: 4,
      opacity: 1,
      points,
      bounds: computeStrokeBounds(points, 4),
      createdAt: 1,
    };

    expect(hitTestStroke(stroke, 55, 13, 8)).toBe(true);
    expect(hitTestStroke(stroke, 55, 80, 8)).toBe(false);

    const hits = hitTestStrokesInEraserPath([stroke], [pt(50, 12)], 10);
    expect(hits.has('s1')).toBe(true);
  });
});
