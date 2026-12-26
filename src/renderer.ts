// WebGL renderer engine (Three.js). Behaviour preserved from the single-file build.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { LevelsEffect, ASCIIEffect, DitherEffect, createAsciiCharTexture, createPaletteTexture } from "./shaders";
import type { EffectSettings } from "./types";


export class ThreeJSRenderer {
  [key: string]: any;
  constructor(mountEl: HTMLElement, { width, height, aspectRatio, effectSettings, autoRotate, onVideoLoad, onImageLoad, onModelLoad }: any) {
    this.mountEl = mountEl;
    this.width = width;
    this.height = height;
    this.aspectRatio = aspectRatio;
    this.effectSettings = effectSettings;
    this.autoRotate = autoRotate;
    this.onVideoLoad = onVideoLoad;
    this.onImageLoad = onImageLoad;
    this.onModelLoad = onModelLoad;

    this.scene = null;
    this.renderer = null;
    this.camera = null;
    this.controls = null;
    this.composer = null;
    this.levelsPass = null;
    this.asciiPass = null;
    this.ditherPass = null;

    this.directionalLight = null;
    this.ambientLight = null;
    this.fillLight = null;
    this.rimLight = null;
    this.hemisphereLight = null;

    this.currentModel = null;
    this.animationId = null;
    this.videoElement = null;
    this.isVideo = false;
    this.isImage = false;
    this.initialized = false;

    this._animate = this._animate.bind(this);
  }

