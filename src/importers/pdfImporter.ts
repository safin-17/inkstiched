import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { DocumentPage } from '../types/note3';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface LoadedPdfDoc {
  doc: pdfjsLib.PDFDocumentProxy;
  bytes: Uint8Array;
}

const pdfCache = new Map<string, LoadedPdfDoc>();
const renderedPageCache = new Map<string, { scale: number; canvas: HTMLCanvasElement }>();

export function getPdfBytes(sourceId: string): Uint8Array | undefined {
  return pdfCache.get(sourceId)?.bytes;
}

export async function registerPdfSource(sourceId: string, bytes: Uint8Array): Promise<DocumentPage[]> {
  // Clone bytes so pdf.js worker transfer doesn't detach our stored copy
  const storedCopy = new Uint8Array(bytes);
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(bytes) });
  const doc = await loadingTask.promise;
  pdfCache.set(sourceId, { doc, bytes: storedCopy });

  const pages: DocumentPage[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const vp = page.getViewport({ scale: 1.5 });
    pages.push({
      id: `page-${sourceId}-${i}-${Math.random().toString(36).slice(2, 7)}`,
      width: Math.round(vp.width),
      height: Math.round(vp.height),
      background: 'whiteboard',
      pdfRef: { sourceId, pageNumber: i },
      strokes: [],
      shapes: [],
      texts: [],
      stickies: [],
      images: [],
    });
  }
  return pages;
}

export async function renderPdfPageToCanvas(
  sourceId: string,
  pageNumber: number,
  targetWidth: number,
  targetHeight: number,
  dprScale = 1
): Promise<HTMLCanvasElement | null> {
  const entry = pdfCache.get(sourceId);
  if (!entry) return null;

  const clampedScale = Math.max(1, Math.min(3, dprScale));
  const cacheKey = `${sourceId}:${pageNumber}`;
  const cached = renderedPageCache.get(cacheKey);
  if (cached && Math.abs(cached.scale - clampedScale) < 0.25) {
    return cached.canvas;
  }

  const page = await entry.doc.getPage(pageNumber);
  const baseVp = page.getViewport({ scale: 1 });
  const scaleX = (targetWidth * clampedScale) / baseVp.width;
  const scaleY = (targetHeight * clampedScale) / baseVp.height;
  const renderVp = page.getViewport({ scale: Math.min(scaleX, scaleY) });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(renderVp.width));
  canvas.height = Math.max(1, Math.round(renderVp.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  await page.render({ canvasContext: ctx, viewport: renderVp }).promise;
  renderedPageCache.set(cacheKey, { scale: clampedScale, canvas });
  return canvas;
}
