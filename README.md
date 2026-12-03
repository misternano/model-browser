# Model Browser

Browse the contents of a `.zip` full of 3D models, textures and other assets — entirely in the browser (nothing is uploaded).

Built with **Svelte 5**, **Tailwind CSS v4**, **Lucide** icons, **three.js** and **JSZip**.

## Features

- **Drag & drop a zip** (or pick one); drop another anywhere to switch archives.
- **3D previews** for `glb`, `gltf`, `obj` (+`mtl`), `fbx`, `stl`, `ply`, `dae`, `3mf` and `usdz`
  - Draco, Meshopt and KTX2-compressed glTF supported
  - External textures/buffers are resolved from inside the zip, including broken absolute paths
    (e.g. `C:\Users\artist\textures\wood.png`) via name matching
  - Interactive viewer: orbit, auto-rotate, wireframe, grid, backgrounds, reset view, screenshot,
    animation playback, and stats (triangles, vertices, materials, textures, bones, bounds)
- **Image previews** for PNG, JPG, WebP, GIF, SVG, BMP, AVIF and TGA, with zoom/pan, 1:1, fit and transparency grid
- **Text, audio and video** previews
- **Fuzzy search** across file names and paths (fzf-style, multi-word, with match highlighting); press `/` or `Ctrl/⌘+K`
- **Filters** by file type (click = only that type, ⌘/Ctrl/Shift-click = combine), extension and folder
- **Folder tree**, breadcrumbs, grid / list views, adjustable thumbnail size, sorting
- Lazy extraction and a shared offscreen renderer for model thumbnails, so large archives stay responsive
- Preview navigation with `←` / `→`, `Esc` to close

## Development

```bash
npm install
npm run dev      # start the dev server
npm run build    # production build in dist/
npm run check    # type-check
```
