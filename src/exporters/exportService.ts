import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import type { DocumentPage, Note3Manifest } from '../types/note3';
import { renderStroke } from '../engine/brushes';
import { drawStickyItem, drawTextItem, renderShape } from '../engine/shapes';
import { getPdfBytes, registerPdfSource, renderPdfPageToCanvas } from '../importers/pdfImporter';

import { isColorDark } from '../store/useNotebookStore';

export function drawBoardBackground(
  ctx: CanvasRenderingContext2D,
  theme: DocumentPage['background'],
  width: number,
  height: number,
  customBgColor?: string
) {
  let fillHex = customBgColor;
  if (!fillHex) {
    switch (theme) {
      case 'chalkboard':
        fillHex = '#1e3a2f';
        break;
      case 'dark':
        fillHex = '#14161a';
        break;
      default:
        fillHex = '#ffffff';
        break;
    }
  }
  ctx.fillStyle = fillHex;
  ctx.fillRect(0, 0, width, height);

  const dark = isColorDark(fillHex);
  const dotColor = dark ? 'rgba(255,255,255,0.22)' : '#cbd5e1';
  const gridColor = dark ? 'rgba(255,255,255,0.12)' : '#e2e8f0';
  const ruledColor = dark ? 'rgba(255,255,255,0.14)' : '#dbeafe';
  const marginColor = dark ? 'rgba(248,113,113,0.45)' : '#fca5a5';

  if (theme === 'dot-grid') {
    ctx.fillStyle = dotColor;
    for (let x = 32; x < width; x += 32) {
      for (let y = 32; y < height; y += 32) {
        ctx.beginPath();
        ctx.arc(x, y, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (theme === 'graph-grid') {
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= width; x += 32) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = 0; y <= height; y += 32) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();
  } else if (theme === 'ruled') {
    ctx.strokeStyle = ruledColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = 64; y < height; y += 40) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();
    ctx.strokeStyle = marginColor;
    ctx.beginPath();
    ctx.moveTo(96, 0);
    ctx.lineTo(96, height);
    ctx.stroke();
  } else if (theme === 'cornell') {
    const headerY = 84;
    const cueX = Math.round(width * 0.27);
    const summaryY = height - 130;

    ctx.strokeStyle = ruledColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = headerY + 36; y < summaryY; y += 36) {
      ctx.moveTo(cueX, y);
      ctx.lineTo(width, y);
    }
    for (let y = summaryY + 36; y < height; y += 36) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();

    ctx.strokeStyle = dark ? 'rgba(255,255,255,0.28)' : '#94a3b8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, headerY);
    ctx.lineTo(width, headerY);
    ctx.moveTo(cueX, headerY);
    ctx.lineTo(cueX, summaryY);
    ctx.moveTo(0, summaryY);
    ctx.lineTo(width, summaryY);
    ctx.stroke();
  } else if (theme === 'isometric') {
    const step = 36;
    const dy = step * Math.sin(Math.PI / 3);
    ctx.fillStyle = dotColor;
    let row = 0;
    for (let y = 24; y < height; y += dy) {
      const offsetX = row % 2 === 0 ? 0 : step / 2;
      for (let x = 24 + offsetX; x < width; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, 1.35, 0, Math.PI * 2);
        ctx.fill();
      }
      row++;
    }
  }
}

