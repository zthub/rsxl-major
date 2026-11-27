import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  attachBattleRigAttachments,
  attachTrafficTurnSignals,
  createContactShadow,
  createMagnetRingMesh,
  PlayerCarRig,
  RivalCarRig,
} from './carModels';
import { CarId, TrafficKind } from './types';

interface LoadedTemplate {
  scene: THREE.Group;
  colormapImage: CanvasImageSource | null;
}

interface PlayerModelConfig {
  file: string;
  previewFile: string;
  targetLength: number;
  maxWidth: number;
  paintCell: readonly [number, number];
  accentWheelCell: readonly [number, number];
  accentWheelMix: number;
  accentSpoiler: boolean;
  hasMagnetRing?: boolean;
  exhausts: ReadonlyArray<readonly [number, number]>;
}

interface TrafficModelConfig {
  files: readonly string[];
  targetLength: number;
  maxWidth: number;
}

const PLAYER_MODEL_CONFIG: Record<CarId, PlayerModelConfig> = {
  gt: {
    file: 'sedan-sports.glb',
    previewFile: 'sedan-sports.png',
    targetLength: 4.15,
    maxWidth: 2.15,
    paintCell: [1, 6],
    accentWheelCell: [2, 5],
    accentWheelMix: 0.48,
    accentSpoiler: true,
    exhausts: [
      [-0.34, 0.34],
      [0.34, 0.34],
    ],
  },
  magnet: {
    file: 'race-future.glb',
    previewFile: 'race-future.png',
    targetLength: 4.35,
    maxWidth: 2.15,
    paintCell: [1, 7],
    accentWheelCell: [1, 4],
    accentWheelMix: 1.0,
    accentSpoiler: false,
    hasMagnetRing: true,
    exhausts: [
      [-0.36, 0.34],
      [0.36, 0.34],
    ],
  },
  mammoth: {
    file: 'suv.glb',
    previewFile: 'suv.png',
    targetLength: 4.25,
    maxWidth: 2.24,
    paintCell: [1, 3],
    accentWheelCell: [2, 5],
    accentWheelMix: 0.45,
    accentSpoiler: false,
    exhausts: [
      [-0.44, 0.38],
      [0.44, 0.38],
    ],
  },
  f1: {
    file: 'race.glb',
    previewFile: 'race.png',
    targetLength: 4.55,
    maxWidth: 2.22,
    paintCell: [1, 6],
    accentWheelCell: [1, 4],
    accentWheelMix: 1.0,
    accentSpoiler: false,
    exhausts: [
      [-0.22, 0.32],
      [0, 0.36],
      [0.22, 0.32],
    ],
  },
};

const TRAFFIC_MODEL_CONFIG: Record<Exclude<TrafficKind, 'barrier'>, TrafficModelConfig> = {
  sedan: {
    files: ['sedan.glb', 'taxi.glb', 'police.glb'],
    targetLength: 3.85,
    maxWidth: 1.96,
  },
  suv: {
    files: ['suv-luxury.glb', 'van.glb'],
    targetLength: 4.15,
    maxWidth: 2.02,
  },
  truck: {
    files: ['delivery.glb', 'firetruck.glb'],
    targetLength: 5.05,
    maxWidth: 2.14,
  },
};

const PLAYER_FILES = Object.values(PLAYER_MODEL_CONFIG).map((cfg) => cfg.file);
const TRAFFIC_FILES = Array.from(
  new Set(Object.values(TRAFFIC_MODEL_CONFIG).flatMap((cfg) => cfg.files)),
);

const FRONT_WHEEL_NAMES = new Set(['wheel-front-left', 'wheel-front-right']);
const REAR_WHEEL_NAMES = new Set(['wheel-back-left', 'wheel-back-right']);

const FLAME_GEO = new THREE.ConeGeometry(0.18, 0.95, 10);
FLAME_GEO.rotateX(Math.PI / 2);
FLAME_GEO.translate(0, 0, 0.48);
FLAME_GEO.userData.shared = true;

