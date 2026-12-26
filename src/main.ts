// App bootstrap: control panel, presets UI, export modal, custom cursor.
import "./style.css";
import { ThreeJSRenderer } from "./renderer";
import { EFFECT_PRESETS, getPresetById } from "./presets";
import type { EffectSettings } from "./types";


const FONT_OPTIONS = [
  { value: 'monospace', label: 'Default Monospace' },
  { value: 'Roboto Mono', label: 'Roboto Mono' },
  { value: 'Source Code Pro', label: 'Source Code Pro' },
  { value: 'Space Mono', label: 'Space Mono' },
  { value: 'Courier Prime', label: 'Courier Prime' },
  { value: 'VT323', label: 'VT323' },
  { value: 'Public Pixel', label: 'Public Pixel' },
  { value: 'Press Start 2P', label: 'Press Start 2P' },
  { value: 'Silkscreen', label: 'Silkscreen' },
  { value: 'Playfair Display', label: 'Playfair Display' },
  { value: 'Oswald', label: 'Oswald' },
  { value: 'Lobster', label: 'Lobster' },
  { value: 'Pacifico', label: 'Pacifico' },
  { value: 'Uncial Antiqua', label: 'Uncial Antiqua' },
];

const DEFAULT_SETTINGS: EffectSettings = {
  effectType: 'ascii',
  brightness: 0.0,
  contrast: 1.0,
  target: {
    mode: 'fullScene',
    background: {
      type: 'solid',
      solidColor: '#eeeeee',
      gradientStart: '#eeeeee',
      gradientEnd: '#ffffff',
      gradientDirection: 'vertical'
    }
  },
  ascii: {
    font: 'monospace',
    characters: ' .:-=+*#%@',
    resolution: 6,
    scale: 0.9,
    color: '#000000',
    colorTrio: ['#000000', '#333333', '#666666'],
    useColorTrio: false
  },
  dither: {
    matrixType: 2,
    scale: 3
  },
  colors: {
    usePalette: true,
    reversePalette: false,
    background: '#eeeeee',
    palette: ['#1b1c19', '#5f2398', '#025ffb', '#f0e800', '#f1cccc'],
    active: [true, true, true, true, true]
  },
  aspectRatio: { width: 1, height: 1 },
  lighting: { directionalAngle: -45, intensity: 80 },
  isDark: false
};

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function deepMerge(target, source) {
  for (const key in source) {
    if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
      if (!target[key]) target[key] = {};
      deepMerge(target[key], source[key]);
    } else {
      target[key] = source[key];
    }
  }
  return target;
}

// ---- Global state ----
let effectSettings = deepClone(DEFAULT_SETTINGS);
let autoRotate = true;
let customCursorEnabled = true;
let isPreviewActive = false;
let originalSettings = null;
let isExporting = false;

