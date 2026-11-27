import * as THREE from 'three';
import { CHOICE_BUFF_META } from './catalog';
import { CarId, ChoiceBuffKind, MapId, MapThemeSpec, PickupKind, ROAD_WIDTH, TrafficKind } from './types';

export interface PlayerCarRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Object3D[];
  frontWheelPivots: THREE.Group[];
  exhaustFlames: THREE.Mesh[];
  shieldMesh: THREE.Mesh;
  shadowMesh: THREE.Mesh;
  magnetRingMesh: THREE.Mesh;
  flamePowerScale: number;
  wheelSpinSign: 1 | -1;
}

export interface RivalCarRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Object3D[];
  exhaustFlames: THREE.Mesh[];
  shieldMesh: THREE.Mesh;
  waterBubbleMesh: THREE.Mesh;
  targetReticleMesh: THREE.Group;
  badgeSprite: THREE.Sprite;
  wheelSpinSign: 1 | -1;
}

const WHEEL_GEOMETRY = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 16);
WHEEL_GEOMETRY.rotateZ(Math.PI / 2);
WHEEL_GEOMETRY.userData.shared = true;

const RIM_GEOMETRY = new THREE.CylinderGeometry(0.21, 0.21, 0.3, 12);
RIM_GEOMETRY.rotateZ(Math.PI / 2);
RIM_GEOMETRY.userData.shared = true;

const SHADOW_GEOMETRY = new THREE.PlaneGeometry(1, 1);
SHADOW_GEOMETRY.rotateX(-Math.PI / 2);
SHADOW_GEOMETRY.userData.shared = true;

const TIRE_MAT = new THREE.MeshStandardMaterial({
  color: 0x0b1220,
  roughness: 0.85,
  metalness: 0.1,
});
TIRE_MAT.userData.shared = true;

const RIM_MAT = new THREE.MeshStandardMaterial({
  color: 0xe2e8f0,
  roughness: 0.25,
  metalness: 0.85,
});
RIM_MAT.userData.shared = true;

const DARK_TRIM_MAT = new THREE.MeshStandardMaterial({
  color: 0x0b1220,
  roughness: 0.6,
  metalness: 0.35,
});
DARK_TRIM_MAT.userData.shared = true;

const CHROME_MAT = new THREE.MeshStandardMaterial({
  color: 0xe2e8f0,
  roughness: 0.18,
  metalness: 0.9,
});
CHROME_MAT.userData.shared = true;

const GLASS_MAT = new THREE.MeshStandardMaterial({
  color: 0x0f172a,
  roughness: 0.15,
  metalness: 0.8,
});
GLASS_MAT.userData.shared = true;

const TAILLIGHT_MAT = new THREE.MeshBasicMaterial({ color: 0xff2a6d });
TAILLIGHT_MAT.userData.shared = true;
const HEADLIGHT_MAT = new THREE.MeshBasicMaterial({ color: 0xfef08a });
HEADLIGHT_MAT.userData.shared = true;

const SHADOW_MAT = new THREE.MeshBasicMaterial({
  color: 0x020617,
  transparent: true,
  opacity: 0.45,
  depthWrite: false,
});
SHADOW_MAT.userData.shared = true;

function createWheel(scale = 1, widthScale = 1, rimMat: THREE.Material = RIM_MAT): THREE.Group {
  const wheel = new THREE.Group();
  const tire = new THREE.Mesh(WHEEL_GEOMETRY, TIRE_MAT);
  const rim = new THREE.Mesh(RIM_GEOMETRY, rimMat);
  wheel.add(tire, rim);
  wheel.scale.set(scale * widthScale, scale, scale);
  return wheel;
}

export function createContactShadow(width: number, length: number): THREE.Mesh {
  const shadow = new THREE.Mesh(SHADOW_GEOMETRY, SHADOW_MAT);
  shadow.scale.set(width, 1, length);
  shadow.position.y = 0.025;
  return shadow;
}

const MAGNET_RING_GEO = new THREE.TorusGeometry(1.72, 0.045, 8, 32);
MAGNET_RING_GEO.userData.shared = true;

export function createMagnetRingMesh(): THREE.Mesh {
  const ring = new THREE.Mesh(
    MAGNET_RING_GEO,
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.5,
    }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.05;
  ring.visible = false;
  return ring;
}

const TURN_SIGNAL_GEO = new THREE.SphereGeometry(0.17, 10, 8);
TURN_SIGNAL_GEO.userData.shared = true;
const TURN_SIGNAL_MAT = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
TURN_SIGNAL_MAT.userData.shared = true;

export function attachTrafficTurnSignals(
  group: THREE.Group,
  rearZ: number,
  halfWidth: number,
): { left: THREE.Mesh; right: THREE.Mesh } {
  const left = new THREE.Mesh(TURN_SIGNAL_GEO, TURN_SIGNAL_MAT);
  left.name = 'signal-left';
  left.position.set(-halfWidth, 0.72, rearZ);
  left.visible = false;

  const right = new THREE.Mesh(TURN_SIGNAL_GEO, TURN_SIGNAL_MAT);
  right.name = 'signal-right';
  right.position.set(halfWidth, 0.72, rearZ);
  right.visible = false;

  group.add(left, right);
  return { left, right };
}

