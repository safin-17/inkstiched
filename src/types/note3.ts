export type BrushType =
  | 'hard-pen'
  | 'soft-pen'
  | 'calligraphy'
  | 'paintbrush'
  | 'highlighter'
  | 'pencil'
  | 'laser'
  | 'smart-pen';

export type ActiveTool =
  | 'brush'
  | 'eraser-stroke'
  | 'eraser-area'
  | 'select'
  | 'text'
  | 'shape'
  | 'sticky';

export type BoardTheme =
  | 'whiteboard'
  | 'chalkboard'
  | 'dark'
  | 'dot-grid'
  | 'graph-grid'
  | 'ruled'
  | 'cornell'
  | 'isometric';

export type ShapeKind =
  | 'line'
  | 'arrow'
  | 'double-arrow'
  | 'rect'
  | 'rounded-rect'
  | 'ellipse'
  | 'triangle'
  | 'right-triangle'
  | 'diamond'
  | 'axes';

export interface ShapePreset {
  kind: ShapeKind;
  color: string;
  strokeWidth: number;
  dashed: boolean;
  filled: boolean;
}

export interface PageShapeItem {
  id: string;
  kind: ShapeKind;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  strokeWidth: number;
  dashed: boolean;
  filled: boolean;
}

export interface PageTextItem {
  id: string;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  color: string;
  bold: boolean;
  italic: boolean;
  align: 'left' | 'center' | 'right';
}

export type StickyNoteColor = 'yellow' | 'mint' | 'sky' | 'rose' | 'lavender';

export interface PageStickyItem {
  id: string;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: StickyNoteColor;
}

export interface RulerState {
  visible: boolean;
  x: number; // center X in canvas coordinates
  y: number; // center Y in canvas coordinates
  angleDeg: number;
  length: number;
}

export type StudyOverlayMode = 'none' | 'spotlight' | 'curtain';

export interface SelectionRef {
  strokeIds: string[];
  shapeIds: string[];
  textIds: string[];
  stickyIds: string[];
  imageIds: string[];
}

export interface BrushPreset {
  type: BrushType;
  label: string;
  description: string;
  color: string;
  size: number;
  opacity: number;
}

export interface StrokePoint {
  x: number;
  y: number;
  pressure: number;
  tiltX: number;
  tiltY: number;
  t: number; // timestamp in ms
}

export interface StrokeBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface Stroke {
  id: string;
  brush: BrushType;
  color: string;
  size: number;
  opacity: number;
  points: StrokePoint[];
  bounds: StrokeBounds;
  isSmartShape?: boolean;
  shapeLabel?: string;
  rawPoints?: StrokePoint[];
  createdAt: number;
}

export interface PageImageItem {
  id: string;
  dataUrl: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PdfSourceRef {
  sourceId: string;
  pageNumber: number; // 1-based
}

export interface FallbackSlideData {
  width: number;
  height: number;
  backgroundColor: string;
  texts: {
    text: string;
    x: number;
    y: number;
    width: number;
    height: number;
    fontSize: number;
    color: string;
    bold?: boolean;
  }[];
  images: {
    dataUrl: string;
    x: number;
    y: number;
    width: number;
    height: number;
  }[];
}

export interface DocumentPage {
  id: string;
  title?: string;
  bookmarked?: boolean;
  width: number;
  height: number;
  background: BoardTheme;
  bgColor?: string;
  pdfRef?: PdfSourceRef;
  fallbackSlide?: FallbackSlideData;
  strokes: Stroke[];
  shapes: PageShapeItem[];
  texts: PageTextItem[];
  stickies: PageStickyItem[];
  images: PageImageItem[];
}

export interface ViewportTransform {
  x: number; // pan offset X in screen pixels
  y: number; // pan offset Y in screen pixels
  scale: number;
}

export interface TabletSettings {
  smoothingStrength: number; // 0.0 to 1.0
  pressureSensitivity: number; // 0.5 to 2.0
  palmRejection: boolean;
  tailEraserEnabled: boolean;
  predictionEnabled: boolean;
  cursorStyle: 'dot' | 'pen';
}

export interface Note3Manifest {
  version: number;
  title: string;
  activePageIndex: number;
  pages: DocumentPage[];
  pdfSourceIds: string[];
}

export interface RecognizedShapeResult {
  label: string;
  points: StrokePoint[];
}
