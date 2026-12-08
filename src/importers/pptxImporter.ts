import JSZip from 'jszip';
import type { DocumentPage, FallbackSlideData } from '../types/note3';
import { registerPdfSource } from './pdfImporter';

function emuToPx(emu: number): number {
  // 1 inch = 914400 EMU = 96 px
  return (emu / 914400) * 96;
}

function getAttr(tag: string, attr: string): string | null {
  const re = new RegExp(`\\b${attr}="([^"]*)"`, 'i');
  const m = tag.match(re);
  return m ? m[1] : null;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

/**
 * Pure-JS PPTX fallback parser using JSZip.
 * Works even in environments without Microsoft PowerPoint COM installed.
 */
export async function parsePptxFallback(bytes: Uint8Array): Promise<DocumentPage[]> {
  const zip = await JSZip.loadAsync(bytes);

  let slideWidth = 1280;
  let slideHeight = 720;

  const presFile = zip.file('ppt/presentation.xml');
  if (presFile) {
    const presXml = await presFile.async('string');
    const sldSzMatch = presXml.match(/<p:sldSz[^>]*>/i);
    if (sldSzMatch) {
      const cx = Number(getAttr(sldSzMatch[0], 'cx'));
      const cy = Number(getAttr(sldSzMatch[0], 'cy'));
      if (cx > 0 && cy > 0) {
        // Normalize to ~1280px wide for crisp canvas annotation
        const rawW = emuToPx(cx);
        const rawH = emuToPx(cy);
        const ratio = 1280 / rawW;
        slideWidth = 1280;
        slideHeight = Math.round(rawH * ratio);
      }
    }
  }

  // Collect slide entries sorted numerically (slide1.xml, slide2.xml, ...)
  const slidePaths = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
      const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
      return na - nb;
    });

  const pages: DocumentPage[] = [];
  const scaleFactor = slideWidth / 960; // approximate EMU->960 scaling if needed

  for (let idx = 0; idx < slidePaths.length; idx++) {
    const slidePath = slidePaths[idx];
    const xml = await zip.file(slidePath)!.async('string');

    let backgroundColor = '#ffffff';
    const bgMatch = xml.match(/<p:bg>[\s\S]*?<a:srgbClr\s+val="([0-9A-Fa-f]{6})"/i);
    if (bgMatch) {
      backgroundColor = `#${bgMatch[1]}`;
    }

    const texts: FallbackSlideData['texts'] = [];
    const spMatches = xml.matchAll(/<p:sp\b[\s\S]*?<\/p:sp>/gi);
    for (const spMatch of spMatches) {
      const spXml = spMatch[0];
      const offMatch = spXml.match(/<a:off\b[^>]*>/i);
      const extMatch = spXml.match(/<a:ext\b[^>]*>/i);

      let x = 64;
      let y = 64 + texts.length * 48;
      let w = slideWidth - 128;
      let h = 100;

      if (offMatch) {
        const ox = Number(getAttr(offMatch[0], 'x') ?? 0);
        const oy = Number(getAttr(offMatch[0], 'y') ?? 0);
        if (ox >= 0 && oy >= 0) {
          x = emuToPx(ox) * (slideWidth / 960);
          y = emuToPx(oy) * (slideWidth / 960);
        }
      }
      if (extMatch) {
        const ex = Number(getAttr(extMatch[0], 'cx') ?? 0);
        const ey = Number(getAttr(extMatch[0], 'cy') ?? 0);
        if (ex > 0 && ey > 0) {
          w = emuToPx(ex) * (slideWidth / 960);
          h = emuToPx(ey) * (slideWidth / 960);
        }
      }

      const paragraphs: string[] = [];
      let fontSize = 24;
      let color = '#1e293b';
      let bold = false;

      const pMatches = spXml.matchAll(/<a:p\b[\s\S]*?<\/a:p>/gi);
      for (const pMatch of pMatches) {
        const pXml = pMatch[0];
        const szMatch = pXml.match(/\bsz="(\d+)"/i);
        if (szMatch) {
          fontSize = Math.max(12, Math.round((Number(szMatch[1]) / 100) * scaleFactor));
        }
        if (/\bb="1"/i.test(pXml)) bold = true;
        const clrMatch = pXml.match(/<a:srgbClr\s+val="([0-9A-Fa-f]{6})"/i);
        if (clrMatch) color = `#${clrMatch[1]}`;

        const tMatches = pXml.matchAll(/<a:t>([\s\S]*?)<\/a:t>/gi);
        let line = '';
        for (const tm of tMatches) {
          line += decodeXmlEntities(tm[1]);
        }
        if (line.trim()) paragraphs.push(line);
      }

      if (paragraphs.length > 0) {
        texts.push({
          text: paragraphs.join('\n'),
          x,
          y,
          width: w,
          height: h,
          fontSize,
          color,
          bold,
        });
      }
    }

    // Parse embedded images via slide rels
    const images: FallbackSlideData['images'] = [];
    const slideFileName = slidePath.split('/').pop()!;
    const relsPath = `ppt/slides/_rels/${slideFileName}.rels`;
    const relsFile = zip.file(relsPath);
    const relMap = new Map<string, string>();
    if (relsFile) {
      const relsXml = await relsFile.async('string');
      const relMatches = relsXml.matchAll(/<Relationship\b[^>]*>/gi);
      for (const rm of relMatches) {
        const id = getAttr(rm[0], 'Id');
        const target = getAttr(rm[0], 'Target');
        if (id && target) relMap.set(id, target);
      }
    }

    const picMatches = xml.matchAll(/<p:pic\b[\s\S]*?<\/p:pic>/gi);
    for (const picMatch of picMatches) {
      const picXml = picMatch[0];
      const embedMatch = picXml.match(/r:embed="([^"]+)"/i);
      if (!embedMatch) continue;
      const target = relMap.get(embedMatch[1]);
      if (!target) continue;
      const normalized = target.replace(/^\.\.\//, 'ppt/');
      const mediaFile = zip.file(normalized);
      if (!mediaFile) continue;

      const ext = normalized.split('.').pop()?.toLowerCase() ?? 'png';
      const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : 'image/png';
      const b64 = await mediaFile.async('base64');

      const offMatch = picXml.match(/<a:off\b[^>]*>/i);
      const extMatch = picXml.match(/<a:ext\b[^>]*>/i);
      const x = offMatch ? emuToPx(Number(getAttr(offMatch[0], 'x') ?? 0)) * (slideWidth / 960) : 80;
      const y = offMatch ? emuToPx(Number(getAttr(offMatch[0], 'y') ?? 0)) * (slideWidth / 960) : 80;
      const width = extMatch ? emuToPx(Number(getAttr(extMatch[0], 'cx') ?? 0)) * (slideWidth / 960) : 400;
      const height = extMatch ? emuToPx(Number(getAttr(extMatch[0], 'cy') ?? 0)) * (slideWidth / 960) : 300;

      images.push({
        dataUrl: `data:${mime};base64,${b64}`,
        x,
        y,
        width: Math.max(40, width),
        height: Math.max(40, height),
      });
    }

    pages.push({
      id: `slide-${idx + 1}-${Math.random().toString(36).slice(2, 7)}`,
      width: slideWidth,
      height: slideHeight,
      background: 'whiteboard',
      fallbackSlide: {
        width: slideWidth,
        height: slideHeight,
        backgroundColor,
        texts,
        images,
      },
      strokes: [],
      shapes: [],
      texts: [],
      stickies: [],
      images: [],
    });
  }

  return pages;
}

/**
 * Imports a PPTX/PPT presentation:
 * Tier 1: Uses Microsoft PowerPoint COM via Electron IPC to convert to PDF for 100% fidelity.
 * Tier 2: Falls back to pure-JS JSZip XML parser if COM fails or is unavailable.
 */
export async function importPptxDocument(options: {
  sourceId: string;
  fileName: string;
  filePath?: string;
  bytes: Uint8Array;
}): Promise<{ pages: DocumentPage[]; usedFallback: boolean }> {
  const api = typeof window !== 'undefined' ? window.note3API : undefined;

  if (api) {
    try {
      const res = options.filePath
        ? await api.convertPptxToPdf(options.filePath)
        : await api.convertPptxBytesToPdf(options.fileName, options.bytes);

      if (res.ok && res.pdfBytes && res.pdfBytes.byteLength > 0) {
        const pages = await registerPdfSource(options.sourceId, res.pdfBytes);
        return { pages, usedFallback: false };
      }
    } catch {
      // Fall through to pure-JS fallback
    }
  }

  const pages = await parsePptxFallback(options.bytes);
  return { pages, usedFallback: true };
}