export async function renderPageToBitmapCanvas(
  page: DocumentPage,
  scale = 1.5
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(page.width * scale);
  canvas.height = Math.round(page.height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  drawBoardBackground(ctx, page.background, page.width, page.height, page.bgColor);

  if (page.pdfRef) {
    const pdfCanvas = await renderPdfPageToCanvas(
      page.pdfRef.sourceId,
      page.pdfRef.pageNumber,
      page.width,
      page.height,
      scale
    );
    if (pdfCanvas) {
      ctx.drawImage(pdfCanvas, 0, 0, page.width, page.height);
    }
  } else if (page.fallbackSlide) {
    const fs = page.fallbackSlide;
    ctx.fillStyle = fs.backgroundColor || '#ffffff';
    ctx.fillRect(0, 0, page.width, page.height);
    for (const img of fs.images) {
      await new Promise<void>((resolve) => {
        const el = new Image();
        el.onload = () => {
          ctx.drawImage(el, img.x, img.y, img.width, img.height);
          resolve();
        };
        el.onerror = () => resolve();
        el.src = img.dataUrl;
      });
    }
    for (const t of fs.texts) {
      ctx.fillStyle = t.color;
      ctx.font = `${t.bold ? '600 ' : ''}${t.fontSize}px "Segoe UI", sans-serif`;
      const lines = t.text.split('\n');
      lines.forEach((line, idx) => {
        ctx.fillText(line, t.x, t.y + (idx + 1) * (t.fontSize * 1.25), t.width);
      });
    }
  }

  for (const item of page.images) {
    await new Promise<void>((resolve) => {
      const el = new Image();
      el.onload = () => {
        ctx.drawImage(el, item.x, item.y, item.width, item.height);
        resolve();
      };
      el.onerror = () => resolve();
      el.src = item.dataUrl;
    });
  }

  for (const shape of page.shapes ?? []) {
    renderShape(ctx, shape);
  }

  for (const stroke of page.strokes) {
    if (stroke.brush === 'laser') continue;
    renderStroke(ctx, stroke, { boardTheme: page.background });
  }

  for (const sticky of page.stickies ?? []) {
    drawStickyItem(ctx, sticky);
  }

  for (const textItem of page.texts ?? []) {
    drawTextItem(ctx, textItem);
  }

  return canvas;
}

export async function exportPageToPngBytes(page: DocumentPage): Promise<Uint8Array> {
  const canvas = await renderPageToBitmapCanvas(page, 2);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png');
  });
  return new Uint8Array(await blob.arrayBuffer());
}

export async function exportPagesToPdfBytes(pages: DocumentPage[]): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();

  for (const page of pages) {
    const pdfPage = pdfDoc.addPage([page.width, page.height]);
    const bitmap = await renderPageToBitmapCanvas(page, 1.5);
    const blob = await new Promise<Blob>((resolve, reject) => {
      bitmap.toBlob((b) => (b ? resolve(b) : reject(new Error('Canvas encode failed'))), 'image/png');
    });
    const pngBytes = new Uint8Array(await blob.arrayBuffer());
    const pngImage = await pdfDoc.embedPng(pngBytes);
    pdfPage.drawImage(pngImage, {
      x: 0,
      y: 0,
      width: page.width,
      height: page.height,
    });
  }

  return pdfDoc.save();
}

export async function packNotebookFile(
  title: string,
  pages: DocumentPage[],
  activePageIndex: number
): Promise<Uint8Array> {
  const zip = new JSZip();
  const pdfSourceIds = new Set<string>();
  for (const p of pages) {
    if (p.pdfRef?.sourceId) pdfSourceIds.add(p.pdfRef.sourceId);
  }

  const manifest: Note3Manifest = {
    version: 1,
    title,
    activePageIndex,
    pages,
    pdfSourceIds: Array.from(pdfSourceIds),
  };

  zip.file('manifest.json', JSON.stringify(manifest));

  for (const sourceId of pdfSourceIds) {
    const bytes = getPdfBytes(sourceId);
    if (bytes) {
      zip.file(`sources/${sourceId}.pdf`, bytes);
    }
  }

  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

export async function unpackNotebookFile(bytes: Uint8Array): Promise<Note3Manifest> {
  const zip = await JSZip.loadAsync(bytes);
  const manifestFile = zip.file('manifest.json');
  if (!manifestFile) throw new Error('Invalid .note3 file: missing manifest.json');

  const manifest: Note3Manifest = JSON.parse(await manifestFile.async('string'));
  manifest.pages = (manifest.pages || []).map((p) => ({
    ...p,
    strokes: p.strokes ?? [],
    shapes: p.shapes ?? [],
    texts: p.texts ?? [],
    stickies: p.stickies ?? [],
    images: p.images ?? [],
  }));
  for (const sourceId of manifest.pdfSourceIds || []) {
    const pdfFile = zip.file(`sources/${sourceId}.pdf`);
    if (pdfFile) {
      const pdfBytes = await pdfFile.async('uint8array');
      await registerPdfSource(sourceId, pdfBytes);
    }
  }
  return manifest;
}