const gltfLoader = new GLTFLoader();
const templateCache = new Map<string, LoadedTemplate>();
const inFlightLoads = new Map<string, Promise<LoadedTemplate | null>>();
const paintedMaterialCache = new Map<string, THREE.MeshPhysicalMaterial>();
const trafficMaterialCache = new Map<string, THREE.MeshPhysicalMaterial>();

function getModelsBaseUrl(): string {
  const rawBase = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL || '/';
  const normalized = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  return `${normalized}models/racing3d/`;
}

export function getCarPreviewImageUrl(carId: CarId): string {
  return `${getModelsBaseUrl()}previews/${PLAYER_MODEL_CONFIG[carId].previewFile}`;
}

function markSubtreeShared(root: THREE.Object3D): CanvasImageSource | null {
  let colormapImage: CanvasImageSource | null = null;
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.geometry) {
      obj.geometry.userData.shared = true;
    }
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat) continue;
      mat.userData.shared = true;
      const stdMat = mat as THREE.MeshStandardMaterial;
      if (stdMat.map) {
        stdMat.map.userData.shared = true;
        if (!colormapImage && stdMat.map.image) {
          colormapImage = stdMat.map.image as CanvasImageSource;
        }
      }
    }
  });
  return colormapImage;
}

function loadTemplate(file: string): Promise<LoadedTemplate | null> {
  const cached = templateCache.get(file);
  if (cached) return Promise.resolve(cached);

  const existingPromise = inFlightLoads.get(file);
  if (existingPromise) return existingPromise;

  const url = `${getModelsBaseUrl()}${file}`;
  const promise = gltfLoader
    .loadAsync(url)
    .then((gltf) => {
      const colormapImage = markSubtreeShared(gltf.scene);
      const entry: LoadedTemplate = { scene: gltf.scene, colormapImage };
      templateCache.set(file, entry);
      inFlightLoads.delete(file);
      return entry;
    })
    .catch((err) => {
      console.warn(`[Racing3D] Failed to load GLB model "${url}":`, err);
      inFlightLoads.delete(file);
      return null;
    });

  inFlightLoads.set(file, promise);
  return promise;
}

type RgbTuple = readonly [number, number, number];

function hexToRgb(hex: number): RgbTuple {
  return [(hex >> 16) & 0xff, (hex >> 8) & 0xff, hex & 0xff];
}

function mixRgb(a: RgbTuple, b: RgbTuple, t: number): RgbTuple {
  const clamped = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * clamped),
    Math.round(a[1] + (b[1] - a[1]) * clamped),
    Math.round(a[2] + (b[2] - a[2]) * clamped),
  ];
}