export function createRoadTexture(theme: MapThemeSpec): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = theme.asphaltCss;
  ctx.fillRect(0, 0, 512, 512);

  const dividerOffset = (1.25 / ROAD_WIDTH) * 512;
  const leftDividerX = Math.round(256 - dividerOffset);
  const rightDividerX = Math.round(256 + dividerOffset);

  if (theme.roadSurfaceStyle === 'ice') {
    // Rich sapphire-ice bands + crisp angular frost cracks
    for (let x = 0; x < 512; x += 32) {
      ctx.fillStyle = (x / 32) % 2 === 0 ? 'rgba(125, 211, 252, 0.09)' : 'rgba(14, 165, 233, 0.05)';
      ctx.fillRect(x, 0, 18, 512);
    }
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.34)';
    ctx.lineWidth = 3;
    for (let y = 20; y < 512; y += 96) {
      ctx.beginPath();
      ctx.moveTo(46, y);
      ctx.lineTo(148, y + 28);
      ctx.lineTo(120, y + 58);
      ctx.lineTo(240, y + 72);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(466, y + 18);
      ctx.lineTo(360, y + 48);
      ctx.lineTo(395, y + 80);
      ctx.lineTo(295, y + 92);
      ctx.stroke();
    }

    // Pale ice shoulders
    ctx.fillStyle = '#E0F2FE';
    ctx.fillRect(10, 0, 16, 512);
    ctx.fillRect(512 - 26, 0, 16, 512);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(26, 0, 8, 512);
    ctx.fillRect(512 - 34, 0, 8, 512);

    ctx.fillStyle = '#BAE6FD';
    for (let y = 24; y < 512; y += 128) {
      ctx.fillRect(leftDividerX - 6, y, 12, 74);
      ctx.fillRect(rightDividerX - 6, y, 12, 74);
    }
  } else if (theme.roadSurfaceStyle === 'magma') {
    // Volcanic bridge steel seams + glowing molten orange-gold lava veins
    for (let y = 0; y < 512; y += 64) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.fillRect(34, y, 444, 6);
    }

    const drawLavaVein = (baseX: number) => {
      ctx.strokeStyle = '#EA580C';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(baseX, 0);
      ctx.lineTo(baseX - 10, 128);
      ctx.lineTo(baseX + 12, 256);
      ctx.lineTo(baseX - 8, 384);
      ctx.lineTo(baseX, 512);
      ctx.stroke();

      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(baseX, 0);
      ctx.lineTo(baseX - 10, 128);
      ctx.lineTo(baseX + 12, 256);
      ctx.lineTo(baseX - 8, 384);
      ctx.lineTo(baseX, 512);
      ctx.stroke();
    };
    drawLavaVein(66);
    drawLavaVein(446);

    ctx.fillStyle = '#FB923C';
    ctx.fillRect(10, 0, 14, 512);
    ctx.fillRect(512 - 24, 0, 14, 512);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(24, 0, 6, 512);
    ctx.fillRect(512 - 30, 0, 6, 512);

    ctx.fillStyle = '#FDE047';
    for (let y = 24; y < 512; y += 128) {
      ctx.fillRect(leftDividerX - 6, y, 12, 74);
      ctx.fillRect(rightDividerX - 6, y, 12, 74);
    }
  } else if (theme.roadSurfaceStyle === 'rainbow') {
    // Starfield twilight deck + full-spectrum rainbow edge ribbons + glowing prism dividers
    const gradL = ctx.createLinearGradient(0, 0, 0, 512);
    gradL.addColorStop(0, '#FF3B5C');
    gradL.addColorStop(0.2, '#F59E0B');
    gradL.addColorStop(0.4, '#FACC15');
    gradL.addColorStop(0.6, '#22C55E');
    gradL.addColorStop(0.8, '#22D3EE');
    gradL.addColorStop(1, '#FF3B5C');

    ctx.fillStyle = gradL;
    ctx.fillRect(10, 0, 22, 512);
    ctx.fillRect(512 - 32, 0, 22, 512);

    // Subtle prism center sheen & twinkling starlight flecks
    ctx.fillStyle = 'rgba(192, 132, 252, 0.08)';
    ctx.fillRect(160, 0, 192, 512);

    for (let i = 0; i < 42; i++) {
      const sx = 44 + ((i * 97) % 424);
      const sy = (i * 61) % 512;
      ctx.fillStyle = i % 3 === 0 ? '#FEF08A' : i % 3 === 1 ? '#F0ABFC' : '#67E8F9';
      ctx.fillRect(sx, sy, 4, 4);
    }

    ctx.fillStyle = '#F5D0FE';
    for (let y = 24; y < 512; y += 128) {
      ctx.fillRect(leftDividerX - 6, y, 12, 74);
      ctx.fillRect(rightDividerX - 6, y, 12, 74);
    }
  } else {
    // 'neon': Carbon grid + glowing cyan center forward chevrons
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.09)';
    ctx.lineWidth = 2;
    for (let x = 32; x < 512; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }
    for (let y = 0; y < 512; y += 64) {
      ctx.beginPath();
      ctx.moveTo(32, y);
      ctx.lineTo(480, y);
      ctx.stroke();
    }

    // Center lane subtle neon forward chevrons
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.25)';
    ctx.lineWidth = 5;
    for (let y = 64; y < 512; y += 170) {
      ctx.beginPath();
      ctx.moveTo(222, y + 26);
      ctx.lineTo(256, y);
      ctx.lineTo(290, y + 26);
      ctx.stroke();
    }

    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(10, 0, 14, 512);
    ctx.fillRect(512 - 24, 0, 14, 512);
    ctx.fillStyle = theme.shoulderCss;
    ctx.fillRect(24, 0, 7, 512);
    ctx.fillRect(512 - 31, 0, 7, 512);

    ctx.fillStyle = '#F8FAFC';
    for (let y = 24; y < 512; y += 128) {
      ctx.fillRect(leftDividerX - 6, y, 12, 74);
      ctx.fillRect(rightDividerX - 6, y, 12, 74);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function createCurbTexture(theme: MapThemeSpec): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = theme.curbACss;
  ctx.fillRect(0, 0, 64, 128);
  ctx.fillStyle = theme.curbBCss;
  ctx.fillRect(0, 128, 64, 128);

  ctx.fillStyle = '#0B1220';
  ctx.fillRect(0, 0, 6, 256);
  ctx.fillRect(58, 0, 6, 256);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function createRoadsidePropMesh(mapId: MapId, side: -1 | 1): THREE.Group {
  const group = new THREE.Group();
  const inward = -side;

  if (mapId === 'arctic_ice') {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.8, 0.4, 6),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 }),
    );
    base.position.y = 0.2;

    const iceMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0284c7,
      emissiveIntensity: 0.5,
      roughness: 0.15,
      metalness: 0.2,
    });
    const tipMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });

    const spireMain = new THREE.Mesh(new THREE.ConeGeometry(0.45, 3.2, 5), iceMat);
    spireMain.position.set(0, 1.75, 0);
    spireMain.rotation.z = side * -0.14;

    const spireSide = new THREE.Mesh(new THREE.ConeGeometry(0.32, 2.1, 5), tipMat);
    spireSide.position.set(side * 0.36, 1.1, 0.22);
    spireSide.rotation.z = side * -0.35;

    const spireInner = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.85, 5), iceMat);
    spireInner.position.set(inward * 0.24, 1.0, -0.2);
    spireInner.rotation.z = side * 0.12;

    group.add(base, spireMain, spireSide, spireInner);
    return group;
  }

  if (mapId === 'magma_bridge') {
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.55,
      metalness: 0.65,
    });
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.48, 3.1, 0.48), steelMat);
    pillar.position.y = 1.55;

    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.32, 0.42, 6), DARK_TRIM_MAT);
    bowl.position.y = 3.22;

    const lavaCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.46, 0),
      new THREE.MeshBasicMaterial({ color: 0xfb923c }),
    );
    lavaCore.position.y = 3.68;

    const lavaTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.26, 0.72, 6),
      new THREE.MeshBasicMaterial({ color: 0xfef08a }),
    );
    lavaTip.position.y = 4.18;

    group.add(pillar, bowl, lavaCore, lavaTip);
    return group;
  }

  if (mapId === 'rainbow_sky') {
    const pylon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.32, 3.5, 8),
      new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.3, metalness: 0.6 }),
    );
    pylon.position.y = 1.75;

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.65, 0.09, 8, 22),
      new THREE.MeshBasicMaterial({ color: 0xe879f9 }),
    );
    halo.position.y = 3.95;

    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshBasicMaterial({ color: 0xfef08a }),
    );
    star.position.y = 3.95;

    group.add(pylon, halo, star);
    return group;
  }

  // 'neon_highway': Sleek cyber streetlight tower
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.4,
    metalness: 0.6,
  });
  const pole = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.3, 0.24), poleMat);
  pole.position.y = 2.15;

  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.18, 0.24), poleMat);
  arm.position.set(inward * 0.48, 4.2, 0);

  const lamp = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 0.14, 0.28),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee }),
  );
  lamp.position.set(inward * 0.62, 4.05, 0);

  const accent = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 1.3, 0.28),
    new THREE.MeshBasicMaterial({ color: 0x06b6d4 }),
  );
  accent.position.y = 1.4;

  group.add(pole, arm, lamp, accent);
  return group;
}

