import * as THREE from 'three';
import { PedestalPlacementInput } from './bookMath';
import {
  INNER_WALL_RADIUS,
  OUTER_WALL_RADIUS,
  RING_CONFIG,
  TWO_PI,
  WallSide,
  computeCurvedWallStandoff,
  getRingPoint,
} from './ringMath';

const STEP_THETA = TWO_PI / RING_CONFIG.bayCount;

/**
 * Minimalist museum benches placed along open curve sections (off-center with
 * clean walking clearance). Exported so the walking path smoothly weaves past them.
 */
export const GALLERY_BENCH_SPECS: ReadonlyArray<PedestalPlacementInput> = [
  { id: 'bench-1', theta: 1.28, radialOffset: -1.65 },
  { id: 'bench-2', theta: 2.98, radialOffset: 1.65 },
  { id: 'bench-3', theta: 5.32, radialOffset: -1.65 },
];

interface PlanterSpec {
  theta: number;
  radialOffset: number;
  seed: number;
}

const GALLERY_PLANTER_SPECS: readonly PlanterSpec[] = [
  { theta: 0.24, radialOffset: -3.12, seed: 1.1 },
  { theta: 1.84, radialOffset: 3.12, seed: 2.4 },
  { theta: 3.66, radialOffset: -3.12, seed: 3.7 },
  { theta: 5.88, radialOffset: 3.12, seed: 5.2 },
];

interface SectionPlaqueSpec {
  code: string;
  label: string;
  subtitle: string;
  theta: number;
  wallSide: WallSide;
}

/**
 * Architectural section signage placed cleanly on mid-bay wall zones `(bay + 0.5)`
 * so they never collide with any framed artwork.
 */
const SECTION_PLAQUE_SPECS: readonly SectionPlaqueSpec[] = [
  {
    code: '01',
    label: 'ART & DRAWINGS',
    subtitle: 'Curated Student Studio Exhibition',
    theta: 0.36 * STEP_THETA,
    wallSide: 'inner',
  },
  {
    code: '02',
    label: 'ARTICLES',
    subtitle: 'Essays, Reportage & Campus Inquiry',
    theta: 1.38 * STEP_THETA,
    wallSide: 'outer',
  },
  {
    code: '03',
    label: 'STORIES',
    subtitle: 'Short Fiction & Literary Sketches',
    theta: 7.38 * STEP_THETA,
    wallSide: 'inner',
  },
  {
    code: '04',
    label: 'EDITORIAL',
    subtitle: 'Class of 2026 Foreword & Host Guide',
    theta: 14.38 * STEP_THETA,
    wallSide: 'outer',
  },
];

