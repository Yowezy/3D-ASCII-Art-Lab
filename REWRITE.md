# TypeScript + WebGL rewrite (branch: rewrite/typescript-webgl)

The single-file build is split into typed modules without changing behaviour:
`src/types.ts`, `src/shaders.ts` (Levels/ASCII/Dither WebGL passes),
`src/renderer.ts` (Three.js WebGL engine), `src/presets.ts` (20 presets),
`src/main.ts` (control panel, export modal, custom cursor), `src/style.css`.

## Run
```bash
npm install
npm run dev
npm run build   # tsc --noEmit && vite build
```

## Preserved functions
- Upload: OBJ, GLB, GLTF models; JPG/JPEG/PNG/GIF/BMP/WebP images; MP4/WebM/MOV video (drag & drop or click)
- Default torus knot scene, orbit camera, zoom in/out, reset camera, auto-rotation toggle
- Aspect ratio, light angle/intensity
- Effects: None, ASCII, Bayer dither, Noise dither; brightness/contrast levels
- ASCII: 14 fonts, custom characters/emojis, resolution, character scale, single color, 3-color trio
- Dither: 2x2/4x4/8x8/16x16 Bayer matrices, dither scale
- Palette: 5 colors with active toggles, background color, reverse palette
- All 20 presets (10 ASCII, 8 dither, 2 mixed) with hover preview
- Export: PNG, SVG (vector/raster), WebM video at 0.5x-4x scale with progress
- Custom cursor toggle, dark/light theme support
