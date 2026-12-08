# Note 3 Studio

A minimal Windows desktop whiteboard, PDF/PPTX annotation, and note-taking app inspired by **Note 3 by Loft Tech**.

## Features
- **8 Note 3 Brush Styles**: Hard Pen, Soft Pen, Calligraphy, Paintbrush, Chisel Highlighter (no overlap blotching), Tilt-aware Graphite Pencil, Fading Laser Pen, and Smart Pen (auto-snaps lines, circles, ellipses, triangles, and rectangles).
- **Smooth Graphics Tablet Input**: 3-layer desynchronized canvas, Pointer Events Level 3 (`getCoalescedEvents` & `getPredictedEvents`), velocity-adaptive One-Euro smoothing + Catmull-Rom interpolation, palm rejection, and stylus tail eraser support.
- **Document Import**: Open and annotate `.pdf`, `.pptx`/`.ppt` (PowerPoint COM + built-in JSZip fallback), and images (`.png`, `.jpg`, `.webp`, plus `Ctrl+V` clipboard paste).
- **Complete Note-Taking Tools**:
  - Formatted Text Boxes (`T`) and 5-color Pastel Sticky Notes (`N`)
  - 10 Vector Shapes (`S`) with `Shift` lock, dashed & fill options
  - Draggable & Rotatable Precision Ruler (`R`) with straight-edge snapping
  - Study Overlays: Spotlight and Reveal Curtain
  - Page Colors (10 curated swatches + custom picker + Apply to All) & Paper Patterns (Plain, Dot Grid, Graph, Ruled, Cornell, Isometric)
  - Searchable Page Overview Drawer (`Ctrl+F`) with bookmarks, page renaming, and reordering
- **Save & Export**: Top-bar Save (`Ctrl+S`), Save As (`Ctrl+Shift+S`), Recent Saved Notes, `.note3` notebook archives, PDF export, PNG export, and automatic session recovery.

## Development & Build
```bash
npm install
npm test
npm run typecheck
npm run build:exe
```