// ---- Font loading ----
const loadedFonts = new Set(['monospace']);
function loadFont(fontName) {
  if (loadedFonts.has(fontName)) return Promise.resolve();
  const fontUrlName = fontName.replace(/ /g, '+');
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${fontUrlName}:ital,wght@0,400;0,700;1,400;1,700&display=swap`;
  document.head.appendChild(link);
  return document.fonts.load(`1em "${fontName}"`).then(() => {
    loadedFonts.add(fontName);
  }).catch((err) => console.error(`Font failed to load: ${fontName}`, err));
}
loadFont('Newsreader');

// ---- DOM refs ----
const $ = (id: string): any => document.getElementById(id);

const sidebarEl = document.querySelector('.sidebar') as HTMLElement;
const topBarEl = document.querySelector('.top-bar') as HTMLElement;
const canvasMountEl = $('canvas-mount');
const canvasCardEl = $('canvas-card');

// Sliders in this app use the source's chunky pill track with a filled
// portion up to the thumb; native <input type=range> can't do that alone,
// so we paint a two-color gradient on the element itself.
function updateSliderFill(el) {
  const min = parseFloat(el.min) || 0;
  const max = parseFloat(el.max) || 100;
  const val = parseFloat(el.value);
  const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
  el.style.background = `linear-gradient(to right, var(--primary) 0%, var(--primary) ${pct}%, var(--muted) ${pct}%, var(--muted) 100%)`;
}
document.addEventListener('input', (e) => {
  if ((e.target as any).matches('input[type="range"]')) updateSliderFill(e.target);
});
function syncAllSliderFills() {
  document.querySelectorAll('input[type="range"]').forEach(updateSliderFill);
}

// ==================================================================
// Renderer
// ==================================================================
function calculateCanvasDimensions() {
  const containerWidth = window.innerWidth;
  const containerHeight = window.innerHeight;
  const targetRatio = effectSettings.aspectRatio.width / effectSettings.aspectRatio.height;

  const isStacked = window.matchMedia('(max-width: 860px)').matches;
  const sidebarWidth = isStacked ? 0 : (sidebarEl.offsetWidth || 340);
  const sidebarHeight = isStacked ? (sidebarEl.offsetHeight || 0) : 0;
  const topBarHeight = topBarEl.offsetHeight || 52;
  const mainPadding = 32;

  let width = containerWidth - sidebarWidth;
  let height = containerHeight - topBarHeight - mainPadding - sidebarHeight;

  if (width / height > targetRatio) {
    width = height * targetRatio;
  } else {
    height = width / targetRatio;
  }

  return { width: Math.max(300, Math.floor(width)), height: Math.max(200, Math.floor(height)), aspectRatio: targetRatio };
}

function getEffectiveSettings() {
  const { palette, active, reversePalette } = effectSettings.colors;
  const effPalette = reversePalette ? [...palette].reverse() : palette;
  const effActive = reversePalette ? [...active].reverse() : active;
  return {
    ...effectSettings,
    colors: { ...effectSettings.colors, palette: effPalette, active: effActive }
  };
}

let canvasDimensions = calculateCanvasDimensions();

const renderer = new ThreeJSRenderer(canvasMountEl, {
  width: canvasDimensions.width,
  height: canvasDimensions.height,
  aspectRatio: canvasDimensions.aspectRatio,
  effectSettings: getEffectiveSettings(),
  autoRotate,
  onVideoLoad: (ar) => handleMediaLoad(ar),
  onImageLoad: (ar) => handleMediaLoad(ar),
});
renderer.init();
renderer.start();

function applyRendererSettings() {
  renderer.updateEffectSettings(getEffectiveSettings());
}

function updateSettings(updates) {
  deepMerge(effectSettings, updates);
  applyRendererSettings();
}

function resizeCanvas() {
  canvasDimensions = calculateCanvasDimensions();
  renderer.setSize(canvasDimensions.width, canvasDimensions.height, canvasDimensions.aspectRatio);
}
window.addEventListener('resize', resizeCanvas);

function handleMediaLoad(aspectRatio) {
  autoRotate = false;
  effectSettings.aspectRatio = { width: aspectRatio.width, height: aspectRatio.height };
  syncRotationButton();
  $('aspect-width').value = aspectRatio.width;
  $('aspect-height').value = aspectRatio.height;
  resizeCanvas();
}

// ==================================================================
// Top bar
// ==================================================================
function syncRotationButton() {
  $('icon-pause').style.display = autoRotate ? '' : 'none';
  $('icon-play').style.display = autoRotate ? 'none' : '';
  $('rotation-label').textContent = autoRotate ? 'Stop rotation' : 'Start rotation';
}

$('btn-custom-cursor').addEventListener('click', () => {
  customCursorEnabled = !customCursorEnabled;
  $('btn-custom-cursor').classList.toggle('is-active', customCursorEnabled);
  if (!customCursorEnabled) hideCustomCursor();
});

$('btn-reset-camera').addEventListener('click', () => renderer.resetCamera());
$('btn-zoom-in').addEventListener('click', () => renderer.zoomBy(0.8));
$('btn-zoom-out').addEventListener('click', () => renderer.zoomBy(1.25));

$('btn-toggle-rotation').addEventListener('click', () => {
  autoRotate = !autoRotate;
  renderer.setAutoRotate(autoRotate);
  syncRotationButton();
});

$('btn-export').addEventListener('click', () => openExportModal());

// ==================================================================
// File upload
// ==================================================================
const VALID_EXTENSIONS = ['.obj', '.glb', '.gltf', '.mp4', '.webm', '.mov', '.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp'];

function setStatus(msg) {
  const el = $('file-status');
  if (!msg) { el.style.display = 'none'; el.textContent = ''; return; }
  el.style.display = '';
  el.textContent = msg;
}

async function handleFileSelect(file) {
  const ext = file.name.toLowerCase().substring(file.name.lastIndexOf('.'));
  if (!VALID_EXTENSIONS.includes(ext)) {
    console.error('Unsupported file format');
    return;
  }
  setStatus('Loading...');
  try {
    await renderer.loadFile(file);
    setStatus('Load complete.');
  } catch (err) {
    console.error('Error loading file:', err);
    setStatus('Error loading file.');
  }
}

const dropzone = $('file-dropzone');
const fileInput = $('file-input');
dropzone.addEventListener('click', () => fileInput.click());
dropzone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); } });
fileInput.addEventListener('change', (e) => { const f = e.target.files?.[0]; if (f) handleFileSelect(f); });
['dragenter', 'dragover'].forEach((evt) => dropzone.addEventListener(evt, (e) => { e.preventDefault(); e.stopPropagation(); dropzone.classList.add('drag-over'); }));
['dragleave', 'drop'].forEach((evt) => dropzone.addEventListener(evt, (e) => { e.preventDefault(); e.stopPropagation(); dropzone.classList.remove('drag-over'); }));
dropzone.addEventListener('drop', (e) => { const f = e.dataTransfer.files?.[0]; if (f) handleFileSelect(f); });

$('aspect-width').addEventListener('change', (e) => {
  const v = parseFloat((e.target as any).value) || 1;
  effectSettings.aspectRatio.width = v;
  resizeCanvas();
});
$('aspect-height').addEventListener('change', (e) => {
  const v = parseFloat((e.target as any).value) || 1;
  effectSettings.aspectRatio.height = v;
  resizeCanvas();
});

// ==================================================================
// Light
// ==================================================================
$('light-angle').addEventListener('input', (e) => {
  const v = parseFloat((e.target as any).value);
  $('light-angle-label').textContent = `Angle: ${v}°`;
  updateSettings({ lighting: { directionalAngle: v } });
});
$('light-intensity').addEventListener('input', (e) => {
  const v = parseFloat((e.target as any).value);
  $('light-intensity-label').textContent = `Intensity: ${v}%`;
  updateSettings({ lighting: { intensity: v } });
});

// ==================================================================
// Effect type
// ==================================================================
$('effect-type-select').addEventListener('change', (e) => {
  updateSettings({ effectType: (e.target as any).value });
  syncEffectVisibility();
});

function syncEffectVisibility() {
  const t = effectSettings.effectType;
  $('effect-params-group').style.display = t === 'none' ? 'none' : '';
  $('ascii-group').style.display = t === 'ascii' ? '' : 'none';
  $('dither-group').style.display = (t === 'bayer' || t === 'noise') ? '' : 'none';
  $('dither-matrix-group').style.display = t === 'bayer' ? '' : 'none';
}

// ==================================================================
// Levels
// ==================================================================
$('brightness-range').addEventListener('input', (e) => {
  const v = parseFloat((e.target as any).value);
  $('brightness-label').textContent = `Brightness: ${v.toFixed(2)}`;
  updateSettings({ brightness: v });
});
$('contrast-range').addEventListener('input', (e) => {
  const v = parseFloat((e.target as any).value);
  $('contrast-label').textContent = `Contrast: ${v.toFixed(2)}`;
  updateSettings({ contrast: v });
});

// ==================================================================
// ASCII
// ==================================================================
const fontSelect = $('ascii-font-select');
FONT_OPTIONS.forEach((f) => {
  const opt = document.createElement('option');
  opt.value = f.value;
  opt.textContent = f.label;
  fontSelect.appendChild(opt);
});
fontSelect.addEventListener('change', (e) => {
  const font = (e.target as any).value;
  loadFont(font).finally(() => updateSettings({ ascii: { font } }));
});

$('ascii-characters-input').addEventListener('input', (e) => {
  updateSettings({ ascii: { characters: (e.target as any).value } });
});

$('ascii-resolution-range').addEventListener('input', (e) => {
  const v = parseInt((e.target as any).value, 10);
  $('ascii-resolution-label').textContent = `ASCII Resolution: ${v}`;
  updateSettings({ ascii: { resolution: v } });
});

$('ascii-scale-range').addEventListener('input', (e) => {
  const v = parseFloat((e.target as any).value);
  $('ascii-scale-label').textContent = `Character Scale: ${v.toFixed(2)}`;
  updateSettings({ ascii: { scale: v } });
});

// ASCIIColorTrio
const HEX_RE = /^#[0-9a-fA-F]{6}$/;

$('colortrio-toggle').addEventListener('change', (e) => {
  const on = (e.target as any).checked;
  updateSettings({ ascii: { useColorTrio: on } });
  $('ascii-color-single-wrap').style.display = on ? 'none' : '';
  $('ascii-color-trio-wrap').style.display = on ? '' : 'none';
});

function wireColorPair(colorInputId, hexInputId, onChange) {
  const colorEl = $(colorInputId);
  const hexEl = $(hexInputId);
  colorEl.addEventListener('input', (e) => { hexEl.value = (e.target as any).value; onChange((e.target as any).value); });
  hexEl.addEventListener('input', (e) => {
    if (HEX_RE.test((e.target as any).value)) { colorEl.value = (e.target as any).value; onChange((e.target as any).value); }
  });
}

wireColorPair('ascii-color-single', 'ascii-color-single-hex', (color) => updateSettings({ ascii: { color } }));

[0, 1, 2].forEach((i) => {
  wireColorPair(`trio-color-${i}`, `trio-hex-${i}`, (color) => {
    const trio = [...effectSettings.ascii.colorTrio];
    trio[i] = color;
    updateSettings({ ascii: { colorTrio: trio } });
  });
});

// ==================================================================
// Dither
// ==================================================================
$('dither-matrix-select').addEventListener('change', (e) => {
  updateSettings({ dither: { matrixType: parseInt((e.target as any).value, 10) } });
});
$('dither-scale-range').addEventListener('input', (e) => {
  const v = parseInt((e.target as any).value, 10);
  $('dither-scale-label').textContent = `Dither Scale: ${v}`;
  updateSettings({ dither: { scale: v } });
});

// ==================================================================
// Color palette
// ==================================================================
$('palette-toggle').addEventListener('change', (e) => {
  updateSettings({ colors: { usePalette: (e.target as any).checked } });
  syncPaletteVisibility();
});

wireColorPair('bg-color', 'bg-color-hex', (color) => updateSettings({ colors: { background: color } }));

$('reverse-palette-toggle').addEventListener('change', (e) => {
  updateSettings({ colors: { reversePalette: (e.target as any).checked } });
});

function syncPaletteVisibility() {
  const { usePalette } = effectSettings.colors;
  const t = effectSettings.effectType;
  $('bg-color-wrap').style.display = (!usePalette && t === 'ascii') ? '' : 'none';
  $('palette-wrap').style.display = usePalette ? '' : 'none';
}

function renderPaletteSwatches() {
  const wrap = $('palette-swatches');
  wrap.innerHTML = '';
  effectSettings.colors.palette.forEach((color, index) => {
    const card = document.createElement('div');
    card.className = 'palette-swatch-card';
    card.innerHTML = `
      <div class="palette-swatch-head">
        <span class="mono-label">Color ${index + 1}</span>
        <input type="checkbox" class="checkbox swatch-active" />
      </div>
      <div class="color-row">
        <input type="color" class="swatch-color" />
        <input type="text" class="swatch-hex" />
      </div>
    `;
    const activeBox = card.querySelector('.swatch-active') as any;
    const colorBox = card.querySelector('.swatch-color') as any;
    const hexBox = card.querySelector('.swatch-hex') as any;
    activeBox.checked = !!effectSettings.colors.active[index];
    colorBox.value = color;
    hexBox.value = color;

    activeBox.addEventListener('change', (e) => {
      const next = [...effectSettings.colors.active];
      next[index] = (e.target as any).checked;
      updateSettings({ colors: { active: next } });
    });
    colorBox.addEventListener('input', (e) => {
      hexBox.value = (e.target as any).value;
      const next = [...effectSettings.colors.palette];
      next[index] = (e.target as any).value;
      updateSettings({ colors: { palette: next } });
    });
    hexBox.addEventListener('input', (e) => {
      if (HEX_RE.test((e.target as any).value)) {
        colorBox.value = (e.target as any).value;
        const next = [...effectSettings.colors.palette];
        next[index] = (e.target as any).value;
        updateSettings({ colors: { palette: next } });
      }
    });

    wrap.appendChild(card);
  });
}

// ==================================================================
// Effect presets (custom dropdown with hover-preview)
// ==================================================================
const CATEGORY_LABELS = { ascii: 'ASCII EFFECTS', dither: 'DITHER EFFECTS', mixed: 'SPECIAL EFFECTS' };

function buildPresetPanel() {
  const panel = $('preset-panel');
  panel.innerHTML = '';

  const noneOpt = document.createElement('div');
  noneOpt.className = 'preset-option';
  noneOpt.textContent = 'None (Custom)';
  noneOpt.addEventListener('click', () => selectPreset('none'));
  panel.appendChild(noneOpt);

  ['ascii', 'dither', 'mixed'].forEach((cat) => {
    const presets = EFFECT_PRESETS.filter((p) => p.category === cat);
    if (!presets.length) return;
    const header = document.createElement('div');
    header.className = 'preset-header';
    header.textContent = CATEGORY_LABELS[cat];
    panel.appendChild(header);

    presets.forEach((preset) => {
      const opt = document.createElement('div');
      opt.className = 'preset-option';
      opt.textContent = preset.name;
      opt.addEventListener('mouseenter', () => previewPreset(preset.id));
      opt.addEventListener('click', () => selectPreset(preset.id));
      panel.appendChild(opt);
    });
  });

  panel.addEventListener('mouseleave', endPresetPreview);
}
buildPresetPanel();

const presetTrigger = $('preset-trigger');
const presetPanel = $('preset-panel');
presetTrigger.addEventListener('click', (e) => {
  e.stopPropagation();
  presetPanel.classList.toggle('open');
});
document.addEventListener('click', (e) => {
  if (!presetPanel.contains(e.target) && e.target !== presetTrigger && !presetTrigger.contains(e.target)) {
    presetPanel.classList.remove('open');
  }
});

function defaultPresetSettings() {
  return {
    effectType: 'ascii',
    brightness: 0.0,
    contrast: 1.0,
    target: deepClone(DEFAULT_SETTINGS.target),
    ascii: deepClone(DEFAULT_SETTINGS.ascii),
    dither: deepClone(DEFAULT_SETTINGS.dither),
    colors: deepClone(DEFAULT_SETTINGS.colors),
    aspectRatio: { width: 1, height: 1 },
    lighting: { directionalAngle: -45, intensity: 80 }
  };
}

function previewPreset(presetId) {
  if (!isPreviewActive) {
    originalSettings = deepClone(effectSettings);
    isPreviewActive = true;
  }
  const preset = getPresetById(presetId);
  if (preset) {
    if (preset.settings.effectType === 'ascii' && preset.settings.ascii?.font) loadFont(preset.settings.ascii.font);
    effectSettings = { ...effectSettings, ...deepClone(preset.settings) };
    applyRendererSettings();
    syncControlPanel();
  }
}

function endPresetPreview() {
  if (isPreviewActive && originalSettings) {
    effectSettings = originalSettings;
    originalSettings = null;
    isPreviewActive = false;
    applyRendererSettings();
    syncControlPanel();
  }
}

function selectPreset(presetId) {
  if (presetId === 'none') {
    effectSettings = { ...effectSettings, ...defaultPresetSettings() };
    $('preset-trigger-label').textContent = 'None (Custom)';
    $('preset-trigger-label').style.color = '';
  } else {
    const preset = getPresetById(presetId);
    if (preset) {
      if (preset.settings.effectType === 'ascii' && preset.settings.ascii?.font) loadFont(preset.settings.ascii.font);
      effectSettings = { ...effectSettings, ...deepClone(preset.settings) };
      $('preset-trigger-label').textContent = preset.name;
      $('preset-trigger-label').style.color = '';
    }
  }
  isPreviewActive = false;
  originalSettings = null;
  presetPanel.classList.remove('open');
  applyRendererSettings();
  syncControlPanel();
  resizeCanvas();
}

// ==================================================================
// Full control-panel sync (after presets / file load / init)
// ==================================================================
function syncControlPanel() {
  const s = effectSettings;

  $('effect-type-select').value = s.effectType;
  syncEffectVisibility();

  $('brightness-range').value = s.brightness;
  $('brightness-label').textContent = `Brightness: ${s.brightness.toFixed(2)}`;
  $('contrast-range').value = s.contrast;
  $('contrast-label').textContent = `Contrast: ${s.contrast.toFixed(2)}`;

  $('ascii-font-select').value = s.ascii.font;
  $('ascii-characters-input').value = s.ascii.characters;
  $('ascii-resolution-range').value = s.ascii.resolution;
  $('ascii-resolution-label').textContent = `ASCII Resolution: ${s.ascii.resolution}`;
  $('ascii-scale-range').value = s.ascii.scale;
  $('ascii-scale-label').textContent = `Character Scale: ${s.ascii.scale.toFixed(2)}`;

  $('colortrio-toggle').checked = s.ascii.useColorTrio;
  $('ascii-color-single-wrap').style.display = s.ascii.useColorTrio ? 'none' : '';
  $('ascii-color-trio-wrap').style.display = s.ascii.useColorTrio ? '' : 'none';
  $('ascii-color-single').value = s.ascii.color;
  $('ascii-color-single-hex').value = s.ascii.color;
  [0, 1, 2].forEach((i) => {
    $(`trio-color-${i}`).value = s.ascii.colorTrio[i];
    $(`trio-hex-${i}`).value = s.ascii.colorTrio[i];
  });

  $('dither-matrix-select').value = String(s.dither.matrixType);
  $('dither-scale-range').value = s.dither.scale;
  $('dither-scale-label').textContent = `Dither Scale: ${s.dither.scale}`;

  $('palette-toggle').checked = s.colors.usePalette;
  $('bg-color').value = s.colors.background;
  $('bg-color-hex').value = s.colors.background;
  $('reverse-palette-toggle').checked = s.colors.reversePalette;
  syncPaletteVisibility();
  renderPaletteSwatches();

  $('light-angle').value = s.lighting.directionalAngle;
  $('light-angle-label').textContent = `Angle: ${s.lighting.directionalAngle}°`;
  $('light-intensity').value = s.lighting.intensity;
  $('light-intensity-label').textContent = `Intensity: ${s.lighting.intensity}%`;

  $('aspect-width').value = s.aspectRatio.width;
  $('aspect-height').value = s.aspectRatio.height;

  syncAllSliderFills();
}

// ==================================================================
// Export modal
// ==================================================================
const exportModal = $('export-modal');

function updateExportSizeLabel() {
  const scale = parseFloat($('export-scale').value);
  const w = Math.round(canvasDimensions.width * scale);
  const h = Math.round(canvasDimensions.height * scale);
  $('export-size-label').textContent = `${w} × ${h} pixels`;
  const format = $('export-format').value;
  $('export-video-note').style.display = format === 'mp4' ? '' : 'none';
  $('export-svg-note').style.display = format === 'svg' ? '' : 'none';
  $('export-start-label').textContent = `Export ${format.toUpperCase()}`;
}

function openExportModal() {
  updateExportSizeLabel();
  exportModal.classList.add('open');
}
function closeExportModal() {
  exportModal.classList.remove('open');
  isExporting = false;
  $('export-progress-wrap').style.display = 'none';
  $('export-progress-fill').style.width = '0%';
  $('export-cancel').disabled = false;
  $('export-start').disabled = false;
}

$('export-format').addEventListener('change', updateExportSizeLabel);
$('export-scale').addEventListener('change', updateExportSizeLabel);
$('export-cancel').addEventListener('click', () => { if (!isExporting) closeExportModal(); });
exportModal.addEventListener('click', (e) => { if (e.target === exportModal && !isExporting) closeExportModal(); });

$('export-start').addEventListener('click', async () => {
  const format = $('export-format').value;
  const scale = parseFloat($('export-scale').value);

  isExporting = true;
  $('export-cancel').disabled = true;
  $('export-start').disabled = true;
  $('export-progress-wrap').style.display = '';
  $('export-progress-label').textContent = 'Exporting... 0%';
  $('export-progress-fill').style.width = '0%';

  try {
    let dataUrl;
    let filenameTag = '';
    if (format === 'png') {
      dataUrl = await renderer.exportImage(scale);
      $('export-progress-label').textContent = 'Exporting... 100%';
      $('export-progress-fill').style.width = '100%';
    } else if (format === 'svg') {
      const result: any = await renderer.exportSVG(scale);
      dataUrl = result.url;
      filenameTag = result.isVector ? '-vector' : '-raster';
      $('export-progress-label').textContent = 'Exporting... 100%';
      $('export-progress-fill').style.width = '100%';
    } else {
      dataUrl = await renderer.exportVideo(scale, (progress) => {
        $('export-progress-label').textContent = `Exporting... ${Math.round(progress)}%`;
        $('export-progress-fill').style.width = `${progress}%`;
      });
    }

    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `canvas-export${filenameTag}-${Date.now()}.${format}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    if (format === 'mp4' || format === 'svg') URL.revokeObjectURL(dataUrl);

    setTimeout(closeExportModal, 1000);
  } catch (err) {
    console.error('Export failed:', err);
    isExporting = false;
    $('export-cancel').disabled = false;
    $('export-start').disabled = false;
    $('export-progress-wrap').style.display = 'none';
  }
});