export function createPlayerCar(
  carId: CarId,
  bodyHex: number,
  accentHex: number,
  engineLevel: number,
): PlayerCarRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyHex,
    emissive: bodyHex,
    emissiveIntensity: 0.14,
    roughness: 0.24,
    metalness: 0.28,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.22,
    roughness: 0.22,
    metalness: 0.42,
  });
  const paintRimMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.25,
    metalness: 0.65,
  });

  const wheels: THREE.Object3D[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  const exhaustFlames: THREE.Mesh[] = [];

  const flameGeo = new THREE.ConeGeometry(0.18, 0.95, 10);
  flameGeo.rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, 0.48);

  const addFlames = (positions: Array<[number, number, number]>) => {
    for (const [x, y, z] of positions) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.92,
      });
      const flame = new THREE.Mesh(flameGeo, mat);
      flame.position.set(x, y, z);
      flame.scale.set(0.7, 0.7, 0.35);
      bodyGroup.add(flame);
      exhaustFlames.push(flame);
    }
  };

  let wheelPositions: Array<{ x: number; y: number; z: number; front: boolean; scale?: number; widthScale?: number }>;

  if (carId === 'f1') {
    // Open-wheel Formula 1 racer: long needle nose, wide slicks on suspension arms, driver helmet, shark fin, double rear wing
    group.add(createContactShadow(2.55, 5.1));

    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.12, 4.35), DARK_TRIM_MAT);
    floor.position.set(0, 0.22, 0.05);

    const fuselage = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.38, 3.25), bodyMat);
    fuselage.position.set(0, 0.48, 0.22);

    const needleNose = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 1.75), bodyMat);
    needleNose.position.set(0, 0.41, -1.85);
    needleNose.rotation.x = 0.08;

    const noseStripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.25, 1.7), accentMat);
    noseStripe.position.set(0, 0.43, -1.85);
    noseStripe.rotation.x = 0.08;

    // Wide front downforce wing
    const frontWing = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.08, 0.52), bodyMat);
    frontWing.position.set(0, 0.22, -2.42);
    const fwFlap = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.06, 0.22), accentMat);
    fwFlap.position.set(0, 0.28, -2.28);
    const fwEndL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.26, 0.58), bodyMat);
    fwEndL.position.set(-1.18, 0.3, -2.42);
    const fwEndR = fwEndL.clone();
    fwEndR.position.x = 1.18;

    // Painted sculpted sidepods
    const sidepodL = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 1.85), bodyMat);
    sidepodL.position.set(-0.62, 0.46, 0.22);
    const sidepodR = sidepodL.clone();
    sidepodR.position.x = 0.62;
    const podTrimL = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.1, 1.7), accentMat);
    podTrimL.position.set(-0.63, 0.61, 0.24);
    const podTrimR = podTrimL.clone();
    podTrimR.position.x = 0.63;

    // Visible horizontal suspension wishbone arms holding open wheels
    const wishboneF = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.08, 0.16), DARK_TRIM_MAT);
    wishboneF.position.set(0, 0.38, -1.65);
    const wishboneR = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.09, 0.2), DARK_TRIM_MAT);
    wishboneR.position.set(0, 0.42, 1.48);

    // Open cockpit + driver helmet
    const haloBar = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.1, 0.72), DARK_TRIM_MAT);
    haloBar.position.set(0, 0.72, -0.15);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), accentMat);
    helmet.position.set(0, 0.78, 0.02);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.22), GLASS_MAT);
    visor.position.set(0, 0.8, -0.14);

    // Tall shark-fin dorsal engine cover
    const sharkFin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 1.28), bodyMat);
    sharkFin.position.set(0, 0.9, 0.98);
    const finIntake = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.36, 0.56), accentMat);
    finIntake.position.set(0, 0.86, 0.55);

    // High double-plane rear wing with full painted endplates
    const rwPost = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.62, 0.38), DARK_TRIM_MAT);
    rwPost.position.set(0, 0.82, 1.98);
    const rwLower = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.08, 0.36), bodyMat);
    rwLower.position.set(0, 1.02, 2.02);
    const rwUpper = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.09, 0.42), accentMat);
    rwUpper.position.set(0, 1.24, 2.08);
    const rwEndL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.58, 0.56), bodyMat);
    rwEndL.position.set(-1.02, 1.08, 2.04);
    const rwEndR = rwEndL.clone();
    rwEndR.position.x = 1.02;

    const rainLight = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.1), TAILLIGHT_MAT);
    rainLight.position.set(0, 0.52, 2.04);

    bodyGroup.add(
      floor,
      fuselage,
      needleNose,
      noseStripe,
      frontWing,
      fwFlap,
      fwEndL,
      fwEndR,
      sidepodL,
      sidepodR,
      podTrimL,
      podTrimR,
      wishboneF,
      wishboneR,
      haloBar,
      helmet,
      visor,
      sharkFin,
      finIntake,
      rwPost,
      rwLower,
      rwUpper,
      rwEndL,
      rwEndR,
      rainLight,
    );

    addFlames([
      [-0.24, 0.44, 2.06],
      [0, 0.48, 2.08],
      [0.24, 0.44, 2.06],
    ]);

    wheelPositions = [
      { x: -1.12, y: 0.38, z: -1.65, front: true, scale: 1.06, widthScale: 1.45 },
      { x: 1.12, y: 0.38, z: -1.65, front: true, scale: 1.06, widthScale: 1.45 },
      { x: -1.16, y: 0.43, z: 1.48, front: false, scale: 1.18, widthScale: 1.58 },
      { x: 1.16, y: 0.43, z: 1.48, front: false, scale: 1.18, widthScale: 1.58 },
    ];
  } else if (carId === 'mammoth') {
    // Massive lifted armored monster SUV: giant chunky tires, rally roof floodlights, vertical exhaust stacks, spare wheel
    group.add(createContactShadow(2.7, 4.7));

    const underframe = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.38, 4.15), DARK_TRIM_MAT);
    underframe.position.set(0, 0.62, 0);

    // Painted heavy monster SUV body & tall fender flares
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.72, 4.18), bodyMat);
    body.position.set(0, 1.12, 0);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.24, 1.38), bodyMat);
    hood.position.set(0, 1.46, -1.32);

    const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 3.85), accentMat);
    sideStripe.position.set(0, 1.08, 0);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.56, 2.28), GLASS_MAT);
    cabin.position.set(0, 1.72, 0.16);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.18, 2.18), bodyMat);
    roof.position.set(0, 2.06, 0.16);

    // Roof rack + 4 glowing yellow rally floodlights
    const rack = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.1, 1.85), DARK_TRIM_MAT);
    rack.position.set(0, 2.18, 0.22);
    for (const lx of [-0.54, -0.18, 0.18, 0.54]) {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.14, 10), HEADLIGHT_MAT);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(lx, 2.24, -0.68);
      bodyGroup.add(pod);
    }

    // Heavy front bullbar
    const bullbar = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.44, 0.26), DARK_TRIM_MAT);
    bullbar.position.set(0, 0.9, -2.18);

    // Twin tall vertical chrome exhaust stacks behind cab
    const stackL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.35, 10), CHROME_MAT);
    stackL.position.set(-0.92, 1.82, 1.24);
    const stackR = stackL.clone();
    stackR.position.x = 0.92;

    // Oversized rear-mounted spare wheel
    const spareTire = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.3, 14), TIRE_MAT);
    spareTire.rotation.x = Math.PI / 2;
    spareTire.position.set(0, 1.24, 2.16);
    const spareHub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.32, 12), paintRimMat);
    spareHub.rotation.x = Math.PI / 2;
    spareHub.position.set(0, 1.24, 2.16);

    const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.1), TAILLIGHT_MAT);
    tailL.position.set(-0.76, 1.18, 2.12);
    const tailR = tailL.clone();
    tailR.position.x = 0.76;
    const headL = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.1), HEADLIGHT_MAT);
    headL.position.set(-0.72, 1.14, -2.11);
    const headR = headL.clone();
    headR.position.x = 0.72;

    bodyGroup.add(
      underframe,
      body,
      hood,
      sideStripe,
      cabin,
      roof,
      rack,
      bullbar,
      stackL,
      stackR,
      spareTire,
      spareHub,
      tailL,
      tailR,
      headL,
      headR,
    );

    addFlames([
      [-0.45, 0.65, 2.14],
      [0.45, 0.65, 2.14],
    ]);

    wheelPositions = [
      { x: -1.16, y: 0.53, z: -1.32, front: true, scale: 1.48, widthScale: 1.38 },
      { x: 1.16, y: 0.53, z: -1.32, front: true, scale: 1.48, widthScale: 1.38 },
      { x: -1.16, y: 0.53, z: 1.34, front: false, scale: 1.48, widthScale: 1.38 },
      { x: 1.16, y: 0.53, z: 1.34, front: false, scale: 1.48, widthScale: 1.38 },
    ];
  } else if (carId === 'magnet') {
    // Futuristic cyber wedge interceptor: forward magnetic fork prongs, glowing rear plasma core, ground collector ring
    group.add(createContactShadow(2.45, 4.6));

    const plasmaMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const groundRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.75, 0.05, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.55 }),
    );
    groundRing.rotation.x = Math.PI / 2;
    groundRing.position.y = 0.06;
    group.add(groundRing);

    const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.22, 4.1), DARK_TRIM_MAT);
    skirt.position.set(0, 0.34, 0);

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.38, 3.85), bodyMat);
    body.position.set(0, 0.58, 0.08);

    const wedgeNose = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.24, 1.45), bodyMat);
    wedgeNose.position.set(0, 0.56, -1.25);
    wedgeNose.rotation.x = 0.16;

    // Twin forward magnetic fork prongs
    for (const sx of [-0.66, 0.66]) {
      const prongBase = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.85), bodyMat);
      prongBase.position.set(sx, 0.44, -2.18);
      const prongTip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.34), plasmaMat);
      prongTip.position.set(sx, 0.44, -2.68);
      bodyGroup.add(prongBase, prongTip);
    }

    // Glowing side magnetic induction rails
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 2.55), plasmaMat);
    railL.position.set(-1.04, 0.56, 0.1);
    const railR = railL.clone();
    railR.position.x = 1.04;

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.38, 1.65), GLASS_MAT);
    canopy.position.set(0, 0.9, -0.05);
    const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 1.4), accentMat);
    roofTrim.position.set(0, 1.12, 0.02);

    // Exposed glowing cyan plasma core dome on rear deck
    const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.08, 8, 18), DARK_TRIM_MAT);
    coreRing.rotation.x = Math.PI / 2;
    coreRing.position.set(0, 0.82, 1.24);
    const coreSphere = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), plasmaMat);
    coreSphere.position.set(0, 0.88, 1.24);

    // Swept-back jet twin tail fins
    const finL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.54, 1.05), bodyMat);
    finL.position.set(-0.78, 0.96, 1.48);
    finL.rotation.z = 0.32;
    const finR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.54, 1.05), bodyMat);
    finR.position.set(0.78, 0.96, 1.48);
    finR.rotation.z = -0.32;

    const finTrimL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 1.0), accentMat);
    finTrimL.position.set(-0.86, 1.2, 1.48);
    finTrimL.rotation.z = 0.32;
    const finTrimR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 1.0), accentMat);
    finTrimR.position.set(0.86, 1.2, 1.48);
    finTrimR.rotation.z = -0.32;

    const rearBar = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.14, 0.1), TAILLIGHT_MAT);
    rearBar.position.set(0, 0.62, 2.0);
    const headL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 0.1), HEADLIGHT_MAT);
    headL.position.set(-0.5, 0.5, -1.96);
    const headR = headL.clone();
    headR.position.x = 0.5;

    bodyGroup.add(
      skirt,
      body,
      wedgeNose,
      railL,
      railR,
      canopy,
      roofTrim,
      coreRing,
      coreSphere,
      finL,
      finR,
      finTrimL,
      finTrimR,
      rearBar,
      headL,
      headR,
    );

    addFlames([
      [-0.38, 0.4, 2.02],
      [0.38, 0.4, 2.02],
    ]);

    wheelPositions = [
      { x: -1.0, y: 0.36, z: -1.22, front: true, scale: 1.02, widthScale: 1.1 },
      { x: 1.0, y: 0.36, z: -1.22, front: true, scale: 1.02, widthScale: 1.1 },
      { x: -1.0, y: 0.36, z: 1.24, front: false, scale: 1.05, widthScale: 1.15 },
      { x: 1.0, y: 0.36, z: 1.24, front: false, scale: 1.05, widthScale: 1.15 },
    ];
  } else {
    group.add(createContactShadow(2.35, 4.4));

    const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.22, 4.08), DARK_TRIM_MAT);
    skirt.position.set(0, 0.34, 0);

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.44, 3.92), bodyMat);
    chassis.position.set(0, 0.62, 0.04);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.24, 1.4), bodyMat);
    hood.position.set(0, 0.72, -1.22);
    hood.rotation.x = 0.14;

    // Twin racing stripes across hood, roof & rear deck
    for (const sx of [-0.26, 0.26]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.48, 3.78), accentMat);
      stripe.position.set(sx, 0.64, 0.02);
      const roofStripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 1.12), accentMat);
      roofStripe.position.set(sx, 1.23, 0.18);
      bodyGroup.add(stripe, roofStripe);
    }

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.44, 1.7), GLASS_MAT);
    cabin.position.set(0, 0.98, 0.12);
    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.1, 1.12), bodyMat);
    roofCap.position.set(0, 1.21, 0.18);

    // GT Spoiler wing with painted endplates
    const wingPostL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.22), DARK_TRIM_MAT);
    wingPostL.position.set(-0.58, 0.94, 1.66);
    const wingPostR = wingPostL.clone();
    wingPostR.position.x = 0.58;
    const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.09, 0.42), accentMat);
    wingBlade.position.set(0, 1.12, 1.7);
    const wingEndL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.48), bodyMat);
    wingEndL.position.set(-0.96, 1.1, 1.7);
    const wingEndR = wingEndL.clone();
    wingEndR.position.x = 0.96;

    // Twin round turbine taillights
    for (const tx of [-0.66, -0.4, 0.4, 0.66]) {
      const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 12), TAILLIGHT_MAT);
      tail.rotation.x = Math.PI / 2;
      tail.position.set(tx, 0.68, 1.98);
      bodyGroup.add(tail);
    }

    const headL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.08), HEADLIGHT_MAT);
    headL.position.set(-0.62, 0.58, -1.93);
    const headR = headL.clone();
    headR.position.x = 0.62;

    bodyGroup.add(
      skirt,
      chassis,
      hood,
      cabin,
      roofCap,
      wingPostL,
      wingPostR,
      wingBlade,
      wingEndL,
      wingEndR,
      headL,
      headR,
    );

    addFlames([
      [-0.36, 0.42, 2.0],
      [0.36, 0.42, 2.0],
    ]);

    wheelPositions = [
      { x: -0.98, y: 0.36, z: -1.18, front: true },
      { x: 0.98, y: 0.36, z: -1.18, front: true },
      { x: -0.98, y: 0.36, z: 1.2, front: false },
      { x: 0.98, y: 0.36, z: 1.2, front: false },
    ];
  }

  for (const wp of wheelPositions) {
    const wheel = createWheel(wp.scale ?? 1, wp.widthScale ?? 1, paintRimMat);
    if (wp.front) {
      const pivot = new THREE.Group();
      pivot.position.set(wp.x, wp.y, wp.z);
      pivot.add(wheel);
      group.add(pivot);
      frontWheelPivots.push(pivot);
    } else {
      wheel.position.set(wp.x, wp.y, wp.z);
      group.add(wheel);
    }
    wheels.push(wheel);
  }

  let shadowMesh: THREE.Mesh | null = null;
  for (const child of group.children) {
    if (child instanceof THREE.Mesh && child.geometry === SHADOW_GEOMETRY) {
      shadowMesh = child;
      break;
    }
  }
  if (!shadowMesh) {
    shadowMesh = createContactShadow(2.4, 4.5);
    group.add(shadowMesh);
  }

  let magnetRingMesh: THREE.Mesh | null = null;
  for (const child of group.children) {
    if (child instanceof THREE.Mesh && child.geometry instanceof THREE.TorusGeometry && child.position.y < 0.1) {
      magnetRingMesh = child;
      break;
    }
  }
  if (!magnetRingMesh) {
    magnetRingMesh = createMagnetRingMesh();
    magnetRingMesh.visible = carId === 'magnet';
    group.add(magnetRingMesh);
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
  shieldMesh.position.set(0, 0.92, 0);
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
    wheelSpinSign: -1,
  };
}

