import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { renderCommonBackground } from '../../../utils/visualRendering';
import {
  createBoostPadMesh,
  createCheckpointGateMesh,
  createCurbTexture,
  createPickupMesh,
  createPlayerCar,
  createRoadsidePropMesh,
  createRoadTexture,
  createTrafficMesh,
  PlayerCarRig,
} from './carModels';
import {
  buildGlbPlayerCar,
  buildGlbTrafficMesh,
  getModelLoadStats,
  loadPlayerCarTemplate,
  preloadAllRacingModels,
} from './modelLoader';
import { computeCarPerformance, getCarSpec, getMapSpec, getPaintSpec } from './catalog';
import {
  CarEngineAudio,
  playCoinSfx,
  playCrashSfx,
  playEngineRevBlip,
  playNearMissSfx,
  playNitroSfx,
  playShieldBreakSfx,
  playShieldSfx,
  playStageUpSfx,
} from './soundEffects';
import {
  BannerKind,
  BoostPadEntity,
  CarPerformance,
  ControlInput,
  GamePhase,
  GateEntity,
  HudSnapshot,
  LANE_CENTERS,
  MapThemeSpec,
  ParticleEntity,
  PickupEntity,
  PickupKind,
  PLAYER_X_LIMIT,
  RaceFinishSummary,
  RaceLoadoutConfig,
  RaceOutcome,
  ROAD_BEHIND,
  ROAD_SEGMENTS,
  ROAD_VISIBLE_AHEAD,
  ROAD_WIDTH,
  TrafficEntity,
  TrafficKind,
} from './types';

interface StripGeometrySpec {
  xLeft: number;
  xRight: number;
  yLeft: number;
  yRight: number;
  tileLength: number;
  normal: [number, number, number];
}

interface DynamicStrip {
  geometry: THREE.BufferGeometry;
  spec: StripGeometrySpec;
}

const PARTICLE_GEO = new THREE.BoxGeometry(0.24, 0.24, 0.24);
PARTICLE_GEO.userData.shared = true;
const STREAK_GEO = new THREE.BoxGeometry(0.08, 0.08, 2.2);
STREAK_GEO.userData.shared = true;

export interface RacingEngineCallbacks {
  onScore: (points: number) => void;
  onRaceFinish: (summary: RaceFinishSummary) => void;
  onHudUpdate: (hud: HudSnapshot) => void;
}

export class Racing3DEngine {
  private readonly bgCanvas: HTMLCanvasElement;
  private readonly bgCtx: CanvasRenderingContext2D;
  private readonly glCanvas: HTMLCanvasElement;
  private readonly callbacks: RacingEngineCallbacks;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;

  private roadTexture: THREE.CanvasTexture;
  private curbTexture: THREE.CanvasTexture;
  private roadMat!: THREE.MeshStandardMaterial;
  private curbMat!: THREE.MeshStandardMaterial;
  private railMat!: THREE.MeshStandardMaterial;
  private readonly rimLight: THREE.DirectionalLight;

  private readonly strips: DynamicStrip[] = [];
  private playerRig!: PlayerCarRig;
  private playerCarLoadToken = 0;
  private readonly engineAudio: CarEngineAudio;

  private readonly traffic: TrafficEntity<THREE.Group>[] = [];
  private readonly pickups: PickupEntity<THREE.Group>[] = [];
  private readonly boostPads: BoostPadEntity<THREE.Group>[] = [];
  private readonly gates: GateEntity<THREE.Group>[] = [];
  private readonly particles: ParticleEntity<THREE.Mesh>[] = [];
  private readonly roadsideProps: Array<{ z: number; side: -1 | 1; mesh: THREE.Group }> = [];
  private showcaseYaw = 0.55;

  private loadout: RaceLoadoutConfig;
  private mapSpec: MapThemeSpec;
  private carPerf: CarPerformance;

  private width = 800;
  private height = 600;
  private baseFov = 58;
  private camBaseY = 4.65;
  private camBaseZ = 9.4;
  private lookBaseY = 0.85;

  private rafId = 0;
  private lastTimestamp = 0;
  private frameCount = 0;
  private isPlaying = false;
  private phase: GamePhase = 'lobby';
  private disposed = false;

  // Player & simulation state
  private playerX = 0;
  private playerVx = 0;
  private speed = 38;
  private hp = 3;
  private maxHp = 3;
  private hasShield = false;
  private invincibleTimer = 0;
  private nitro = 50;
  private nitroBurstActive = false;
  private padBoostTimer = 0;
  private prevNitroBtn = false;

  private stage = 1;
  private distanceM = 0;
  private elapsedSec = 0;
  private timeLeftSec: number | null = null;
  private lastDistanceScoreM = 0;
  private nextCheckpointM = 500;
  private finishGateSpawned = false;
  private nextGateDistanceM = 600;
  private nextTrafficDistM = 55;
  private nextPickupDistM = 28;
  private nextBoostPadDistM = 165;
  private nextCurveChangeM = 180;

  private score = 0;
  private coinAccumulator = 0;
  private coinsCollected = 0;
  private endlessStageCoins = 0;
  private nearMissCount = 0;
  private nitroBurstCount = 0;
  private maxCombo = 0;
  private topSpeedKmh = 0;

  private combo = 0;
  private comboTimer = 0;
  private hitFlash = 0;
  private cameraShake = 0;
  private roadScroll = 0;

  private curveCurrent = 0;
  private curveTarget = 0;
  private hillCurrent = 0;
  private hillTarget = 0;

  private bannerText: string | null = null;
  private bannerKind: BannerKind | null = null;
  private bannerTimer = 0;

  private nextEntityId = 1;
  private lastHudEmit = 0;
  private speedStreakTimer = 0;

  private readonly input: ControlInput = {
    left: false,
    right: false,
    accelerate: false,
    brake: false,
    nitroPressed: false,
    dragTargetX: null,
  };

  constructor(
    bgCanvas: HTMLCanvasElement,
    glCanvas: HTMLCanvasElement,
    width: number,
    height: number,
    initialLoadout: RaceLoadoutConfig,
    callbacks: RacingEngineCallbacks,
  ) {
    this.bgCanvas = bgCanvas;
    const ctx = bgCanvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to obtain 2D context for grating background canvas');
    }
    this.bgCtx = ctx;
    this.glCanvas = glCanvas;
    this.callbacks = callbacks;

    this.loadout = {
      ...initialLoadout,
      upgrades: { ...initialLoadout.upgrades },
    };
    this.mapSpec = getMapSpec(this.loadout.mapId);
    this.carPerf = computeCarPerformance(this.loadout.carId, this.loadout.upgrades);
    this.engineAudio = new CarEngineAudio(this.loadout.carId);
    this.maxHp = this.carPerf.maxHp;
    this.hp = this.maxHp;

    this.renderer = new THREE.WebGLRenderer({
      canvas: glCanvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

    this.scene = new THREE.Scene();
    this.scene.background = null; // Keep transparent so grating canvas shines through

    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const roomEnv = new RoomEnvironment();
      this.envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
      this.scene.environment = this.envRenderTarget.texture;
      roomEnv.dispose();
      pmrem.dispose();
    } catch (err) {
      console.warn('[Racing3D] RoomEnvironment setup skipped:', err);
    }

    this.camera = new THREE.PerspectiveCamera(58, Math.max(1, width) / Math.max(1, height), 0.2, 320);

    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x334155, 0.95);
    const sunLight = new THREE.DirectionalLight(0xffffff, 1.25);
    sunLight.position.set(12, 22, 16);
    this.rimLight = new THREE.DirectionalLight(this.mapSpec.rimLightHex, 0.85);
    this.rimLight.position.set(-14, 10, -18);
    this.scene.add(hemiLight, sunLight, this.rimLight);

    this.roadTexture = createRoadTexture(this.mapSpec);
    this.curbTexture = createCurbTexture(this.mapSpec);
    this.buildRoadMeshes();
    this.rebuildRoadsideProps();

    this.rebuildPlayerCar();
    preloadAllRacingModels(
      () => {
        if (!this.disposed && this.playerRig.wheelSpinSign === -1) {
          this.rebuildPlayerCar();
        }
      },
      () => {
        this.upgradeLiveTrafficModels();
      },
    );