  init() {
    if (!this.mountEl || this.initialized) return;
    this.initialized = true;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xeeeeee);
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(50, this.aspectRatio, 0.1, 1000);
    camera.position.set(0, 1, 5);
    this.camera = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(this.width, this.height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 2.0;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.mountEl.appendChild(renderer.domElement);
    this.renderer = renderer;

    const ambientLight = new THREE.AmbientLight(0xffffff, 2.5);
    scene.add(ambientLight);
    this.ambientLight = ambientLight;

    const directionalLight = new THREE.DirectionalLight(0xffffff, 3.0);
    directionalLight.position.set(5, 10, 7.5);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    directionalLight.shadow.camera.near = 0.5;
    directionalLight.shadow.camera.far = 50;
    directionalLight.shadow.bias = -0.0001;
    scene.add(directionalLight);
    this.directionalLight = directionalLight;

    const fillLight = new THREE.DirectionalLight(0xffffff, 2.0);
    fillLight.position.set(-5, 5, -7.5);
    scene.add(fillLight);
    this.fillLight = fillLight;

    const rimLight = new THREE.DirectionalLight(0xffffff, 1.5);
    rimLight.position.set(0, -5, 5);
    scene.add(rimLight);
    this.rimLight = rimLight;

    const hemisphereLight = new THREE.HemisphereLight(0xffffff, 0x444444, 1.0);
    scene.add(hemisphereLight);
    this.hemisphereLight = hemisphereLight;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.autoRotate = this.autoRotate;
    controls.autoRotateSpeed = 1.0;
    controls.minDistance = 0.5;
    controls.maxDistance = 40;
    this.controls = controls;

    const composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    const levelsPass = new ShaderPass(LevelsEffect);
    composer.addPass(levelsPass);
    this.levelsPass = levelsPass;

    const asciiPass = new ShaderPass(ASCIIEffect);
    composer.addPass(asciiPass);
    this.asciiPass = asciiPass;

    const ditherPass = new ShaderPass(DitherEffect);
    composer.addPass(ditherPass);
    this.ditherPass = ditherPass;

    this.composer = composer;

    // Default model (torus knot)
    const geometry = new THREE.TorusKnotGeometry(1, 0.3, 128, 16);
    const material = new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      roughness: 0.5,
      metalness: 0.5
    });
    const torusKnot = new THREE.Mesh(geometry, material);
    this.setupModel(torusKnot);

    this.updateEffectSettings(this.effectSettings);
  }

  setupModel(model) {
    if (!this.scene || !this.controls || !this.camera) return;

    if (this.currentModel) {
      this.scene.remove(this.currentModel);
    }

    this.isVideo = false;
    this.isImage = false;

    const box = new THREE.Box3().setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());

    model.position.sub(center);

    const maxDim = Math.max(size.x, size.y, size.z);
    const scale = 2.5 / maxDim;
    model.scale.setScalar(scale);

    model.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        node.castShadow = true;
        node.receiveShadow = true;
      }
    });

    this.currentModel = model;
    this.scene.add(model);

    this.controls.reset();
    this.controls.target.copy(model.position);
    this.camera.position.set(
      model.position.x,
      model.position.y + size.y * scale * 0.5,
      model.position.z + size.z * scale * 2
    );
    this.camera.lookAt(model.position);
    this.controls.update();

    this.onModelLoad?.(model);
  }

  setupVideoPlane(videoElement) {
    if (!this.scene || !this.controls || !this.camera) return;

    if (this.currentModel) {
      this.scene.remove(this.currentModel);
    }

    this.isVideo = true;
    this.isImage = false;

    const videoTexture = new THREE.VideoTexture(videoElement);
    videoTexture.minFilter = THREE.LinearFilter;
    videoTexture.magFilter = THREE.LinearFilter;

    const videoAspectRatio = videoElement.videoWidth / videoElement.videoHeight;

    const planeGeometry = new THREE.PlaneGeometry(videoAspectRatio * 2, 2);
    const planeMaterial = new THREE.MeshBasicMaterial({
      map: videoTexture,
      side: THREE.DoubleSide
    });

    const plane = new THREE.Mesh(planeGeometry, planeMaterial);
    plane.position.set(0, 0, 0);

    this.currentModel = plane;
    this.scene.add(plane);

    const fovRadians = (50 * Math.PI) / 180;
    const planeHeight = 2;
    const optimalDistance = (planeHeight / 2) / Math.tan(fovRadians / 2);

    this.controls.reset();
    this.controls.target.set(0, 0, 0);
    this.camera.position.set(0, 0, optimalDistance);
    this.camera.lookAt(0, 0, 0);
    this.camera.up.set(0, 1, 0);
    this.controls.update();

    this.onVideoLoad?.({ width: videoElement.videoWidth, height: videoElement.videoHeight });
    this.onModelLoad?.(plane);
  }

  setupImagePlane(imageElement) {
    if (!this.scene || !this.controls || !this.camera) return;

    if (this.currentModel) {
      this.scene.remove(this.currentModel);
    }

    this.isImage = true;
    this.isVideo = false;

    const imageTexture = new THREE.Texture(imageElement);
    imageTexture.needsUpdate = true;
    imageTexture.minFilter = THREE.LinearFilter;
    imageTexture.magFilter = THREE.LinearFilter;

    const imageAspectRatio = imageElement.naturalWidth / imageElement.naturalHeight;

    const planeGeometry = new THREE.PlaneGeometry(imageAspectRatio * 2, 2);
    const planeMaterial = new THREE.MeshBasicMaterial({
      map: imageTexture,
      side: THREE.DoubleSide
    });

    const plane = new THREE.Mesh(planeGeometry, planeMaterial);
    plane.position.set(0, 0, 0);

    this.currentModel = plane;
    this.scene.add(plane);

    const fovRadians = (50 * Math.PI) / 180;
    const planeHeight = 2;
    const optimalDistance = (planeHeight / 2) / Math.tan(fovRadians / 2);

    this.controls.reset();
    this.controls.target.set(0, 0, 0);
    this.camera.position.set(0, 0, optimalDistance);
    this.camera.lookAt(0, 0, 0);
    this.camera.up.set(0, 1, 0);
    this.controls.update();

    this.onImageLoad?.({ width: imageElement.naturalWidth, height: imageElement.naturalHeight });
    this.onModelLoad?.(plane);
  }

  loadFile(file) {
    if (!file) return Promise.reject('No file provided');

    const fileURL = URL.createObjectURL(file);
    const fileName = file.name.toLowerCase();

    return new Promise((resolve, reject) => {
      if (fileName.match(/\.(mp4|webm|mov)$/)) {
        if (this.videoElement) {
          this.videoElement.pause();
          this.videoElement.src = '';
          this.videoElement = null;
        }

        const video = document.createElement('video');
        video.src = fileURL;
        video.loop = true;
        video.muted = true;
        video.playsInline = true;
        video.crossOrigin = 'anonymous';

        video.addEventListener('loadedmetadata', () => {
          this.videoElement = video;
          this.setupVideoPlane(video);
          video.play();
          resolve(this.currentModel);
        });

        video.addEventListener('error', (error) => reject(error));
        video.load();
      } else if (fileName.match(/\.(jpg|jpeg|png|gif|bmp|webp)$/)) {
        if (this.videoElement) {
          this.videoElement.pause();
          this.videoElement.src = '';
          this.videoElement = null;
        }

        const image = new Image();
        image.crossOrigin = 'anonymous';

        image.onload = () => {
          this.setupImagePlane(image);
          resolve(this.currentModel);
        };
        image.onerror = (error) => reject(error);
        image.src = fileURL;
      } else if (fileName.endsWith('.obj')) {
        if (this.videoElement) {
          this.videoElement.pause();
          this.videoElement.src = '';
          this.videoElement = null;
        }

        const loader = new OBJLoader();
        loader.load(
          fileURL,
          (object) => {
            this.setupModel(object);
            resolve(object);
          },
          undefined,
          (error) => reject(error)
        );
      } else if (fileName.match(/\.(glb|gltf)$/)) {
        if (this.videoElement) {
          this.videoElement.pause();
          this.videoElement.src = '';
          this.videoElement = null;
        }

        const loader = new GLTFLoader();
        loader.load(
          fileURL,
          (gltf) => {
            this.setupModel(gltf.scene);
            resolve(gltf.scene);
          },
          undefined,
          (error) => reject(error)
        );
      } else {
        reject('Unsupported file format');
      }
    });
  }

  updateLighting() {
    if (!this.directionalLight) return;

    const lighting = this.effectSettings.lighting || {};
    const angle = (lighting.directionalAngle ?? -45) * (Math.PI / 180);
    const intensity = (lighting.intensity ?? 80) / 100;

    const distance = 10;
    const x = Math.sin(angle) * distance;
    const z = Math.cos(angle) * distance;
    const y = 10;

    this.directionalLight.position.set(x, y, z);
    this.directionalLight.intensity = 3.0 * intensity;

    if (this.ambientLight) this.ambientLight.intensity = 2.5 * intensity;
    if (this.fillLight) this.fillLight.intensity = 2.0 * intensity;
    if (this.rimLight) this.rimLight.intensity = 1.5 * intensity;
    if (this.hemisphereLight) this.hemisphereLight.intensity = 1.0 * intensity;
  }

  updateEffectSettings(effectSettings) {
    this.effectSettings = effectSettings;
    if (!this.levelsPass || !this.asciiPass || !this.ditherPass || !this.scene) return;

    const { effectType, brightness, contrast, ascii, dither, colors, target } = effectSettings;

    this.updateLighting();

    this.levelsPass.enabled = false;
    this.asciiPass.enabled = false;
    this.ditherPass.enabled = false;

    if (effectType === 'none') {
      let noEffectBackgroundColor;
      if (target?.background?.type === 'solid') {
        noEffectBackgroundColor = target.background.solidColor || '#eeeeee';
      } else if (target?.background?.type === 'transparent') {
        noEffectBackgroundColor = null;
      } else {
        noEffectBackgroundColor = effectSettings.isDark ? '#1f2937' : '#eeeeee';
      }

      this.scene.background = noEffectBackgroundColor === null ? null : new THREE.Color(noEffectBackgroundColor);
      return;
    }

    this.levelsPass.enabled = true;
    this.levelsPass.uniforms.uBrightness.value = brightness;
    this.levelsPass.uniforms.uContrast.value = contrast;

    const activeColors = colors.palette.filter((_, index) => colors.active[index]);
    const paletteTexture = createPaletteTexture(activeColors);

    let finalBackgroundColor;
    if (target?.background?.type === 'solid') {
      finalBackgroundColor = target.background.solidColor || '#eeeeee';
    } else if (target?.background?.type === 'transparent') {
      finalBackgroundColor = null;
    } else {
      finalBackgroundColor = colors.background;
    }

    if (effectType === 'ascii') {
      this.asciiPass.enabled = true;

      this.asciiPass.uniforms.uCharSize.value.set(ascii.resolution, ascii.resolution);
      this.asciiPass.uniforms.uResolution.value.set(this.width, this.height);

      const { texture, count } = createAsciiCharTexture(ascii.characters, ascii.scale, ascii.font);
      if (this.asciiPass.uniforms.uCharSet.value) {
        this.asciiPass.uniforms.uCharSet.value.dispose();
      }
      this.asciiPass.uniforms.uCharSet.value = texture;
      this.asciiPass.uniforms.uCharCount.value = count;

      this.asciiPass.uniforms.uColor.value.set(ascii.color);
      this.asciiPass.uniforms.uUsePalette.value = colors.usePalette;
      this.asciiPass.uniforms.uUseColorTrio.value = ascii.useColorTrio;

      if (ascii.useColorTrio && ascii.colorTrio) {
        this.asciiPass.uniforms.uColorTrio.value = ascii.colorTrio.map((color) => new THREE.Color(color));
      }

      if (colors.usePalette) {
        if (this.asciiPass.uniforms.uPaletteMap.value) {
          this.asciiPass.uniforms.uPaletteMap.value.dispose();
        }
        this.asciiPass.uniforms.uPaletteMap.value = paletteTexture;
        this.asciiPass.uniforms.uPaletteColorCount.value = activeColors.length;
      } else {
        this.asciiPass.uniforms.uBackgroundColor.value.set(colors.background);
      }

      this.scene.background = finalBackgroundColor === null ? null : new THREE.Color(finalBackgroundColor);
    } else if (effectType === 'bayer' || effectType === 'noise') {
      this.ditherPass.enabled = true;

      this.ditherPass.uniforms.uResolution.value.set(this.width, this.height);
      if (this.ditherPass.uniforms.uPaletteMap.value) {
        this.ditherPass.uniforms.uPaletteMap.value.dispose();
      }
      this.ditherPass.uniforms.uPaletteMap.value = paletteTexture;
      this.ditherPass.uniforms.uPaletteColorCount.value = activeColors.length;
      this.ditherPass.uniforms.uDitherScale.value = dither.scale;

      if (effectType === 'bayer') {
        this.ditherPass.uniforms.uDitherMode.value = 0;
        this.ditherPass.uniforms.uMatrixType.value = dither.matrixType;
      } else {
        this.ditherPass.uniforms.uDitherMode.value = 1;
      }

      this.scene.background = finalBackgroundColor === null ? null : new THREE.Color(finalBackgroundColor);
    }
  }

  _animate() {
    if (!this.controls || !this.composer) return;
    this.controls.update();
    this.composer.render();
    this.animationId = requestAnimationFrame(this._animate);
  }

  start() {
    this._animate();
  }

  setAutoRotate(autoRotate) {
    this.autoRotate = autoRotate;
    if (this.controls) this.controls.autoRotate = autoRotate;
  }

  setSize(width, height, aspectRatio) {
    this.width = width;
    this.height = height;
    this.aspectRatio = aspectRatio;
    if (this.renderer && this.camera && this.composer) {
      this.renderer.setSize(width, height);
      this.composer.setSize(width, height);
      this.camera.aspect = aspectRatio;
      this.camera.updateProjectionMatrix();

      if (this.asciiPass) this.asciiPass.uniforms.uResolution.value.set(width, height);
      if (this.ditherPass) this.ditherPass.uniforms.uResolution.value.set(width, height);
    }
  }

  resetCamera() {
    if (!this.controls || !this.camera || !this.currentModel) return;

    if (this.isVideo || this.isImage) {
      const fovRadians = (50 * Math.PI) / 180;
      const planeHeight = 2;
      const optimalDistance = (planeHeight / 2) / Math.tan(fovRadians / 2);

      this.controls.reset();
      this.controls.target.set(0, 0, 0);
      this.camera.position.set(0, 0, optimalDistance);
      this.camera.lookAt(0, 0, 0);
      this.camera.up.set(0, 1, 0);
      this.controls.update();
    } else {
      const box = new THREE.Box3().setFromObject(this.currentModel);
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z);
      const scale = 2.5 / maxDim;

      this.controls.reset();
      this.controls.target.copy(this.currentModel.position);
      this.camera.position.set(
        this.currentModel.position.x,
        this.currentModel.position.y + size.y * scale * 0.5,
        this.currentModel.position.z + size.z * scale * 2
      );
      this.camera.lookAt(this.currentModel.position);
      this.controls.update();
    }
  }

  // Dolly the camera toward/away from the current orbit target.
  // factor < 1 zooms in, factor > 1 zooms out; distance is clamped to
  // the same minDistance/maxDistance the scroll-wheel zoom respects.
  zoomBy(factor) {
    if (!this.camera || !this.controls) return;
    const target = this.controls.target;
    const offset = new THREE.Vector3().copy(this.camera.position).sub(target);
    const currentDist = offset.length() || 0.001;
    const minDist = this.controls.minDistance ?? 0.5;
    const maxDist = this.controls.maxDistance ?? 40;
    const nextDist = Math.min(Math.max(currentDist * factor, minDist), maxDist);
    offset.setLength(nextDist);
    this.camera.position.copy(target).add(offset);
    this.controls.update();
  }

  exportImage(scale = 1) {
    return new Promise((resolve, reject) => {
      if (!this.renderer || !this.scene || !this.camera || !this.composer) {
        reject('Renderer not ready');
        return;
      }

      if (scale === 1) {
        this.composer.render();
        const dataURL = this.renderer.domElement.toDataURL('image/png');
        resolve(dataURL);
        return;
      }

      const currentWidth = this.renderer.domElement.width;
      const currentHeight = this.renderer.domElement.height;

      const targetWidth = Math.round(currentWidth * scale);
      const targetHeight = Math.round(currentHeight * scale);

      this.renderer.setSize(targetWidth, targetHeight);
      this.composer.setSize(targetWidth, targetHeight);

      const originalAspect = this.camera.aspect;
      this.camera.aspect = targetWidth / targetHeight;
      this.camera.updateProjectionMatrix();

      if (this.asciiPass) this.asciiPass.uniforms.uResolution.value.set(targetWidth, targetHeight);
      if (this.ditherPass) this.ditherPass.uniforms.uResolution.value.set(targetWidth, targetHeight);

      this.composer.render();
      const dataURL = this.renderer.domElement.toDataURL('image/png');

      this.renderer.setSize(currentWidth, currentHeight);
      this.composer.setSize(currentWidth, currentHeight);
      this.camera.aspect = originalAspect;
      this.camera.updateProjectionMatrix();

      if (this.asciiPass) this.asciiPass.uniforms.uResolution.value.set(currentWidth, currentHeight);
      if (this.ditherPass) this.ditherPass.uniforms.uResolution.value.set(currentWidth, currentHeight);

      resolve(dataURL);
    });
  }

  // Samples the post-levels (pre-ASCII-pass) frame and reproduces the ASCII
  // shader's own tile→character→color mapping as real SVG <text> nodes —
  // a genuine vector export, not a rasterized screenshot.
  _buildAsciiSVGString(width, height) {
    const offscreen = document.createElement('canvas');
    offscreen.width = width;
    offscreen.height = height;
    const ctx = offscreen.getContext('2d');
    ctx.drawImage(this.renderer.domElement, 0, 0, width, height);
    const imgData = ctx.getImageData(0, 0, width, height).data;

    const { ascii, colors } = this.effectSettings;
    const charSize = ascii.resolution || 6;
    const charArray = Array.from(ascii.characters && ascii.characters.length ? ascii.characters : ' ');
    const charCount = charArray.length;

    const activeColors = colors.palette.filter((_, i) => colors.active[i]);
    const usePalette = colors.usePalette && activeColors.length > 0;

    const cols = Math.ceil(width / charSize);
    const rows = Math.ceil(height / charSize);
    const fontFamily = ascii.font === 'monospace' ? 'monospace' : `'${ascii.font}', monospace`;
    const fontSize = charSize * (ascii.scale || 1);

    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    let body = '';
    for (let ty = 0; ty < rows; ty++) {
      for (let tx = 0; tx < cols; tx++) {
        const px = Math.min(tx * charSize, width - 1);
        const py = Math.min(ty * charSize, height - 1);
        const idx = (py * width + px) * 4;
        const r = imgData[idx] / 255, g = imgData[idx + 1] / 255, b = imgData[idx + 2] / 255;
        const luminance = 0.299 * r + 0.587 * g + 0.114 * b;

        let bgColor;
        if (usePalette) {
          const ci = Math.max(0, Math.min(activeColors.length - 1, Math.floor(luminance * (activeColors.length - 0.999))));
          bgColor = activeColors[ci];
        } else {
          bgColor = colors.background;
        }

        let charColor;
        if (ascii.useColorTrio && ascii.colorTrio) {
          charColor = luminance < 0.33 ? ascii.colorTrio[0] : luminance < 0.66 ? ascii.colorTrio[1] : ascii.colorTrio[2];
        } else {
          charColor = ascii.color;
        }

        const charIndex = Math.max(0, Math.min(charCount - 1, Math.floor(luminance * (charCount - 0.999))));
        const char = charArray[charIndex];

        const x = tx * charSize;
        const y = ty * charSize;
        body += `<rect x="${x}" y="${y}" width="${charSize}" height="${charSize}" fill="${bgColor}"/>`;
        if (char && char !== ' ') {
          body += `<text x="${x + charSize / 2}" y="${y + charSize / 2}" font-family="${esc(fontFamily)}" font-size="${fontSize}" fill="${charColor}" text-anchor="middle" dominant-baseline="central">${esc(char)}</text>`;
        }
      }
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`;
  }

  // Vectorizes the already-dithered frame as a grid of solid-color rects.
  // Bayer/noise dithering varies pixel-to-pixel, so a byte-exact vector
  // copy would need one rect per screen pixel; instead we pick the
  // finest tile size that keeps the element count sane (falling back to
  // true 1:1 per-pixel rects for small/1x exports, where that budget
  // is never even hit).
  _buildBlockVectorSVGString(width, height) {
    const offscreen = document.createElement('canvas');
    offscreen.width = width;
    offscreen.height = height;
    const ctx = offscreen.getContext('2d');
    ctx.drawImage(this.renderer.domElement, 0, 0, width, height);
    const imgData = ctx.getImageData(0, 0, width, height).data;

    const maxTiles = 120000;
    let tileSize = 1;
    while ((width / tileSize) * (height / tileSize) > maxTiles) tileSize++;

    const cols = Math.ceil(width / tileSize);
    const rows = Math.ceil(height / tileSize);
    const toHex = (v) => v.toString(16).padStart(2, '0');

    let body = '';
    for (let ty = 0; ty < rows; ty++) {
      for (let tx = 0; tx < cols; tx++) {
        const px = Math.min(tx * tileSize, width - 1);
        const py = Math.min(ty * tileSize, height - 1);
        const idx = (py * width + px) * 4;
        const color = `#${toHex(imgData[idx])}${toHex(imgData[idx + 1])}${toHex(imgData[idx + 2])}`;
        body += `<rect x="${tx * tileSize}" y="${ty * tileSize}" width="${tileSize}" height="${tileSize}" fill="${color}"/>`;
      }
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`;
  }

  exportSVG(scale = 1) {
    return new Promise((resolve, reject) => {
      if (!this.renderer || !this.scene || !this.camera || !this.composer) {
        reject('Renderer not ready');
        return;
      }

      const currentWidth = this.renderer.domElement.width;
      const currentHeight = this.renderer.domElement.height;
      const targetWidth = Math.round(currentWidth * scale);
      const targetHeight = Math.round(currentHeight * scale);
      const originalAspect = this.camera.aspect;

      if (scale !== 1) {
        this.renderer.setSize(targetWidth, targetHeight);
        this.composer.setSize(targetWidth, targetHeight);
        this.camera.aspect = targetWidth / targetHeight;
        this.camera.updateProjectionMatrix();
        if (this.asciiPass) this.asciiPass.uniforms.uResolution.value.set(targetWidth, targetHeight);
        if (this.ditherPass) this.ditherPass.uniforms.uResolution.value.set(targetWidth, targetHeight);
      }

      const restore = () => {
        if (scale !== 1) {
          this.renderer.setSize(currentWidth, currentHeight);
          this.composer.setSize(currentWidth, currentHeight);
          this.camera.aspect = originalAspect;
          this.camera.updateProjectionMatrix();
          if (this.asciiPass) this.asciiPass.uniforms.uResolution.value.set(currentWidth, currentHeight);
          if (this.ditherPass) this.ditherPass.uniforms.uResolution.value.set(currentWidth, currentHeight);
        }
        this.composer.render();
      };

      try {
        let svgString = null;
        let isVector = false;
        const effectType = this.effectSettings.effectType;

        if (effectType === 'ascii') {
          const charSize = this.effectSettings.ascii.resolution || 6;
          const tileCount = Math.ceil(targetWidth / charSize) * Math.ceil(targetHeight / charSize);
          // Above this a real per-character SVG gets impractically large/slow;
          // fall through to the embedded-raster path instead.
          if (tileCount <= 120000) {
            const wasAscii = this.asciiPass.enabled;
            const wasDither = this.ditherPass.enabled;
            this.asciiPass.enabled = false;
            this.ditherPass.enabled = false;
            this.composer.render();
            svgString = this._buildAsciiSVGString(targetWidth, targetHeight);
            this.asciiPass.enabled = wasAscii;
            this.ditherPass.enabled = wasDither;
            isVector = true;
          }
        } else if (effectType === 'bayer' || effectType === 'noise' || effectType === 'none') {
          this.composer.render();
          svgString = this._buildBlockVectorSVGString(targetWidth, targetHeight);
          isVector = true;
        }

        if (svgString === null) {
          this.composer.render();
          const dataURL = this.renderer.domElement.toDataURL('image/png');
          svgString = `<svg xmlns="http://www.w3.org/2000/svg" width="${targetWidth}" height="${targetHeight}" viewBox="0 0 ${targetWidth} ${targetHeight}"><image href="${dataURL}" x="0" y="0" width="${targetWidth}" height="${targetHeight}"/></svg>`;
        }

        restore();

        const blob = new Blob([svgString], { type: 'image/svg+xml' });
        resolve({ url: URL.createObjectURL(blob), isVector });
      } catch (err) {
        restore();
        reject(err);
      }
    });
  }

  exportVideo(scale = 1, onProgress) {
    return new Promise((resolve, reject) => {
      if (!this.renderer || !this.scene || !this.camera || !this.composer || !this.controls) {
        reject('Renderer not ready');
        return;
      }

      const currentWidth = this.renderer.domElement.width;
      const currentHeight = this.renderer.domElement.height;
      const originalAspect = this.camera.aspect;
      const originalAutoRotate = this.controls.autoRotate;

      const targetWidth = Math.round(currentWidth * scale);
      const targetHeight = Math.round(currentHeight * scale);

      if (scale !== 1) {
        this.renderer.setSize(targetWidth, targetHeight);
        this.composer.setSize(targetWidth, targetHeight);
        this.camera.aspect = targetWidth / targetHeight;
        this.camera.updateProjectionMatrix();

        if (this.asciiPass) this.asciiPass.uniforms.uResolution.value.set(targetWidth, targetHeight);
        if (this.ditherPass) this.ditherPass.uniforms.uResolution.value.set(targetWidth, targetHeight);
      }

      if (!this.isVideo && !this.isImage) {
        this.controls.autoRotate = true;
        this.controls.autoRotateSpeed = 2.0;
      }

      const canvas = this.renderer.domElement;
      const stream = canvas.captureStream(30);
      const mediaRecorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
      const chunks = [];

      mediaRecorder.ondataavailable = (event) => chunks.push(event.data);

      mediaRecorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);

        if (scale !== 1) {
          this.renderer.setSize(currentWidth, currentHeight);
          this.composer.setSize(currentWidth, currentHeight);
          this.camera.aspect = originalAspect;
          this.camera.updateProjectionMatrix();

          if (this.asciiPass) this.asciiPass.uniforms.uResolution.value.set(currentWidth, currentHeight);
          if (this.ditherPass) this.ditherPass.uniforms.uResolution.value.set(currentWidth, currentHeight);
        }

        this.controls.autoRotate = originalAutoRotate;
        this.controls.autoRotateSpeed = 1.0;

        resolve(url);
      };

      mediaRecorder.onerror = (error) => reject(error);

      mediaRecorder.start();

      const duration = 5000;
      const startTime = Date.now();

      const progressInterval = setInterval(() => {
        const elapsed = Date.now() - startTime;
        const progress = Math.min((elapsed / duration) * 100, 100);
        onProgress?.(progress);

        if (elapsed >= duration) {
          clearInterval(progressInterval);
          mediaRecorder.stop();
        }
      }, 100);

      const recordingAnimate = () => {
        const elapsed = Date.now() - startTime;
        if (elapsed < duration) {
          this.controls.update();
          this.composer.render();
          requestAnimationFrame(recordingAnimate);
        }
      };
      recordingAnimate();
    });
  }

  dispose() {
    if (this.animationId) cancelAnimationFrame(this.animationId);
    if (this.videoElement) {
      this.videoElement.pause();
      this.videoElement.src = '';
    }
    if (this.renderer && this.mountEl) {
      try { this.mountEl.removeChild(this.renderer.domElement); } catch (e) {}
      this.renderer.dispose();
    }
    this.initialized = false;
  }
}