let chevronTextureCache: THREE.CanvasTexture | null = null;
function getHazardChevronTexture(): THREE.CanvasTexture {
  if (chevronTextureCache) return chevronTextureCache;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FACC15';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#0B1220';
  for (let x = -128; x < 320; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 24, 0);
    ctx.lineTo(x + 88, 128);
    ctx.lineTo(x + 64, 128);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  chevronTextureCache = tex;
  return tex;
}

export function createTrafficMesh(kind: TrafficKind, variantSeed = 0): THREE.Group {
  const group = new THREE.Group();

  if (kind === 'barrier') {
    group.add(createContactShadow(2.2, 0.95));
    const legGeo = new THREE.BoxGeometry(0.18, 0.72, 0.55);
    const legL = new THREE.Mesh(legGeo, DARK_TRIM_MAT);
    legL.position.set(-0.78, 0.36, 0);
    const legR = legL.clone();
    legR.position.x = 0.78;

    const beamMat = new THREE.MeshStandardMaterial({
      map: getHazardChevronTexture(),
      roughness: 0.4,
      metalness: 0.15,
    });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.46, 0.32), beamMat);
    beam.position.set(0, 0.64, 0);

    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    const beaconL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.18, 10), beaconMat);
    beaconL.position.set(-0.72, 0.96, 0);
    const beaconR = beaconL.clone();
    beaconR.position.x = 0.72;

    group.add(legL, legR, beam, beaconL, beaconR);
    return group;
  }

  if (kind === 'truck') {
    group.add(createContactShadow(2.35, 6.4));
    const cabMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.35,
      metalness: 0.25,
    });
    const trailerMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.45,
      metalness: 0.1,
    });
    const rearMat = new THREE.MeshStandardMaterial({
      map: getHazardChevronTexture(),
      roughness: 0.4,
    });

    const underframe = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.35, 5.95), DARK_TRIM_MAT);
    underframe.position.set(0, 0.44, 0);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.92, 1.55, 1.55), cabMat);
    cab.position.set(0, 1.28, -2.18);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.55, 0.1), GLASS_MAT);
    windshield.position.set(0, 1.52, -2.93);

    const trailer = new THREE.Mesh(new THREE.BoxGeometry(2.08, 1.95, 4.18), trailerMat);
    trailer.position.set(0, 1.58, 0.85);
    const rearStripe = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.48, 0.08), rearMat);
    rearStripe.position.set(0, 0.94, 2.95);

    const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), TAILLIGHT_MAT);
    tailL.position.set(-0.74, 0.58, 2.96);
    const tailR = tailL.clone();
    tailR.position.x = 0.74;

    group.add(underframe, cab, windshield, trailer, rearStripe, tailL, tailR);

    for (const z of [-2.2, 0.2, 2.1]) {
      const wL = createWheel(1.08);
      wL.position.set(-0.98, 0.39, z);
      const wR = createWheel(1.08);
      wR.position.set(0.98, 0.39, z);
      group.add(wL, wR);
    }
    return group;
  }

  if (kind === 'suv') {
    group.add(createContactShadow(2.15, 4.4));
    const color = variantSeed % 2 === 0 ? 0x10b981 : 0xec4899;
    const bodyMat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.32,
      metalness: 0.28,
    });

    const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.28, 4.1), DARK_TRIM_MAT);
    skirt.position.set(0, 0.38, 0);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.65, 3.95), bodyMat);
    body.position.set(0, 0.8, 0);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.56, 2.35), GLASS_MAT);
    cabin.position.set(0, 1.34, 0.25);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 2.15), bodyMat);
    roof.position.set(0, 1.66, 0.28);

    const rackL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.75), DARK_TRIM_MAT);
    rackL.position.set(-0.56, 1.75, 0.3);
    const rackR = rackL.clone();
    rackR.position.x = 0.56;

    const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.08), TAILLIGHT_MAT);
    tailL.position.set(-0.58, 0.84, 1.99);
    const tailR = tailL.clone();
    tailR.position.x = 0.58;

    group.add(skirt, body, cabin, roof, rackL, rackR, tailL, tailR);
    attachTrafficTurnSignals(group, 1.98, 0.88);
    for (const z of [-1.2, 1.25]) {
      const wL = createWheel(1.02);
      wL.position.set(-0.92, 0.37, z);
      const wR = createWheel(1.02);
      wR.position.set(0.92, 0.37, z);
      group.add(wL, wR);
    }
    return group;
  }

  // 'sedan'
  group.add(createContactShadow(2.05, 4.05));
  const sedanColor = variantSeed % 2 === 0 ? 0xff6b35 : 0x8b5cf6;
  const bodyMat = new THREE.MeshStandardMaterial({
    color: sedanColor,
    roughness: 0.3,
    metalness: 0.3,
  });

  const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.24, 3.72), DARK_TRIM_MAT);
  skirt.position.set(0, 0.35, 0);
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.48, 3.62), bodyMat);
  body.position.set(0, 0.68, 0);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.45, 1.72), GLASS_MAT);
  cabin.position.set(0, 1.08, 0.14);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.09, 1.2), bodyMat);
  roof.position.set(0, 1.32, 0.18);

  const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.08), TAILLIGHT_MAT);
  tailL.position.set(-0.54, 0.72, 1.82);
  const tailR = tailL.clone();
  tailR.position.x = 0.54;

  group.add(skirt, body, cabin, roof, tailL, tailR);
  attachTrafficTurnSignals(group, 1.82, 0.84);
  for (const z of [-1.1, 1.12]) {
    const wL = createWheel(0.96);
    wL.position.set(-0.88, 0.35, z);
    const wR = createWheel(0.96);
    wR.position.set(0.88, 0.35, z);
    group.add(wL, wR);
  }
  return group;
}

