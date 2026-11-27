import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { renderCommonBackground } from '../../../utils/visualRendering';
import {
  createBananaMesh,
  createBoostPadMesh,
  createCheckpointGateMesh,
  createCurbTexture,
  createDualChoiceGateMesh,
  createItemBoxMesh,
  createJumpRampMesh,
  createLightningBoltMesh,
  createPickupMesh,
  createPlayerCar,
  createProceduralGhostCar,
  createProceduralRivalCar,
  createProjectileMesh,
  createRoadsidePropMesh,
  createRoadTexture,
  createTrafficMesh,
  createWaterBubbleMesh,
  PlayerCarRig,
  RivalCarRig,
} from './carModels';
import {
  buildGlbGhostCar,
  buildGlbPlayerCar,
  buildGlbRivalCar,
  buildGlbTrafficMesh,
  getModelLoadStats,
  loadPlayerCarTemplate,
  preloadAllRacingModels,
} from './modelLoader';
import {
  AI_RIVAL_PROFILES,
  BATTLE_ITEM_META,
  CHOICE_BUFF_META,
  computeCarPerformance,
  getBattleDifficultySpec,
  getCarSpec,
  getMapSpec,
  getPaintSpec,
  rollBattleItemForRank,
} from './catalog';
import {
  CarEngineAudio,
  playAngelShieldSfx,
  playBananaDropSfx,
  playCoinSfx,
  playCountdownBeepSfx,
  playCrashSfx,
  playEngineRevBlip,
  playExplosionSfx,
  playItemBoxSfx,
  playLightningSfx,
  playMissileLaunchSfx,
  playNearMissSfx,
  playNitroSfx,
  playPowerupSfx,
  playRampJumpSfx,
  playRamSmashSfx,
  playShieldBreakSfx,
  playShieldSfx,
  playSlipSfx,
  playStageUpSfx,
  playStarCoinSfx,
  playWarningBeepSfx,
  playWaterTrapSfx,
} from './soundEffects';
import { loadMapGhost } from './storage';
import {
  AiRivalProfile,
  AiRacerEntity,
  BannerKind,
  BattleHazardEntity,
  BattleItemBoxEntity,
  BattleItemKind,
  BattleProjectileEntity,
  BattleRacerHudDot,
  BattleStandingEntry,
  BoostPadEntity,
  CarPerformance,
  ChoiceBuffKind,
  ControlInput,
  DualGateEntity,
  GamePhase,
  GateEntity,
  GhostSample,
  HudSnapshot,
  JumpRampEntity,
  LANE_CENTERS,
  LightningVfxEntity,
  MapGhostReplay,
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

  private readonly traffic: TrafficEntity<THREE.Group, THREE.Mesh>[] = [];
  private readonly pickups: PickupEntity<THREE.Group>[] = [];
  private readonly boostPads: BoostPadEntity<THREE.Group>[] = [];
  private readonly jumpRamps: JumpRampEntity<THREE.Group>[] = [];
  private readonly dualGates: DualGateEntity<THREE.Group>[] = [];
  private readonly gates: GateEntity<THREE.Group>[] = [];
  private readonly particles: ParticleEntity<THREE.Mesh>[] = [];
  private readonly roadsideProps: Array<{ z: number; side: -1 | 1; mesh: THREE.Group }> = [];
  private showcaseYaw = 0.55;

  // Battle Mode entities & state
  private readonly aiRacers: AiRacerEntity<RivalCarRig>[] = [];
  private readonly itemBoxes: BattleItemBoxEntity<THREE.Group>[] = [];
  private readonly hazards: BattleHazardEntity<THREE.Group>[] = [];
  private readonly projectiles: BattleProjectileEntity<THREE.Group>[] = [];
  private readonly lightningFx: LightningVfxEntity<THREE.Group>[] = [];
  private readonly aiDodgeCooldown = new Map<string, number>();
  private readonly aiNitroCooldown = new Map<string, number>();
  private battleCountdownTimer = 0;
  private battleGoFlashTimer = 0;
  private lastCountdownBeepInt = 0;
  private playerWaterBubbleMesh: THREE.Mesh | null = null;
  private itemSlots: [BattleItemKind | null, BattleItemKind | null] = [null, null];
  private itemRouletteTimer = 0;
  private pendingRolledItem: BattleItemKind | null = null;
  private playerAngelTimer = 0;
  private playerTurboTimer = 0;
  private playerStunTimer = 0;
  private playerWaterTrapTimer = 0;
  private playerSpinAngle = 0;
  private incomingAlert: string | null = null;
  private incomingAlertTimer = 0;
  private itemsUsedCount = 0;
  private itemsHitCount = 0;
  private battleRank = 1;
  private nextItemBoxDistM = 145;
  private lockedTargetRivalId: string | null = null;

  private ghostReplay: MapGhostReplay | null = null;
  private ghostMesh: THREE.Group | null = null;
  private ghostDeltaM: number | null = null;
  private ghostCurrentX = 0;
  private ghostCurrentY = 0;
  private ghostCurrentZ = 0;
  private recordedGhostSamples: GhostSample[] = [];
  private lastGhostSampleSec = -1;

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
  private playerY = 0;
  private playerVy = 0;
  private speed = 38;
  private hp = 3;
  private maxHp = 3;
  private hasShield = false;
  private invincibleTimer = 0;
  private magnetTimer = 0;
  private ramTimer = 0;
  private doubleCoinTimer = 0;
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
  private nextRampDistM = 190;
  private nextDualGateDistM = 310;
  private nextCurveChangeM = 180;

  private score = 0;
  private coinAccumulator = 0;
  private coinsCollected = 0;
  private endlessStageCoins = 0;
  private nearMissCount = 0;
  private nitroBurstCount = 0;
  private rampJumpCount = 0;
  private ramSmashCount = 0;
  private choiceGateCount = 0;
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
        this.upgradeLiveAiRivals();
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
      nextRig.shieldMesh.visible = this.hasShield || this.playerAngelTimer > 0;
      this.scene.remove(prevRig.group);
      this.disposeObjectHierarchy(prevRig.group);
    } else {
      nextRig.shieldMesh.visible = this.hasShield || this.playerAngelTimer > 0;
    }
    const bubble = createWaterBubbleMesh(1.0);
    bubble.visible = this.playerWaterTrapTimer > 0;
    nextRig.group.add(bubble);
    this.playerWaterBubbleMesh = bubble;
    this.playerRig = nextRig;
    this.scene.add(nextRig.group);
  }

  private upgradeLiveAiRivals(): void {
    if (this.disposed || this.aiRacers.length === 0) return;
    for (const ai of this.aiRacers) {
      if (ai.rig.wheelSpinSign === 1) continue;
      const paint = getPaintSpec(ai.paintId);
      const glbRig = buildGlbRivalCar(ai.carId, paint.bodyHex, paint.accentHex, ai.name, ai.badgeCss);
      if (!glbRig) continue;
      glbRig.group.position.copy(ai.rig.group.position);
      glbRig.bodyGroup.rotation.copy(ai.rig.bodyGroup.rotation);
      glbRig.shieldMesh.visible = ai.angelTimer > 0;
      glbRig.waterBubbleMesh.visible = ai.waterTrapTimer > 0;
      glbRig.targetReticleMesh.visible = ai.id === this.lockedTargetRivalId;
      this.scene.remove(ai.rig.group);
      this.disposeObjectHierarchy(ai.rig.group);
      ai.rig = glbRig;
      this.scene.add(glbRig.group);
    }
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

  private bindTrafficSignals(mesh: THREE.Group): {
    left?: THREE.Mesh;
    right?: THREE.Mesh;
  } {
    let left: THREE.Mesh | undefined;
    let right: THREE.Mesh | undefined;
    mesh.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (obj.name === 'signal-left') left = obj;
      else if (obj.name === 'signal-right') right = obj;
    });
    return { left, right };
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
      glbMesh.rotation.copy(t.mesh.rotation);
      this.scene.remove(t.mesh);
      this.disposeObjectHierarchy(t.mesh);
      t.mesh = glbMesh;
      const signals = this.bindTrafficSignals(glbMesh);
      t.signalLeftMesh = signals.left;
      t.signalRightMesh = signals.right;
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
      } else if (obj instanceof THREE.Sprite) {
        const sMat = obj.material;
        if (sMat && !sMat.userData?.shared) {
          mats.add(sMat);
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

    for (const ramp of this.jumpRamps) {
      this.scene.remove(ramp.mesh);
      this.disposeObjectHierarchy(ramp.mesh);
    }
    this.jumpRamps.length = 0;

    for (const dg of this.dualGates) {
      this.scene.remove(dg.mesh);
      this.disposeObjectHierarchy(dg.mesh);
    }
    this.dualGates.length = 0;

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

    if (this.ghostMesh) {
      this.scene.remove(this.ghostMesh);
      this.disposeObjectHierarchy(this.ghostMesh);
      this.ghostMesh = null;
    }
    this.ghostDeltaM = null;

    for (const ai of this.aiRacers) {
      this.scene.remove(ai.rig.group);
      this.disposeObjectHierarchy(ai.rig.group);
    }
    this.aiRacers.length = 0;
    this.aiDodgeCooldown.clear();
    this.aiNitroCooldown.clear();

    for (const box of this.itemBoxes) {
      this.scene.remove(box.mesh);
      this.disposeObjectHierarchy(box.mesh);
    }
    this.itemBoxes.length = 0;

    for (const h of this.hazards) {
      this.scene.remove(h.mesh);
      this.disposeObjectHierarchy(h.mesh);
    }
    this.hazards.length = 0;

    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
      this.disposeObjectHierarchy(p.mesh);
    }
    this.projectiles.length = 0;

    for (const fx of this.lightningFx) {
      this.scene.remove(fx.mesh);
      this.disposeObjectHierarchy(fx.mesh);
    }
    this.lightningFx.length = 0;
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
    this.playerY = 0;
    this.playerVy = 0;
    this.magnetTimer = 0;
    this.ramTimer = 0;
    this.doubleCoinTimer = 0;
    this.playerAngelTimer = 0;
    this.playerTurboTimer = 0;
    this.playerStunTimer = 0;
    this.playerWaterTrapTimer = 0;
    this.playerSpinAngle = 0;
    this.battleCountdownTimer = 0;
    this.battleGoFlashTimer = 0;
    this.lastCountdownBeepInt = 0;
    this.itemSlots = [null, null];
    this.itemRouletteTimer = 0;
    this.pendingRolledItem = null;
    this.incomingAlert = null;
    this.incomingAlertTimer = 0;
    this.lockedTargetRivalId = null;
    if (this.playerWaterBubbleMesh) {
      this.playerWaterBubbleMesh.visible = false;
    }
    this.ghostReplay = null;
    this.recordedGhostSamples = [];
    this.lastGhostSampleSec = -1;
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
    this.playerY = 0;
    this.playerVy = 0;
    this.magnetTimer = 0;
    this.ramTimer = 0;
    this.doubleCoinTimer = 0;
    this.playerAngelTimer = 0;
    this.playerTurboTimer = 0;
    this.playerStunTimer = 0;
    this.playerWaterTrapTimer = 0;
    this.playerSpinAngle = 0;
    this.battleCountdownTimer = this.loadout.raceMode === 'battle' ? 3.0 : 0;
    this.battleGoFlashTimer = 0;
    this.lastCountdownBeepInt = this.loadout.raceMode === 'battle' ? 3 : 0;
    this.itemSlots = [null, null];
    this.itemRouletteTimer = 0;
    this.pendingRolledItem = null;
    this.incomingAlert = null;
    this.incomingAlertTimer = 0;
    this.lockedTargetRivalId = null;
    if (this.playerWaterBubbleMesh) {
      this.playerWaterBubbleMesh.visible = false;
    }
    this.ghostReplay = null;
    this.recordedGhostSamples = [];
    this.lastGhostSampleSec = -1;
    this.playerRig.group.rotation.y = 0;
    this.playerRig.bodyGroup.rotation.set(0, 0, 0);
    this.playerRig.bodyGroup.visible = true;

    this.speed = this.loadout.raceMode === 'battle' ? 0 : Math.max(36, this.carPerf.baseSpeed * 0.86);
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
    this.itemsUsedCount = 0;
    this.itemsHitCount = 0;
    this.battleRank = this.loadout.raceMode === 'battle' ? 4 : 1;

    if (this.loadout.raceMode === 'time_trial') {
      this.timeLeftSec = this.mapSpec.initialTimeSec;
      this.nextCheckpointM = this.mapSpec.checkpointIntervalM;
      this.ghostReplay = loadMapGhost(this.loadout.mapId);
    } else if (this.loadout.raceMode === 'battle') {
      this.timeLeftSec = null;
      this.ghostReplay = null;
      this.spawnBattleGrid();
    } else {
      this.timeLeftSec = null;
      this.nextGateDistanceM = 600;
      this.ghostReplay = null;
    }

    this.ghostDeltaM = null;
    if (this.ghostReplay) {
      this.ghostMesh = buildGlbGhostCar(this.ghostReplay.carId) ?? createProceduralGhostCar();
      this.ghostMesh.visible = false;
      this.scene.add(this.ghostMesh);
      this.ghostDeltaM = 0;
    }

    this.nextTrafficDistM = this.loadout.raceMode === 'battle' ? 75 : 55;
    this.nextPickupDistM = 28;
    this.nextBoostPadDistM = Math.round(165 / this.mapSpec.boostPadFreqMult);
    this.nextRampDistM = 190;
    this.nextDualGateDistM = 310;
    this.nextItemBoxDistM = 145;
    this.nextCurveChangeM = 140;

    this.score = 0;
    this.coinAccumulator = 0;
    this.coinsCollected = 0;
    this.endlessStageCoins = 0;
    this.nearMissCount = 0;
    this.nitroBurstCount = 0;
    this.rampJumpCount = 0;
    this.ramSmashCount = 0;
    this.choiceGateCount = 0;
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

    if (this.loadout.raceMode === 'battle') {
      this.bannerText = null;
      this.bannerKind = null;
      this.bannerTimer = 0;
    } else {
      this.bannerText =
        this.loadout.raceMode === 'time_trial'
          ? `${this.mapSpec.title} · 限时冲线!`
          : `${this.mapSpec.title} · 无尽狂飙!`;
      this.bannerKind = 'info';
      this.bannerTimer = 1.9;
    }

    this.seedInitialTrack();
    this.engineAudio.setCar(this.loadout.carId);
    this.engineAudio.resetGears();
    if (this.isPlaying) {
      if (this.loadout.raceMode === 'battle') {
        playCountdownBeepSfx(false);
      } else {
        playEngineRevBlip(this.loadout.carId, 'launch');
      }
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
    if (this.phase === 'racing' && this.loadout.raceMode === 'battle') {
      this.spawnBattleItemBoxRow(-46);
      this.spawnCoinRibbon(1, -24, 2, 0);
      this.spawnTrafficEntity('sedan', 0, -104, 22);
      this.spawnTrafficEntity('suv', 2, -142, 20);
      return;
    }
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

  public useBattleItem(): void {
    if (
      this.disposed ||
      !this.isPlaying ||
      this.phase !== 'racing' ||
      this.loadout.raceMode !== 'battle' ||
      this.battleCountdownTimer > 0
    ) {
      return;
    }
    if (!this.itemSlots[0] && this.itemRouletteTimer > 0 && this.pendingRolledItem) {
      this.commitRolledItem();
    }
    const item = this.itemSlots[0];
    if (!item) return;

    this.itemSlots = [this.itemSlots[1], null];
    this.itemsUsedCount += 1;
    this.addScore(35);
    this.executePlayerBattleItem(item);
    this.emitHud(true);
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
      phase2: {
        playerY: Number(this.playerY.toFixed(2)),
        magnetSec: Number(this.magnetTimer.toFixed(1)),
        ramSec: Number(this.ramTimer.toFixed(1)),
        doubleCoinSec: Number(this.doubleCoinTimer.toFixed(1)),
        ghostActive: Boolean(this.ghostReplay),
        ghostDeltaM: this.ghostDeltaM,
        rampCount: this.jumpRamps.length,
        dualGateCount: this.dualGates.length,
        signalingTrafficCount: this.traffic.filter((t) => t.laneChangeState === 'signaling').length,
      },
      battle:
        this.loadout.raceMode === 'battle'
          ? {
              difficulty: this.loadout.battleDifficulty,
              racerCount: 1 + this.aiRacers.length,
              playerRank: this.battleRank,
              countdownValue:
                this.battleCountdownTimer > 0
                  ? Math.ceil(this.battleCountdownTimer)
                  : this.battleGoFlashTimer > 0
                    ? 0
                    : null,
              countdownSec: Number(this.battleCountdownTimer.toFixed(2)),
              itemSlots: this.itemSlots,
              itemRouletteActive: this.itemRouletteTimer > 0,
              angelSec: Number(this.playerAngelTimer.toFixed(1)),
              turboSec: Number(this.playerTurboTimer.toFixed(1)),
              stunnedSec: Number(Math.max(this.playerStunTimer, this.playerWaterTrapTimer).toFixed(1)),
              itemsUsedCount: this.itemsUsedCount,
              itemsHitCount: this.itemsHitCount,
              totalAiMistakes: this.aiRacers.reduce((sum, ai) => sum + ai.mistakeCount, 0),
              itemBoxCount: this.itemBoxes.length,
              hazardCount: this.hazards.length,
              projectileCount: this.projectiles.length,
              aiStates: this.aiRacers.map((ai) => ({
                id: ai.id,
                name: ai.name,
                distanceM: Math.floor(ai.distanceM),
                mistakeCount: ai.mistakeCount,
                stunned: ai.spinTimer > 0 || ai.waterTrapTimer > 0,
              })),
            }
          : null,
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
        targetDistanceM:
          this.loadout.raceMode === 'time_trial' || this.loadout.raceMode === 'battle'
            ? this.mapSpec.targetDistanceM
            : null,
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
    return (this.nitroBurstActive && this.nitro > 0) || this.padBoostTimer > 0 || this.playerTurboTimer > 0;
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
    if (this.loadout.raceMode === 'battle') {
      this.finishBattleRace();
      return;
    }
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

    let ghostSamples: GhostSample[] | undefined;
    if (this.loadout.raceMode === 'time_trial' && outcome === 'victory') {
      if (this.recordedGhostSamples.length < 450) {
        this.recordedGhostSamples.push({
          t: Number(this.elapsedSec.toFixed(2)),
          x: Number(this.playerX.toFixed(2)),
          y: Number(this.playerY.toFixed(2)),
          d: Number(this.distanceM.toFixed(1)),
        });
      }
      ghostSamples = this.recordedGhostSamples;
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
      rampJumpCount: this.rampJumpCount,
      ramSmashCount: this.ramSmashCount,
      choiceGateCount: this.choiceGateCount,
      ghostSamples,
    };

    this.emitHud(true);
    this.callbacks.onRaceFinish(summary);
  }

  private finishBattleRace(): void {
    if (this.phase !== 'racing') return;
    this.phase = 'result';
    this.engineAudio.setActive(false);
    this.nitroBurstActive = false;
    this.padBoostTimer = 0;
    this.hitFlash = 0;
    this.cameraShake = 0;
    this.incomingAlert = null;
    this.incomingAlertTimer = 0;
    this.lockedTargetRivalId = null;
    for (const ai of this.aiRacers) {
      ai.rig.targetReticleMesh.visible = false;
    }

    const targetDist = this.mapSpec.targetDistanceM;
    const playerPaint = getPaintSpec(this.loadout.paintId);

    const rawEntries: Array<{
      id: string;
      name: string;
      carId: AiRivalProfile['carId'];
      paintCss: string;
      isPlayer: boolean;
      finishTimeSec: number;
      distanceM: number;
      mistakeCount: number;
    }> = [
      {
        id: 'player',
        name: `${getCarSpec(this.loadout.carId).name} (你)`,
        carId: this.loadout.carId,
        paintCss: playerPaint.bodyCss,
        isPlayer: true,
        finishTimeSec: Number(this.elapsedSec.toFixed(2)),
        distanceM: Math.min(targetDist, Math.floor(this.distanceM)),
        mistakeCount: 0,
      },
    ];

    for (const ai of this.aiRacers) {
      const estFinish =
        ai.finished && ai.finishTimeSec !== null
          ? ai.finishTimeSec
          : this.elapsedSec + Math.max(0.05, (targetDist - ai.distanceM) / Math.max(24, ai.speed));
      rawEntries.push({
        id: ai.id,
        name: ai.name,
        carId: ai.carId,
        paintCss: getPaintSpec(ai.paintId).bodyCss,
        isPlayer: false,
        finishTimeSec: Number(estFinish.toFixed(2)),
        distanceM: Math.min(targetDist, Math.floor(ai.distanceM)),
        mistakeCount: ai.mistakeCount,
      });
    }

    rawEntries.sort((a, b) => a.finishTimeSec - b.finishTimeSec);
    const battleStandings: BattleStandingEntry[] = rawEntries.map((entry, idx) => ({
      ...entry,
      rank: idx + 1,
    }));

    const playerEntry = battleStandings.find((e) => e.isPlayer);
    const battleRank = playerEntry?.rank ?? 4;
    this.battleRank = battleRank;

    const stars = battleRank === 1 ? 3 : battleRank === 2 ? 2 : battleRank === 3 ? 1 : 0;
    const diffSpec = getBattleDifficultySpec(this.loadout.battleDifficulty);
    const rankShare = battleRank === 1 ? 1.0 : battleRank === 2 ? 0.6 : battleRank === 3 ? 0.35 : 0.15;
    const bonusCoins = Math.round(diffSpec.winBonusCoins * rankShare) + Math.min(12, this.itemsHitCount * 2);

    if (battleRank <= 2) {
      playStageUpSfx();
    }

    const summary: RaceFinishSummary = {
      mapId: this.loadout.mapId,
      carId: this.loadout.carId,
      raceMode: 'battle',
      outcome: 'victory',
      stars,
      elapsedSec: Number(this.elapsedSec.toFixed(2)),
      timeLeftSec: 0,
      distanceM: Math.floor(this.distanceM),
      score: this.score + (5 - battleRank) * 250,
      coinsCollected: this.coinsCollected,
      bonusCoins,
      nearMissCount: this.nearMissCount,
      nitroBurstCount: this.nitroBurstCount,
      maxCombo: this.maxCombo,
      topSpeedKmh: this.topSpeedKmh,
      hpRemaining: this.hp,
      maxHp: this.maxHp,
      rampJumpCount: this.rampJumpCount,
      ramSmashCount: this.ramSmashCount,
      choiceGateCount: this.choiceGateCount,
      battleRank,
      battleDifficulty: this.loadout.battleDifficulty,
      battleStandings,
      itemsUsedCount: this.itemsUsedCount,
      itemsHitCount: this.itemsHitCount,
    };

    this.emitHud(true);
    this.callbacks.onRaceFinish(summary);
  }

  private stepSimulation(dt: number): void {
    if (this.loadout.raceMode === 'battle' && this.battleCountdownTimer > 0) {
      this.battleCountdownTimer = Math.max(0, this.battleCountdownTimer - dt);
      const curInt = Math.ceil(this.battleCountdownTimer);
      if (curInt > 0 && curInt < this.lastCountdownBeepInt) {
        this.lastCountdownBeepInt = curInt;
        playCountdownBeepSfx(false);
      }
      if (this.battleCountdownTimer <= 0) {
        this.lastCountdownBeepInt = 0;
        this.battleGoFlashTimer = 0.75;
        playCountdownBeepSfx(true);
        playEngineRevBlip(this.loadout.carId, 'launch');
        const diffSpec = getBattleDifficultySpec(this.loadout.battleDifficulty);
        this.speed = Math.max(30, this.carPerf.baseSpeed * 0.8);
        for (const ai of this.aiRacers) {
          ai.speed = Math.max(28, this.carPerf.baseSpeed * diffSpec.speedFactor * 0.72);
        }
        if (this.input.accelerate || this.input.nitroPressed) {
          this.padBoostTimer = Math.max(this.padBoostTimer, 1.1);
          this.showBanner('完美起步! 瞬间爆发!', 'bonus', 1.4);
          this.emitBurst(this.playerX, 0.7, 0.5, 0x22d3ee, 14);
        }
      }
      return;
    }

    if (this.battleGoFlashTimer > 0) {
      this.battleGoFlashTimer = Math.max(0, this.battleGoFlashTimer - dt);
    }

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
    if (this.magnetTimer > 0) this.magnetTimer = Math.max(0, this.magnetTimer - dt);
    if (this.ramTimer > 0) this.ramTimer = Math.max(0, this.ramTimer - dt);
    if (this.doubleCoinTimer > 0) this.doubleCoinTimer = Math.max(0, this.doubleCoinTimer - dt);
    if (this.playerAngelTimer > 0) this.playerAngelTimer = Math.max(0, this.playerAngelTimer - dt);
    if (this.playerTurboTimer > 0) this.playerTurboTimer = Math.max(0, this.playerTurboTimer - dt);
    if (this.playerStunTimer > 0) {
      this.playerStunTimer = Math.max(0, this.playerStunTimer - dt);
      this.playerSpinAngle += dt * 11;
    } else {
      this.playerSpinAngle = 0;
    }
    if (this.playerWaterTrapTimer > 0) {
      this.playerWaterTrapTimer = Math.max(0, this.playerWaterTrapTimer - dt);
      const targetFloatY = 1.18 + Math.sin(this.elapsedSec * 7.5) * 0.16;
      this.playerY += (targetFloatY - this.playerY) * Math.min(1, dt * 8);
      this.playerVy = 0;
    }
    if (this.incomingAlertTimer > 0) {
      this.incomingAlertTimer = Math.max(0, this.incomingAlertTimer - dt);
      if (this.incomingAlertTimer <= 0) this.incomingAlert = null;
    }
    if (this.itemRouletteTimer > 0) {
      this.itemRouletteTimer = Math.max(0, this.itemRouletteTimer - dt);
      if (this.itemRouletteTimer <= 0 && this.pendingRolledItem) {
        this.commitRolledItem();
      }
    }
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
      this.loadout.raceMode === 'time_trial' || this.loadout.raceMode === 'battle'
        ? Math.min(8, (this.distanceM / Math.max(1, this.mapSpec.targetDistanceM)) * 6)
        : Math.min(26, (this.stage - 1) * 4.5);

    const baseSpeed = Math.min(86, this.carPerf.baseSpeed + stageFactor);
    let targetSpeed = baseSpeed;
    if (this.input.accelerate) targetSpeed = baseSpeed * 1.14;
    if (this.input.brake) targetSpeed = baseSpeed * 0.62;
    if (this.playerTurboTimer > 0) targetSpeed *= 1.42;
    else if (boosting) targetSpeed *= 1.36;

    if (this.playerWaterTrapTimer > 0) {
      targetSpeed = Math.min(targetSpeed, baseSpeed * 0.36);
    } else if (this.playerStunTimer > 0) {
      targetSpeed = Math.min(targetSpeed, baseSpeed * 0.4);
    }

    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 4.5);
    const currentKmh = Math.round(this.speed * 3.05);
    if (currentKmh > this.topSpeedKmh) this.topSpeedKmh = currentKmh;

    const travelDz = this.speed * dt;
    this.distanceM += travelDz;
    this.roadScroll += travelDz;
    this.scrollRoadsideProps(travelDz);

    // 2b. Vertical jump gravity & Ghost replay sampling / evaluation
    if (this.playerWaterTrapTimer <= 0 && (this.playerY > 0 || this.playerVy > 0)) {
      this.playerVy -= 24.5 * dt;
      this.playerY += this.playerVy * dt;
      if (this.playerY <= 0) {
        this.playerY = 0;
        this.playerVy = 0;
      }
    }

    if (
      this.loadout.raceMode === 'time_trial' &&
      this.recordedGhostSamples.length < 450 &&
      (this.lastGhostSampleSec < 0 || this.elapsedSec - this.lastGhostSampleSec >= 0.2)
    ) {
      this.lastGhostSampleSec = this.elapsedSec;
      this.recordedGhostSamples.push({
        t: Number(this.elapsedSec.toFixed(2)),
        x: Number(this.playerX.toFixed(2)),
        y: Number(this.playerY.toFixed(2)),
        d: Number(this.distanceM.toFixed(1)),
      });
    }

    if (this.ghostReplay) {
      const ghostSample = this.evaluateGhostAtTime(this.elapsedSec);
      this.ghostCurrentX = ghostSample.x;
      this.ghostCurrentY = ghostSample.y;
      this.ghostCurrentZ = this.distanceM - ghostSample.d;
      this.ghostDeltaM = Math.round(this.distanceM - ghostSample.d);
    }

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
      const modeSpaceMult = this.loadout.raceMode === 'battle' ? 1.28 : 1.0;
      const baseInterval = Math.max(24, (50 - (this.stage - 1) * 3.0) / this.mapSpec.trafficDensity) * modeSpaceMult;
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

    if (this.distanceM >= this.nextRampDistM) {
      this.nextRampDistM = this.distanceM + 195 + Math.random() * 60;
      this.spawnJumpRamp();
    }

    if (this.loadout.raceMode !== 'battle' && this.distanceM >= this.nextDualGateDistM) {
      this.nextDualGateDistM = this.distanceM + 330 + Math.random() * 80;
      this.spawnDualChoiceGate();
    }

    if (this.loadout.raceMode === 'battle' && this.distanceM >= this.nextItemBoxDistM) {
      this.nextItemBoxDistM = this.distanceM + 140 + Math.random() * 32;
      this.spawnBattleItemBoxRow(-168);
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
    } else if (this.loadout.raceMode === 'battle') {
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

    // 7. Traffic, lane-change AI, knockout tumble & collisions
    const playerHalfW = 0.78;
    const playerHalfL = 1.68;

    for (let i = this.traffic.length - 1; i >= 0; i--) {
      const t = this.traffic[i];

      if (t.knockedOut) {
        t.x += (t.knockVx ?? 0) * dt;
        t.knockY = (t.knockY ?? 0) + (t.knockVy ?? 0) * dt;
        t.knockVy = (t.knockVy ?? 0) - 28 * dt;
        t.z += (t.knockVz ?? -16) * dt;
        t.mesh.rotation.y += dt * 7;
        t.mesh.rotation.z += dt * 5;
        if (t.z < -200 || t.z > ROAD_BEHIND + 14 || (t.knockY ?? 0) < -4) {
          this.scene.remove(t.mesh);
          this.disposeObjectHierarchy(t.mesh);
          this.traffic.splice(i, 1);
        }
        continue;
      }

      const relSpeed = this.speed - t.speed;
      t.z += relSpeed * dt;

      if (t.canChangeLane) {
        if (t.laneChangeState === 'none' && t.z > -98 && t.z < -42) {
          const dirs: Array<-1 | 1> = Math.random() < 0.5 ? [-1, 1] : [1, -1];
          for (const dir of dirs) {
            const candidateLane = t.laneIndex + dir;
            if (candidateLane >= 0 && candidateLane <= 2 && this.isLaneSafeForChange(candidateLane, t.z, t.id)) {
              t.laneChangeState = 'signaling';
              t.targetLaneIndex = candidateLane;
              t.laneChangeDir = dir;
              t.signalTimer = 1.1;
              break;
            }
          }
          if (t.laneChangeState === 'none') {
            t.laneChangeState = 'done';
          }
        } else if (t.laneChangeState === 'signaling') {
          t.signalTimer -= dt;
          const blinkOn = Math.floor(this.elapsedSec * 12) % 2 === 0;
          if (t.signalLeftMesh) t.signalLeftMesh.visible = t.laneChangeDir === -1 && blinkOn;
          if (t.signalRightMesh) t.signalRightMesh.visible = t.laneChangeDir === 1 && blinkOn;
          if (t.signalTimer <= 0) {
            if (this.isLaneSafeForChange(t.targetLaneIndex, t.z, t.id)) {
              t.laneChangeState = 'moving';
            } else {
              if (t.signalLeftMesh) t.signalLeftMesh.visible = false;
              if (t.signalRightMesh) t.signalRightMesh.visible = false;
              t.laneChangeState = 'done';
            }
          }
        } else if (t.laneChangeState === 'moving') {
          const blinkOn = Math.floor(this.elapsedSec * 12) % 2 === 0;
          if (t.signalLeftMesh) t.signalLeftMesh.visible = t.laneChangeDir === -1 && blinkOn;
          if (t.signalRightMesh) t.signalRightMesh.visible = t.laneChangeDir === 1 && blinkOn;
          const targetX = LANE_CENTERS[t.targetLaneIndex];
          const diff = targetX - t.x;
          const step = 3.6 * dt;
          if (Math.abs(diff) <= step) {
            t.x = targetX;
            t.laneIndex = t.targetLaneIndex;
            t.mesh.rotation.y = 0;
            if (t.signalLeftMesh) t.signalLeftMesh.visible = false;
            if (t.signalRightMesh) t.signalRightMesh.visible = false;
            t.laneChangeState = 'done';
          } else {
            t.x += Math.sign(diff) * step;
            t.mesh.rotation.y = -Math.sign(diff) * 0.14;
          }
        }
      }

      const horizontalOverlap =
        Math.abs(t.x - this.playerX) < playerHalfW + t.halfW &&
        t.z + t.halfL > -playerHalfL &&
        t.z - t.halfL < playerHalfL;

      if (!t.hitHandled && horizontalOverlap) {
        if (this.playerY > 1.25) {
          if (!t.nearMissAwarded) {
            t.nearMissAwarded = true;
            this.nearMissCount += 1;
            this.addScore(50);
            this.nitro = Math.min(100, this.nitro + 12 * this.carPerf.nitroChargeMult);
            playNearMissSfx();
            this.showBanner('飞跃超车 +50!', 'bonus', 1.2);
          }
        } else {
          this.handleTrafficCollision(t);
          if (this.phase !== 'racing') return;
        }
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

    // 8. Pickups & 3D Magnet pull
    const effectiveMagnet =
      this.magnetTimer > 0
        ? 10.5
        : boosting
          ? Math.max(4.8, this.carPerf.magnetRadius + 1.8)
          : this.carPerf.magnetRadius;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.z += this.speed * dt;

      if (!p.collected) {
        if (
          (p.kind === 'coin' || p.kind === 'star_coin') &&
          p.z > -32 &&
          p.z < 2.5 &&
          Math.abs(p.x - this.playerX) < effectiveMagnet
        ) {
          p.x += (this.playerX - p.x) * Math.min(1, dt * 8.5);
          p.y += (this.playerY - p.y) * Math.min(1, dt * 8.0);
          p.z += (0 - p.z) * Math.min(1, dt * 4.5);
        }

        if (
          Math.abs(p.x - this.playerX) < 1.45 &&
          Math.abs(p.z) < 2.2 &&
          Math.abs(p.y - this.playerY) < 1.85
        ) {
          this.handlePickupCollect(p);
        }
      }

      if (p.collected || p.z > ROAD_BEHIND + 8) {
        this.scene.remove(p.mesh);
        this.disposeObjectHierarchy(p.mesh);
        this.pickups.splice(i, 1);
      }
    }

    // 9. Boost pads & Jump ramps
    for (let i = this.boostPads.length - 1; i >= 0; i--) {
      const pad = this.boostPads[i];
      pad.z += this.speed * dt;

      if (!pad.triggered && this.playerY <= 0.3 && Math.abs(pad.x - this.playerX) < 1.45 && Math.abs(pad.z) < 2.4) {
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

    for (let i = this.jumpRamps.length - 1; i >= 0; i--) {
      const ramp = this.jumpRamps[i];
      ramp.z += this.speed * dt;

      if (!ramp.triggered && this.playerY <= 0.25 && Math.abs(ramp.x - this.playerX) < 1.38 && Math.abs(ramp.z) < 2.4) {
        ramp.triggered = true;
        this.playerVy = 12.6;
        this.playerY = Math.max(this.playerY, 0.2);
        this.rampJumpCount += 1;
        this.addScore(40);
        playRampJumpSfx();
        this.showBanner('凌空飞跃! +40', 'bonus', 1.35);
        this.emitBurst(this.playerX, 0.8, 0, this.mapSpec.railGlowHex, 12);
      }

      if (ramp.z > ROAD_BEHIND + 12) {
        this.scene.remove(ramp.mesh);
        this.disposeObjectHierarchy(ramp.mesh);
        this.jumpRamps.splice(i, 1);
      }
    }

    // 10. Dual Choice Buff Gates & Checkpoints
    for (let i = this.dualGates.length - 1; i >= 0; i--) {
      const dg = this.dualGates[i];
      dg.z += this.speed * dt;

      if (!dg.triggered && dg.z >= -0.6) {
        dg.triggered = true;
        this.choiceGateCount += 1;
        const chosen = this.playerX < 0 ? dg.leftBuff : dg.rightBuff;
        this.applyChoiceBuff(chosen);
        dg.mesh.visible = false;
      }

      if (dg.z > ROAD_BEHIND + 10) {
        this.scene.remove(dg.mesh);
        this.disposeObjectHierarchy(dg.mesh);
        this.dualGates.splice(i, 1);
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

    // 12. Battle Mode AI racers, item boxes, hazards, projectiles & finish check
    if (this.loadout.raceMode === 'battle') {
      this.stepBattleEntities(dt);
      if (this.distanceM >= this.mapSpec.targetDistanceM && (this.phase as GamePhase) === 'racing') {
        this.finishBattleRace();
      }
    }
  }

  private evaluateGhostAtTime(t: number): GhostSample {
    const samples = this.ghostReplay!.samples;
    if (t <= samples[0].t) return samples[0];
    const last = samples[samples.length - 1];
    if (t >= last.t) return last;

    let lo = 0;
    let hi = samples.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (samples[mid].t <= t) lo = mid;
      else hi = mid;
    }
    const a = samples[lo];
    const b = samples[hi];
    const ratio = (t - a.t) / Math.max(0.001, b.t - a.t);
    return {
      t,
      x: THREE.MathUtils.lerp(a.x, b.x, ratio),
      y: THREE.MathUtils.lerp(a.y, b.y, ratio),
      d: THREE.MathUtils.lerp(a.d, b.d, ratio),
    };
  }

  private isLaneSafeForChange(targetLane: number, z: number, excludeId: number): boolean {
    const occupiedLanes = new Set<number>([targetLane]);
    for (const other of this.traffic) {
      if (other.id === excludeId || other.knockedOut) continue;
      if (other.laneIndex === targetLane && Math.abs(other.z - z) < 24) return false;
      if (other.laneChangeState === 'moving' && other.targetLaneIndex === targetLane && Math.abs(other.z - z) < 24) {
        return false;
      }
      if (Math.abs(other.z - z) < 26) {
        occupiedLanes.add(other.laneIndex);
        if (other.laneChangeState === 'moving') occupiedLanes.add(other.targetLaneIndex);
      }
    }
    return occupiedLanes.size < 3;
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
    const signals = this.bindTrafficSignals(mesh);
    const x = LANE_CENTERS[laneIndex];
    const dims: Record<TrafficKind, { halfW: number; halfL: number }> = {
      sedan: { halfW: 0.74, halfL: 1.52 },
      suv: { halfW: 0.78, halfL: 1.65 },
      truck: { halfW: 0.86, halfL: 2.55 },
      barrier: { halfW: 0.85, halfL: 0.35 },
    };
    const canChangeLane =
      (kind === 'sedan' || kind === 'suv') &&
      this.distanceM > 120 &&
      Math.random() < this.mapSpec.laneChangeChance;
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
      canChangeLane,
      laneChangeState: canChangeLane ? 'none' : 'done',
      targetLaneIndex: laneIndex,
      signalTimer: 0,
      laneChangeDir: 0,
      signalLeftMesh: signals.left,
      signalRightMesh: signals.right,
      mesh,
    });
  }

  private spawnPickupPattern(): void {
    const blocked = this.getBlockedLanesNear(-176, -142);
    const freeLanes = [0, 1, 2].filter((l) => !blocked.has(l));
    if (freeLanes.length === 0) return;

    const lane = freeLanes[Math.floor(Math.random() * freeLanes.length)];
    const roll = Math.random();

    if (roll < 0.62) {
      const count = 2 + Math.floor(Math.random() * 2);
      const canCurve = freeLanes.length >= 2 && Math.random() < 0.45;
      const altLane = canCurve ? freeLanes.find((l) => l !== lane) ?? lane : lane;
      const stepLaneDir = altLane === lane ? 0 : Math.sign(altLane - lane);
      this.spawnCoinRibbon(lane, -162, count, stepLaneDir);
    } else if (roll < 0.74) {
      this.spawnPickup('nitro', lane, -165);
    } else if (roll < 0.82 && this.magnetTimer <= 0) {
      this.spawnPickup('magnet', lane, -165);
    } else if (roll < 0.89 && this.ramTimer <= 0) {
      this.spawnPickup('ram', lane, -165);
    } else if (roll < 0.95 && this.loadout.raceMode === 'time_trial') {
      this.spawnPickup('time', lane, -165);
    } else if (!this.hasShield) {
      this.spawnPickup('shield', lane, -165);
    } else {
      this.spawnPickup('star_coin', lane, -165);
    }
  }

  private spawnCoinRibbon(startLane: number, startZ: number, count: number, laneShiftDir: number): void {
    const startX = LANE_CENTERS[startLane];
    for (let i = 0; i < count; i++) {
      const xShift = laneShiftDir * (i / Math.max(1, count - 1)) * 2.5;
      const x = THREE.MathUtils.clamp(startX + xShift, -PLAYER_X_LIMIT, PLAYER_X_LIMIT);
      const laneIdx = Math.round(x / 2.5) + 1;
      this.spawnPickup('coin', THREE.MathUtils.clamp(laneIdx, 0, 2), startZ - i * 5.5, x, 0);
    }
  }

  private spawnPickup(
    kind: PickupKind,
    laneIndex: number,
    z: number,
    customX?: number,
    customY = 0,
  ): void {
    const mesh = createPickupMesh(kind);
    this.scene.add(mesh);
    this.pickups.push({
      id: this.nextEntityId++,
      kind,
      laneIndex,
      x: customX ?? LANE_CENTERS[laneIndex],
      y: customY,
      z,
      spinOffset: Math.random() * Math.PI * 2,
      collected: false,
      mesh,
    });
  }

  private spawnJumpRamp(): void {
    const blocked = this.getBlockedLanesNear(-176, -135);
    const freeLanes = [0, 1, 2].filter((l) => !blocked.has(l));
    if (freeLanes.length === 0) return;

    const lane = freeLanes[Math.floor(Math.random() * freeLanes.length)];
    const x = LANE_CENTERS[lane];
    const z = -168;
    const mesh = createJumpRampMesh(this.mapSpec);
    this.scene.add(mesh);
    this.jumpRamps.push({
      id: this.nextEntityId++,
      laneIndex: lane,
      x,
      z,
      triggered: false,
      mesh,
    });

    const arcHeights = [1.85, 2.75, 2.85, 1.95];
    for (let i = 0; i < arcHeights.length; i++) {
      this.spawnPickup('star_coin', lane, z - 6 - i * 4.5, x, arcHeights[i]);
    }
  }

  private spawnDualChoiceGate(): void {
    if (this.gates.some((g) => Math.abs(g.z - -168) < 60)) return;
    if (
      this.loadout.raceMode === 'time_trial' &&
      this.mapSpec.targetDistanceM - this.distanceM < 190
    ) {
      return;
    }

    const pool: ChoiceBuffKind[] =
      this.loadout.raceMode === 'time_trial'
        ? ['double_coins', 'nitro_refill', 'magnet', 'ram', 'shield', 'bonus_time', 'coin_pack']
        : ['double_coins', 'nitro_refill', 'magnet', 'ram', 'shield', 'coin_pack'];

    const idxA = Math.floor(Math.random() * pool.length);
    const leftBuff = pool[idxA];
    const rest = pool.filter((_, idx) => idx !== idxA);
    const rightBuff = rest[Math.floor(Math.random() * rest.length)];

    const mesh = createDualChoiceGateMesh(leftBuff, rightBuff);
    this.scene.add(mesh);
    this.dualGates.push({
      id: this.nextEntityId++,
      z: -168,
      leftBuff,
      rightBuff,
      triggered: false,
      mesh,
    });
  }

  private applyChoiceBuff(buff: ChoiceBuffKind): void {
    const meta = CHOICE_BUFF_META[buff];
    playPowerupSfx();
    this.addScore(60);
    this.emitBurst(this.playerX, 2.2, -1, meta.glowHex, 16);

    switch (buff) {
      case 'double_coins':
        this.doubleCoinTimer = Math.max(this.doubleCoinTimer, 10);
        this.showBanner('穿门成功 · 金币 ×2 (10秒)!', 'bonus', 1.6);
        break;
      case 'nitro_refill':
        this.nitro = 100;
        this.nitroBurstActive = true;
        this.nitroBurstCount += 1;
        this.showBanner('穿门成功 · 氮气全满爆发!', 'bonus', 1.6);
        break;
      case 'magnet':
        this.magnetTimer = Math.max(this.magnetTimer, 8);
        this.showBanner('穿门成功 · 全道磁铁 8秒!', 'bonus', 1.6);
        break;
      case 'ram':
        this.ramTimer = Math.max(this.ramTimer, 5);
        this.showBanner('穿门成功 · 无敌撞击 5秒!', 'bonus', 1.6);
        break;
      case 'shield':
        this.hasShield = true;
        this.showBanner('穿门成功 · 能量护盾开启!', 'info', 1.5);
        break;
      case 'bonus_time':
        if (this.timeLeftSec !== null) {
          this.timeLeftSec += 4;
          this.showBanner('穿门成功 · 时间 +4.0秒!', 'bonus', 1.6);
        } else {
          this.nitro = Math.min(100, this.nitro + 50);
          this.showBanner('穿门成功 · 氮气 +50%!', 'info', 1.5);
        }
        break;
      case 'coin_pack':
        this.coinAccumulator += 6;
        this.coinsCollected = Math.max(this.coinsCollected, Math.floor(this.coinAccumulator));
        this.showBanner('穿门成功 · +6 金币!', 'bonus', 1.5);
        break;
    }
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
    const coinMult = this.carPerf.coinBonusMult * (this.doubleCoinTimer > 0 ? 2 : 1);

    if (p.kind === 'coin' || p.kind === 'star_coin') {
      this.combo = Math.min(5, this.combo + 1);
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      this.comboTimer = 3.5;

      const isStar = p.kind === 'star_coin';
      const pts = (isStar ? 45 : 15) * this.combo * (boosting ? 2 : 1);
      this.addScore(pts);

      this.coinAccumulator += (isStar ? 2 : 1) * coinMult;
      const targetTotalCoins = Math.floor(this.coinAccumulator);
      if (targetTotalCoins > this.coinsCollected) {
        this.coinsCollected = targetTotalCoins;
      }

      this.nitro = Math.min(100, this.nitro + (isStar ? 14 : 8) * this.carPerf.nitroChargeMult);
      if (isStar) playStarCoinSfx();
      else playCoinSfx(this.combo);
      this.emitBurst(p.x, p.y + 0.9, p.z, isStar ? 0x22d3ee : 0xfacc15, isStar ? 11 : 7);
      return;
    }

    if (p.kind === 'nitro') {
      this.nitro = Math.min(100, this.nitro + 35 * this.carPerf.nitroChargeMult);
      const pts = boosting ? 60 : 30;
      this.addScore(pts);
      playCoinSfx(4);
      this.showBanner(`氮气充能 +${pts}`, 'info', 1.1);
      this.emitBurst(p.x, p.y + 0.9, p.z, 0x22d3ee, 10);
      return;
    }

    if (p.kind === 'magnet') {
      this.magnetTimer = Math.max(this.magnetTimer, 8);
      this.addScore(40);
      playPowerupSfx();
      this.showBanner('全道金币磁铁 8秒!', 'bonus', 1.4);
      this.emitBurst(p.x, p.y + 0.9, p.z, 0x38bdf8, 14);
      return;
    }

    if (p.kind === 'ram') {
      this.ramTimer = Math.max(this.ramTimer, 5);
      this.addScore(50);
      playPowerupSfx();
      this.showBanner('无敌撞击 5秒! 撞飞障碍!', 'bonus', 1.4);
      this.emitBurst(p.x, p.y + 0.9, p.z, 0xfb923c, 14);
      return;
    }

    if (p.kind === 'time') {
      if (this.timeLeftSec !== null) {
        this.timeLeftSec += 3;
        this.showBanner('时间胶囊 +3.0秒!', 'bonus', 1.4);
      } else {
        this.addScore(80);
        this.showBanner('时间胶囊 +80!', 'bonus', 1.2);
      }
      playPowerupSfx();
      this.emitBurst(p.x, p.y + 0.9, p.z, 0x10b981, 14);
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
    this.emitBurst(p.x, p.y + 0.9, p.z, 0x34d399, 12);
  }

  private handleTrafficCollision(t: TrafficEntity<THREE.Group, THREE.Mesh>): void {
    t.hitHandled = true;
    const knockDir = t.x >= this.playerX ? 1 : -1;

    if (this.ramTimer > 0) {
      t.knockedOut = true;
      t.knockVx = knockDir * (14 + Math.random() * 6);
      t.knockVy = 15 + Math.random() * 5;
      t.knockVz = -16 - Math.random() * 8;
      t.knockY = 0;
      this.ramSmashCount += 1;
      this.addScore(80);
      this.coinAccumulator += 3;
      this.coinsCollected = Math.max(this.coinsCollected, Math.floor(this.coinAccumulator));
      this.cameraShake = 0.28;
      playRamSmashSfx();
      this.showBanner('无敌撞飞! +80 · +3币', 'bonus', 1.3);
      this.emitBurst(t.x, 1.1, t.z, 0xfacc15, 16);
      return;
    }

    t.x += knockDir * 3.4;

    if (this.invincibleTimer > 0) return;

    if (this.playerAngelTimer > 0) {
      this.invincibleTimer = 0.9;
      playShieldSfx();
      this.showBanner('天使护盾免疫撞击!', 'info', 1.1);
      this.emitBurst(this.playerX, 0.9, 0, 0x67e8f9, 12);
      return;
    }

    if (this.hasShield) {
      this.hasShield = false;
      this.invincibleTimer = 1.2;
      this.cameraShake = 0.28;
      playShieldBreakSfx();
      this.showBanner('护盾抵挡撞击!', 'info', 1.2);
      this.emitBurst(this.playerX, 0.9, 0, 0x34d399, 14);
      return;
    }

    if (this.loadout.raceMode === 'battle') {
      this.combo = 0;
      this.comboTimer = 0;
      this.invincibleTimer = 1.1;
      this.playerStunTimer = Math.max(this.playerStunTimer, 1.35);
      this.hitFlash = 0.85;
      this.cameraShake = 0.45;
      this.nitroBurstActive = false;
      this.nitro = Math.max(0, this.nitro - 18);
      this.speed = Math.max(14, this.speed * 0.36);
      playCrashSfx();
      this.emitBurst(this.playerX, 0.85, -0.5, 0xff5522, 14);
      this.showBanner('严重撞车打滑 · 速度骤减!', 'warn', 1.25);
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

  private spawnBattleGrid(): void {
    const candidates = AI_RIVAL_PROFILES.filter((p) => p.carId !== this.loadout.carId);
    const chosen = (candidates.length >= 3 ? candidates : AI_RIVAL_PROFILES).slice(0, 3);
    const gridLanes = [0, 2, 1];
    const diffSpec = getBattleDifficultySpec(this.loadout.battleDifficulty);

    chosen.forEach((profile, idx) => {
      const paint = getPaintSpec(profile.paintId);
      const rig =
        buildGlbRivalCar(profile.carId, paint.bodyHex, paint.accentHex, profile.name, profile.badgeCss) ??
        createProceduralRivalCar(profile.carId, paint.bodyHex, paint.accentHex, profile.name, profile.badgeCss);

      const lane = gridLanes[idx % gridLanes.length];
      const startDist = 3.4 + idx * 3.4;
      rig.group.position.set(LANE_CENTERS[lane], 0, -startDist);
      this.scene.add(rig.group);

      const [minM, maxM] = diffSpec.mistakeIntervalSec;
      const initialMistakeWait = minM * 0.55 + Math.random() * (maxM - minM) * 0.5;
      const nitroBaseWait =
        this.loadout.battleDifficulty === 'hard'
          ? 4.0
          : this.loadout.battleDifficulty === 'normal'
            ? 5.5
            : 8.0;
      this.aiNitroCooldown.set(profile.id, nitroBaseWait + idx * 1.6);

      this.aiRacers.push({
        id: profile.id,
        profileIdx: idx,
        name: profile.name,
        carId: profile.carId,
        paintId: profile.paintId,
        badgeCss: profile.badgeCss,
        aggression: profile.aggression,
        laneIndex: lane,
        x: LANE_CENTERS[lane],
        targetX: LANE_CENTERS[lane],
        y: 0,
        z: -startDist,
        distanceM: startDist,
        speed: 0,
        cruiseMult: [0.95, 1.0, 1.04][idx] ?? 1.0,
        spinTimer: 0,
        spinAngle: 0,
        waterTrapTimer: 0,
        angelTimer: 0,
        turboTimer: 0,
        mistakeTimer: initialMistakeWait,
        mistakeCount: 0,
        heldItem: null,
        itemCooldown: 0,
        finished: false,
        finishTimeSec: null,
        rig,
      });
    });
  }

  private spawnBattleItemBoxRow(z: number): void {
    for (const lane of [0, 1, 2]) {
      const mesh = createItemBoxMesh();
      this.scene.add(mesh);
      this.itemBoxes.push({
        id: this.nextEntityId++,
        laneIndex: lane,
        x: LANE_CENTERS[lane],
        z,
        collected: false,
        spinOffset: lane * 0.9 + Math.random() * 0.8,
        mesh,
      });
    }
  }

  private commitRolledItem(): void {
    const rolled = this.pendingRolledItem;
    this.pendingRolledItem = null;
    this.itemRouletteTimer = 0;
    if (!rolled) return;
    if (!this.itemSlots[0]) {
      this.itemSlots = [rolled, this.itemSlots[1]];
    } else if (!this.itemSlots[1]) {
      this.itemSlots = [this.itemSlots[0], rolled];
    }
    this.showBanner(`获得道具 · ${BATTLE_ITEM_META[rolled].label}!`, 'info', 1.25);
  }

  private findNearestAheadRival(minDist: number, maxRange = 200): AiRacerEntity<RivalCarRig> | null {
    let best: AiRacerEntity<RivalCarRig> | null = null;
    let bestDist = Infinity;
    for (const ai of this.aiRacers) {
      if (ai.finished) continue;
      const gap = ai.distanceM - minDist;
      if (gap > -1.5 && gap < maxRange && gap < bestDist) {
        bestDist = gap;
        best = ai;
      }
    }
    return best;
  }

  private executePlayerBattleItem(item: BattleItemKind): void {
    if (item === 'angel') {
      this.playerAngelTimer = 5.5;
      this.incomingAlert = null;
      this.incomingAlertTimer = 0;
      playAngelShieldSfx();
      this.showBanner('天使护盾守护 5.5秒!', 'bonus', 1.4);
      this.emitBurst(this.playerX, 1.1, 0, 0x67e8f9, 16);
      return;
    }

    if (item === 'turbo') {
      this.playerTurboTimer = 3.2;
      playNitroSfx();
      this.showBanner('超级加速冲刺 3.2秒!', 'bonus', 1.4);
      this.emitBurst(this.playerX, 0.8, 0.5, 0xfb923c, 16);
      return;
    }

    if (item === 'banana') {
      const mesh = createBananaMesh();
      this.scene.add(mesh);
      this.hazards.push({
        id: this.nextEntityId++,
        kind: 'banana',
        ownerId: 'player',
        x: this.playerX,
        z: 2.3,
        distanceM: Math.max(0, this.distanceM - 2.3),
        active: true,
        mesh,
      });
      playBananaDropSfx();
      this.showBanner('向后丢出香蕉皮!', 'info', 1.1);
      return;
    }

    if (item === 'lightning') {
      const aheadAis = this.aiRacers.filter((ai) => !ai.finished && ai.distanceM > this.distanceM);
      const targets =
        aheadAis.length > 0
          ? aheadAis
          : this.aiRacers.filter((ai) => !ai.finished && Math.abs(ai.distanceM - this.distanceM) < 60);
      playLightningSfx();
      this.cameraShake = 0.25;
      for (const ai of targets) {
        this.spawnLightningEffect(ai.id, ai.x, ai.z);
        this.applyHitToAi(ai, 'lightning', true);
      }
      this.showBanner(
        targets.length > 0 ? '天降闪电 · 命中前方全部对手!' : '天降闪电 · 你已是第一名!',
        'bonus',
        1.5,
      );
      return;
    }

    if (item === 'missile' || item === 'water_fly') {
      const target =
        this.findNearestAheadRival(this.distanceM) ??
        (item === 'water_fly' ? this.aiRacers.find((a) => !a.finished && Math.abs(a.distanceM - this.distanceM) < 48) ?? null : null);

      if (!target) {
        // First place: clear nearest traffic ahead with a forward blast!
        const aheadTraffic = this.traffic
          .filter((t) => !t.knockedOut && t.z < -4 && t.z > -120)
          .sort((a, b) => b.z - a.z)[0];
        if (aheadTraffic) {
          aheadTraffic.knockedOut = true;
          aheadTraffic.knockVx = (Math.random() < 0.5 ? -1 : 1) * 14;
          aheadTraffic.knockVy = 15;
          aheadTraffic.knockVz = -18;
          aheadTraffic.knockY = 0;
          this.itemsHitCount += 1;
          this.addScore(60);
          playExplosionSfx();
          this.emitBurst(aheadTraffic.x, 1.0, aheadTraffic.z, 0xfb7185, 16);
          this.showBanner(item === 'missile' ? '领跑导弹 · 清飞前方路障!' : '领跑水苍蝇 · 扫清前路!', 'bonus', 1.3);
        } else {
          this.nitro = Math.min(100, this.nitro + 30);
          playPowerupSfx();
          this.showBanner('前方无对手 · 转化 +30% 氮气!', 'info', 1.2);
        }
        return;
      }

      const mesh = createProjectileMesh(item);
      this.scene.add(mesh);
      this.projectiles.push({
        id: this.nextEntityId++,
        kind: item,
        attackerId: 'player',
        targetId: target.id,
        x: this.playerX,
        y: 0.95,
        z: -2.2,
        distanceM: this.distanceM + 2.2,
        speed: Math.max(this.speed + 38, target.speed + 34),
        lifeSec: 4.5,
        active: true,
        mesh,
      });
      if (item === 'missile') {
        playMissileLaunchSfx();
        this.showBanner(`追踪导弹发射 · 锁定 ${target.name}!`, 'bonus', 1.3);
      } else {
        playWaterTrapSfx();
        this.showBanner(`放出水苍蝇 · 追击 ${target.name}!`, 'bonus', 1.3);
      }
    }
  }

  private executeAiBattleItem(ai: AiRacerEntity<RivalCarRig>, item: BattleItemKind, aiRank: number): void {
    const diffSpec = getBattleDifficultySpec(this.loadout.battleDifficulty);
    if (item === 'angel') {
      ai.angelTimer = 5.0;
      this.emitBurst(ai.x, 1.0, ai.z, 0x67e8f9, 8);
      return;
    }
    if (item === 'turbo') {
      ai.turboTimer = 2.8;
      this.emitBurst(ai.x, 0.7, ai.z + 1.5, 0xfb923c, 8);
      return;
    }
    if (item === 'banana') {
      const mesh = createBananaMesh();
      this.scene.add(mesh);
      this.hazards.push({
        id: this.nextEntityId++,
        kind: 'banana',
        ownerId: ai.id,
        x: ai.x,
        z: this.distanceM - Math.max(0, ai.distanceM - 2.4),
        distanceM: Math.max(0, ai.distanceM - 2.4),
        active: true,
        mesh,
      });
      return;
    }
    if (item === 'lightning') {
      if (this.distanceM > ai.distanceM && Math.random() < diffSpec.attackPlayerChance) {
        this.spawnLightningEffect('player', this.playerX, 0);
        this.applyHitToPlayer('lightning', ai.name);
      }
      for (const other of this.aiRacers) {
        if (other.id !== ai.id && !other.finished && other.distanceM > ai.distanceM) {
          this.spawnLightningEffect(other.id, other.x, other.z);
          this.applyHitToAi(other, 'lightning', false);
        }
      }
      return;
    }

    // Missile or Water Fly: choose target ahead (either player or an ahead AI based on difficulty chance)
    const aheadOther = this.aiRacers
      .filter((o) => o.id !== ai.id && !o.finished && o.distanceM > ai.distanceM)
      .sort((a, b) => a.distanceM - b.distanceM)[0];
    const playerIsAhead = this.distanceM > ai.distanceM;

    let targetId: string | null = null;
    if (playerIsAhead && (!aheadOther || Math.random() < diffSpec.attackPlayerChance)) {
      targetId = 'player';
    } else if (aheadOther) {
      targetId = aheadOther.id;
    } else if (aiRank === 1) {
      ai.turboTimer = 2.2;
      return;
    }

    if (!targetId) return;

    const mesh = createProjectileMesh(item);
    this.scene.add(mesh);
    if (targetId === 'player') {
      // Guarantee ~1.15s reaction window + audible/visual warning so player can use Angel Shield
      const startDist = Math.min(ai.distanceM + 2.0, this.distanceM - 26);
      const closingDist = Math.max(18, this.distanceM - startDist);
      const projSpeed = this.speed + closingDist / 1.15;
      this.projectiles.push({
        id: this.nextEntityId++,
        kind: item,
        attackerId: ai.id,
        targetId: 'player',
        x: ai.x,
        y: 0.95,
        z: this.distanceM - startDist,
        distanceM: startDist,
        speed: projSpeed,
        lifeSec: 3.5,
        active: true,
        mesh,
      });
      this.incomingAlert = item === 'missile' ? `${ai.name} 导弹锁定! 快开护盾` : `${ai.name} 放出水苍蝇来袭!`;
      this.incomingAlertTimer = 1.4;
      playWarningBeepSfx();
    } else {
      const targetAi = this.aiRacers.find((a) => a.id === targetId);
      this.projectiles.push({
        id: this.nextEntityId++,
        kind: item,
        attackerId: ai.id,
        targetId,
        x: ai.x,
        y: 0.95,
        z: ai.z - 2.0,
        distanceM: ai.distanceM + 2.0,
        speed: Math.max(ai.speed + 35, (targetAi?.speed ?? ai.speed) + 32),
        lifeSec: 3.8,
        active: true,
        mesh,
      });
    }
  }

  private spawnLightningEffect(targetId: string, x: number, z: number): void {
    const mesh = createLightningBoltMesh();
    mesh.position.set(x, 0, z);
    this.scene.add(mesh);
    this.lightningFx.push({ targetId, life: 0.65, maxLife: 0.65, mesh });
  }

  private applyHitToPlayer(
    kind: 'missile' | 'water_fly' | 'banana' | 'lightning',
    attackerName: string,
  ): void {
    if (this.playerAngelTimer > 0) {
      playShieldSfx();
      this.showBanner(`天使护盾挡下 ${attackerName} 攻击!`, 'bonus', 1.25);
      this.emitBurst(this.playerX, 1.1, 0, 0x67e8f9, 14);
      return;
    }
    if (this.hasShield) {
      this.hasShield = false;
      playShieldBreakSfx();
      this.showBanner(`护盾抵消 ${attackerName} 攻击!`, 'info', 1.2);
      this.emitBurst(this.playerX, 1.0, 0, 0x34d399, 12);
      return;
    }

    this.incomingAlert = null;
    this.incomingAlertTimer = 0;

    if (kind === 'water_fly') {
      this.playerWaterTrapTimer = 1.55;
      this.speed = Math.max(14, this.speed * 0.38);
      playWaterTrapSfx();
      this.showBanner(`被 ${attackerName} 水苍蝇困住!`, 'warn', 1.25);
      this.emitBurst(this.playerX, 1.4, 0, 0x38bdf8, 14);
    } else if (kind === 'banana') {
      this.playerStunTimer = 1.2;
      this.speed = Math.max(16, this.speed * 0.46);
      playSlipSfx();
      this.showBanner('踩中香蕉皮打滑!', 'warn', 1.15);
      this.emitBurst(this.playerX, 0.7, 0, 0xfacc15, 12);
    } else if (kind === 'lightning') {
      this.playerStunTimer = 1.25;
      this.speed = Math.max(15, this.speed * 0.44);
      this.cameraShake = 0.35;
      playLightningSfx();
      this.showBanner(`${attackerName} 天降闪电命中!`, 'warn', 1.25);
      this.emitBurst(this.playerX, 1.4, 0, 0xfef08a, 14);
    } else {
      this.playerStunTimer = 1.35;
      this.speed = Math.max(14, this.speed * 0.42);
      this.hitFlash = 0.8;
      this.cameraShake = 0.45;
      playExplosionSfx();
      this.showBanner(`被 ${attackerName} 导弹命中!`, 'warn', 1.25);
      this.emitBurst(this.playerX, 1.0, 0, 0xfb7185, 16);
    }
  }

  private applyHitToAi(
    ai: AiRacerEntity<RivalCarRig>,
    kind: 'missile' | 'water_fly' | 'banana' | 'lightning',
    fromPlayer: boolean,
  ): void {
    if (ai.angelTimer > 0) {
      this.emitBurst(ai.x, 1.0, ai.z, 0x67e8f9, 10);
      if (fromPlayer) {
        this.showBanner(`${ai.name} 开启天使护盾挡下了!`, 'info', 1.1);
      }
      return;
    }

    if (fromPlayer) {
      this.itemsHitCount += 1;
      this.addScore(90);
    }

    if (kind === 'water_fly') {
      ai.waterTrapTimer = 1.95;
      ai.speed = Math.max(18, ai.speed * 0.42);
      playWaterTrapSfx();
      this.emitBurst(ai.x, 1.4, ai.z, 0x38bdf8, 16);
      if (fromPlayer) this.showBanner(`水苍蝇成功困住 ${ai.name}! +90`, 'bonus', 1.3);
    } else if (kind === 'banana') {
      ai.spinTimer = 1.4;
      ai.speed = Math.max(20, ai.speed * 0.5);
      playSlipSfx();
      this.emitBurst(ai.x, 0.7, ai.z, 0xfacc15, 14);
      if (fromPlayer) this.showBanner(`${ai.name} 踩中你的香蕉皮打滑! +90`, 'bonus', 1.3);
    } else if (kind === 'lightning') {
      ai.spinTimer = 1.8;
      ai.speed = Math.max(18, ai.speed * 0.45);
      this.emitBurst(ai.x, 1.5, ai.z, 0xfef08a, 14);
    } else {
      ai.spinTimer = 1.7;
      ai.speed = Math.max(18, ai.speed * 0.44);
      playExplosionSfx();
      this.emitBurst(ai.x, 1.0, ai.z, 0xfb7185, 18);
      if (fromPlayer) this.showBanner(`导弹炸飞 ${ai.name}! +90`, 'bonus', 1.3);
    }
  }

  private stepBattleEntities(dt: number): void {
    const diffSpec = getBattleDifficultySpec(this.loadout.battleDifficulty);
    const targetDist = this.mapSpec.targetDistanceM;

    // 1. Live sorted rankings (1..4)
    const standings = [
      { id: 'player', finished: false, finishTimeSec: Infinity, distanceM: this.distanceM },
      ...this.aiRacers.map((a) => ({
        id: a.id,
        finished: a.finished,
        finishTimeSec: a.finishTimeSec ?? Infinity,
        distanceM: a.distanceM,
      })),
    ].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTimeSec - b.finishTimeSec;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.distanceM - a.distanceM;
    });
    const rankMap = new Map<string, number>();
    standings.forEach((s, i) => rankMap.set(s.id, i + 1));
    this.battleRank = rankMap.get('player') ?? 1;

    // 2. Step Item Boxes (scroll with player speed, check player + AI pickup)
    for (let i = this.itemBoxes.length - 1; i >= 0; i--) {
      const box = this.itemBoxes[i];
      box.z += this.speed * dt;
      const boxDist = this.distanceM - box.z;

      if (!box.collected) {
        if (Math.abs(box.x - this.playerX) < 1.5 && Math.abs(box.z) < 2.2) {
          box.collected = true;
          playItemBoxSfx();
          this.addScore(25);
          this.emitBurst(box.x, 1.2, box.z, 0xa855f7, 12);
          if (!this.itemSlots[0] || !this.itemSlots[1]) {
            if (this.itemRouletteTimer > 0 && this.pendingRolledItem) {
              this.commitRolledItem();
            }
            if (!this.itemSlots[0] || !this.itemSlots[1]) {
              this.pendingRolledItem = rollBattleItemForRank(this.battleRank);
              this.itemRouletteTimer = 0.55;
            }
          } else {
            this.showBanner('道具槽已满 · 按 [E] 或道具键释放!', 'info', 1.1);
          }
        } else {
          for (const ai of this.aiRacers) {
            if (
              !ai.finished &&
              !ai.heldItem &&
              Math.abs(box.x - ai.x) < 1.45 &&
              Math.abs(boxDist - ai.distanceM) < 2.2
            ) {
              box.collected = true;
              ai.heldItem = rollBattleItemForRank(rankMap.get(ai.id) ?? 2);
              const [uMin, uMax] = diffSpec.itemUseIntervalSec;
              ai.itemCooldown = uMin + Math.random() * (uMax - uMin);
              this.emitBurst(box.x, 1.2, box.z, 0x38bdf8, 8);
              break;
            }
          }
        }
      }

      if (box.collected || box.z > ROAD_BEHIND + 8) {
        this.scene.remove(box.mesh);
        this.disposeObjectHierarchy(box.mesh);
        this.itemBoxes.splice(i, 1);
      }
    }

    // 3. Step AI Racers (cruise, mistakes, traffic/banana evasion, item use, bumper rub)
    const stageFactor = Math.min(8, (this.distanceM / Math.max(1, targetDist)) * 6);
    const playerBaseSpeed = Math.min(84, this.carPerf.baseSpeed + stageFactor);

    for (const ai of this.aiRacers) {
      if (ai.angelTimer > 0) ai.angelTimer = Math.max(0, ai.angelTimer - dt);
      if (ai.turboTimer > 0) ai.turboTimer = Math.max(0, ai.turboTimer - dt);

      const prevCooldown = this.aiDodgeCooldown.get(ai.id) ?? 0;
      if (prevCooldown > 0) this.aiDodgeCooldown.set(ai.id, Math.max(0, prevCooldown - dt));

      if (ai.finished) {
        ai.distanceM += Math.max(24, ai.speed * 0.8) * dt;
        ai.z = this.distanceM - ai.distanceM;
        continue;
      }

      if (ai.spinTimer > 0) {
        ai.spinTimer = Math.max(0, ai.spinTimer - dt);
        ai.spinAngle += dt * 11;
      } else {
        ai.spinAngle = 0;
      }

      if (ai.waterTrapTimer > 0) {
        ai.waterTrapTimer = Math.max(0, ai.waterTrapTimer - dt);
        ai.y = 1.15 + Math.sin(this.elapsedSec * 7.5 + ai.profileIdx) * 0.16;
      } else if (ai.y > 0) {
        ai.y = Math.max(0, ai.y - 6 * dt);
      }

      // Periodic visible mistake on curves / steering
      if (ai.spinTimer <= 0 && ai.waterTrapTimer <= 0) {
        ai.mistakeTimer -= dt;
        if (ai.mistakeTimer <= 0) {
          const [minM, maxM] = diffSpec.mistakeIntervalSec;
          ai.mistakeTimer = minM + Math.random() * (maxM - minM);
          ai.spinTimer = 1.1 + Math.random() * 0.35;
          ai.mistakeCount += 1;
          ai.speed = Math.max(20, ai.speed * 0.6);
          const wobbleLane = Math.max(0, Math.min(2, ai.laneIndex + (Math.random() < 0.5 ? -1 : 1)));
          ai.laneIndex = wobbleLane;
          ai.targetX = LANE_CENTERS[wobbleLane];
          this.emitBurst(ai.x, 0.8, ai.z, 0xfbbf24, 12);
          if (ai.z > -80 && ai.z < 10) {
            this.showBanner(`${ai.name} 打滑失误! 快反超!`, 'info', 1.25);
          }
        }
      }

      // AI item deployment
      if (ai.heldItem && ai.spinTimer <= 0 && ai.waterTrapTimer <= 0) {
        ai.itemCooldown -= dt;
        if (ai.itemCooldown <= 0) {
          const used = ai.heldItem;
          ai.heldItem = null;
          this.executeAiBattleItem(ai, used, rankMap.get(ai.id) ?? 2);
        }
      }

      // Traffic & banana checks for AI (wider 42m lookahead, fallible)
      if (ai.spinTimer <= 0 && ai.waterTrapTimer <= 0 && (this.aiDodgeCooldown.get(ai.id) ?? 0) <= 0) {
        for (const t of this.traffic) {
          if (t.knockedOut || t.hitHandled) continue;
          const dzAhead = ai.z - t.z; // positive when traffic is ahead of AI
          if (dzAhead > 3 && dzAhead < 42 && Math.abs(t.x - ai.targetX) < 1.35) {
            this.aiDodgeCooldown.set(ai.id, 0.75);
            if (Math.random() < diffSpec.trafficDodgeChance) {
              const safeLanes = [0, 1, 2].filter(
                (l) =>
                  l !== ai.laneIndex &&
                  !this.traffic.some(
                    (ot) => !ot.knockedOut && Math.abs(ot.x - LANE_CENTERS[l]) < 1.2 && Math.abs(ot.z - t.z) < 22,
                  ),
              );
              if (safeLanes.length > 0) {
                ai.laneIndex = safeLanes[Math.floor(Math.random() * safeLanes.length)];
                ai.targetX = LANE_CENTERS[ai.laneIndex];
              }
            }
            break;
          }
        }
      }

      // AI takes boost pads on their lane
      for (const pad of this.boostPads) {
        const padDist = this.distanceM - pad.z;
        if (ai.y <= 0.3 && ai.turboTimer < 1.2 && Math.abs(pad.x - ai.x) < 1.35 && Math.abs(padDist - ai.distanceM) < 2.4) {
          ai.turboTimer = Math.max(ai.turboTimer, 1.4);
          this.emitBurst(pad.x, 0.4, pad.z, 0xa3e635, 6);
        }
      }

      // Periodic AI nitro burst
      const prevNitroCd = this.aiNitroCooldown.get(ai.id) ?? 8;
      if (ai.spinTimer <= 0 && ai.waterTrapTimer <= 0) {
        const nextNitroCd = prevNitroCd - dt;
        if (nextNitroCd <= 0) {
          const isHard = this.loadout.battleDifficulty === 'hard';
          const isNormal = this.loadout.battleDifficulty === 'normal';
          const burstSec = isHard ? 2.2 : isNormal ? 1.8 : 1.3;
          const resetCd = isHard ? 5.5 + Math.random() * 2.5 : isNormal ? 7.0 + Math.random() * 3.0 : 10.0 + Math.random() * 4.0;
          ai.turboTimer = Math.max(ai.turboTimer, burstSec);
          this.aiNitroCooldown.set(ai.id, resetCd);
          this.emitBurst(ai.x, 0.65, ai.z + 1.4, 0x38bdf8, 8);
        } else {
          this.aiNitroCooldown.set(ai.id, nextNitroCd);
        }
      }

      // Actual AI collision with road traffic
      for (const t of this.traffic) {
        if (t.knockedOut || t.hitHandled) continue;
        if (Math.abs(ai.z - t.z) < t.halfL + 1.45 && Math.abs(ai.x - t.x) < t.halfW + 0.68) {
          t.hitHandled = true;
          t.x += (t.x >= ai.x ? 1 : -1) * 2.8;
          if (ai.angelTimer <= 0) {
            ai.spinTimer = 1.05;
            ai.mistakeCount += 1;
            ai.speed = Math.max(18, ai.speed * 0.55);
            this.emitBurst(ai.x, 0.9, ai.z, 0xff5522, 12);
          }
        }
      }

      // AI target speed with difficulty nitro & tapered rubber-banding
      let desiredSpeed = playerBaseSpeed * diffSpec.speedFactor * ai.cruiseMult;
      const nearFinishTaper = this.distanceM >= targetDist - 180;
      if (!nearFinishTaper) {
        const gapToPlayer = ai.distanceM - this.distanceM;
        if (gapToPlayer > 55) desiredSpeed *= diffSpec.rubberBandAheadBrake;
        else if (gapToPlayer < -32) desiredSpeed *= diffSpec.rubberBandBehindBoost;
      }
      if (ai.turboTimer > 0) {
        desiredSpeed = Math.min(desiredSpeed * 1.28, playerBaseSpeed * 1.56);
      } else {
        desiredSpeed = Math.min(desiredSpeed, playerBaseSpeed * (diffSpec.speedFactor + 0.14));
      }

      if (ai.waterTrapTimer > 0) desiredSpeed *= 0.42;
      else if (ai.spinTimer > 0) desiredSpeed *= 0.54;

      ai.speed += (desiredSpeed - ai.speed) * Math.min(1, dt * 4.2);
      ai.distanceM += ai.speed * dt;
      ai.x += (ai.targetX - ai.x) * Math.min(1, dt * 11.5);
      ai.z = this.distanceM - ai.distanceM;

      // Gentle player-AI bumper rub (no crash-out)
      if (Math.abs(ai.z) < 3.0 && Math.abs(ai.x - this.playerX) < 1.55 && this.playerY < 1.0 && ai.y < 1.0) {
        const push = this.playerX <= ai.x ? -1 : 1;
        this.playerX = THREE.MathUtils.clamp(this.playerX + push * dt * 6, -PLAYER_X_LIMIT, PLAYER_X_LIMIT);
        ai.x = THREE.MathUtils.clamp(ai.x - push * dt * 6, -PLAYER_X_LIMIT, PLAYER_X_LIMIT);
        if (Math.random() < 0.25) {
          this.emitBurst((this.playerX + ai.x) * 0.5, 0.65, 0, 0xfef08a, 4);
        }
      }

      if (ai.distanceM >= targetDist && !ai.finished) {
        ai.finished = true;
        ai.finishTimeSec = Number(this.elapsedSec.toFixed(2));
        this.showBanner(`${ai.name} 已率先冲过终点!`, 'warn', 1.5);
      }
    }

    // 4. Hazards (banana peels)
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.z = this.distanceM - h.distanceM;

      if (h.active) {
        if (h.ownerId !== 'player' && this.playerY < 0.8 && Math.abs(h.x - this.playerX) < 1.35 && Math.abs(h.z) < 2.0) {
          h.active = false;
          this.applyHitToPlayer('banana', '香蕉皮陷阱');
        } else {
          for (const ai of this.aiRacers) {
            if (!ai.finished && ai.id !== h.ownerId && Math.abs(h.x - ai.x) < 1.35 && Math.abs(h.distanceM - ai.distanceM) < 2.0) {
              if (ai.y > 0.8) continue;
              if (Math.random() < diffSpec.bananaAvoidChance) {
                ai.laneIndex = Math.max(0, Math.min(2, ai.laneIndex + (ai.laneIndex === 2 ? -1 : 1)));
                ai.targetX = LANE_CENTERS[ai.laneIndex];
                continue;
              }
              h.active = false;
              ai.mistakeCount += 1;
              this.applyHitToAi(ai, 'banana', h.ownerId === 'player');
              break;
            }
          }
        }
      }

      if (!h.active || h.z > ROAD_BEHIND + 32 || h.distanceM < this.distanceM - 120) {
        this.scene.remove(h.mesh);
        this.disposeObjectHierarchy(h.mesh);
        this.hazards.splice(i, 1);
      }
    }

    // 5. Projectiles (homing missiles & water flies)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.lifeSec -= dt;
      p.distanceM += p.speed * dt;
      p.z = this.distanceM - p.distanceM;

      if (p.targetId === 'player') {
        p.x += (this.playerX - p.x) * Math.min(1, dt * 8.5);
        p.y = 0.95 + Math.sin(this.elapsedSec * 9) * 0.12;
        if (Math.abs(p.distanceM - this.distanceM) < 2.4 && Math.abs(p.x - this.playerX) < 1.65) {
          p.active = false;
          const attackerName = this.aiRacers.find((a) => a.id === p.attackerId)?.name ?? '对手';
          this.applyHitToPlayer(p.kind, attackerName);
        }
      } else {
        const targetAi = this.aiRacers.find((a) => a.id === p.targetId);
        if (targetAi && !targetAi.finished) {
          p.x += (targetAi.x - p.x) * Math.min(1, dt * 9.0);
          p.y = 0.95 + Math.sin(this.elapsedSec * 9) * 0.12;
          if (Math.abs(p.distanceM - targetAi.distanceM) < 2.5 && Math.abs(p.x - targetAi.x) < 1.75) {
            p.active = false;
            this.applyHitToAi(targetAi, p.kind, p.attackerId === 'player');
          }
        } else {
          p.active = false;
        }
      }

      if (!p.active || p.lifeSec <= 0 || p.z < -210 || p.z > ROAD_BEHIND + 40) {
        this.scene.remove(p.mesh);
        this.disposeObjectHierarchy(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // 6. Lightning VFX decay
    for (let i = this.lightningFx.length - 1; i >= 0; i--) {
      const fx = this.lightningFx[i];
      fx.life -= dt;
      if (fx.life <= 0) {
        this.scene.remove(fx.mesh);
        this.disposeObjectHierarchy(fx.mesh);
        this.lightningFx.splice(i, 1);
      }
    }

    // 7. Lock-on targeting reticle for missile / water_fly in slot 0
    const primaryItem = this.itemSlots[0];
    const lockedTarget =
      primaryItem === 'missile' || primaryItem === 'water_fly'
        ? this.findNearestAheadRival(this.distanceM)
        : null;
    this.lockedTargetRivalId = lockedTarget?.id ?? null;
    for (const ai of this.aiRacers) {
      ai.rig.targetReticleMesh.visible = ai.id === this.lockedTargetRivalId;
      if (ai.rig.targetReticleMesh.visible) {
        ai.rig.targetReticleMesh.rotation.y += dt * 4.2;
      }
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
      this.playerRig.shadowMesh.position.y = 0.025;
      this.playerRig.magnetRingMesh.position.y = 0.05;
      this.playerRig.magnetRingMesh.visible = this.loadout.carId === 'magnet';
      this.playerRig.shieldMesh.visible = this.carPerf.startShield;
      for (const wheel of this.playerRig.wheels) {
        wheel.rotation.x += this.playerRig.wheelSpinSign * ((12 * Math.max(dt, 1 / 60)) / 0.36);
      }
      for (const flame of this.playerRig.exhaustFlames) {
        flame.scale.set(0.6, 0.6, 0.3 * this.playerRig.flamePowerScale);
      }
    } else {
      this.playerRig.group.rotation.y = 0;
      const bob =
        this.playerY > 0.05 || this.speed < 2
          ? 0
          : Math.sin(this.frameCount * 0.35) * (boosting ? 0.032 : 0.016);
      this.playerRig.group.position.set(this.playerX, this.playerY + bob, 0);

      const targetRoll = THREE.MathUtils.clamp(-this.playerVx * 0.013, -0.16, 0.16);
      const targetYaw = THREE.MathUtils.clamp(-this.playerVx * 0.01, -0.12, 0.12);
      const targetPitch = this.playerY > 0.05 ? THREE.MathUtils.clamp(this.playerVy * 0.028, -0.22, 0.28) : 0;
      const smooth = Math.min(1, Math.max(dt, 1 / 60) * 12);
      this.playerRig.bodyGroup.rotation.z = THREE.MathUtils.lerp(this.playerRig.bodyGroup.rotation.z, targetRoll, smooth);
      if (this.playerStunTimer > 0) {
        this.playerRig.bodyGroup.rotation.y = this.playerSpinAngle;
      } else if (this.playerWaterTrapTimer > 0) {
        this.playerRig.bodyGroup.rotation.y = Math.sin(this.elapsedSec * 4) * 0.24;
      } else {
        this.playerRig.bodyGroup.rotation.y = THREE.MathUtils.lerp(this.playerRig.bodyGroup.rotation.y, targetYaw, smooth);
      }
      this.playerRig.bodyGroup.rotation.x = THREE.MathUtils.lerp(this.playerRig.bodyGroup.rotation.x, targetPitch, smooth);
      if (this.playerWaterBubbleMesh) {
        this.playerWaterBubbleMesh.visible = this.playerWaterTrapTimer > 0;
        if (this.playerWaterBubbleMesh.visible) {
          this.playerWaterBubbleMesh.rotation.y += dt * 1.8;
        }
      }

      if (!this.playerRig.shadowMesh.userData.baseScale) {
        this.playerRig.shadowMesh.userData.baseScale = {
          x: this.playerRig.shadowMesh.scale.x,
          z: this.playerRig.shadowMesh.scale.z,
        };
      }
      const baseShadow = this.playerRig.shadowMesh.userData.baseScale as { x: number; z: number };
      const shadowScale = Math.max(0.55, 1 - this.playerY * 0.1);
      this.playerRig.shadowMesh.position.y = 0.025 - this.playerY;
      this.playerRig.shadowMesh.scale.set(baseShadow.x * shadowScale, 1, baseShadow.z * shadowScale);

      this.playerRig.magnetRingMesh.visible = this.loadout.carId === 'magnet' || this.magnetTimer > 0;
      this.playerRig.magnetRingMesh.position.y = 0.05 - this.playerY;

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

      const showBubble = this.hasShield || this.ramTimer > 0 || this.playerAngelTimer > 0;
      this.playerRig.shieldMesh.visible = showBubble;
      if (showBubble) {
        const shieldMat = this.playerRig.shieldMesh.material as THREE.MeshBasicMaterial;
        shieldMat.color.setHex(
          this.playerAngelTimer > 0 ? 0x67e8f9 : this.ramTimer > 0 ? 0xfacc15 : 0x34d399,
        );
        shieldMat.opacity = this.playerAngelTimer > 0 || this.ramTimer > 0 ? 0.36 : 0.24;
        this.playerRig.shieldMesh.rotation.y += dt * (this.ramTimer > 0 || this.playerAngelTimer > 0 ? 3.2 : 1.4);
        const pulse = 1 + Math.sin(this.frameCount * 0.18) * 0.04;
        this.playerRig.shieldMesh.scale.setScalar(pulse);
      }

      if (this.ghostMesh && this.ghostReplay) {
        const visibleGhost = this.ghostCurrentZ < 10 && this.ghostCurrentZ > -165;
        this.ghostMesh.visible = visibleGhost;
        if (visibleGhost) {
          const { xOffset, yOffset } = this.getRoadWorldOffset(-this.ghostCurrentZ);
          const scale =
            this.ghostCurrentZ < -140
              ? THREE.MathUtils.clamp((this.ghostCurrentZ + 170) / 30, 0.01, 1)
              : 1;
          this.ghostMesh.position.set(
            this.ghostCurrentX + xOffset,
            this.ghostCurrentY + yOffset,
            this.ghostCurrentZ,
          );
          this.ghostMesh.scale.setScalar(scale);
          const lastChild = this.ghostMesh.children[this.ghostMesh.children.length - 1];
          if (lastChild) lastChild.rotation.y += dt * 2.5;
        }
      }
    }

    for (const t of this.traffic) {
      const { xOffset, yOffset } = this.getRoadWorldOffset(-t.z);
      const scale = t.z < -140 ? THREE.MathUtils.clamp((t.z + 170) / 30, 0.01, 1) : 1;
      t.mesh.position.set(t.x + xOffset, yOffset + (t.knockY ?? 0), t.z);
      t.mesh.scale.setScalar(scale);
    }

    for (const p of this.pickups) {
      const { xOffset, yOffset } = this.getRoadWorldOffset(-p.z);
      const scale = p.z < -140 ? THREE.MathUtils.clamp((p.z + 170) / 30, 0.01, 1) : 1;
      const hover = Math.sin(timeSec * 4 + p.spinOffset) * 0.14;
      p.mesh.position.set(p.x + xOffset, yOffset + p.y + hover, p.z);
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

    for (const ramp of this.jumpRamps) {
      const { xOffset, yOffset } = this.getRoadWorldOffset(-ramp.z);
      const scale = ramp.z < -140 ? THREE.MathUtils.clamp((ramp.z + 170) / 30, 0.01, 1) : 1;
      ramp.mesh.position.set(ramp.x + xOffset, yOffset, ramp.z);
      ramp.mesh.scale.setScalar(scale);
    }

    for (const dg of this.dualGates) {
      const { xOffset, yOffset } = this.getRoadWorldOffset(-dg.z);
      const scale = dg.z < -140 ? THREE.MathUtils.clamp((dg.z + 170) / 30, 0.01, 1) : 1;
      dg.mesh.position.set(xOffset, yOffset, dg.z);
      dg.mesh.scale.setScalar(scale);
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

    // Sync Battle Mode entities
    for (const ai of this.aiRacers) {
      const visibleAi = ai.z < 12 && ai.z > -168;
      ai.rig.group.visible = visibleAi;
      if (!visibleAi) continue;
      const { xOffset, yOffset } = this.getRoadWorldOffset(-ai.z);
      const scale = ai.z < -140 ? THREE.MathUtils.clamp((ai.z + 170) / 30, 0.01, 1) : 1;
      ai.rig.group.position.set(ai.x + xOffset, yOffset + ai.y, ai.z);
      ai.rig.group.scale.setScalar(scale);
      ai.rig.bodyGroup.rotation.y =
        ai.spinTimer > 0 ? ai.spinAngle : ai.waterTrapTimer > 0 ? Math.sin(timeSec * 4) * 0.22 : 0;
      ai.rig.shieldMesh.visible = ai.angelTimer > 0;
      if (ai.angelTimer > 0) {
        const sMat = ai.rig.shieldMesh.material as THREE.MeshBasicMaterial;
        sMat.color.setHex(0x67e8f9);
        ai.rig.shieldMesh.rotation.y += dt * 3;
      }
      ai.rig.waterBubbleMesh.visible = ai.waterTrapTimer > 0;
      if (ai.rig.waterBubbleMesh.visible) {
        ai.rig.waterBubbleMesh.rotation.y += dt * 1.8;
      }
      for (const w of ai.rig.wheels) {
        w.rotation.x += ai.rig.wheelSpinSign * ((ai.speed * Math.max(dt, 1 / 60)) / 0.36);
      }
      for (const f of ai.rig.exhaustFlames) {
        const isAiTurbo = ai.turboTimer > 0;
        f.scale.set(isAiTurbo ? 1.1 : 0.65, isAiTurbo ? 1.1 : 0.65, isAiTurbo ? 1.35 : 0.32);
      }
    }

    for (const box of this.itemBoxes) {
      const { xOffset, yOffset } = this.getRoadWorldOffset(-box.z);
      const scale = box.z < -140 ? THREE.MathUtils.clamp((box.z + 170) / 30, 0.01, 1) : 1;
      const hover = Math.sin(timeSec * 3.8 + box.spinOffset) * 0.16;
      box.mesh.position.set(box.x + xOffset, yOffset + hover, box.z);
      box.mesh.scale.setScalar(scale);
      if (box.mesh.children.length > 1) {
        box.mesh.children[1].rotation.y = timeSec * 2.8 + box.spinOffset;
        box.mesh.children[1].rotation.z = timeSec * 1.4;
      }
    }

    for (const h of this.hazards) {
      const visibleH = h.z < 12 && h.z > -165;
      h.mesh.visible = visibleH;
      if (!visibleH) continue;
      const { xOffset, yOffset } = this.getRoadWorldOffset(-h.z);
      h.mesh.position.set(h.x + xOffset, yOffset, h.z);
    }

    for (const p of this.projectiles) {
      const visibleP = p.z < 12 && p.z > -170;
      p.mesh.visible = visibleP;
      if (!visibleP) continue;
      const { xOffset, yOffset } = this.getRoadWorldOffset(-p.z);
      p.mesh.position.set(p.x + xOffset, yOffset + p.y, p.z);
      p.mesh.rotation.z += dt * 7;
    }

    for (const fx of this.lightningFx) {
      const targetPos =
        fx.targetId === 'player'
          ? { x: this.playerX, z: 0 }
          : (() => {
              const ai = this.aiRacers.find((a) => a.id === fx.targetId);
              return ai ? { x: ai.x, z: ai.z } : { x: 0, z: -20 };
            })();
      const { xOffset, yOffset } = this.getRoadWorldOffset(-targetPos.z);
      fx.mesh.position.set(targetPos.x + xOffset, yOffset, targetPos.z);
      fx.mesh.rotation.y += dt * 14;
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

    const targetDist = Math.max(1, this.mapSpec.targetDistanceM);
    const playerPaint = getPaintSpec(this.loadout.paintId);
    const battleRacers: BattleRacerHudDot[] =
      this.loadout.raceMode === 'battle'
        ? [
            {
              id: 'player',
              name: '你',
              progress: Math.max(0, Math.min(1, this.distanceM / targetDist)),
              colorCss: playerPaint.bodyCss,
              isPlayer: true,
              stunned: this.playerStunTimer > 0 || this.playerWaterTrapTimer > 0,
            },
            ...this.aiRacers.map((ai) => ({
              id: ai.id,
              name: ai.name,
              progress: Math.max(0, Math.min(1, ai.distanceM / targetDist)),
              colorCss: ai.badgeCss,
              isPlayer: false,
              stunned: ai.spinTimer > 0 || ai.waterTrapTimer > 0,
            })),
          ]
        : [];
    const lockedTargetName =
      this.lockedTargetRivalId !== null
        ? this.aiRacers.find((a) => a.id === this.lockedTargetRivalId)?.name ?? null
        : null;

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
      targetDistanceM:
        this.loadout.raceMode === 'time_trial' || this.loadout.raceMode === 'battle'
          ? this.mapSpec.targetDistanceM
          : null,
      timeLeftSec: this.timeLeftSec !== null ? Number(this.timeLeftSec.toFixed(1)) : null,
      elapsedSec: Number(this.elapsedSec.toFixed(1)),
      coinsCollected: this.coinsCollected,
      combo: this.combo,
      score: this.score,
      bannerText: this.bannerText,
      bannerKind: this.bannerKind,
      hitFlash: this.hitFlash,
      magnetSec: Number(this.magnetTimer.toFixed(1)),
      ramSec: Number(this.ramTimer.toFixed(1)),
      doubleCoinSec: Number(this.doubleCoinTimer.toFixed(1)),
      isAirborne: this.playerY > 0.35,
      ghostDeltaM: this.ghostDeltaM,
      battleDifficulty: this.loadout.battleDifficulty,
      battleRank: this.loadout.raceMode === 'battle' ? this.battleRank : null,
      battleTotalRacers: 1 + this.aiRacers.length,
      itemSlots: [...this.itemSlots] as [BattleItemKind | null, BattleItemKind | null],
      itemRouletteActive: this.itemRouletteTimer > 0,
      angelSec: Number(this.playerAngelTimer.toFixed(1)),
      turboSec: Number(this.playerTurboTimer.toFixed(1)),
      stunnedSec: Number(Math.max(this.playerStunTimer, this.playerWaterTrapTimer).toFixed(1)),
      incomingAlert: this.incomingAlert,
      lockedTargetName,
      battleRacers,
      battleCountdownValue:
        this.loadout.raceMode === 'battle'
          ? this.battleCountdownTimer > 0
            ? Math.ceil(this.battleCountdownTimer)
            : this.battleGoFlashTimer > 0
              ? 0
              : null
          : null,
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