function rgbCss(rgb: RgbTuple): string {
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

function paintColormapCell(
  ctx: CanvasRenderingContext2D,
  cell: readonly [number, number],
  rgb: RgbTuple,
): void {
  const [row, col] = cell;
  const x = col * 64;
  const y = row * 128;

  const highlight = rgbCss(mixRgb(rgb, [255, 255, 255], 0.14));
  const mid = rgbCss(rgb);
  const shadow = rgbCss(mixRgb(rgb, [0, 0, 0], 0.16));

  // Left half of 64x128 cell: subtle studio highlight down to midtone
  const leftGrad = ctx.createLinearGradient(0, y, 0, y + 128);
  leftGrad.addColorStop(0, highlight);
  leftGrad.addColorStop(1, mid);
  ctx.fillStyle = leftGrad;
  ctx.fillRect(x, y, 32, 128);

  // Right half of 64x128 cell: midtone down to deeper sculpted shade
  const rightGrad = ctx.createLinearGradient(0, y, 0, y + 128);
  rightGrad.addColorStop(0, mid);
  rightGrad.addColorStop(1, shadow);
  ctx.fillStyle = rightGrad;
  ctx.fillRect(x + 32, y, 32, 128);
}

function getPaintedMaterial(
  template: LoadedTemplate,
  cfg: PlayerModelConfig,
  bodyHex: number,
  accentHex: number,
  role: 'body' | 'spoiler' | 'wheel',
): THREE.MeshPhysicalMaterial | null {
  const key = `${cfg.file}:${bodyHex.toString(16)}:${accentHex.toString(16)}:${role}`;
  const cached = paintedMaterialCache.get(key);
  if (cached) return cached;

  if (!template.colormapImage) return null;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(template.colormapImage, 0, 0, 512, 512);

  if (role === 'body') {
    paintColormapCell(ctx, cfg.paintCell, hexToRgb(bodyHex));
  } else if (role === 'spoiler') {
    paintColormapCell(ctx, cfg.paintCell, hexToRgb(accentHex));
  } else {
    const silverRgb: RgbTuple = [203, 213, 225];
    const rimRgb = mixRgb(silverRgb, hexToRgb(accentHex), cfg.accentWheelMix);
    paintColormapCell(ctx, cfg.accentWheelCell, rimRgb);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.userData.shared = true;

  const mat =
    role === 'wheel'
      ? new THREE.MeshPhysicalMaterial({
          map: tex,
          roughness: 0.58,
          metalness: 0.18,
          clearcoat: 0.08,
          envMapIntensity: 0.65,
        })
      : new THREE.MeshPhysicalMaterial({
          map: tex,
          roughness: 0.28,
          metalness: 0.24,
          clearcoat: 0.85,
          clearcoatRoughness: 0.14,
          envMapIntensity: 0.9,
        });
  mat.userData.shared = true;

  paintedMaterialCache.set(key, mat);
  return mat;
}

function getTrafficMaterial(file: string, template: LoadedTemplate): THREE.MeshPhysicalMaterial | null {
  const cached = trafficMaterialCache.get(file);
  if (cached) return cached;

  let baseMap: THREE.Texture | null = null;
  template.scene.traverse((obj) => {
    if (baseMap || !(obj instanceof THREE.Mesh)) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      const stdMat = m as THREE.MeshStandardMaterial | undefined;
      if (stdMat?.map) {
        baseMap = stdMat.map;
        break;
      }
    }
  });
  if (!baseMap) return null;

  const mat = new THREE.MeshPhysicalMaterial({
    map: baseMap,
    roughness: 0.34,
    metalness: 0.18,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18,
    envMapIntensity: 0.8,
  });
  mat.userData.shared = true;
  trafficMaterialCache.set(file, mat);
  return mat;
}

function applyMaterialToSubtree(root: THREE.Object3D, mat: THREE.Material): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.material = mat;
    }
  });
}

function computeNormalizedTransform(
  clonedScene: THREE.Group,
  targetLength: number,
  maxWidth: number,
): {
  scale: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  finalWidth: number;
  finalHeight: number;
  finalLength: number;
} {
  clonedScene.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(clonedScene);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);

  const scale = Math.min(
    targetLength / Math.max(0.01, rawSize.z),
    maxWidth / Math.max(0.01, rawSize.x),
  );

  return {
    scale,
    offsetX: rawCenter.x * scale,
    offsetY: -rawBox.min.y * scale,
    offsetZ: rawCenter.z * scale,
    finalWidth: rawSize.x * scale,
    finalHeight: rawSize.y * scale,
    finalLength: rawSize.z * scale,
  };
}