export function createPickupMesh(kind: PickupKind): THREE.Group {
  const group = new THREE.Group();

  if (kind === 'coin') {
    group.add(createContactShadow(1.0, 1.0));
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.58, 0.16, 16),
      new THREE.MeshStandardMaterial({
        color: 0x0b1220,
        roughness: 0.4,
        metalness: 0.4,
      }),
    );
    rim.rotation.x = Math.PI / 2;

    const coin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.49, 0.49, 0.19, 16),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xca8a04,
        emissiveIntensity: 0.45,
        roughness: 0.2,
        metalness: 0.65,
      }),
    );
    coin.rotation.x = Math.PI / 2;

    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      new THREE.MeshBasicMaterial({ color: 0xfef9c3 }),
    );
    core.scale.set(1, 1, 0.55);

    const pivot = new THREE.Group();
    pivot.position.y = 0.92;
    pivot.add(rim, coin, core);
    group.add(pivot);
    return group;
  }

  if (kind === 'nitro') {
    group.add(createContactShadow(1.1, 1.1));
    const pivot = new THREE.Group();
    pivot.position.y = 0.98;

    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.36, 0.95, 6),
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x0891b2,
        emissiveIntensity: 0.6,
        roughness: 0.2,
        metalness: 0.45,
      }),
    );
    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.14, 6), DARK_TRIM_MAT);
    capTop.position.y = 0.48;
    const capBot = capTop.clone();
    capBot.position.y = -0.48;

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.06, 8, 20),
      new THREE.MeshBasicMaterial({ color: 0x67e8f9 }),
    );

    pivot.add(body, capTop, capBot, ring);
    group.add(pivot);
    return group;
  }

  if (kind === 'star_coin') {
    group.add(createContactShadow(1.25, 1.25));
    const pivot = new THREE.Group();
    pivot.position.y = 1.05;

    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.64, 0.06, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee }),
    );
    const coin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.56, 0.22, 16),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xeab308,
        emissiveIntensity: 0.65,
        roughness: 0.18,
        metalness: 0.72,
      }),
    );
    coin.rotation.x = Math.PI / 2;

    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshBasicMaterial({ color: 0xfef08a }),
    );
    pivot.add(outerRing, coin, star);
    group.add(pivot);
    return group;
  }

  if (kind === 'magnet') {
    group.add(createContactShadow(1.15, 1.15));
    const pivot = new THREE.Group();
    pivot.position.y = 1.02;

    const uShape = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.11, 10, 18, Math.PI),
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0x991b1b,
        emissiveIntensity: 0.35,
        roughness: 0.25,
        metalness: 0.45,
      }),
    );
    const tipMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.2,
      metalness: 0.85,
    });
    const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.26, 10), tipMat);
    legL.position.set(-0.36, -0.12, 0);
    const legR = legL.clone();
    legR.position.x = 0.36;

    const aura = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.045, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    );
    pivot.add(uShape, legL, legR, aura);
    group.add(pivot);
    return group;
  }

  if (kind === 'ram') {
    group.add(createContactShadow(1.2, 1.2));
    const pivot = new THREE.Group();
    pivot.position.y = 1.04;

    const ringA = new THREE.Mesh(
      new THREE.TorusGeometry(0.6, 0.075, 8, 22),
      new THREE.MeshBasicMaterial({ color: 0xfb923c }),
    );
    const ringB = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.06, 8, 20),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
    );
    ringB.rotation.x = Math.PI / 3;
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.34, 0),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xea580c,
        emissiveIntensity: 0.65,
        roughness: 0.2,
        metalness: 0.6,
      }),
    );
    pivot.add(ringA, ringB, core);
    group.add(pivot);
    return group;
  }

  if (kind === 'time') {
    group.add(createContactShadow(1.15, 1.15));
    const pivot = new THREE.Group();
    pivot.position.y = 1.02;

    const outer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.52, 0.52, 0.18, 20),
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x059669,
        emissiveIntensity: 0.55,
        roughness: 0.2,
        metalness: 0.5,
      }),
    );
    outer.rotation.x = Math.PI / 2;
    const face = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.38, 0.21, 18),
      new THREE.MeshBasicMaterial({ color: 0xecfdf5 }),
    );
    face.rotation.x = Math.PI / 2;
    const hand = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.28, 0.24),
      new THREE.MeshBasicMaterial({ color: 0x047857 }),
    );
    hand.position.y = 0.08;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.16, 10), DARK_TRIM_MAT);
    crown.position.y = 0.58;
    pivot.add(outer, face, hand, crown);
    group.add(pivot);
    return group;
  }

  // 'shield'
  group.add(createContactShadow(1.15, 1.15));
  const pivot = new THREE.Group();
  pivot.position.y = 0.98;

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.58, 0.09, 10, 24),
    new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x059669,
      emissiveIntensity: 0.6,
      roughness: 0.2,
      metalness: 0.5,
    }),
  );
  const darkOuter = new THREE.Mesh(
    new THREE.TorusGeometry(0.67, 0.04, 8, 24),
    DARK_TRIM_MAT,
  );
  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.34, 0),
    new THREE.MeshBasicMaterial({ color: 0xa7f3d0 }),
  );

  pivot.add(darkOuter, ring, core);
  group.add(pivot);
  return group;
}

