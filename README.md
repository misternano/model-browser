# Model Browser

Browse the contents of a `.zip` full of 3D models, textures and other assets — entirely in the browser (nothing is uploaded).

A deliberately plain UI built with Svelte 5, Tailwind CSS v4, Lucide (control icons only) and three.js.

## Features

- **Drag & drop a zip** (or pick one); drop another anywhere to switch archives.
- **3D previews** for `glb`, `gltf`, `obj` (+`mtl`), `fbx`, `stl`, `ply`, `dae`, `3mf`, `usd`/`usda`/`usdc`/`usdz`,
  `vox` (MagicaVoxel), `3ds`, `lwo`, `wrl` (VRML), `amf`, `md2` (with its skin and animations) and LDraw `ldr`/`mpd`
  (packed `.mpd` files are self-contained; loose `.ldr` files use any parts library found in the zip)
  - Gaussian splats (`.ply` splats, `.splat`, `.spz`, `.ksplat`) are shown as a soft point cloud, not a full
    splat render (three.js only renders true splats with its WebGPU renderer)
  - Motion capture (`.bvh`) is shown as an animated skeleton
  - Draco, Meshopt and KTX2-compressed glTF supported
  - External textures/buffers are resolved from inside the zip, including broken absolute paths
    (e.g. `C:\Users\artist\textures\wood.png`) via name matching
  - Viewer: orbit, auto-rotate, wireframe, grid, light/dark background, reset view, screenshot,
    animation playback, and stats (triangles, vertices, materials, textures, bones, bounds)
- **Image previews** for PNG, JPG, WebP, GIF, SVG, BMP, AVIF, TGA and TIFF, GPU textures (DDS, KTX, KTX2) and HDR
  images (HDR, EXR, with an exposure slider), with zoom/pan, fit, 1:1 and a transparency grid. Compressed textures
  need GPU support for their format (e.g. DXT/BC on desktop, ETC/ASTC on mobile); cube maps aren't previewed
- **Text, audio and video** previews
- **Fuzzy search** across file names and paths (fzf-style, multi-word, with match highlighting); press `/` or `Ctrl/⌘+K`
- **Filters** by file type (click = only that type, ⌘/Ctrl/Shift-click = combine), extension and folder
- **Folder tree**, breadcrumbs, grid / list views, adjustable thumbnail size, sorting
- Handles very large archives (multi-GB, ZIP64): only the zip index is read up front and files are
  extracted on demand; model thumbnails share one offscreen renderer
- Preview navigation with `←` / `→`, `Esc` to close
- **Builder** — combine models into one:
  - Pick a base model, then add other models from the zip as parts attached to it
  - Attach a part to any bone or node (e.g. a hat on a head bone); it follows the parent's animation
  - Drag models in: from the file grid onto the "add to builder" box, or from the builder's list onto a
    part in the viewport (attaches to the nearest bone at that spot) or onto a row in the parts list
  - Move / rotate / scale with a gizmo (`W` / `E` / `R`) or exact numbers; snap to the attach point,
    duplicate, remove
  - Export the result as a single `.glb` (with the base model's animations)

## Development

```bash
npm install
npm run dev      # start the dev server
npm run build    # production build in dist/
npm run check    # type-check
```
