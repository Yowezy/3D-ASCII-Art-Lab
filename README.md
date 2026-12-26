<p align="center">
  <img src="docs/banner.svg" alt="3D ASCII Art Lab — an ASCII black hole with a glowing orange accretion disk" width="100%">
</p>

# 3D ASCII Art Lab

An interactive lab for turning **3D models, images, and video** into live
**ASCII art** and **dithered color output** — right in the browser.
Upload something, pick a preset, tune the light and palette, orbit the
camera, and export the result as PNG, true-vector SVG, or video.

**Live demo:** https://3d-ascii-art-lab.vercel.app

```text
              .:-=+*#%@%#*+=-:.
           :=+*#%@%#*+=-.
      .-=+*#%@%#*+=-.        .:-=+*#%@%#*+=-.
  -=+*#%@%@@@@@@@@@@@%#*+=+*#%@%@@@@@@@@@@@%#*=-
      .-=+*#%@%#*+=-.        .:-=+*#%@%#*+=-.
           :=+*#%@%#*+=-.
              .:-=+*#%@%#*+=-:.
```

## Quick start

The app ships as **one self-contained HTML file**. There is nothing to
install and no build step to run it:

```bash
open index.html        # macOS — or just double-click the file
```

Or serve the folder with any static file server:

```bash
python3 -m http.server
# then open http://localhost:8000
```

> Three.js is loaded from a CDN (pinned to `0.160.0`), so the first load
> needs an internet connection.

## What you can do

| Area | Details |
| --- | --- |
| **Input** | 3D models (`.obj`, `.glb`, `.gltf`), images, and video — click to upload or drag & drop |
| **Effects** | ASCII with custom character sets, fonts, resolution, scale, and 1- or 3-color mapping; Bayer dithering (2×2 to 16×16); noise dithering |
| **Presets** | 20 built-in styles with hover-to-preview (see below) |
| **Palettes** | Up to 7 colors per palette, each color toggleable, with reverse |
| **Lighting** | Directional light angle and intensity |
| **Camera** | Zoom buttons, scroll/pinch zoom, reset-to-fit, auto-rotation |
| **Export** | PNG, true-vector SVG, or video, at up to 4× scale |

Plus a custom pixel-art cursor, because details matter.

### Presets

Classic ASCII · Block Art · Geometric Shapes · Retro Symbols ·
Vaporwave Neon · Neon Cityscape · High Detail · Technical Style ·
Minimalist · Retro Gaming · Game Boy · Vaporwave · Synthwave Grid ·
Cyberdelic · Newspaper · Cyberpunk · Vintage Sepia · Arctic Blues ·
Matrix Code · Blueprint

Hover any preset to preview it live before committing.

## How it works

1. **Scene** — Three.js renders the model (or image/video plane) with
   orbit controls and directional lighting.
2. **Effect pass** — a custom GLSL shader converts each frame's luminance
   into characters (ASCII), an ordered Bayer matrix, or noise dithering,
   mapped through the active color palette.
3. **Export** — the current frame is captured at up to 4× scale as PNG,
   video, or a genuinely vector SVG (next section).

## SVG export

Every effect type exports as true vector shapes, not a rasterized
screenshot:

- **ASCII** samples the rendered frame and reproduces the shader's own
  luminance → character → color mapping as real `<text>` elements.
- **Bayer / Noise / None** are vectorized as a grid of solid-color
  `<rect>` elements sampled from the actual output — pixel-exact at
  smaller export sizes, a coarser (but still fully vector) mosaic at
  larger ones, to keep element counts sane.

Downloaded filenames say `-vector` or `-raster` so it's obvious which you
got (raster only happens if an ASCII grid would be too dense to vectorize
practically).

## Repository structure

```text
index.html       the built, self-contained app — deploy or open this
build.py         merges the readable sources in src/ into index.html
docs/banner.svg  the ASCII banner at the top of this README
```

The readable source is organized the way the original React app was:

```text
src/
  app.js         state management + all UI wiring (ports App.tsx / ControlPanel.tsx)
  renderer.js    the Three.js scene/engine (ports ThreeJSRenderer.tsx)
  shaders.js     the GLSL effects: levels, ASCII, dither (ports utils/shaders.ts)
  presets.js     the 20 built-in presets (ports utils/presets.ts)
  three.js       Three.js + addons re-export (ports utils/three.ts)
  styles.css     all styling
  body.html      the page body markup
```

After editing anything in `src/`, regenerate the single-file build:

```bash
python3 build.py
```

## Notes on fidelity

The core logic — the shader math, the Three.js scene setup, the preset
data, and all state/UI behavior — is a direct port of the original source
and matches it exactly. A few pieces were rebuilt from screenshots rather
than original source and are close-but-not-pixel-identical:

- The shadcn/Radix UI primitives (select, slider, switch, accordion,
  dialog) are reimplemented in plain HTML/CSS rather than the original
  component library.
- The custom cursor artwork (arrow + pointing hand) **is** the real
  pixel art from the original file, extracted from its vector path data.

One inherited quirk kept intentionally: video export is encoded as WebM
but named `.mp4` — that's what the original `ThreeJSRenderer.tsx` does.

---

Built by [Yassin Khalid](https://github.com/Yowezy).