let boostPadTextureCache: THREE.CanvasTexture | null = null;
function getBoostPadTexture(): THREE.CanvasTexture {
  if (boostPadTextureCache) return boostPadTextureCache;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0B1220';
  ctx.fillRect(0, 0, 128, 256);

  ctx.strokeStyle = '#22D3EE';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 120, 248);

  const drawChevron = (y: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(64, y);
    ctx.lineTo(110, y + 48);
    ctx.lineTo(90, y + 48);
    ctx.lineTo(64, y + 22);
    ctx.lineTo(38, y + 48);
    ctx.lineTo(18, y + 48);
    ctx.closePath();
    ctx.fill();
  };

  drawChevron(24, '#A3E635');
  drawChevron(96, '#22D3EE');
  drawChevron(168, '#38BDF8');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  boostPadTextureCache = tex;
  return tex;
}

export function createBoostPadMesh(): THREE.Group {
  const group = new THREE.Group();
  const pad = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 4.5),
    new THREE.MeshBasicMaterial({
      map: getBoostPadTexture(),
      transparent: true,
    }),
  );
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 0.04;
  group.add(pad);
  return group;
}

let checkeredBannerTextureCache: THREE.CanvasTexture | null = null;
function getCheckeredBannerTexture(): THREE.CanvasTexture {
  if (checkeredBannerTextureCache) return checkeredBannerTextureCache;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const cell = 32;
  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < 16; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#F8FAFC' : '#0B1220';
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  checkeredBannerTextureCache = tex;
  return tex;
}