export function buildGlbPlayerCar(
  carId: CarId,
  bodyHex: number,
  accentHex: number,
  engineLevel: number,
): PlayerCarRig | null {
  const cfg = PLAYER_MODEL_CONFIG[carId];
  const template = templateCache.get(cfg.file);
  if (!template) return null;

  const cloned = template.scene.clone(true);
  const { scale, offsetX, offsetY, offsetZ, finalWidth, finalHeight, finalLength } =
    computeNormalizedTransform(cloned, cfg.targetLength, cfg.maxWidth);

  const bodyMat = getPaintedMaterial(template, cfg, bodyHex, accentHex, 'body');
  const spoilerMat = cfg.accentSpoiler
    ? getPaintedMaterial(template, cfg, bodyHex, accentHex, 'spoiler')
    : null;
  const wheelMat = getPaintedMaterial(template, cfg, bodyHex, accentHex, 'wheel');

  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(offsetX, offsetY, offsetZ);
  bodyPivot.rotation.y = Math.PI;
  bodyPivot.scale.setScalar(scale);
  bodyGroup.add(bodyPivot);

  const wheelsRoot = new THREE.Group();
  wheelsRoot.position.set(offsetX, offsetY, offsetZ);
  wheelsRoot.rotation.y = Math.PI;
  wheelsRoot.scale.setScalar(scale);
  group.add(wheelsRoot);

  const wheels: THREE.Object3D[] = [];
  const frontWheelPivots: THREE.Group[] = [];

  for (const child of [...cloned.children]) {
    if (FRONT_WHEEL_NAMES.has(child.name)) {
      const pivot = new THREE.Group();
      pivot.position.copy(child.position);
      pivot.rotation.copy(child.rotation);
      child.position.set(0, 0, 0);
      child.rotation.set(0, 0, 0);
      if (wheelMat) applyMaterialToSubtree(child, wheelMat);
      pivot.add(child);
      wheelsRoot.add(pivot);
      frontWheelPivots.push(pivot);
      wheels.push(child);
    } else if (REAR_WHEEL_NAMES.has(child.name)) {
      if (wheelMat) applyMaterialToSubtree(child, wheelMat);
      wheelsRoot.add(child);
      wheels.push(child);
    } else {
      bodyPivot.add(child);
      if (bodyMat) applyMaterialToSubtree(child, bodyMat);
      child.traverse((sub) => {
        if (sub.name === 'spoiler' && cfg.accentSpoiler && spoilerMat) {
          applyMaterialToSubtree(sub, spoilerMat);
        } else if (sub.name === 'wheel-back' && wheelMat) {
          applyMaterialToSubtree(sub, wheelMat);
        }
      });
    }
  }

  const shadowMesh = createContactShadow(finalWidth * 1.08, finalLength * 1.05);
  group.add(shadowMesh);

  const magnetRingMesh = createMagnetRingMesh();
  magnetRingMesh.visible = Boolean(cfg.hasMagnetRing);
  group.add(magnetRingMesh);

  const exhaustFlames: THREE.Mesh[] = [];
  const flameZ = finalLength / 2 + 0.04;
  for (const [exX, exY] of cfg.exhausts) {
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.92,
    });
    const flame = new THREE.Mesh(FLAME_GEO, flameMat);
    flame.position.set(exX, exY, flameZ);
    flame.scale.set(0.7, 0.7, 0.35);
    bodyGroup.add(flame);
    exhaustFlames.push(flame);
  }

  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(2.45, 20, 16),
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.24,
      wireframe: true,
    }),
  );
  shieldMesh.position.set(0, Math.max(0.88, finalHeight * 0.54), 0);
  shieldMesh.visible = false;
  group.add(shieldMesh);

  return {
    group,
    bodyGroup,
    wheels,
    frontWheelPivots,
    exhaustFlames,
    shieldMesh,
    shadowMesh,
    magnetRingMesh,
    flamePowerScale: 0.85 + Math.max(0, engineLevel - 1) * 0.12,
    wheelSpinSign: 1,
  };
}

export function buildGlbRivalCar(
  carId: CarId,
  bodyHex: number,
  accentHex: number,
  name: string,
  badgeCss: string,
): RivalCarRig | null {
  const baseRig = buildGlbPlayerCar(carId, bodyHex, accentHex, 1);
  if (!baseRig) return null;
  return attachBattleRigAttachments(baseRig, name, badgeCss);
}

const GHOST_HOLO_MAT = new THREE.MeshPhysicalMaterial({
  color: 0x67e8f9,
  emissive: 0x06b6d4,
  emissiveIntensity: 0.55,
  roughness: 0.25,
  metalness: 0.2,
  transparent: true,
  opacity: 0.42,
  depthWrite: false,
});
GHOST_HOLO_MAT.userData.shared = true;