// ==================================================================
// Custom cursor
// ==================================================================
const cursorEl = $('custom-cursor');
const cursorDefaultSvg = $('cursor-default');
const cursorGrabSvg = $('cursor-grab');
let cursorVisible = false;

function showCustomCursor() {
  if (!customCursorEnabled) return;
  cursorVisible = true;
  cursorEl.style.display = 'block';
  document.body.style.cursor = 'none';
}
function hideCustomCursor() {
  cursorVisible = false;
  cursorEl.style.display = 'none';
  document.body.style.cursor = 'auto';
}
function setCursorState(state) {
  const isGrab = state === 'grab' || state === 'grabbing';
  cursorDefaultSvg.style.display = isGrab ? 'none' : '';
  cursorGrabSvg.style.display = isGrab ? '' : 'none';
}

document.addEventListener('mousemove', (e) => {
  if (!cursorVisible) return;
  cursorEl.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
});

canvasCardEl.addEventListener('mouseenter', showCustomCursor);
canvasCardEl.addEventListener('mouseleave', hideCustomCursor);
canvasCardEl.addEventListener('mousedown', (e) => { if (customCursorEnabled && e.button === 0) setCursorState('grab'); });
canvasCardEl.addEventListener('mouseup', () => { if (customCursorEnabled) setCursorState('default'); });
canvasCardEl.addEventListener('mousemove', (e) => {
  if (!customCursorEnabled) return;
  setCursorState(e.buttons === 1 ? 'grabbing' : 'default');
});

// ==================================================================
// Init
// ==================================================================
syncControlPanel();
resizeCanvas();