export function createCheckpointGateMesh(theme: MapThemeSpec, isFinishLine = false): THREE.Group {
  const group = new THREE.Group();
  const pillarX = ROAD_WIDTH / 2 + 0.35;

  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.35,
    metalness: 0.6,
  });
  const neonMat = new THREE.MeshBasicMaterial({
    color: isFinishLine ? 0xfacc15 : theme.railGlowHex,
  });
  const accentMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });

  const pillarGeo = new THREE.BoxGeometry(0.42, 4.9, 0.42);
  const pillarL = new THREE.Mesh(pillarGeo, pillarMat);
  pillarL.position.set(-pillarX, 2.45, 0);
  const pillarR = pillarL.clone();
  pillarR.position.x = pillarX;

  const stripGeo = new THREE.BoxGeometry(0.14, 4.6, 0.46);
  const stripL = new THREE.Mesh(stripGeo, neonMat);
  stripL.position.set(-pillarX, 2.45, 0);
  const stripR = stripL.clone();
  stripR.position.x = pillarX;

  const beam = new THREE.Mesh(new THREE.BoxGeometry(pillarX * 2 + 0.6, 0.46, 0.48), pillarMat);
  beam.position.set(0, 4.85, 0);

  if (isFinishLine) {
    const checkerBanner = new THREE.Mesh(
      new THREE.PlaneGeometry(pillarX * 2 - 0.1, 0.72),
      new THREE.MeshBasicMaterial({
        map: getCheckeredBannerTexture(),
        side: THREE.DoubleSide,
      }),
    );
    checkerBanner.position.set(0, 4.35, 0.26);
    const topGlow = new THREE.Mesh(new THREE.BoxGeometry(pillarX * 2 + 0.2, 0.14, 0.54), neonMat);
    topGlow.position.set(0, 5.02, 0);
    group.add(pillarL, pillarR, stripL, stripR, beam, checkerBanner, topGlow);
    return group;
  }

  const beamNeon = new THREE.Mesh(new THREE.BoxGeometry(pillarX * 2 - 0.2, 0.14, 0.52), neonMat);
  beamNeon.position.set(0, 4.85, 0);

  const beamCore = new THREE.Mesh(new THREE.BoxGeometry(pillarX * 1.4, 0.08, 0.54), accentMat);
  beamCore.position.set(0, 4.85, 0);

  group.add(pillarL, pillarR, stripL, stripR, beam, beamNeon, beamCore);
  return group;
}

const CHOICE_SIGN_CACHE = new Map<ChoiceBuffKind, THREE.CanvasTexture>();

function getChoiceSignTexture(buff: ChoiceBuffKind): THREE.CanvasTexture {
  const existing = CHOICE_SIGN_CACHE.get(buff);
  if (existing) return existing;

  const meta = CHOICE_BUFF_META[buff];
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#090F1D';
  ctx.fillRect(0, 0, 512, 192);

  ctx.strokeStyle = meta.primaryCss;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 176);

  ctx.fillStyle = meta.primaryCss;
  ctx.font = '900 72px "Microsoft YaHei", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(meta.label, 256, 76);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 38px "Microsoft YaHei", system-ui, sans-serif';
  ctx.fillText(meta.sub, 256, 142);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.userData.shared = true;
  CHOICE_SIGN_CACHE.set(buff, tex);
  return tex;
}

export function createJumpRampMesh(theme: MapThemeSpec): THREE.Group {
  const group = new THREE.Group();

  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(5.2, 0);
  shape.lineTo(5.2, 1.15);
  shape.closePath();

  const wedgeGeo = new THREE.ExtrudeGeometry(shape, { depth: 2.2, bevelEnabled: false });
  wedgeGeo.rotateY(Math.PI / 2);
  wedgeGeo.translate(-1.1, 0, 2.6);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.45,
    metalness: 0.5,
  });
  const wedge = new THREE.Mesh(wedgeGeo, bodyMat);

  const slopeLen = Math.hypot(5.2, 1.15);
  const slopeAngle = Math.atan2(1.15, 5.2);
  const deckGeo = new THREE.PlaneGeometry(2.14, slopeLen);
  const deckMat = new THREE.MeshBasicMaterial({
    map: getBoostPadTexture(),
    side: THREE.DoubleSide,
  });
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.rotation.x = -Math.PI / 2 + slopeAngle;
  deck.position.set(0, 1.15 / 2 + 0.03, 0);

  const railGeo = new THREE.BoxGeometry(0.12, 0.12, slopeLen);
  const railMat = new THREE.MeshBasicMaterial({ color: theme.railGlowHex });
  const railL = new THREE.Mesh(railGeo, railMat);
  railL.rotation.x = slopeAngle;
  railL.position.set(-1.12, 1.15 / 2 + 0.06, 0);
  const railR = railL.clone();
  railR.position.x = 1.12;

  const lip = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 0.14, 0.18),
    new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
  );
  lip.position.set(0, 1.15, -2.56);

  group.add(wedge, deck, railL, railR, lip);
  return group;
}

export function createDualChoiceGateMesh(
  leftBuff: ChoiceBuffKind,
  rightBuff: ChoiceBuffKind,
): THREE.Group {
  const group = new THREE.Group();

  const portals: Array<{ x: number; buff: ChoiceBuffKind }> = [
    { x: -2.4, buff: leftBuff },
    { x: 2.4, buff: rightBuff },
  ];

  for (const portal of portals) {
    const meta = CHOICE_BUFF_META[portal.buff];
    const neonMat = new THREE.MeshBasicMaterial({ color: meta.glowHex });
    const curtainMat = new THREE.MeshBasicMaterial({
      color: meta.glowHex,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const signMat = new THREE.MeshBasicMaterial({
      map: getChoiceSignTexture(portal.buff),
      side: THREE.DoubleSide,
    });

    const pGeo = new THREE.BoxGeometry(0.24, 4.1, 0.24);
    const pL = new THREE.Mesh(pGeo, neonMat);
    pL.position.set(portal.x - 1.55, 2.05, 0);
    const pR = pL.clone();
    pR.position.x = portal.x + 1.55;

    const curtain = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 3.6), curtainMat);
    curtain.position.set(portal.x, 1.85, 0);

    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.25, 1.22), signMat);
    sign.position.set(portal.x, 3.85, 0.18);

    group.add(pL, pR, curtain, sign);
  }

  return group;
}

const GHOST_BEACON_GEO = new THREE.OctahedronGeometry(0.32, 0);
GHOST_BEACON_GEO.userData.shared = true;
const GHOST_BEACON_MAT = new THREE.MeshBasicMaterial({
  color: 0x67e8f9,
  transparent: true,
  opacity: 0.9,
});
GHOST_BEACON_MAT.userData.shared = true;

export function createProceduralGhostCar(): THREE.Group {
  const group = new THREE.Group();
  const holoMat = new THREE.MeshStandardMaterial({
    color: 0x67e8f9,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.55, 3.9), holoMat);
  body.position.set(0, 0.55, 0);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.44, 1.75), holoMat);
  cabin.position.set(0, 0.98, 0.12);
  const beacon = new THREE.Mesh(GHOST_BEACON_GEO, GHOST_BEACON_MAT);
  beacon.position.set(0, 1.95, 0);

  group.add(body, cabin, beacon);
  return group;
}

const WATER_BUBBLE_GEO = new THREE.SphereGeometry(2.12, 20, 16);
WATER_BUBBLE_GEO.userData.shared = true;
const WATER_BUBBLE_RING_GEO = new THREE.TorusGeometry(1.85, 0.055, 6, 24);
WATER_BUBBLE_RING_GEO.userData.shared = true;

export function createWaterBubbleMesh(scale = 1): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.45,
    roughness: 0.12,
    metalness: 0.2,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const bubble = new THREE.Mesh(WATER_BUBBLE_GEO, mat);
  bubble.position.set(0, 1.35, 0);
  bubble.scale.setScalar(scale);

  const glint = new THREE.Mesh(
    WATER_BUBBLE_RING_GEO,
    new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.72 }),
  );
  glint.rotation.x = Math.PI / 3;
  bubble.add(glint);
  bubble.visible = false;
  return bubble;
}

export function createTargetReticleMesh(): THREE.Group {
  const reticle = new THREE.Group();
  const redMat = new THREE.MeshBasicMaterial({ color: 0xfb7185 });

  const baseRing = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.075, 6, 28), redMat);
  baseRing.rotation.x = Math.PI / 2;
  baseRing.position.y = 0.25;

  const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.065, 6, 20), redMat);
  haloRing.position.y = 2.15;

  for (let i = 0; i < 4; i++) {
    const tick = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.08), redMat);
    const angle = (i * Math.PI) / 2;
    tick.position.set(Math.cos(angle) * 0.95, 2.15 + Math.sin(angle) * 0.95, 0);
    tick.rotation.z = angle + Math.PI / 2;
    reticle.add(tick);
  }

  reticle.add(baseRing, haloRing);
  reticle.visible = false;
  return reticle;
}