const GHOST_BEACON_GEO = new THREE.OctahedronGeometry(0.32, 0);
GHOST_BEACON_GEO.userData.shared = true;

const GHOST_BEACON_MAT = new THREE.MeshBasicMaterial({
  color: 0x67e8f9,
  transparent: true,
  opacity: 0.9,
});
GHOST_BEACON_MAT.userData.shared = true;

export function buildGlbGhostCar(carId: CarId): THREE.Group | null {
  const cfg = PLAYER_MODEL_CONFIG[carId];
  const template = templateCache.get(cfg.file);
  if (!template) return null;

  const cloned = template.scene.clone(true);
  const { scale, offsetX, offsetY, offsetZ, finalHeight } =
    computeNormalizedTransform(cloned, cfg.targetLength, cfg.maxWidth);

  applyMaterialToSubtree(cloned, GHOST_HOLO_MAT);
  cloned.position.set(offsetX, offsetY, offsetZ);
  cloned.rotation.y = Math.PI;
  cloned.scale.setScalar(scale);

  const beacon = new THREE.Mesh(GHOST_BEACON_GEO, GHOST_BEACON_MAT);
  beacon.position.set(0, finalHeight + 0.65, 0);

  const group = new THREE.Group();
  group.add(cloned, beacon);
  return group;
}

export function buildGlbTrafficMesh(
  kind: Exclude<TrafficKind, 'barrier'>,
  variantSeed = 0,
): THREE.Group | null {
  const cfg = TRAFFIC_MODEL_CONFIG[kind];
  const file = cfg.files[Math.abs(variantSeed) % cfg.files.length];
  const template = templateCache.get(file);
  if (!template) return null;

  const cloned = template.scene.clone(true);
  const { scale, offsetX, offsetY, offsetZ, finalWidth, finalLength } =
    computeNormalizedTransform(cloned, cfg.targetLength, cfg.maxWidth);

  const trafficMat = getTrafficMaterial(file, template);
  if (trafficMat) {
    applyMaterialToSubtree(cloned, trafficMat);
  }

  const wrapper = new THREE.Group();
  cloned.position.set(offsetX, offsetY, offsetZ);
  cloned.rotation.y = Math.PI;
  cloned.scale.setScalar(scale);

  const group = new THREE.Group();
  group.add(createContactShadow(finalWidth * 1.08, finalLength * 1.05));
  wrapper.add(cloned);
  group.add(wrapper);
  if (kind === 'sedan' || kind === 'suv') {
    attachTrafficTurnSignals(group, finalLength / 2 + 0.04, Math.max(0.55, finalWidth / 2 - 0.12));
  }
  return group;
}

export async function loadPlayerCarTemplate(carId: CarId): Promise<boolean> {
  const template = await loadTemplate(PLAYER_MODEL_CONFIG[carId].file);
  return template !== null;
}

export function preloadAllRacingModels(
  onPlayerReady?: () => void,
  onTrafficReady?: () => void,
): void {
  Promise.all(PLAYER_FILES.map((file) => loadTemplate(file))).then(() => {
    onPlayerReady?.();
    Promise.all(TRAFFIC_FILES.map((file) => loadTemplate(file))).then(() => {
      onTrafficReady?.();
    });
  });
}

export function getModelLoadStats(): {
  playerLoaded: number;
  playerTotal: number;
  trafficLoaded: number;
  trafficTotal: number;
} {
  let playerLoaded = 0;
  for (const file of PLAYER_FILES) {
    if (templateCache.has(file)) playerLoaded++;
  }
  let trafficLoaded = 0;
  for (const file of TRAFFIC_FILES) {
    if (templateCache.has(file)) trafficLoaded++;
  }
  return {
    playerLoaded,
    playerTotal: PLAYER_FILES.length,
    trafficLoaded,
    trafficTotal: TRAFFIC_FILES.length,
  };
}