function createSoftContactShadowTexture(
  aspect = 1,
): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(1, 1 / Math.max(0.4, aspect));
    const grad = ctx.createRadialGradient(0, 0, 12, 0, 0, 118);
    grad.addColorStop(0, 'rgba(18, 16, 13, 0.44)');
    grad.addColorStop(0.58, 'rgba(18, 16, 13, 0.16)');
    grad.addColorStop(1, 'rgba(18, 16, 13, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(-130, -130, 260, 260);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

function renderSectionHeaderCanvas(spec: SectionPlaqueSpec): HTMLCanvasElement {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // Warm archival museum stone-linen plaque card (distinct from plaster wall)
  ctx.fillStyle = '#e8e0d2';
  ctx.fillRect(0, 0, w, h);

  // Subtle top accent band & architectural inner hairline border
  ctx.fillStyle = '#1f1c19';
  ctx.fillRect(0, 0, w, 10);
  ctx.strokeStyle = '#bdb29f';
  ctx.lineWidth = 4;
  ctx.strokeRect(16, 20, w - 32, h - 36);

  // Subtle brass horizontal rule beneath headline
  ctx.fillStyle = '#9d7a47';
  ctx.fillRect(58, 160, 108, 4);

  // Crisp editorial section title: `01 · ART & DRAWINGS`
  ctx.fillStyle = '#141210';
  ctx.font = '700 58px "Cormorant Garamond", Georgia, serif';
  ctx.textBaseline = 'top';
  ctx.fillText(`${spec.code}  ·  ${spec.label}`, 56, 66);

  // Quiet subtitle underneath
  ctx.fillStyle = '#403932';
  ctx.font = '600 28px "Inter", system-ui, sans-serif';
  ctx.fillText(spec.subtitle, 58, 180);

  return canvas;
}

export interface GalleryAtmosphereHandle {
  root: THREE.Group;
  updateTheme: (nightMix: number) => void;
  dispose: () => void;
}

const DAY_BENCH_WOOD = new THREE.Color(0xc8aa80);
const NIGHT_BENCH_WOOD = new THREE.Color(0x886f52);
const DAY_CERAMIC = new THREE.Color(0xeae4d9);
const NIGHT_CERAMIC = new THREE.Color(0x4b4c53);
const DAY_LEAF = new THREE.Color(0x526b54);
const NIGHT_LEAF = new THREE.Color(0x3a4e3c);
const DAY_PLAQUE_TINT = new THREE.Color(0xf8f6f0);
const NIGHT_PLAQUE_TINT = new THREE.Color(0xdcd6cb);

/**
 * Builds lightweight, authentic architectural details along the curved ring:
 * - 3 oak-and-black-steel museum benches with floor contact shadows
 * - 4 matte-ceramic planters with stylized indoor greenery near section transitions
 * - 4 wall-mounted section plaques (`01 · ART & DRAWINGS` ... `04 · EDITORIAL`)
 */
export function buildGalleryAtmosphere(
  maxAnisotropy: number,
): GalleryAtmosphereHandle {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // Shared materials (minimal draw overhead, smooth Day/Night theme response)
  const benchWoodMat = new THREE.MeshStandardMaterial({
    color: DAY_BENCH_WOOD.clone(),
    roughness: 0.6,
    metalness: 0.02,
    envMapIntensity: 0.28,
  });
  const blackSteelMat = new THREE.MeshStandardMaterial({
    color: 0x1e1d1b,
    roughness: 0.42,
    metalness: 0.48,
    envMapIntensity: 0.35,
  });
  const ceramicMat = new THREE.MeshStandardMaterial({
    color: DAY_CERAMIC.clone(),
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });
  const soilMat = new THREE.MeshStandardMaterial({
    color: 0x352e27,
    roughness: 0.96,
    metalness: 0.0,
  });
  const stemMat = new THREE.MeshStandardMaterial({
    color: 0x4b3f33,
    roughness: 0.86,
    metalness: 0.0,
  });
  const leafMat = new THREE.MeshStandardMaterial({
    color: DAY_LEAF.clone(),
    roughness: 0.78,
    metalness: 0.0,
    side: THREE.DoubleSide,
    envMapIntensity: 0.18,
  });
  const plaqueFrameMat = new THREE.MeshStandardMaterial({
    color: 0x26221e,
    roughness: 0.48,
    metalness: 0.32,
  });

  const roundShadowTex = createSoftContactShadowTexture(1);
  const benchShadowTex = createSoftContactShadowTexture(1.3);
  const roundShadowMat = new THREE.MeshBasicMaterial({
    map: roundShadowTex,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const benchShadowMat = new THREE.MeshBasicMaterial({
    map: benchShadowTex,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });

  disposables.push(
    benchWoodMat,
    blackSteelMat,
    ceramicMat,
    soilMat,
    stemMat,
    leafMat,
    plaqueFrameMat,
    roundShadowTex,
    benchShadowTex,
    roundShadowMat,
    benchShadowMat,
  );

  // ---------------------------------------------------------------------------
  // 1. Minimalist Oak & Black-Steel Gallery Benches
  // ---------------------------------------------------------------------------
  const benchLen = 1.92;
  const benchW = 0.56;
  const benchH = 0.46;

  const slatGeo = new THREE.BoxGeometry(benchLen, 0.044, 0.145);
  const apronGeo = new THREE.BoxGeometry(benchLen - 0.18, 0.042, benchW - 0.14);
  const legFrameGeo = new THREE.BoxGeometry(0.044, benchH - 0.044, benchW - 0.08);
  const benchShadowGeo = new THREE.PlaneGeometry(benchLen + 0.55, benchW + 0.55);
  benchShadowGeo.rotateX(-Math.PI / 2);
  disposables.push(slatGeo, apronGeo, legFrameGeo, benchShadowGeo);

  for (const spec of GALLERY_BENCH_SPECS) {
    const pos = getRingPoint(
      spec.theta,
      RING_CONFIG.centerRadius + spec.radialOffset,
      0,
    );
    const bench = new THREE.Group();
    bench.position.set(pos.x, 0, pos.z);
    // Align bench lengthwise along corridor tangent so visitors sit facing the artworks
    bench.rotation.y = spec.theta + Math.PI / 2;

    const shadow = new THREE.Mesh(benchShadowGeo, benchShadowMat);
    shadow.position.y = 0.007;
    bench.add(shadow);

    // 3 warm oak slats with architectural shadow gaps
    for (const zOff of [-0.18, 0, 0.18]) {
      const slat = new THREE.Mesh(slatGeo, benchWoodMat);
      slat.position.set(0, benchH - 0.022, zOff);
      bench.add(slat);
    }

    const apron = new THREE.Mesh(apronGeo, blackSteelMat);
    apron.position.set(0, benchH - 0.065, 0);
    bench.add(apron);

    for (const xOff of [-(benchLen * 0.38), benchLen * 0.38]) {
      const leg = new THREE.Mesh(legFrameGeo, blackSteelMat);
      leg.position.set(xOff, (benchH - 0.044) * 0.5, 0);
      bench.add(leg);
    }

    root.add(bench);
  }

  // ---------------------------------------------------------------------------
  // 2. Matte-Ceramic Planters & Stylized Indoor Architectural Greenery
  // ---------------------------------------------------------------------------
  const potProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.18, 0.0),
    new THREE.Vector2(0.24, 0.24),
    new THREE.Vector2(0.255, 0.46),
    new THREE.Vector2(0.23, 0.52),
    new THREE.Vector2(0.205, 0.52),
    new THREE.Vector2(0.2, 0.45),
  ];
  const potGeo = new THREE.LatheGeometry(potProfile, 22);
  const soilGeo = new THREE.CircleGeometry(0.205, 20);
  soilGeo.rotateX(-Math.PI / 2);
  const potShadowGeo = new THREE.CircleGeometry(0.42, 24);
  potShadowGeo.rotateX(-Math.PI / 2);

  // Stylized curved botanical leaf blade
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.068, 0.08, 0.038, 0.22);
  leafShape.quadraticCurveTo(0, 0.275, -0.038, 0.22);
  leafShape.quadraticCurveTo(-0.068, 0.08, 0, 0);
  const leafGeo = new THREE.ShapeGeometry(leafShape, 6);
  const stemGeo = new THREE.CylinderGeometry(0.008, 0.015, 0.92, 8);
  disposables.push(potGeo, soilGeo, potShadowGeo, leafGeo, stemGeo);

  for (const spec of GALLERY_PLANTER_SPECS) {
    const pos = getRingPoint(
      spec.theta,
      RING_CONFIG.centerRadius + spec.radialOffset,
      0,
    );
    const planter = new THREE.Group();
    planter.position.set(pos.x, 0, pos.z);
    planter.rotation.y = spec.seed * 1.7;

    const shadow = new THREE.Mesh(potShadowGeo, roundShadowMat);
    shadow.position.y = 0.007;
    planter.add(shadow);

    const pot = new THREE.Mesh(potGeo, ceramicMat);
    planter.add(pot);

    const soil = new THREE.Mesh(soilGeo, soilMat);
    soil.position.y = 0.46;
    planter.add(soil);

    // 3 gracefully splayed botanical stems with layered elliptical leaves
    const stemConfigs = [
      { rx: 0.14, rz: 0.1, hScale: 1.08, yRot: 0.2 },
      { rx: -0.16, rz: 0.14, hScale: 0.92, yRot: 2.3 },
      { rx: 0.06, rz: -0.17, hScale: 0.84, yRot: 4.4 },
    ];
    for (const sc of stemConfigs) {
      const stemGroup = new THREE.Group();
      stemGroup.position.set(0, 0.44, 0);
      stemGroup.rotation.set(sc.rx, sc.yRot, sc.rz);

      const stem = new THREE.Mesh(stemGeo, stemMat);
      stem.scale.set(1, sc.hScale, 1);
      stem.position.y = 0.44 * sc.hScale;
      stemGroup.add(stem);

      for (let li = 0; li < 6; li++) {
        const t = (li + 1) / 6;
        const leaf = new THREE.Mesh(leafGeo, leafMat);
        const angle = li * 2.15 + spec.seed;
        const leafScale = 0.72 + (1 - Math.abs(t - 0.65)) * 0.45;
        leaf.position.set(
          Math.cos(angle) * 0.02,
          (0.28 + t * 0.6) * sc.hScale,
          Math.sin(angle) * 0.02,
        );
        leaf.rotation.set(0.45 + (1 - t) * 0.35, angle, 0.12);
        leaf.scale.setScalar(leafScale);
        stemGroup.add(leaf);
      }
      planter.add(stemGroup);
    }

    root.add(planter);
  }

  // ---------------------------------------------------------------------------
  // 3. Wall-Mounted Architectural Section Plaques (`01 · ART & DRAWINGS` etc.)
  // ---------------------------------------------------------------------------
  const plaqueW = 1.48;
  const plaqueH = 0.37;
  const plaqueBackGeo = new THREE.BoxGeometry(plaqueW + 0.04, plaqueH + 0.04, 0.024);
  const plaqueFaceGeo = new THREE.PlaneGeometry(plaqueW, plaqueH);
  disposables.push(plaqueBackGeo, plaqueFaceGeo);

  const plaqueFaceMats: THREE.MeshStandardMaterial[] = [];

  for (const spec of SECTION_PLAQUE_SPECS) {
    const wallRadius =
      spec.wallSide === 'inner' ? INNER_WALL_RADIUS : OUTER_WALL_RADIUS;
    const standoff =
      computeCurvedWallStandoff(spec.wallSide, plaqueW + 0.08, wallRadius) +
      0.022;
    const mountR =
      spec.wallSide === 'inner' ? wallRadius + standoff : wallRadius - standoff;
    const pos = getRingPoint(spec.theta, mountR, 2.52);

    const group = new THREE.Group();
    group.position.set(pos.x, pos.y, pos.z);
    group.rotation.y =
      spec.wallSide === 'inner'
        ? spec.theta + Math.PI / 2
        : spec.theta - Math.PI / 2;

    const back = new THREE.Mesh(plaqueBackGeo, plaqueFrameMat);
    back.position.z = 0.012;
    group.add(back);

    const tex = new THREE.CanvasTexture(renderSectionHeaderCanvas(spec));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    const faceMat = new THREE.MeshStandardMaterial({
      color: DAY_PLAQUE_TINT.clone(),
      map: tex,
      roughness: 0.9,
      metalness: 0.0,
      envMapIntensity: 0.14,
    });
    plaqueFaceMats.push(faceMat);
    disposables.push(tex, faceMat);

    const face = new THREE.Mesh(plaqueFaceGeo, faceMat);
    face.position.z = 0.026;
    group.add(face);

    root.add(group);
  }

  return {
    root,
    updateTheme(nightMix: number) {
      const t = Math.max(0, Math.min(1, nightMix));
      benchWoodMat.color.copy(DAY_BENCH_WOOD).lerp(NIGHT_BENCH_WOOD, t);
      ceramicMat.color.copy(DAY_CERAMIC).lerp(NIGHT_CERAMIC, t);
      leafMat.color.copy(DAY_LEAF).lerp(NIGHT_LEAF, t);
      for (const pm of plaqueFaceMats) {
        pm.color.copy(DAY_PLAQUE_TINT).lerp(NIGHT_PLAQUE_TINT, t);
      }
    },
    dispose() {
      for (const d of disposables) {
        d.dispose();
      }
      disposables.length = 0;
    },
  };
}