const RIVAL_BADGE_CACHE = new Map<string, THREE.CanvasTexture>();

function getRivalBadgeTexture(label: string, badgeCss: string): THREE.CanvasTexture {
  const key = `${label}_${badgeCss}`;
  const existing = RIVAL_BADGE_CACHE.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 76;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(2, 6, 23, 0.9)';
  ctx.beginPath();
  ctx.roundRect(8, 10, 240, 56, 28);
  ctx.fill();

  ctx.lineWidth = 5;
  ctx.strokeStyle = badgeCss;
  ctx.stroke();

  ctx.fillStyle = badgeCss;
  ctx.beginPath();
  ctx.arc(38, 38, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 30px "Microsoft YaHei", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 62, 39);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  RIVAL_BADGE_CACHE.set(key, tex);
  return tex;
}

export function attachBattleRigAttachments(
  baseRig: PlayerCarRig,
  name: string,
  badgeCss: string,
): RivalCarRig {
  baseRig.magnetRingMesh.visible = false;

  const waterBubbleMesh = createWaterBubbleMesh(1.0);
  const targetReticleMesh = createTargetReticleMesh();
  const spriteMat = new THREE.SpriteMaterial({
    map: getRivalBadgeTexture(name, badgeCss),
    transparent: true,
    depthTest: true,
  });
  const badgeSprite = new THREE.Sprite(spriteMat);
  badgeSprite.position.set(0, 2.55, 0);
  badgeSprite.scale.set(2.35, 0.7, 1);

  baseRig.group.add(waterBubbleMesh, targetReticleMesh, badgeSprite);

  return {
    group: baseRig.group,
    bodyGroup: baseRig.bodyGroup,
    wheels: baseRig.wheels,
    exhaustFlames: baseRig.exhaustFlames,
    shieldMesh: baseRig.shieldMesh,
    waterBubbleMesh,
    targetReticleMesh,
    badgeSprite,
    wheelSpinSign: baseRig.wheelSpinSign,
  };
}

export function createProceduralRivalCar(
  carId: CarId,
  bodyHex: number,
  accentHex: number,
  name: string,
  badgeCss: string,
): RivalCarRig {
  return attachBattleRigAttachments(createPlayerCar(carId, bodyHex, accentHex, 1), name, badgeCss);
}

let cachedItemBoxTex: THREE.CanvasTexture | null = null;
function getItemBoxTexture(): THREE.CanvasTexture {
  if (cachedItemBoxTex) return cachedItemBoxTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 128, 128);
  grad.addColorStop(0, '#06B6D4');
  grad.addColorStop(0.5, '#A855F7');
  grad.addColorStop(1, '#F59E0B');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  ctx.lineWidth = 10;
  ctx.strokeStyle = '#FFFFFF';
  ctx.strokeRect(5, 5, 118, 118);

  ctx.fillStyle = '#FEF08A';
  ctx.font = '900 84px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 64, 68);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  cachedItemBoxTex = tex;
  return tex;
}

const ITEM_BOX_GEO = new THREE.BoxGeometry(1.12, 1.12, 1.12);
ITEM_BOX_GEO.userData.shared = true;
const ITEM_BOX_RING_GEO = new THREE.TorusGeometry(0.92, 0.055, 6, 22);
ITEM_BOX_RING_GEO.userData.shared = true;

export function createItemBoxMesh(): THREE.Group {
  const group = new THREE.Group();
  group.add(createContactShadow(1.35, 1.35));

  const pivot = new THREE.Group();
  pivot.position.y = 1.18;

  const cube = new THREE.Mesh(
    ITEM_BOX_GEO,
    new THREE.MeshStandardMaterial({
      map: getItemBoxTexture(),
      emissive: 0x38bdf8,
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.35,
    }),
  );
  cube.rotation.set(0.45, 0.65, 0.25);

  const halo = new THREE.Mesh(
    ITEM_BOX_RING_GEO,
    new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.85 }),
  );
  halo.rotation.x = Math.PI / 2;

  pivot.add(cube, halo);
  group.add(pivot);
  return group;
}

export function createBananaMesh(): THREE.Group {
  const group = new THREE.Group();
  group.add(createContactShadow(1.15, 1.15));

  const peelMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.28,
    roughness: 0.32,
  });

  const petalGeo = new THREE.BoxGeometry(0.32, 0.14, 0.82);
  for (let i = 0; i < 3; i++) {
    const p = new THREE.Mesh(petalGeo, peelMat);
    const angle = (i * Math.PI * 2) / 3;
    p.position.set(Math.sin(angle) * 0.32, 0.16, Math.cos(angle) * 0.32);
    p.rotation.y = angle;
    p.rotation.x = 0.22;
    group.add(p);
  }

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 0.44, 8), peelMat);
  stem.position.y = 0.38;
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.12, 8), DARK_TRIM_MAT);
  tip.position.y = 0.64;

  group.add(stem, tip);
  return group;
}

export function createProjectileMesh(kind: 'missile' | 'water_fly'): THREE.Group {
  const group = new THREE.Group();

  if (kind === 'missile') {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.28, 1.45, 12),
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0x991b1b,
        emissiveIntensity: 0.45,
        roughness: 0.25,
        metalness: 0.4,
      }),
    );
    body.rotation.x = Math.PI / 2;

    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.48, 12),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc }),
    );
    nose.rotation.x = -Math.PI / 2;
    nose.position.z = -0.92;

    const thruster = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.62, 10),
      new THREE.MeshBasicMaterial({ color: 0xfb923c }),
    );
    thruster.rotation.x = Math.PI / 2;
    thruster.position.z = 0.96;

    const finMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const finH = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.42), finMat);
    finH.position.z = 0.45;
    const finV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.9, 0.42), finMat);
    finV.position.z = 0.45;

    group.add(body, nose, thruster, finH, finV);
  } else {
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 16, 12),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.65,
        roughness: 0.15,
        transparent: true,
        opacity: 0.85,
      }),
    );
    const wingMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide });
    const wingL = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.42), wingMat);
    wingL.position.set(-0.78, 0.2, 0);
    wingL.rotation.z = 0.35;
    const wingR = wingL.clone();
    wingR.position.x = 0.78;
    wingR.rotation.z = -0.35;

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.75, 0.05, 6, 20),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe }),
    );
    halo.rotation.x = Math.PI / 2;

    group.add(orb, wingL, wingR, halo);
  }

  return group;
}

export function createLightningBoltMesh(): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const segs: Array<[number, number, number, number]> = [
    [0.35, 11.5, 0, -0.25],
    [-0.25, 8.2, 0, 0.3],
    [0.2, 4.9, 0, -0.25],
    [-0.1, 1.9, 0, 0.18],
  ];
  for (const [x, y, z, rz] of segs) {
    const outer = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.6, 0.45), mat);
    outer.position.set(x, y, z);
    outer.rotation.z = rz;
    const inner = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.6, 0.2), coreMat);
    inner.position.set(x, y, z);
    inner.rotation.z = rz;
    group.add(outer, inner);
  }

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.75, 0.12, 6, 22),
    new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.18;
  group.add(ring);

  return group;
}