    this.seedInitialTrack();
    this.resize(width, height);
    this.updateRoadGeometry();
    this.updateCamera(0);
    this.emitHud(true);
    this.renderStaticFrame();
  }

  private createStrip(spec: StripGeometrySpec, material: THREE.Material): THREE.Mesh {
    const zCount = ROAD_SEGMENTS + 1;
    const positions = new Float32Array(zCount * 2 * 3);
    const normals = new Float32Array(zCount * 2 * 3);
    const uvs = new Float32Array(zCount * 2 * 2);
    const indices: number[] = [];

    for (let i = 0; i < zCount; i++) {
      const t = i / ROAD_SEGMENTS;
      const z = ROAD_BEHIND - t * (ROAD_BEHIND + ROAD_VISIBLE_AHEAD);
      const v = -z / spec.tileLength;

      const vIdx = i * 2;
      positions[vIdx * 3] = spec.xLeft;
      positions[vIdx * 3 + 1] = spec.yLeft;
      positions[vIdx * 3 + 2] = z;

      positions[(vIdx + 1) * 3] = spec.xRight;
      positions[(vIdx + 1) * 3 + 1] = spec.yRight;
      positions[(vIdx + 1) * 3 + 2] = z;

      normals[vIdx * 3] = spec.normal[0];
      normals[vIdx * 3 + 1] = spec.normal[1];
      normals[vIdx * 3 + 2] = spec.normal[2];

      normals[(vIdx + 1) * 3] = spec.normal[0];
      normals[(vIdx + 1) * 3 + 1] = spec.normal[1];
      normals[(vIdx + 1) * 3 + 2] = spec.normal[2];

      uvs[vIdx * 2] = 0;
      uvs[vIdx * 2 + 1] = v;
      uvs[(vIdx + 1) * 2] = 1;
      uvs[(vIdx + 1) * 2 + 1] = v;

      if (i < ROAD_SEGMENTS) {
        const a = vIdx;
        const b = vIdx + 1;
        const c = vIdx + 2;
        const d = vIdx + 3;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex(indices);

    this.strips.push({ geometry, spec });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    return mesh;
  }

  private buildRoadMeshes(): void {
    const halfW = ROAD_WIDTH / 2;
    const curbW = 0.55;
    const railX = halfW + curbW;

    this.roadMat = new THREE.MeshStandardMaterial({
      map: this.roadTexture,
      roughness: 0.78,
      metalness: 0.08,
    });
    this.curbMat = new THREE.MeshStandardMaterial({
      map: this.curbTexture,
      roughness: 0.45,
      metalness: 0.12,
    });
    this.railMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: this.mapSpec.railGlowHex,
      emissiveIntensity: 0.4,
      roughness: 0.4,
      metalness: 0.4,
      side: THREE.DoubleSide,
    });
    const skirtMat = new THREE.MeshBasicMaterial({
      color: 0x090f1d,
      side: THREE.DoubleSide,
    });

    this.scene.add(
      this.createStrip(
        { xLeft: -halfW, xRight: halfW, yLeft: 0, yRight: 0, tileLength: 18, normal: [0, 1, 0] },
        this.roadMat,
      ),
    );
    this.scene.add(
      this.createStrip(
        { xLeft: -railX, xRight: -halfW, yLeft: 0.05, yRight: 0.03, tileLength: 5.5, normal: [0, 1, 0] },
        this.curbMat,
      ),
    );
    this.scene.add(
      this.createStrip(
        { xLeft: halfW, xRight: railX, yLeft: 0.03, yRight: 0.05, tileLength: 5.5, normal: [0, 1, 0] },
        this.curbMat,
      ),
    );
    this.scene.add(
      this.createStrip(
        { xLeft: -railX - 0.04, xRight: -railX, yLeft: 0.42, yRight: 0.04, tileLength: 10, normal: [1, 0, 0] },
        this.railMat,
      ),
    );
    this.scene.add(
      this.createStrip(
        { xLeft: railX, xRight: railX + 0.04, yLeft: 0.04, yRight: 0.42, tileLength: 10, normal: [-1, 0, 0] },
        this.railMat,
      ),
    );
    this.scene.add(
      this.createStrip(
        { xLeft: -railX - 0.04, xRight: -halfW + 0.65, yLeft: 0.04, yRight: -0.62, tileLength: 10, normal: [-0.6, -0.8, 0] },
        skirtMat,
      ),
    );
    this.scene.add(
      this.createStrip(
        { xLeft: halfW - 0.65, xRight: railX + 0.04, yLeft: -0.62, yRight: 0.04, tileLength: 10, normal: [0.6, -0.8, 0] },
        skirtMat,
      ),
    );
  }

  private installPlayerRig(nextRig: PlayerCarRig): void {
    const prevRig = this.playerRig;
    if (prevRig) {
      nextRig.group.position.copy(prevRig.group.position);
      nextRig.group.rotation.copy(prevRig.group.rotation);
      nextRig.bodyGroup.rotation.copy(prevRig.bodyGroup.rotation);
      nextRig.bodyGroup.visible = prevRig.bodyGroup.visible;
      nextRig.shieldMesh.visible = this.hasShield;
      this.scene.remove(prevRig.group);
      this.disposeObjectHierarchy(prevRig.group);
    } else {
      nextRig.shieldMesh.visible = this.hasShield;
    }
    this.playerRig = nextRig;
    this.scene.add(nextRig.group);
  }

  private rebuildPlayerCar(): void {
    const token = ++this.playerCarLoadToken;
    const { carId, paintId, upgrades } = this.loadout;
    const paint = getPaintSpec(paintId);

    const glbRig = buildGlbPlayerCar(carId, paint.bodyHex, paint.accentHex, upgrades.engine);
    if (glbRig) {
      this.installPlayerRig(glbRig);
      return;
    }

    const fallbackRig = createPlayerCar(carId, paint.bodyHex, paint.accentHex, upgrades.engine);
    this.installPlayerRig(fallbackRig);

    loadPlayerCarTemplate(carId).then((loaded) => {
      if (!loaded || this.disposed || token !== this.playerCarLoadToken) return;
      const latestPaint = getPaintSpec(this.loadout.paintId);
      const readyRig = buildGlbPlayerCar(
        this.loadout.carId,
        latestPaint.bodyHex,
        latestPaint.accentHex,
        this.loadout.upgrades.engine,
      );
      if (!readyRig) return;
      this.installPlayerRig(readyRig);
      if (!this.isPlaying) {
        this.renderStaticFrame();
      }
    });
  }

  private upgradeLiveTrafficModels(): void {
    if (this.disposed) return;
    let upgraded = false;
    for (const t of this.traffic) {
      if (t.kind === 'barrier') continue;
      const glbMesh = buildGlbTrafficMesh(t.kind, t.id);
      if (!glbMesh) continue;
      glbMesh.position.copy(t.mesh.position);
      glbMesh.scale.copy(t.mesh.scale);
      this.scene.remove(t.mesh);
      this.disposeObjectHierarchy(t.mesh);
      t.mesh = glbMesh;
      this.scene.add(glbMesh);
      upgraded = true;
    }
    if (upgraded && !this.isPlaying) {
      this.renderStaticFrame();
    }
  }

  private disposeObjectHierarchy(root: THREE.Object3D): void {
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (obj.geometry && !obj.geometry.userData?.shared) {
          geos.add(obj.geometry);
        }
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => {
            if (!m.userData?.shared) mats.add(m);
          });
        } else if (obj.material && !obj.material.userData?.shared) {
          mats.add(obj.material);
        }
      }
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  }

  private rebuildRoadsideProps(): void {
    for (const prop of this.roadsideProps) {
      this.scene.remove(prop.mesh);
      this.disposeObjectHierarchy(prop.mesh);
    }
    this.roadsideProps.length = 0;

    const spacing = 34;
    const count = 6;
    for (let i = 0; i < count; i++) {
      const z = 6 - i * spacing;
      for (const side of [-1, 1] as const) {
        const mesh = createRoadsidePropMesh(this.mapSpec.id, side);
        this.scene.add(mesh);
        this.roadsideProps.push({ z, side, mesh });
      }
    }
  }

  private scrollRoadsideProps(dz: number): void {
    const wrapSpan = 6 * 34;
    for (const prop of this.roadsideProps) {
      prop.z += dz;
      while (prop.z > ROAD_BEHIND + 12) {
        prop.z -= wrapSpan;
      }
    }
  }

  private clearTrackEntities(): void {
    for (const t of this.traffic) {
      this.scene.remove(t.mesh);
      this.disposeObjectHierarchy(t.mesh);
    }
    this.traffic.length = 0;

    for (const p of this.pickups) {
      this.scene.remove(p.mesh);
      this.disposeObjectHierarchy(p.mesh);
    }
    this.pickups.length = 0;

    for (const pad of this.boostPads) {
      this.scene.remove(pad.mesh);
      this.disposeObjectHierarchy(pad.mesh);
    }
    this.boostPads.length = 0;

    for (const gate of this.gates) {
      this.scene.remove(gate.mesh);
      this.disposeObjectHierarchy(gate.mesh);
    }
    this.gates.length = 0;

    for (const pt of this.particles) {
      this.scene.remove(pt.mesh);
      (pt.mesh.material as THREE.Material).dispose();
    }
    this.particles.length = 0;
  }

  public applyLoadout(nextLoadout: RaceLoadoutConfig): void {
    if (this.disposed) return;

    const mapChanged = nextLoadout.mapId !== this.loadout.mapId;
    const carModelChanged = nextLoadout.carId !== this.loadout.carId;
    const carChanged =
      carModelChanged ||
      nextLoadout.paintId !== this.loadout.paintId ||
      nextLoadout.upgrades.engine !== this.loadout.upgrades.engine;

    this.loadout = {
      ...nextLoadout,
      upgrades: { ...nextLoadout.upgrades },
    };
    this.mapSpec = getMapSpec(this.loadout.mapId);
    this.carPerf = computeCarPerformance(this.loadout.carId, this.loadout.upgrades);
    this.engineAudio.setCar(this.loadout.carId);
    if (carModelChanged && this.phase === 'lobby' && this.isPlaying) {
      playEngineRevBlip(this.loadout.carId, 'preview');
    }

    if (mapChanged) {
      const prevRoad = this.roadTexture;
      const prevCurb = this.curbTexture;
      this.roadTexture = createRoadTexture(this.mapSpec);
      this.curbTexture = createCurbTexture(this.mapSpec);
      this.roadMat.map = this.roadTexture;
      this.roadMat.needsUpdate = true;
      this.curbMat.map = this.curbTexture;
      this.curbMat.needsUpdate = true;
      this.railMat.emissive.setHex(this.mapSpec.railGlowHex);
      this.rimLight.color.setHex(this.mapSpec.rimLightHex);
      this.rebuildRoadsideProps();
      prevRoad.dispose();
      prevCurb.dispose();
    }

    if (carChanged) {
      this.rebuildPlayerCar();
    }

    if (this.phase === 'lobby') {
      this.maxHp = this.carPerf.maxHp;
      this.hp = this.maxHp;
      this.hasShield = this.carPerf.startShield;
      this.timeLeftSec = this.loadout.raceMode === 'time_trial' ? this.mapSpec.initialTimeSec : null;
      this.emitHud(true);
      this.renderStaticFrame();
    }
  }

  public enterLobby(): void {
    if (this.disposed) return;
    this.phase = 'lobby';
    this.engineAudio.setActive(false);
    this.clearTrackEntities();
    this.playerX = 0;
    this.playerVx = 0;
    this.curveCurrent = 0;
    this.curveTarget = 0;
    this.hillCurrent = 0;
    this.hillTarget = 0;
    this.hitFlash = 0;
    this.cameraShake = 0;
    this.bannerText = null;
    this.bannerKind = null;
    this.maxHp = this.carPerf.maxHp;
    this.hp = this.maxHp;
    this.hasShield = this.carPerf.startShield;
    this.seedInitialTrack();
    this.emitHud(true);
    this.ensureLoopState();
  }

  public startRace(overrideLoadout?: RaceLoadoutConfig): void {
    if (this.disposed) return;
    if (overrideLoadout) {
      this.applyLoadout(overrideLoadout);
    }

    this.clearTrackEntities();
    this.phase = 'racing';
    this.showcaseYaw = 0;

    this.playerX = 0;
    this.playerVx = 0;
    this.playerRig.group.rotation.y = 0;
    this.playerRig.bodyGroup.rotation.set(0, 0, 0);
    this.playerRig.bodyGroup.visible = true;

    this.speed = Math.max(36, this.carPerf.baseSpeed * 0.86);
    this.maxHp = this.carPerf.maxHp;
    this.hp = this.maxHp;
    this.hasShield = this.carPerf.startShield;
    this.invincibleTimer = 0;
    this.nitro = 50;
    this.nitroBurstActive = false;
    this.padBoostTimer = 0;
    this.prevNitroBtn = false;

    this.stage = 1;
    this.distanceM = 0;
    this.elapsedSec = 0;
    this.lastDistanceScoreM = 0;
    this.finishGateSpawned = false;

    if (this.loadout.raceMode === 'time_trial') {
      this.timeLeftSec = this.mapSpec.initialTimeSec;
      this.nextCheckpointM = this.mapSpec.checkpointIntervalM;
    } else {
      this.timeLeftSec = null;
      this.nextGateDistanceM = 600;
    }

    this.nextTrafficDistM = 55;
    this.nextPickupDistM = 28;
    this.nextBoostPadDistM = Math.round(165 / this.mapSpec.boostPadFreqMult);
    this.nextCurveChangeM = 140;

    this.score = 0;
    this.coinAccumulator = 0;
    this.coinsCollected = 0;
    this.endlessStageCoins = 0;
    this.nearMissCount = 0;
    this.nitroBurstCount = 0;
    this.maxCombo = 0;
    this.topSpeedKmh = Math.round(this.speed * 3.05);

    this.combo = 0;
    this.comboTimer = 0;
    this.hitFlash = 0;
    this.cameraShake = 0;
    this.curveCurrent = 0;
    this.curveTarget = 0;
    this.hillCurrent = 0;
    this.hillTarget = 0;

    this.bannerText = this.loadout.raceMode === 'time_trial' ? `${this.mapSpec.title} · 限时冲线!` : `${this.mapSpec.title} · 无尽狂飙!`;
    this.bannerKind = 'info';
    this.bannerTimer = 1.8;

    this.seedInitialTrack();
    this.engineAudio.setCar(this.loadout.carId);
    this.engineAudio.resetGears();
    if (this.isPlaying) {
      playEngineRevBlip(this.loadout.carId, 'launch');
    }
    this.engineAudio.setActive(this.isPlaying);
    this.emitHud(true);
    this.ensureLoopState();
  }

  private getRoadWorldOffset(zAhead: number): { xOffset: number; yOffset: number } {
    if (zAhead <= 0) return { xOffset: 0, yOffset: 0 };
    const t = Math.min(1.15, zAhead / ROAD_VISIBLE_AHEAD);
    return {
      xOffset: this.curveCurrent * t * t * 18,
      yOffset: this.hillCurrent * t * t * 6.5,
    };
  }

  private updateRoadGeometry(): void {
    const zCount = ROAD_SEGMENTS + 1;
    for (const strip of this.strips) {
      const posAttr = strip.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const { xLeft, xRight, yLeft, yRight } = strip.spec;

      for (let i = 0; i < zCount; i++) {
        const t = i / ROAD_SEGMENTS;
        const z = ROAD_BEHIND - t * (ROAD_BEHIND + ROAD_VISIBLE_AHEAD);
        const { xOffset, yOffset } = this.getRoadWorldOffset(-z);

        const vIdx = i * 2;
        arr[vIdx * 3] = xLeft + xOffset;
        arr[vIdx * 3 + 1] = yLeft + yOffset;

        arr[(vIdx + 1) * 3] = xRight + xOffset;
        arr[(vIdx + 1) * 3 + 1] = yRight + yOffset;
      }
      posAttr.needsUpdate = true;
    }
  }

  private seedInitialTrack(): void {
    this.spawnCoinRibbon(0, -44, 3, 0);
    this.spawnTrafficEntity('sedan', 0, -88, 22);
    this.spawnTrafficEntity('suv', 2, -128, 20);
    this.spawnCoinRibbon(1, -112, 2, -1);
  }

  public resize(width: number, height: number): void {
    if (this.disposed || width <= 0 || height <= 0) return;
    this.width = width;
    this.height = height;

    const dpr = window.devicePixelRatio || 1;
    this.bgCanvas.width = Math.max(1, Math.floor(width * dpr));
    this.bgCanvas.height = Math.max(1, Math.floor(height * dpr));
    this.bgCanvas.style.width = `${width}px`;
    this.bgCanvas.style.height = `${height}px`;
    this.bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.renderer.setPixelRatio(Math.min(dpr, 2));
    this.renderer.setSize(width, height, false);
    this.glCanvas.style.width = `${width}px`;
    this.glCanvas.style.height = `${height}px`;

    const aspect = width / Math.max(1, height);
    if (aspect >= 1.0) {
      this.baseFov = 58;
      this.camBaseY = 4.8;
      this.camBaseZ = 9.6;
      this.lookBaseY = -0.35;
    } else {
      this.baseFov = Math.min(84, 58 / Math.pow(Math.max(aspect, 0.42), 0.45));
      this.camBaseY = 5.45;
      this.camBaseZ = 11.8;
      this.lookBaseY = 0.35;
    }

    this.camera.aspect = aspect;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();

    if (!this.isPlaying) {
      this.renderStaticFrame();
    }
  }

  private ensureLoopState(): void {
    if (this.disposed) return;
    this.engineAudio.setActive(this.isPlaying && this.phase === 'racing');
    if (this.isPlaying && this.phase !== 'result') {
      this.lastTimestamp = 0;
      if (!this.rafId) {
        this.rafId = requestAnimationFrame(this.loop);
      }
    } else {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
      this.lastTimestamp = 0;
      this.renderStaticFrame();
    }
  }

  public setPlaying(playing: boolean): void {
    if (this.disposed) return;
    this.isPlaying = playing;
    this.ensureLoopState();
  }

  public setInput(patch: Partial<ControlInput>): void {
    Object.assign(this.input, patch);
  }

  public getPlayerX(): number {
    return this.playerX;
  }

  public renderStaticFrame(): void {
    if (this.disposed) return;
    this.drawGratingBackground();
    this.syncVisualPositions(0);
    this.updateCamera(0);
    this.renderer.render(this.scene, this.camera);
  }

  public advanceTime(ms: number): void {
    if (this.disposed) return;
    const stepMs = 1000 / 60;
    const steps = Math.max(1, Math.round(ms / stepMs));
    const dt = Math.min(0.05, (ms / 1000) / steps);
    for (let i = 0; i < steps; i++) {
      this.frameCount++;
      if (this.isPlaying && this.phase === 'racing') {
        this.stepSimulation(dt);
        if ((this.phase as GamePhase) === 'racing') {
          this.engineAudio.update({
            dt,
            speed: this.speed,
            baseSpeed: this.carPerf.baseSpeed,
            accelerating: this.input.accelerate,
            braking: this.input.brake,
            boosting: this.isCurrentlyBoosting(),
            active: true,
          });
        }
      } else if (this.isPlaying && this.phase === 'lobby') {
        this.roadScroll += 12 * dt;
        this.scrollRoadsideProps(12 * dt);
        this.showcaseYaw += dt * 0.72;
        this.engineAudio.setActive(false);
      } else {
        this.engineAudio.setActive(false);
      }
      if (this.phase === 'result') break;
    }
    this.drawGratingBackground();
    this.syncVisualPositions(dt);
    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
    this.emitHud(true);
  }

  public renderGameToText(): string {
    const mode = this.phase === 'result' ? 'gameover' : this.isPlaying ? 'playing' : 'paused';
    const visualAcuity = localStorage.getItem('visualAcuity') || '0.2-0.4';
    const savedMode = localStorage.getItem('bg_stimulation_mode') || '3';
    const savedColor = localStorage.getItem('bg_color_scheme') || '0';

    const payload = {
      mode,
      phase: this.phase,
      loadout: {
        carId: this.loadout.carId,
        paintId: this.loadout.paintId,
        mapId: this.loadout.mapId,
        raceMode: this.loadout.raceMode,
      },
      showroom: {
        showcaseYaw: Number(this.showcaseYaw.toFixed(2)),
        propCount: this.roadsideProps.length,
      },
      models: getModelLoadStats(),
      audio: this.engineAudio.getState(),
      coordinateSystem: {
        origin: 'player car baseline at z=0, road center at x=0',
        axes: '+x right, +y up, -z forward toward horizon',
        lanes: LANE_CENTERS,
      },
      player: {
        x: Number(this.playerX.toFixed(2)),
        vx: Number(this.playerVx.toFixed(2)),
        speedKmh: Math.round(this.speed * 3.05),
        hp: this.hp,
        maxHp: this.maxHp,
        shield: this.hasShield,
        invincibleSec: Number(this.invincibleTimer.toFixed(2)),
        nitro: Math.round(this.nitro),
        isBoosting: this.isCurrentlyBoosting(),
      },
      progress: {
        stage: this.stage,
        distanceM: Math.floor(this.distanceM),
        targetDistanceM: this.loadout.raceMode === 'time_trial' ? this.mapSpec.targetDistanceM : null,
        timeLeftSec: this.timeLeftSec !== null ? Number(this.timeLeftSec.toFixed(1)) : null,
        elapsedSec: Number(this.elapsedSec.toFixed(1)),
        coinsCollected: this.coinsCollected,
        nearMissCount: this.nearMissCount,
        nitroBurstCount: this.nitroBurstCount,
        combo: this.combo,
        score: this.score,
      },
      grating: {
        acuity: visualAcuity,
        savedMode,
        savedColor,
      },
      nearbyTraffic: this.traffic
        .filter((t) => t.z < 6 && t.z > -120)
        .slice(0, 8)
        .map((t) => ({
          kind: t.kind,
          lane: t.laneIndex,
          x: Number(t.x.toFixed(2)),
          z: Number(t.z.toFixed(1)),
        })),
      nearbyPickups: this.pickups
        .filter((p) => !p.collected && p.z < 4 && p.z > -100)
        .slice(0, 8)
        .map((p) => ({
          kind: p.kind,
          x: Number(p.x.toFixed(2)),
          z: Number(p.z.toFixed(1)),
        })),
    };
    return JSON.stringify(payload);
  }

  private loop = (timestamp: number): void => {
    if (this.disposed || !this.isPlaying || this.phase === 'result') {
      this.rafId = 0;
      return;
    }

    const rawDt = this.lastTimestamp === 0 ? 1 / 60 : (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.frameCount++;
    this.drawGratingBackground();

    if (this.phase === 'racing') {
      this.stepSimulation(dt);
      if ((this.phase as GamePhase) === 'racing') {
        this.engineAudio.update({
          dt,
          speed: this.speed,
          baseSpeed: this.carPerf.baseSpeed,
          accelerating: this.input.accelerate,
          braking: this.input.brake,
          boosting: this.isCurrentlyBoosting(),
          active: this.isPlaying,
        });
      }
    } else {
      // Live 360 showroom rotation + gentle highway glide
      this.roadScroll += 12 * dt;
      this.scrollRoadsideProps(12 * dt);
      this.showcaseYaw += dt * 0.72;
      this.engineAudio.setActive(false);
    }

    this.syncVisualPositions(dt);
    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
    this.emitHud(false);

    if (this.isPlaying && (this.phase as GamePhase) !== 'result') {
      this.rafId = requestAnimationFrame(this.loop);
    } else {
      this.rafId = 0;
    }
  };

  private drawGratingBackground(): void {
    const visualAcuity = localStorage.getItem('visualAcuity') || '0.2-0.4';
    renderCommonBackground(this.bgCtx, this.width, this.height, this.frameCount, visualAcuity);
  }

  private isCurrentlyBoosting(): boolean {
    return (this.nitroBurstActive && this.nitro > 0) || this.padBoostTimer > 0;
  }

  private showBanner(text: string, kind: BannerKind, duration = 1.6): void {
    this.bannerText = text;
    this.bannerKind = kind;
    this.bannerTimer = duration;
  }

  private addScore(points: number): void {
    if (points <= 0) return;
    this.score += points;
    this.callbacks.onScore(points);
  }

  private finishRace(outcome: RaceOutcome): void {
    if (this.phase !== 'racing') return;
    this.phase = 'result';
    this.engineAudio.setActive(false);
    this.nitroBurstActive = false;
    this.padBoostTimer = 0;
    this.hitFlash = 0;
    this.cameraShake = 0;

    const remainSec = Math.max(0, this.timeLeftSec ?? 0);
    let stars = 0;
    if (this.loadout.raceMode === 'time_trial' && outcome === 'victory') {
      if (remainSec >= this.mapSpec.star3RemainSec && this.hp >= 2) {
        stars = 3;
      } else if (remainSec >= this.mapSpec.star2RemainSec) {
        stars = 2;
      } else {
        stars = 1;
      }
      playStageUpSfx();
    }

    let bonusCoins = 0;
    if (outcome === 'victory') {
      bonusCoins = stars * 12 + (this.hp >= this.maxHp ? 10 : 0);
    } else {
      bonusCoins = this.endlessStageCoins + Math.floor(this.distanceM / 400) * 3;
    }

    const summary: RaceFinishSummary = {
      mapId: this.loadout.mapId,
      carId: this.loadout.carId,
      raceMode: this.loadout.raceMode,
      outcome,
      stars,
      elapsedSec: Number(this.elapsedSec.toFixed(2)),
      timeLeftSec: Number(remainSec.toFixed(1)),
      distanceM: Math.floor(this.distanceM),
      score: this.score,
      coinsCollected: this.coinsCollected,
      bonusCoins,
      nearMissCount: this.nearMissCount,
      nitroBurstCount: this.nitroBurstCount,
      maxCombo: this.maxCombo,
      topSpeedKmh: this.topSpeedKmh,
      hpRemaining: this.hp,
      maxHp: this.maxHp,
    };

    this.emitHud(true);
    this.callbacks.onRaceFinish(summary);
  }

  private stepSimulation(dt: number): void {
    this.elapsedSec += dt;
    if (this.loadout.raceMode === 'time_trial' && this.timeLeftSec !== null) {
      this.timeLeftSec = Math.max(0, this.timeLeftSec - dt);
      if (this.timeLeftSec <= 0) {
        this.finishRace('timeout');
        return;
      }
    }

    // 1. Nitro activation & timers
    const nitroRising = this.input.nitroPressed && !this.prevNitroBtn;
    this.prevNitroBtn = this.input.nitroPressed;

    if ((nitroRising || this.input.nitroPressed) && !this.nitroBurstActive && this.nitro >= 25) {
      this.nitroBurstActive = true;
      this.nitroBurstCount += 1;
      playNitroSfx();
      this.showBanner('氮气极速爆发!', 'bonus', 1.2);
    }

    if (this.nitroBurstActive) {
      this.nitro -= 28 * this.carPerf.nitroDrainMult * dt;
      if (this.nitro <= 0) {
        this.nitro = 0;
        this.nitroBurstActive = false;
      }
    } else {
      this.nitro = Math.min(100, this.nitro + 2.2 * this.carPerf.nitroChargeMult * dt);
    }

    if (this.padBoostTimer > 0) this.padBoostTimer = Math.max(0, this.padBoostTimer - dt);
    if (this.invincibleTimer > 0) this.invincibleTimer = Math.max(0, this.invincibleTimer - dt);
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 2.6);
    if (this.cameraShake > 0) this.cameraShake = Math.max(0, this.cameraShake - dt * 2.4);
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.bannerText = null;
        this.bannerKind = null;
      }
    }
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    // 2. Speed & distance progression
    const boosting = this.isCurrentlyBoosting();
    const stageFactor =
      this.loadout.raceMode === 'time_trial'
        ? Math.min(8, (this.distanceM / Math.max(1, this.mapSpec.targetDistanceM)) * 6)
        : Math.min(26, (this.stage - 1) * 4.5);

    const baseSpeed = Math.min(86, this.carPerf.baseSpeed + stageFactor);
    let targetSpeed = baseSpeed;
    if (this.input.accelerate) targetSpeed = baseSpeed * 1.14;
    if (this.input.brake) targetSpeed = baseSpeed * 0.62;
    if (boosting) targetSpeed *= 1.36;

    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 4.5);
    const currentKmh = Math.round(this.speed * 3.05);
    if (currentKmh > this.topSpeedKmh) this.topSpeedKmh = currentKmh;

    const travelDz = this.speed * dt;
    this.distanceM += travelDz;
    this.roadScroll += travelDz;
    this.scrollRoadsideProps(travelDz);

    if (this.distanceM - this.lastDistanceScoreM >= 50) {
      this.lastDistanceScoreM += 50;
      this.addScore(boosting ? 20 : 10);
    }

    // 3. Road curvature & hill shifts (scaled by map theme)
    if (this.distanceM >= this.nextCurveChangeM) {
      this.nextCurveChangeM += 150 + Math.random() * 50;
      const curves = [-1.0, -0.58, 0, 0.58, 1.0];
      const hills = [-0.52, 0, 0.48];
      this.curveTarget = curves[Math.floor(Math.random() * curves.length)] * this.mapSpec.curveScale;
      this.hillTarget = hills[Math.floor(Math.random() * hills.length)] * this.mapSpec.hillScale;
    }
    this.curveCurrent += (this.curveTarget - this.curveCurrent) * Math.min(1, dt * 0.65);
    this.hillCurrent += (this.hillTarget - this.hillCurrent) * Math.min(1, dt * 0.65);

    // 4. Steering physics (modulated by map driftGrip)
    const dirInput = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
    const grip = this.mapSpec.driftGrip;
    if (dirInput !== 0) {
      const targetVx = dirInput * this.carPerf.steerSpeed;
      this.playerVx += (targetVx - this.playerVx) * Math.min(1, dt * 14 * grip);
      this.playerX += this.playerVx * dt;
    } else if (this.input.dragTargetX !== null) {
      const clampedTarget = THREE.MathUtils.clamp(this.input.dragTargetX, -PLAYER_X_LIMIT, PLAYER_X_LIMIT);
      const diff = clampedTarget - this.playerX;
      const maxStep = this.carPerf.steerSpeed * 1.45 * dt;
      const step = Math.abs(diff) <= maxStep ? diff : Math.sign(diff) * maxStep;
      this.playerVx = dt > 0 ? step / dt : 0;
      this.playerX += step;
    } else {
      this.playerVx *= Math.exp(-12 * grip * dt);
      this.playerX += this.playerVx * dt;
    }

    if (this.playerX < -PLAYER_X_LIMIT) {
      this.playerX = -PLAYER_X_LIMIT;
      this.playerVx = 0;
    } else if (this.playerX > PLAYER_X_LIMIT) {
      this.playerX = PLAYER_X_LIMIT;
      this.playerVx = 0;
    }

    // 5. Procedural fair spawning
    if (this.distanceM >= this.nextTrafficDistM) {
      const baseInterval = Math.max(24, (50 - (this.stage - 1) * 3.0) / this.mapSpec.trafficDensity);
      this.nextTrafficDistM = this.distanceM + baseInterval + Math.random() * 13;
      this.spawnTrafficWave();
    }

    if (this.distanceM >= this.nextPickupDistM) {
      this.nextPickupDistM = this.distanceM + 54 + Math.random() * 24;
      this.spawnPickupPattern();
    }

    if (this.distanceM >= this.nextBoostPadDistM) {
      this.nextBoostPadDistM = this.distanceM + (145 + Math.random() * 60) / this.mapSpec.boostPadFreqMult;
      this.spawnBoostPad();
    }

    if (this.loadout.raceMode === 'time_trial') {
      if (
        this.nextCheckpointM < this.mapSpec.targetDistanceM - 120 &&
        this.distanceM >= this.nextCheckpointM - ROAD_VISIBLE_AHEAD
      ) {
        this.spawnCheckpointGate(this.stage + 1, false, this.mapSpec.checkpointBonusSec);
        this.nextCheckpointM += this.mapSpec.checkpointIntervalM;
      }

      if (!this.finishGateSpawned && this.distanceM >= this.mapSpec.targetDistanceM - ROAD_VISIBLE_AHEAD) {
        this.finishGateSpawned = true;
        const remainToFinish = Math.max(30, this.mapSpec.targetDistanceM - this.distanceM);
        this.spawnCheckpointGate(this.stage + 1, true, 0, -remainToFinish);
      }
    } else if (this.distanceM >= this.nextGateDistanceM - ROAD_VISIBLE_AHEAD) {
      this.spawnCheckpointGate(this.stage + 1, false, 0);
      this.nextGateDistanceM += 600;
    }

    // 6. Boost speed streaks
    if (boosting) {
      this.speedStreakTimer -= dt;
      if (this.speedStreakTimer <= 0) {
        this.speedStreakTimer = 0.04;
        const side = Math.random() < 0.5 ? -1 : 1;
        this.spawnParticle(
          this.playerX + side * (1.2 + Math.random() * 3.2),
          0.35 + Math.random() * 1.4,
          -26 - Math.random() * 12,
          0,
          0,
          55 + Math.random() * 25,
          this.mapSpec.railGlowHex,
          0.38,
          true,
        );
      }
    }

    // 7. Traffic & collisions
    const playerHalfW = 0.78;
    const playerHalfL = 1.68;

    for (let i = this.traffic.length - 1; i >= 0; i--) {
      const t = this.traffic[i];
      const relSpeed = this.speed - t.speed;
      t.z += relSpeed * dt;

      if (
        !t.hitHandled &&
        Math.abs(t.x - this.playerX) < playerHalfW + t.halfW &&
        t.z + t.halfL > -playerHalfL &&
        t.z - t.halfL < playerHalfL
      ) {
        this.handleTrafficCollision(t);
        if (this.phase !== 'racing') return;
      } else if (!t.nearMissAwarded && !t.hitHandled && t.z > 1.8 && Math.abs(t.x - this.playerX) < 2.25) {
        t.nearMissAwarded = true;
        this.nearMissCount += 1;
        const pts = boosting ? 60 : 30;
        this.addScore(pts);
        this.nitro = Math.min(100, this.nitro + 12 * this.carPerf.nitroChargeMult);
        playNearMissSfx();
        this.showBanner(`极限超车 +${pts}!`, 'bonus', 1.2);
        this.emitBurst(this.playerX, 0.9, -0.5, 0x38bdf8, 8);
      }

      if (t.z > ROAD_BEHIND + 12) {
        this.scene.remove(t.mesh);
        this.disposeObjectHierarchy(t.mesh);
        this.traffic.splice(i, 1);
      }
    }

    // 8. Pickups & Magnet pull
    const effectiveMagnet = boosting ? Math.max(4.8, this.carPerf.magnetRadius + 1.8) : this.carPerf.magnetRadius;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.z += this.speed * dt;

      if (!p.collected) {
        if (p.kind === 'coin' && p.z > -28 && p.z < 2 && Math.abs(p.x - this.playerX) < effectiveMagnet) {
          p.x += (this.playerX - p.x) * Math.min(1, dt * 8.5);
          p.z += (0 - p.z) * Math.min(1, dt * 4.5);
        }

        if (Math.abs(p.x - this.playerX) < 1.4 && Math.abs(p.z) < 2.1) {
          this.handlePickupCollect(p);
        }
      }

      if (p.collected || p.z > ROAD_BEHIND + 8) {
        this.scene.remove(p.mesh);
        this.disposeObjectHierarchy(p.mesh);
        this.pickups.splice(i, 1);
      }
    }

    // 9. Boost pads
    for (let i = this.boostPads.length - 1; i >= 0; i--) {
      const pad = this.boostPads[i];
      pad.z += this.speed * dt;

      if (!pad.triggered && Math.abs(pad.x - this.playerX) < 1.45 && Math.abs(pad.z) < 2.4) {
        pad.triggered = true;
        this.padBoostTimer = Math.max(this.padBoostTimer, 1.4);
        this.addScore(40);
        playNitroSfx();
        this.showBanner('加速带 +40!', 'bonus', 1.2);
        this.emitBurst(this.playerX, 0.4, 0, 0xa3e635, 10);
      }

      if (pad.z > ROAD_BEHIND + 10) {
        this.scene.remove(pad.mesh);
        this.disposeObjectHierarchy(pad.mesh);
        this.boostPads.splice(i, 1);
      }
    }

    // 10. Gates (checkpoints & finish line)
    for (let i = this.gates.length - 1; i >= 0; i--) {
      const gate = this.gates[i];
      gate.z += this.speed * dt;

      if (!gate.passed && gate.z >= 0) {
        gate.passed = true;
        if (gate.isFinishLine) {
          this.finishRace('victory');
          return;
        }

        if (this.loadout.raceMode === 'time_trial') {
          const bonusSec = gate.bonusSec ?? this.mapSpec.checkpointBonusSec;
          this.timeLeftSec = (this.timeLeftSec ?? 0) + bonusSec;
          this.addScore(100);
          playStageUpSfx();
          this.showBanner(`检查点 +${bonusSec}秒!`, 'bonus', 1.7);
          this.emitBurst(this.playerX, 2.2, 0, this.mapSpec.railGlowHex, 14);
        } else {
          this.stage = gate.stageNumber;
          this.endlessStageCoins += 8;
          this.addScore(100);
          playStageUpSfx();
          this.showBanner(`第 ${this.stage} 关 · 奖励 +8 金币!`, 'bonus', 1.8);
          this.emitBurst(this.playerX, 2.2, 0, 0xfacc15, 16);
        }
      }

      if (gate.z > ROAD_BEHIND + 10) {
        this.scene.remove(gate.mesh);
        this.disposeObjectHierarchy(gate.mesh);
        this.gates.splice(i, 1);
      }
    }

    // 11. Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        (pt.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
      }
    }
  }

  private getBlockedLanesNear(zMin: number, zMax: number): Set<number> {
    const blocked = new Set<number>();
    for (const t of this.traffic) {
      if (t.z >= zMin && t.z <= zMax) {
        blocked.add(t.laneIndex);
      }
    }
    return blocked;
  }

  private spawnTrafficWave(): void {
    const blockedNear = this.getBlockedLanesNear(-176, -134);
    const candidateLanes = [0, 1, 2].filter((lane) => !blockedNear.has(lane));
    if (candidateLanes.length === 0) return;

    for (let i = candidateLanes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [candidateLanes[i], candidateLanes[j]] = [candidateLanes[j], candidateLanes[i]];
    }

    const maxToSpawn = Math.max(0, candidateLanes.length - 1);
    if (maxToSpawn === 0) return;

    const wantTwo =
      this.distanceM > 160 &&
      Math.random() < Math.min(0.62, 0.28 * this.mapSpec.trafficDensity + (this.stage - 1) * 0.07);
    const spawnCount = wantTwo && maxToSpawn >= 2 ? 2 : 1;

    for (let k = 0; k < spawnCount; k++) {
      const lane = candidateLanes[k];
      const roll = Math.random();
      let kind: TrafficKind = 'sedan';
      if (roll > 0.82 && this.distanceM > 140) kind = 'barrier';
      else if (roll > 0.6) kind = 'truck';
      else if (roll > 0.34) kind = 'suv';

      const baseVehicleSpeed = kind === 'barrier' ? 0 : (14 + Math.random() * 12) * Math.min(1.25, this.mapSpec.trafficDensity);
      this.spawnTrafficEntity(kind, lane, -168 - k * 8, baseVehicleSpeed);
    }
  }

  private spawnTrafficEntity(kind: TrafficKind, laneIndex: number, z: number, speed: number): void {
    const mesh =
      kind === 'barrier'
        ? createTrafficMesh(kind, this.nextEntityId)
        : (buildGlbTrafficMesh(kind, this.nextEntityId) ?? createTrafficMesh(kind, this.nextEntityId));
    const x = LANE_CENTERS[laneIndex];
    const dims: Record<TrafficKind, { halfW: number; halfL: number }> = {
      sedan: { halfW: 0.74, halfL: 1.52 },
      suv: { halfW: 0.78, halfL: 1.65 },
      truck: { halfW: 0.86, halfL: 2.55 },
      barrier: { halfW: 0.85, halfL: 0.35 },
    };
    this.scene.add(mesh);
    this.traffic.push({
      id: this.nextEntityId++,
      kind,
      laneIndex,
      x,
      z,
      speed,
      halfW: dims[kind].halfW,
      halfL: dims[kind].halfL,
      nearMissAwarded: false,
      hitHandled: false,
      mesh,
    });
  }

  private spawnPickupPattern(): void {
    const blocked = this.getBlockedLanesNear(-176, -142);
    const freeLanes = [0, 1, 2].filter((l) => !blocked.has(l));
    if (freeLanes.length === 0) return;

    const lane = freeLanes[Math.floor(Math.random() * freeLanes.length)];
    const roll = Math.random();

    if (roll < 0.72) {
      const count = 2 + Math.floor(Math.random() * 2);
      const canCurve = freeLanes.length >= 2 && Math.random() < 0.45;
      const altLane = canCurve ? freeLanes.find((l) => l !== lane) ?? lane : lane;
      const stepLaneDir = altLane === lane ? 0 : Math.sign(altLane - lane);
      this.spawnCoinRibbon(lane, -162, count, stepLaneDir);
    } else if (roll < 0.88 || this.hasShield) {
      this.spawnPickup('nitro', lane, -165);
    } else {
      this.spawnPickup('shield', lane, -165);
    }
  }

  private spawnCoinRibbon(startLane: number, startZ: number, count: number, laneShiftDir: number): void {
    const startX = LANE_CENTERS[startLane];
    for (let i = 0; i < count; i++) {
      const xShift = laneShiftDir * (i / Math.max(1, count - 1)) * 2.5;
      const x = THREE.MathUtils.clamp(startX + xShift, -PLAYER_X_LIMIT, PLAYER_X_LIMIT);
      const laneIdx = Math.round(x / 2.5) + 1;
      this.spawnPickup('coin', THREE.MathUtils.clamp(laneIdx, 0, 2), startZ - i * 5.5, x);
    }
  }

  private spawnPickup(kind: PickupKind, laneIndex: number, z: number, customX?: number): void {
    const mesh = createPickupMesh(kind);
    this.scene.add(mesh);
    this.pickups.push({
      id: this.nextEntityId++,
      kind,
      laneIndex,
      x: customX ?? LANE_CENTERS[laneIndex],
      z,
      spinOffset: Math.random() * Math.PI * 2,
      collected: false,
      mesh,
    });
  }

  private spawnBoostPad(): void {
    const blocked = this.getBlockedLanesNear(-176, -145);
    const freeLanes = [0, 1, 2].filter((l) => !blocked.has(l));
    if (freeLanes.length === 0) return;

    const lane = freeLanes[Math.floor(Math.random() * freeLanes.length)];
    const mesh = createBoostPadMesh();
    this.scene.add(mesh);
    this.boostPads.push({
      id: this.nextEntityId++,
      laneIndex: lane,
      x: LANE_CENTERS[lane],
      z: -168,
      triggered: false,
      mesh,
    });
  }

  private spawnCheckpointGate(
    stageNumber: number,
    isFinishLine: boolean,
    bonusSec: number,
    zOverride = -168,
  ): void {
    const mesh = createCheckpointGateMesh(this.mapSpec, isFinishLine);
    this.scene.add(mesh);
    this.gates.push({
      id: this.nextEntityId++,
      stageNumber,
      z: zOverride,
      passed: false,
      isFinishLine,
      bonusSec,
      mesh,
    });
  }

  private handlePickupCollect(p: PickupEntity<THREE.Group>): void {
    p.collected = true;
    const boosting = this.isCurrentlyBoosting();

    if (p.kind === 'coin') {
      this.combo = Math.min(5, this.combo + 1);
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      this.comboTimer = 3.5;

      const pts = 15 * this.combo * (boosting ? 2 : 1);
      this.addScore(pts);

      this.coinAccumulator += this.carPerf.coinBonusMult;
      const targetTotalCoins = Math.floor(this.coinAccumulator);
      if (targetTotalCoins > this.coinsCollected) {
        this.coinsCollected = targetTotalCoins;
      }

      this.nitro = Math.min(100, this.nitro + 8 * this.carPerf.nitroChargeMult);
      playCoinSfx(this.combo);
      this.emitBurst(p.x, 0.9, p.z, 0xfacc15, 7);
      return;
    }

    if (p.kind === 'nitro') {
      this.nitro = Math.min(100, this.nitro + 35 * this.carPerf.nitroChargeMult);
      const pts = boosting ? 60 : 30;
      this.addScore(pts);
      playCoinSfx(4);
      this.showBanner(`氮气充能 +${pts}`, 'info', 1.1);
      this.emitBurst(p.x, 0.9, p.z, 0x22d3ee, 10);
      return;
    }

    if (!this.hasShield) {
      this.hasShield = true;
      this.showBanner('能量护盾开启!', 'info', 1.3);
    } else {
      this.addScore(60);
      this.showBanner('护盾满格 +60!', 'bonus', 1.2);
    }
    playShieldSfx();
    this.emitBurst(p.x, 0.9, p.z, 0x34d399, 12);
  }

  private handleTrafficCollision(t: TrafficEntity<THREE.Group>): void {
    t.hitHandled = true;
    const knockDir = t.x >= this.playerX ? 1 : -1;
    t.x += knockDir * 3.4;

    if (this.invincibleTimer > 0) return;

    if (this.hasShield) {
      this.hasShield = false;
      this.invincibleTimer = 1.2;
      this.cameraShake = 0.28;
      playShieldBreakSfx();
      this.showBanner('护盾抵挡撞击!', 'info', 1.2);
      this.emitBurst(this.playerX, 0.9, 0, 0x34d399, 14);
      return;
    }

    this.hp = Math.max(0, this.hp - 1);
    this.combo = 0;
    this.comboTimer = 0;
    this.invincibleTimer = 1.8;
    this.hitFlash = 1.0;
    this.cameraShake = 0.55;
    this.nitroBurstActive = false;
    this.speed = Math.max(24, this.speed * this.carPerf.crashSlowFactor);

    playCrashSfx();
    this.emitBurst(this.playerX, 0.85, -0.5, 0xff5522, 16);

    if (this.hp <= 0) {
      this.finishRace('crashed');
    } else {
      this.showBanner('发生碰撞 · 注意闪避!', 'warn', 1.3);
    }
  }

  private spawnParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex: number,
    maxLife: number,
    isStreak = false,
  ): void {
    if (this.particles.length > 75) return;
    const mesh = new THREE.Mesh(
      isStreak ? STREAK_GEO : PARTICLE_GEO,
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 }),
    );
    this.scene.add(mesh);
    this.particles.push({
      x,
      y,
      z,
      vx,
      vy,
      vz,
      life: maxLife,
      maxLife,
      scale: isStreak ? 1 : 0.75 + Math.random() * 0.65,
      mesh,
    });
  }

  private emitBurst(x: number, y: number, z: number, colorHex: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.spawnParticle(
        x,
        y,
        z,
        (Math.random() - 0.5) * 9,
        2 + Math.random() * 6,
        (Math.random() - 0.5) * 6,
        colorHex,
        0.45 + Math.random() * 0.25,
      );
    }
  }

  private syncVisualPositions(dt: number): void {
    this.roadTexture.offset.y = (this.roadScroll / 18) % 1;
    this.curbTexture.offset.y = (this.roadScroll / 5.5) % 1;

    this.updateRoadGeometry();

    const timeSec = this.frameCount * (1 / 60);
    const boosting = this.isCurrentlyBoosting();

    if (this.phase === 'lobby') {
      this.playerRig.group.position.set(0, Math.sin(timeSec * 2.2) * 0.03, 0);
      this.playerRig.group.rotation.y = this.showcaseYaw;
      this.playerRig.bodyGroup.rotation.set(0, 0, 0);
      this.playerRig.bodyGroup.visible = true;
      this.playerRig.shieldMesh.visible = this.carPerf.startShield;
      for (const wheel of this.playerRig.wheels) {
        wheel.rotation.x += this.playerRig.wheelSpinSign * ((12 * Math.max(dt, 1 / 60)) / 0.36);
      }
      for (const flame of this.playerRig.exhaustFlames) {
        flame.scale.set(0.6, 0.6, 0.3 * this.playerRig.flamePowerScale);
      }
    } else {
      this.playerRig.group.rotation.y = 0;
      const bob = Math.sin(this.frameCount * 0.35) * (boosting ? 0.032 : 0.016);
      this.playerRig.group.position.set(this.playerX, bob, 0);

      const targetRoll = THREE.MathUtils.clamp(-this.playerVx * 0.013, -0.16, 0.16);
      const targetYaw = THREE.MathUtils.clamp(-this.playerVx * 0.01, -0.12, 0.12);
      const smooth = Math.min(1, Math.max(dt, 1 / 60) * 12);
      this.playerRig.bodyGroup.rotation.z = THREE.MathUtils.lerp(this.playerRig.bodyGroup.rotation.z, targetRoll, smooth);
      this.playerRig.bodyGroup.rotation.y = THREE.MathUtils.lerp(this.playerRig.bodyGroup.rotation.y, targetYaw, smooth);

      const steerAngle = THREE.MathUtils.clamp(-this.playerVx * 0.03, -0.35, 0.35);
      for (const pivot of this.playerRig.frontWheelPivots) {
        pivot.rotation.y = THREE.MathUtils.lerp(pivot.rotation.y, steerAngle, smooth);
      }

      const wheelRot = this.playerRig.wheelSpinSign * ((this.speed * dt) / 0.36);
      for (const wheel of this.playerRig.wheels) {
        wheel.rotation.x += wheelRot;
      }

      for (let i = 0; i < this.playerRig.exhaustFlames.length; i++) {
        const flame = this.playerRig.exhaustFlames[i];
        const mat = flame.material as THREE.MeshBasicMaterial;
        const pScale = this.playerRig.flamePowerScale;
        if (boosting) {
          const flicker = (1.2 + Math.sin(this.frameCount * 1.3 + i * 2) * 0.45) * pScale;
          flame.scale.set(1.15 * pScale, 1.15 * pScale, flicker);
          mat.color.setHex(this.frameCount % 2 === 0 ? 0x22d3ee : 0xfbbf24);
        } else {
          const idleFlicker = (0.28 + Math.sin(this.frameCount * 0.5 + i) * 0.08) * pScale;
          flame.scale.set(0.65 * pScale, 0.65 * pScale, idleFlicker);
          mat.color.setHex(0x38bdf8);
        }
      }

      if (this.invincibleTimer > 0 && Math.floor(this.invincibleTimer * 16) % 2 === 0) {
        this.playerRig.bodyGroup.visible = false;
      } else {
        this.playerRig.bodyGroup.visible = true;
      }

      this.playerRig.shieldMesh.visible = this.hasShield;
      if (this.hasShield) {
        this.playerRig.shieldMesh.rotation.y += dt * 1.4;
        const pulse = 1 + Math.sin(this.frameCount * 0.18) * 0.04;
        this.playerRig.shieldMesh.scale.setScalar(pulse);
      }
    }

    for (const t of this.traffic) {
      const { xOffset, yOffset } = this.getRoadWorldOffset(-t.z);
      const scale = t.z < -140 ? THREE.MathUtils.clamp((t.z + 170) / 30, 0.01, 1) : 1;
      t.mesh.position.set(t.x + xOffset, yOffset, t.z);
      t.mesh.scale.setScalar(scale);
    }

    for (const p of this.pickups) {
      const { xOffset, yOffset } = this.getRoadWorldOffset(-p.z);
      const scale = p.z < -140 ? THREE.MathUtils.clamp((p.z + 170) / 30, 0.01, 1) : 1;
      const hover = Math.sin(timeSec * 4 + p.spinOffset) * 0.14;
      p.mesh.position.set(p.x + xOffset, yOffset + hover, p.z);
      p.mesh.scale.setScalar(scale);
      if (p.mesh.children.length > 1) {
        p.mesh.children[1].rotation.y = timeSec * 3.2 + p.spinOffset;
      }
    }

    for (const pad of this.boostPads) {
      const { xOffset, yOffset } = this.getRoadWorldOffset(-pad.z);
      const scale = pad.z < -140 ? THREE.MathUtils.clamp((pad.z + 170) / 30, 0.01, 1) : 1;
      pad.mesh.position.set(pad.x + xOffset, yOffset, pad.z);
      pad.mesh.scale.setScalar(scale);
    }

    for (const gate of this.gates) {
      const { xOffset, yOffset } = this.getRoadWorldOffset(-gate.z);
      const scale = gate.z < -140 ? THREE.MathUtils.clamp((gate.z + 170) / 30, 0.01, 1) : 1;
      gate.mesh.position.set(xOffset, yOffset, gate.z);
      gate.mesh.scale.setScalar(scale);
    }

    for (const pt of this.particles) {
      const { xOffset, yOffset } = this.getRoadWorldOffset(-pt.z);
      pt.mesh.position.set(pt.x + xOffset, pt.y + yOffset, pt.z);
      const lifeRatio = Math.max(0, pt.life / pt.maxLife);
      pt.mesh.scale.setScalar(pt.scale * lifeRatio);
      (pt.mesh.material as THREE.MeshBasicMaterial).opacity = lifeRatio;
    }

    for (const prop of this.roadsideProps) {
      const { xOffset, yOffset } = this.getRoadWorldOffset(-prop.z);
      const scale = prop.z < -140 ? THREE.MathUtils.clamp((prop.z + 170) / 30, 0.01, 1) : 1;
      prop.mesh.position.set(prop.side * (ROAD_WIDTH / 2 + 1.15) + xOffset, yOffset, prop.z);
      prop.mesh.scale.setScalar(scale);
    }
  }

  private updateCamera(dt: number): void {
    if (this.phase === 'lobby') {
      const aspect = this.width / Math.max(1, this.height);
      const lobbyFov = aspect >= 1.0 ? 52 : Math.min(82, 58 / Math.pow(Math.max(aspect, 0.42), 0.42));
      if (Math.abs(this.camera.fov - lobbyFov) > 0.05) {
        this.camera.fov = lobbyFov;
        this.camera.updateProjectionMatrix();
      }
      if (aspect >= 1.0) {
        // Landscape: Lobby sits on left, frame 3/4 car hero view in open right showroom
        const lookX = aspect > 1.85 ? -3.3 : -2.75;
        this.camera.position.set(1.75, 2.55, 6.45);
        this.camera.lookAt(lookX, 0.85, -0.7);
      } else {
        // Portrait: Lobby drawer sits at bottom, frame 3/4 car hero view in open upper sky window
        this.camera.position.set(2.4, 3.1, 7.6);
        this.camera.lookAt(0, -2.1, 0);
      }
      return;
    }

    const boosting = this.phase === 'racing' && this.isCurrentlyBoosting();
    const targetFov = this.baseFov + (boosting ? 11 : 0);
    const lerpFactor = dt > 0 ? Math.min(1, dt * 6) : 1;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, lerpFactor);
      this.camera.updateProjectionMatrix();
    } else if (this.camera.fov !== targetFov) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    const shakeX = this.cameraShake > 0 ? (Math.random() - 0.5) * this.cameraShake : 0;
    const shakeY = this.cameraShake > 0 ? (Math.random() - 0.5) * this.cameraShake * 0.7 : 0;

    const targetCamX = this.playerX * 0.44 + this.curveCurrent * 0.65;
    this.camera.position.set(
      targetCamX + shakeX,
      this.camBaseY + shakeY,
      this.camBaseZ + (boosting ? 0.45 : 0),
    );
    this.camera.lookAt(
      this.playerX * 0.25 + this.curveCurrent * 1.4,
      this.lookBaseY + this.hillCurrent * 0.65,
      -24,
    );
  }

  private emitHud(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastHudEmit < 65) return;
    this.lastHudEmit = now;

    this.callbacks.onHudUpdate({
      phase: this.phase,
      raceMode: this.loadout.raceMode,
      mapTitle: this.mapSpec.title,
      carTitle: getCarSpec(this.loadout.carId).name,
      speedKmh: Math.round(this.speed * 3.05),
      hp: this.hp,
      maxHp: this.maxHp,
      shield: this.hasShield,
      nitro: Math.round(this.nitro),
      isBoosting: this.isCurrentlyBoosting(),
      stage: this.stage,
      distanceM: Math.floor(this.distanceM),
      targetDistanceM: this.loadout.raceMode === 'time_trial' ? this.mapSpec.targetDistanceM : null,
      timeLeftSec: this.timeLeftSec !== null ? Number(this.timeLeftSec.toFixed(1)) : null,
      elapsedSec: Number(this.elapsedSec.toFixed(1)),
      coinsCollected: this.coinsCollected,
      combo: this.combo,
      score: this.score,
      bannerText: this.bannerText,
      bannerKind: this.bannerKind,
      hitFlash: this.hitFlash,
    });
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }

    this.clearTrackEntities();
    this.engineAudio.dispose();
    this.disposeObjectHierarchy(this.scene);

    this.roadTexture.dispose();
    this.curbTexture.dispose();
    this.envRenderTarget?.dispose();
    this.envRenderTarget = null;
    this.scene.environment = null;
    this.renderer.dispose();
  }
}
