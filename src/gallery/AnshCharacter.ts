import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ANSH_CONFIG } from '../data/anshScript';
import {
  computeCharacterFacingYaw,
  computeCharacterSpeechMotion,
  getCharacterWorldPosition,
} from './characterMath';

const BASE_RIG_HEIGHT = 1.75;
const ANSH_GLB_URL = '/models/ansh_pbr.glb';

interface GlbRigUniforms {
  uBreath: { value: number };
  uTorsoPitch: { value: number };
  uTorsoYaw: { value: number };
  uHeadPitch: { value: number };
  uHeadYaw: { value: number };
  uHeadRoll: { value: number };
  uArmRelax: { value: number };
  uArmPitchR: { value: number };
  uArmRollR: { value: number };
  uForearmPitchR: { value: number };
  uForearmYawR: { value: number };
  uArmPitchL: { value: number };
  uArmRollL: { value: number };
  uForearmPitchL: { value: number };
  uForearmYawL: { value: number };
}

function createNameplateCanvas(name: string, role: string): HTMLCanvasElement {
  const w = 768;
  const h = 240;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = '#f5f1e8';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#d3cab9';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, w - 28, h - 28);

  ctx.fillStyle = '#b48745';
  ctx.fillRect(46, 56, 6, 128);

  ctx.fillStyle = '#756a5d';
  ctx.font = '600 24px "Inter", system-ui, sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText('SECTION IV · GUIDE', 78, 56);

  ctx.fillStyle = '#151311';
  ctx.font = '700 58px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(name, 78, 90);

  ctx.fillStyle = '#4f4840';
  ctx.font = '500 30px "Inter", system-ui, sans-serif';
  ctx.fillText(role, 78, 158);

  return canvas;
}

function createRadialDiscCanvas(
  innerRgba: string,
  midRgba: string,
  outerRgba: string,
): HTMLCanvasElement {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.04,
    size / 2,
    size / 2,
    size * 0.48,
  );
  grad.addColorStop(0, innerRgba);
  grad.addColorStop(0.55, midRgba);
  grad.addColorStop(1, outerRgba);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

/**
 * Generates a realistic, natural organic cotton-twill weave & subtle cloth grain texture
 * (ZERO vertical striping) so the black button-down shirt and light stone-grey cargo pants
 * read as genuine matte woven fabric under gallery spotlights.
 */
function createCottonTwillTextures(
  baseHex: string,
  grainDelta: number,
  maxAnisotropy: number,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  if (ctx && bCtx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);

    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    // Subtle soft mottled cloth variation (organic drapery depth, no stripes)
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 42; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const r = 24 + rand() * 44;
      const isLight = rand() > 0.5;
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
      g.addColorStop(
        0,
        isLight
          ? `rgba(255,255,255,${(grainDelta * 0.45).toFixed(3)})`
          : `rgba(0,0,0,${(grainDelta * 0.55).toFixed(3)})`,
      );
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

      const bg = bCtx.createRadialGradient(cx, cy, 2, cx, cy, r);
      bg.addColorStop(0, isLight ? 'rgba(150,150,150,0.22)' : 'rgba(104,104,104,0.22)');
      bg.addColorStop(1, 'rgba(128,128,128,0)');
      bCtx.fillStyle = bg;
      bCtx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }

    // Fine cotton twill micro-weave
    bCtx.strokeStyle = 'rgba(182,182,182,0.18)';
    bCtx.lineWidth = 1;
    for (let y = -size; y < size * 2; y += 4) {
      bCtx.beginPath();
      bCtx.moveTo(0, y);
      bCtx.lineTo(size, y + size * 0.35);
      bCtx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 3);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 3);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

/**
 * Generates a realistic warm skin texture mapped to the sculpted SphereGeometry head
 * (front +Z corresponds to u = 0.25, top +Y to y = 0). Includes natural olive-tan
 * skin tone variation, soft eye-socket & cheekbone warmth, subtle chin/jaw shading,
 * and Ansh's signature light youthful mustache above the upper lip.
 */
function createAnshFaceTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
    baseGrad.addColorStop(0, '#c79776');
    baseGrad.addColorStop(0.45, '#d7aa88');
    baseGrad.addColorStop(0.75, '#cfa07f');
    baseGrad.addColorStop(1, '#bd8c6c');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.25;

    // Soft forehead warm highlight
    const forehead = ctx.createRadialGradient(cx, h * 0.37, 6, cx, h * 0.37, 74);
    forehead.addColorStop(0, 'rgba(240, 204, 174, 0.34)');
    forehead.addColorStop(1, 'rgba(240, 204, 174, 0)');
    ctx.fillStyle = forehead;
    ctx.fillRect(cx - 84, h * 0.22, 168, 126);

    // Subtle warm cheek/nose-bridge vitality & soft under-eye depth
    for (const side of [-1, 1]) {
      const cheekX = cx + side * 44;
      const cheek = ctx.createRadialGradient(cheekX, h * 0.56, 4, cheekX, h * 0.56, 42);
      cheek.addColorStop(0, 'rgba(196, 126, 104, 0.14)');
      cheek.addColorStop(1, 'rgba(196, 126, 104, 0)');
      ctx.fillStyle = cheek;
      ctx.beginPath();
      ctx.arc(cheekX, h * 0.56, 42, 0, Math.PI * 2);
      ctx.fill();

      const eyeX = cx + side * 34;
      const socket = ctx.createRadialGradient(eyeX, h * 0.485, 3, eyeX, h * 0.485, 24);
      socket.addColorStop(0, 'rgba(112, 74, 54, 0.2)');
      socket.addColorStop(1, 'rgba(112, 74, 54, 0)');
      ctx.fillStyle = socket;
      ctx.beginPath();
      ctx.arc(eyeX, h * 0.485, 24, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle jaw/chin natural contour shadow
    const jawShadow = ctx.createRadialGradient(cx, h * 0.74, 12, cx, h * 0.74, 86);
    jawShadow.addColorStop(0, 'rgba(118, 82, 62, 0.14)');
    jawShadow.addColorStop(1, 'rgba(118, 82, 62, 0)');
    ctx.fillStyle = jawShadow;
    ctx.fillRect(cx - 96, h * 0.62, 192, 110);

    // Subtle realistic light youthful mustache right above upper lip (Photos 1, 2 & 3)
    ctx.save();
    const stacheY = h * 0.606;
    for (let i = -24; i <= 24; i++) {
      const norm = i / 24;
      const centerDip = Math.abs(norm) < 0.15 ? 0.3 : 1.0;
      const edgeFade = Math.max(0, 1 - Math.pow(Math.abs(norm), 2.0));
      const alpha = 0.28 * centerDip * edgeFade;
      if (alpha < 0.02) continue;

      const x = cx + i * 1.15;
      const yCurve = stacheY + Math.pow(Math.abs(norm), 1.6) * 4.8;
      ctx.strokeStyle = `rgba(34, 24, 20, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x, yCurve - 2.4);
      ctx.lineTo(x + norm * 2.1, yCurve + 3.1);
      ctx.stroke();
    }
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates a fine directional hair-strand bump texture so Ansh's smooth straight-wavy
 * jet-black hair catches soft gallery specular highlights naturally.
 */
function createHairBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#787878';
    ctx.fillRect(0, 0, size, size);
    for (let x = 0; x < size; x += 2) {
      const shade = 96 + Math.round(Math.sin(x * 0.6) * 24 + Math.cos(x * 1.7) * 16);
      ctx.strokeStyle = `rgb(${shade},${shade},${shade})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + 2, size * 0.35, x - 2, size * 0.7, x, size);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Sculpts a smooth, realistic anatomical young-adult head geometry from a high-segment
 * sphere (tapered jaw, defined chin, subtle cheekbones, forehead contour, rounded cranium).
 */
function createSculptedHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.116, 40, 32);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const ny = y / 0.116;
    const nz = z / 0.116;
    const absNx = Math.abs(x) / 0.116;

    x *= 0.89;
    y *= 1.14;
    z *= 0.99;

    if (ny > 0.1 && nz < 0) {
      z -= 0.008 * Math.sin(ny * Math.PI * 0.5) * Math.abs(nz);
    }

    if (nz > 0.2 && ny > -0.25 && ny < 0.18 && absNx > 0.25 && absNx < 0.82) {
      const cheekFactor =
        Math.cos(((ny + 0.04) / 0.22) * Math.PI * 0.5) *
        Math.sin(((absNx - 0.25) / 0.57) * Math.PI);
      z += Math.max(0, cheekFactor) * 0.0055;
      x += Math.sign(x) * Math.max(0, cheekFactor) * 0.003;
    }

    if (nz > 0.55 && ny > -0.02 && ny < 0.24 && absNx > 0.15 && absNx < 0.52) {
      const eyeMask =
        Math.sin(((ny + 0.02) / 0.26) * Math.PI) *
        Math.sin(((absNx - 0.15) / 0.37) * Math.PI);
      z -= Math.max(0, eyeMask) * 0.0042;
    }

    if (ny < -0.1) {
      const jawT = Math.min(1, (-ny - 0.1) / 0.9);
      const smoothJaw = jawT * jawT * (3 - 2 * jawT);
      x *= 1 - smoothJaw * 0.24;
      if (nz > 0) {
        const chinCenter = Math.max(0, 1 - absNx * 2.0);
        z += Math.sin(jawT * Math.PI) * chinCenter * 0.01;
      } else {
        z *= 1 - smoothJaw * 0.14;
      }
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpts Ansh's signature smooth, full straight-wavy jet-black hair volume hugging the
 * head cleanly with a soft forward-swept crown and feathered front hairline (matching Photos 1–3
 * cleanly without any lumpy spheres).
 */
function createSculptedHairCrownGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.128, 36, 26, 0, Math.PI * 2, 0, Math.PI * 0.48);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const nx = x / 0.128;
    const ny = y / 0.128;
    const nz = z / 0.128;

    // Natural head-hugging proportions with slight natural volume on crown & slight right-to-left sweep
    x *= 0.93;
    y *= 1.09;
    z *= 1.03;

    // Subtle soft natural hair flow ripples along the crown & front fringe edge (NOT bulbous)
    const angle = Math.atan2(x, z);
    const wave =
      Math.sin(angle * 7.0 + ny * 2.2) * 0.0032 +
      Math.cos(angle * 11.0 - ny * 3.0) * 0.0018;
    const radialScale = 1 + wave * (1 - ny * 0.6) * 5.0;
    x *= radialScale;
    z *= radialScale;

    // Gentle forward-swept fringe fullness on upper forehead
    if (nz > 0.35 && ny > 0.05 && ny < 0.72) {
      const fringeBoost = Math.sin(((ny - 0.05) / 0.67) * Math.PI) * nz;
      z += fringeBoost * 0.013;
      // Subtle asymmetric natural sweep matching Photos 1 & 2
      y += Math.max(0, fringeBoost) * (0.005 + nx * 0.004);
    }

    // Taper smoothly down the back of the head toward the nape
    if (nz < -0.25 && ny < 0.4) {
      y -= Math.abs(nz) * 0.028;
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a single closed rounded-rectangular wire-frame eyeglass lens rim
 * matching Ansh's modern thin dark geometric glasses in the reference photos.
 */
function createEyeglassRimGeometry(width: number, height: number): THREE.TubeGeometry {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const pts = [
    new THREE.Vector3(-hw * 0.84, hh * 0.96, 0),
    new THREE.Vector3(0, hh * 1.0, 0.0015),
    new THREE.Vector3(hw * 0.84, hh * 0.96, 0),
    new THREE.Vector3(hw * 0.99, hh * 0.38, -0.001),
    new THREE.Vector3(hw * 0.92, -hh * 0.52, -0.0015),
    new THREE.Vector3(hw * 0.45, -hh * 0.98, 0),
    new THREE.Vector3(-hw * 0.45, -hh * 0.98, 0),
    new THREE.Vector3(-hw * 0.92, -hh * 0.52, -0.0015),
    new THREE.Vector3(-hw * 0.99, hh * 0.38, -0.001),
  ];
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.45);
  return new THREE.TubeGeometry(curve, 36, 0.0018, 8, true);
}

function createEyeglassLensGeometry(width: number, height: number): THREE.ShapeGeometry {
  const hw = width * 0.48;
  const hh = height * 0.48;
  const r = Math.min(hw, hh) * 0.44;
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, hh);
  shape.lineTo(hw - r, hh);
  shape.quadraticCurveTo(hw, hh, hw, hh - r);
  shape.lineTo(hw, -hh + r * 1.25);
  shape.quadraticCurveTo(hw, -hh, hw - r * 1.25, -hh);
  shape.lineTo(-hw + r * 1.25, -hh);
  shape.quadraticCurveTo(-hw, -hh, -hw, -hh + r * 1.25);
  shape.lineTo(-hw, hh - r);
  shape.quadraticCurveTo(-hw, hh, -hw + r, hh);
  return new THREE.ShapeGeometry(shape, 10);
}

interface ArticulatedArmRig {
  shoulder: THREE.Group;
  elbow: THREE.Group;
  wrist: THREE.Group;
  thumbPivot: THREE.Group;
  fingerProximal: THREE.Group[];
  fingerDistal: THREE.Group[];
}

/**
 * Realistic, tall (1.96m) 3D Editorial Host character ("Ansh") modeled directly
 * from the user's reference photos:
 * - Sculpted anatomical face, light youthful mustache, warm olive-tan skin, eye blinks
 * - Thin dark geometric wire-frame glasses & smooth tousled jet-black hair with feathered bangs
 * - Matte black relaxed button-down shirt worn open over crisp white crew-neck tee
 * - Light stone-grey relaxed cargo pants with 3D outer thigh pockets & modern sneakers
 * - Articulated shoulders, elbows, wrists, and 5-fingered hands for expressive talking gestures
 */
export class AnshCharacter {
  public readonly root: THREE.Group;
  public readonly hitMesh: THREE.Mesh;
  public readonly worldPos: THREE.Vector3;

  private bodyRoot: THREE.Group;
  private upperBodyGroup: THREE.Group;
  private headGroup: THREE.Group;
  private eyelidL: THREE.Mesh;
  private eyelidR: THREE.Mesh;
  private armL: ArticulatedArmRig;
  private armR: ArticulatedArmRig;
  private mouthMesh: THREE.Mesh;
  private lowerLipMesh: THREE.Mesh;

  private shirtMat: THREE.MeshStandardMaterial;
  private hoverRingMat: THREE.MeshBasicMaterial;
  private plaqueFaceMat: THREE.MeshStandardMaterial;

  private hoverAmount = 0;
  private nightMix = 0;
  private elapsedSec = 0;
  private disposed = false;
  private glbGroup: THREE.Group | null = null;
  private glbMaterials: THREE.MeshStandardMaterial[] = [];
  private glbUniforms: GlbRigUniforms = {
    uBreath: { value: 0 },
    uTorsoPitch: { value: 0 },
    uTorsoYaw: { value: 0 },
    uHeadPitch: { value: 0 },
    uHeadYaw: { value: 0 },
    uHeadRoll: { value: 0 },
    uArmRelax: { value: 0.42 },
    uArmPitchR: { value: 0 },
    uArmRollR: { value: 0 },
    uForearmPitchR: { value: 0 },
    uForearmYawR: { value: 0 },
    uArmPitchL: { value: 0 },
    uArmRollL: { value: 0 },
    uForearmPitchL: { value: 0 },
    uForearmYawL: { value: 0 },
  };
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(
    maxAnisotropy: number,
    onModelReady?: (kind: 'glb' | 'procedural') => void,
  ) {
    this.root = new THREE.Group();
    const pos = getCharacterWorldPosition(ANSH_CONFIG, 0);
    this.worldPos = new THREE.Vector3(pos.x, 0, pos.z);
    this.root.position.copy(this.worldPos);
    this.root.rotation.y = computeCharacterFacingYaw(ANSH_CONFIG);

    // Scale fallback procedural body cleanly to target taller height (1.96m)
    const heightScale = ANSH_CONFIG.height / BASE_RIG_HEIGHT;
    this.bodyRoot = new THREE.Group();
    this.bodyRoot.scale.setScalar(heightScale);
    this.root.add(this.bodyRoot);

    // Load photorealistic PBR GLB model asynchronously; swaps seamlessly once ready
    this.loadGlbModel(maxAnisotropy, onModelReady);

    // -------------------------------------------------------------------------
    // 1. Grounding Contact Shadow & Interactive Floor Highlight Disc
    // -------------------------------------------------------------------------
    const shadowTex = new THREE.CanvasTexture(
      createRadialDiscCanvas(
        'rgba(16, 14, 12, 0.48)',
        'rgba(16, 14, 12, 0.18)',
        'rgba(16, 14, 12, 0)',
      ),
    );
    const shadowGeo = new THREE.CircleGeometry(0.62, 32);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisc.position.y = 0.008;
    this.root.add(shadowDisc);

    const glowTex = new THREE.CanvasTexture(
      createRadialDiscCanvas(
        'rgba(255, 224, 168, 0.42)',
        'rgba(255, 214, 148, 0.14)',
        'rgba(255, 214, 148, 0)',
      ),
    );
    glowTex.colorSpace = THREE.SRGBColorSpace;
    const glowGeo = new THREE.CircleGeometry(0.86, 36);
    glowGeo.rotateX(-Math.PI / 2);
    this.hoverRingMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glowDisc = new THREE.Mesh(glowGeo, this.hoverRingMat);
    glowDisc.position.y = 0.014;
    this.root.add(glowDisc);

    this.disposables.push(shadowTex, shadowGeo, shadowMat, glowTex, glowGeo, this.hoverRingMat);

    // -------------------------------------------------------------------------
    // 2. Photo-Accurate Realistic Materials & Organic Woven Cotton Textures
    // -------------------------------------------------------------------------
    const faceTex = createAnshFaceTexture(maxAnisotropy);
    const hairBump = createHairBumpTexture(maxAnisotropy);
    const blackShirtTex = createCottonTwillTextures('#191b1f', 0.04, maxAnisotropy);
    const cargoPantsTex = createCottonTwillTextures('#cdd0ce', 0.055, maxAnisotropy);

    const headSkinMat = new THREE.MeshStandardMaterial({
      map: faceTex,
      roughness: 0.62,
      metalness: 0.0,
      envMapIntensity: 0.28,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xd2a482,
      roughness: 0.64,
      metalness: 0.0,
      envMapIntensity: 0.25,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: 0x151518,
      bumpMap: hairBump,
      bumpScale: 0.0038,
      roughness: 0.54,
      metalness: 0.05,
      envMapIntensity: 0.42,
    });
    const scleraMat = new THREE.MeshStandardMaterial({
      color: 0xf6f3ee,
      roughness: 0.28,
      metalness: 0.0,
    });
    const irisMat = new THREE.MeshStandardMaterial({
      color: 0x1a130f,
      roughness: 0.1,
      metalness: 0.06,
      envMapIntensity: 0.85,
    });
    const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const lipMat = new THREE.MeshStandardMaterial({
      color: 0xa46c5e,
      roughness: 0.56,
      metalness: 0.0,
    });
    const mouthInnerMat = new THREE.MeshStandardMaterial({
      color: 0x582c25,
      roughness: 0.72,
      metalness: 0.0,
    });
    const glassesFrameMat = new THREE.MeshStandardMaterial({
      color: 0x1f2126,
      roughness: 0.26,
      metalness: 0.74,
      envMapIntensity: 0.85,
    });
    const glassesLensMat = new THREE.MeshStandardMaterial({
      color: 0xe6eff8,
      roughness: 0.06,
      metalness: 0.14,
      transparent: true,
      opacity: 0.15,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // Matte black relaxed collared button-down shirt from photos
    this.shirtMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: blackShirtTex.map,
      bumpMap: blackShirtTex.bumpMap,
      bumpScale: 0.0035,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.22,
      emissive: new THREE.Color(0xffe0b2),
      emissiveIntensity: 0.0,
    });
    const shirtButtonMat = new THREE.MeshStandardMaterial({
      color: 0x353940,
      roughness: 0.4,
      metalness: 0.18,
    });
    // Crisp white crew-neck undershirt visible inside open black collar
    const whiteTeeMat = new THREE.MeshStandardMaterial({
      color: 0xf2f0eb,
      roughness: 0.86,
      metalness: 0.0,
      envMapIntensity: 0.2,
    });
    // Matte light stone-grey relaxed cargo pants (Photo 3, zero vertical stripes!)
    const cargoPantsMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: cargoPantsTex.map,
      bumpMap: cargoPantsTex.bumpMap,
      bumpScale: 0.0045,
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.18,
    });
    const cargoPocketDetailMat = new THREE.MeshStandardMaterial({
      color: 0xbec2c0,
      bumpMap: cargoPantsTex.bumpMap,
      bumpScale: 0.004,
      roughness: 0.9,
      metalness: 0.0,
    });
    const sneakerUpperMat = new THREE.MeshStandardMaterial({
      color: 0xdcded9,
      roughness: 0.72,
      metalness: 0.02,
    });
    const sneakerAccentMat = new THREE.MeshStandardMaterial({
      color: 0x2d3036,
      roughness: 0.65,
      metalness: 0.04,
    });
    const sneakerSoleMat = new THREE.MeshStandardMaterial({
      color: 0xf1f0ec,
      roughness: 0.84,
      metalness: 0.0,
    });
    const bronzeStandMat = new THREE.MeshStandardMaterial({
      color: 0x2c2722,
      roughness: 0.44,
      metalness: 0.35,
    });

    this.disposables.push(
      faceTex,
      hairBump,
      blackShirtTex.map,
      blackShirtTex.bumpMap,
      cargoPantsTex.map,
      cargoPantsTex.bumpMap,
      headSkinMat,
      skinMat,
      hairMat,
      scleraMat,
      irisMat,
      catchlightMat,
      lipMat,
      mouthInnerMat,
      glassesFrameMat,
      glassesLensMat,
      this.shirtMat,
      shirtButtonMat,
      whiteTeeMat,
      cargoPantsMat,
      cargoPocketDetailMat,
      sneakerUpperMat,
      sneakerAccentMat,
      sneakerSoleMat,
      bronzeStandMat,
    );

    // -------------------------------------------------------------------------
    // 3. Lower Body — Sneakers & Light Stone-Grey Relaxed Cargo Pants (Photo 3)
    // -------------------------------------------------------------------------
    const soleGeo = new THREE.BoxGeometry(0.1, 0.028, 0.245);
    const shoeUpperGeo = new THREE.CapsuleGeometry(0.048, 0.13, 8, 14);
    shoeUpperGeo.rotateX(Math.PI / 2);
    const heelAccentGeo = new THREE.BoxGeometry(0.096, 0.048, 0.068);
    const ankleCuffGeo = new THREE.CylinderGeometry(0.063, 0.059, 0.068, 16);

    const legProfile = [
      new THREE.Vector2(0.055, 0.0),   // Ankle hem
      new THREE.Vector2(0.067, 0.05),  // Casual ankle drape
      new THREE.Vector2(0.064, 0.19),  // Calf
      new THREE.Vector2(0.072, 0.36),  // Knee
      new THREE.Vector2(0.076, 0.45),  // Above knee crease
      new THREE.Vector2(0.082, 0.62),  // Mid thigh
      new THREE.Vector2(0.076, 0.74),  // Upper thigh (stays strictly inside shirt hem)
    ];
    const legGeo = new THREE.LatheGeometry(legProfile, 22);

    const cargoPocketGeo = new THREE.BoxGeometry(0.032, 0.16, 0.124);
    const cargoFlapGeo = new THREE.BoxGeometry(0.038, 0.044, 0.128);
    const cargoPleatGeo = new THREE.BoxGeometry(0.008, 0.12, 0.012);

    // Slimmer pelvis cleanly tucked INSIDE the untucked black shirt hem (zero grey corner bleed!)
    const pelvisGeo = new THREE.CylinderGeometry(0.126, 0.142, 0.15, 20);
    this.disposables.push(
      soleGeo,
      shoeUpperGeo,
      heelAccentGeo,
      ankleCuffGeo,
      legGeo,
      cargoPocketGeo,
      cargoFlapGeo,
      cargoPleatGeo,
      pelvisGeo,
    );

    for (const side of [-1, 1] as const) {
      const footX = side * 0.102;

      const footGroup = new THREE.Group();
      footGroup.position.set(footX, 0, 0.014);
      footGroup.rotation.y = side * 0.09;

      const sole = new THREE.Mesh(soleGeo, sneakerSoleMat);
      sole.position.set(0, 0.014, 0.02);
      footGroup.add(sole);

      const upper = new THREE.Mesh(shoeUpperGeo, sneakerUpperMat);
      upper.scale.set(1.02, 0.86, 1.0);
      upper.position.set(0, 0.048, 0.022);
      footGroup.add(upper);

      const heel = new THREE.Mesh(heelAccentGeo, sneakerAccentMat);
      heel.position.set(0, 0.052, -0.068);
      footGroup.add(heel);

      const cuff = new THREE.Mesh(ankleCuffGeo, cargoPantsMat);
      cuff.position.set(0, 0.095, -0.008);
      footGroup.add(cuff);
      this.bodyRoot.add(footGroup);

      const legGroup = new THREE.Group();
      legGroup.position.set(footX, 0.085, 0);
      const legMesh = new THREE.Mesh(legGeo, cargoPantsMat);
      legMesh.scale.set(1.0, 1.0, 1.04);
      legGroup.add(legMesh);

      // 3D outer-thigh cargo pouch pocket + beveled flap (matching Photo 3!)
      const pocket = new THREE.Mesh(cargoPocketGeo, cargoPantsMat);
      pocket.position.set(side * 0.084, 0.515, 0.008);
      pocket.rotation.z = side * -0.05;
      legGroup.add(pocket);

      const pleat = new THREE.Mesh(cargoPleatGeo, cargoPocketDetailMat);
      pleat.position.set(side * 0.1, 0.495, 0.008);
      legGroup.add(pleat);

      const flap = new THREE.Mesh(cargoFlapGeo, cargoPocketDetailMat);
      flap.position.set(side * 0.086, 0.583, 0.009);
      flap.rotation.z = side * -0.1;
      legGroup.add(flap);

      this.bodyRoot.add(legGroup);
    }

    const pelvis = new THREE.Mesh(pelvisGeo, cargoPantsMat);
    pelvis.scale.set(0.95, 1.0, 0.58);
    pelvis.position.set(0, 0.84, 0);
    this.bodyRoot.add(pelvis);

    // -------------------------------------------------------------------------
    // 4. Upper Body — Matte Black Button-Down Shirt Over Crisp White Tee
    // -------------------------------------------------------------------------
    this.upperBodyGroup = new THREE.Group();
    this.upperBodyGroup.position.set(0, 0.91, 0);
    this.bodyRoot.add(this.upperBodyGroup);

    // Relaxed untucked black shirt draping naturally over the top of the cargo pants
    const shirtProfile = [
      new THREE.Vector2(0.184, -0.105), // Generous relaxed untucked hem covering hips cleanly
      new THREE.Vector2(0.178, -0.02),  // Soft hip drape
      new THREE.Vector2(0.162, 0.14),   // Slim natural torso
      new THREE.Vector2(0.175, 0.31),   // Ribcage
      new THREE.Vector2(0.188, 0.425),  // Upper chest
      new THREE.Vector2(0.145, 0.485),  // Sloped natural shoulders
      new THREE.Vector2(0.082, 0.506),  // Neckline
    ];
    const torsoGeo = new THREE.LatheGeometry(shirtProfile, 28);
    const torso = new THREE.Mesh(torsoGeo, this.shirtMat);
    torso.scale.set(1.08, 1.0, 0.67);
    this.upperBodyGroup.add(torso);

    // Gently sloped anatomical shoulder yoke (never blocky or squared!)
    const shoulderYokeGeo = new THREE.CapsuleGeometry(0.062, 0.275, 10, 18);
    shoulderYokeGeo.rotateZ(Math.PI / 2);
    const shoulderYoke = new THREE.Mesh(shoulderYokeGeo, this.shirtMat);
    shoulderYoke.scale.set(1.0, 0.78, 0.88);
    shoulderYoke.position.set(0, 0.442, 0);
    this.upperBodyGroup.add(shoulderYoke);

    // Crisp white crew-neck undershirt visible cleanly inside the open black V-neck collar
    const teeTriangle = new THREE.Shape();
    teeTriangle.moveTo(-0.064, 0.094);
    teeTriangle.quadraticCurveTo(0, 0.076, 0.064, 0.094);
    teeTriangle.lineTo(0.038, -0.006);
    teeTriangle.quadraticCurveTo(0, -0.052, -0.038, -0.006);
    teeTriangle.closePath();
    const teeChestGeo = new THREE.ExtrudeGeometry(teeTriangle, {
      depth: 0.016,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.002,
      bevelSegments: 3,
    });
    const teeChest = new THREE.Mesh(teeChestGeo, whiteTeeMat);
    teeChest.position.set(0, 0.402, 0.114);
    teeChest.rotation.x = -0.32;
    this.upperBodyGroup.add(teeChest);

    // White crew-neck collar rib band hugging the neck base
    const teeCollarGeo = new THREE.TorusGeometry(0.062, 0.009, 10, 22);
    teeCollarGeo.rotateX(Math.PI / 2 + 0.16);
    const teeCollar = new THREE.Mesh(teeCollarGeo, whiteTeeMat);
    teeCollar.position.set(0, 0.494, 0.022);
    this.upperBodyGroup.add(teeCollar);

    // Natural unfolded black spread shirt collar wrapping smoothly around the neck
    const collarBackGeo = new THREE.CylinderGeometry(
      0.082,
      0.09,
      0.058,
      20,
      1,
      true,
      Math.PI * 0.62,
      Math.PI * 1.76,
    );
    const collarBack = new THREE.Mesh(collarBackGeo, this.shirtMat);
    collarBack.position.set(0, 0.496, -0.004);
    this.upperBodyGroup.add(collarBack);

    const collarPointGeo = new THREE.BoxGeometry(0.062, 0.048, 0.012);
    const vLapelGeo = new THREE.BoxGeometry(0.028, 0.155, 0.012);
    for (const side of [-1, 1] as const) {
      const point = new THREE.Mesh(collarPointGeo, this.shirtMat);
      point.position.set(side * 0.07, 0.484, 0.064);
      point.rotation.set(0.28, side * -0.46, side * 0.38);
      this.upperBodyGroup.add(point);

      const lapel = new THREE.Mesh(vLapelGeo, this.shirtMat);
      lapel.position.set(side * 0.042, 0.402, 0.116);
      lapel.rotation.set(-0.1, side * 0.16, side * -0.32);
      this.upperBodyGroup.add(lapel);
    }

    // Center front button placket + 5 subtle dark matte shirt buttons
    const placketGeo = new THREE.BoxGeometry(0.026, 0.44, 0.011);
    const placket = new THREE.Mesh(placketGeo, this.shirtMat);
    placket.position.set(0, 0.118, 0.121);
    this.upperBodyGroup.add(placket);

    const btnGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.006, 12);
    btnGeo.rotateX(Math.PI / 2);
    for (const by of [0.3, 0.21, 0.12, 0.03, -0.055]) {
      const btn = new THREE.Mesh(btnGeo, shirtButtonMat);
      btn.position.set(0, by, 0.129);
      this.upperBodyGroup.add(btn);
    }

    // Tiny white woven brand tab near bottom-left placket hem (matching Photo 3!)
    const hemTagGeo = new THREE.BoxGeometry(0.009, 0.03, 0.007);
    const hemTag = new THREE.Mesh(hemTagGeo, whiteTeeMat);
    hemTag.position.set(-0.024, -0.082, 0.124);
    hemTag.rotation.z = 0.22;
    this.upperBodyGroup.add(hemTag);

    this.disposables.push(
      torsoGeo,
      shoulderYokeGeo,
      teeChestGeo,
      teeCollarGeo,
      collarBackGeo,
      collarPointGeo,
      vLapelGeo,
      placketGeo,
      btnGeo,
      hemTagGeo,
    );

    // -------------------------------------------------------------------------
    // 5. Articulated Long-Sleeve Arms, Wrists & 5-Fingered Hands
    // -------------------------------------------------------------------------
    const shoulderBallGeo = new THREE.SphereGeometry(0.052, 14, 12);
    const upperSleeveGeo = new THREE.CylinderGeometry(0.05, 0.043, 0.245, 16);
    const elbowBallGeo = new THREE.SphereGeometry(0.043, 14, 12);
    const foreSleeveGeo = new THREE.CylinderGeometry(0.042, 0.036, 0.23, 16);
    const shirtCuffGeo = new THREE.CylinderGeometry(0.038, 0.039, 0.042, 14);
    const wristGeo = new THREE.CylinderGeometry(0.027, 0.025, 0.032, 12);
    const palmGeo = new THREE.BoxGeometry(0.06, 0.072, 0.022);
    const fingerProxGeo = new THREE.CapsuleGeometry(0.007, 0.027, 6, 8);
    const fingerDistGeo = new THREE.CapsuleGeometry(0.006, 0.023, 6, 8);
    const thumbProxGeo = new THREE.CapsuleGeometry(0.008, 0.022, 6, 8);
    const thumbDistGeo = new THREE.CapsuleGeometry(0.007, 0.019, 6, 8);

    this.disposables.push(
      shoulderBallGeo,
      upperSleeveGeo,
      elbowBallGeo,
      foreSleeveGeo,
      shirtCuffGeo,
      wristGeo,
      palmGeo,
      fingerProxGeo,
      fingerDistGeo,
      thumbProxGeo,
      thumbDistGeo,
    );

    const buildArticulatedArm = (side: -1 | 1): ArticulatedArmRig => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.204, 0.432, 0);
      this.upperBodyGroup.add(shoulder);

      const shoulderBall = new THREE.Mesh(shoulderBallGeo, this.shirtMat);
      shoulder.add(shoulderBall);

      const upperSleeve = new THREE.Mesh(upperSleeveGeo, this.shirtMat);
      upperSleeve.position.set(0, -0.125, 0);
      shoulder.add(upperSleeve);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.252, 0);
      shoulder.add(elbow);

      const elbowBall = new THREE.Mesh(elbowBallGeo, this.shirtMat);
      elbow.add(elbowBall);

      const foreSleeve = new THREE.Mesh(foreSleeveGeo, this.shirtMat);
      foreSleeve.position.set(0, -0.118, 0);
      elbow.add(foreSleeve);

      const cuff = new THREE.Mesh(shirtCuffGeo, this.shirtMat);
      cuff.position.set(0, -0.238, 0);
      elbow.add(cuff);

      const wrist = new THREE.Group();
      wrist.position.set(0, -0.264, 0);
      elbow.add(wrist);

      const wristMesh = new THREE.Mesh(wristGeo, skinMat);
      wristMesh.position.set(0, -0.012, 0);
      wrist.add(wristMesh);

      const palm = new THREE.Mesh(palmGeo, skinMat);
      palm.position.set(0, -0.052, 0.002);
      wrist.add(palm);

      const thumbPivot = new THREE.Group();
      thumbPivot.position.set(-side * 0.03, -0.043, 0.01);
      thumbPivot.rotation.set(0.18, side * -0.45, side * -0.58);
      const thumbProx = new THREE.Mesh(thumbProxGeo, skinMat);
      thumbProx.position.set(0, -0.014, 0);
      thumbPivot.add(thumbProx);
      const thumbDist = new THREE.Mesh(thumbDistGeo, skinMat);
      thumbDist.position.set(0, -0.037, 0.004);
      thumbDist.rotation.x = 0.28;
      thumbPivot.add(thumbDist);
      wrist.add(thumbPivot);

      const fingerProximal: THREE.Group[] = [];
      const fingerDistal: THREE.Group[] = [];
      const fingerSpecs = [
        { x: -side * 0.021, scaleY: 0.96, splay: -side * 0.06 },
        { x: -side * 0.007, scaleY: 1.06, splay: -side * 0.015 },
        { x: side * 0.008, scaleY: 0.98, splay: side * 0.025 },
        { x: side * 0.021, scaleY: 0.82, splay: side * 0.07 },
      ];

      for (const spec of fingerSpecs) {
        const proxGroup = new THREE.Group();
        proxGroup.position.set(spec.x, -0.086, 0.003);
        proxGroup.rotation.z = spec.splay;

        const proxMesh = new THREE.Mesh(fingerProxGeo, skinMat);
        proxMesh.scale.set(1, spec.scaleY, 1);
        proxMesh.position.set(0, -0.016 * spec.scaleY, 0);
        proxGroup.add(proxMesh);

        const distGroup = new THREE.Group();
        distGroup.position.set(0, -0.033 * spec.scaleY, 0);
        const distMesh = new THREE.Mesh(fingerDistGeo, skinMat);
        distMesh.scale.set(1, spec.scaleY, 1);
        distMesh.position.set(0, -0.014 * spec.scaleY, 0);
        distGroup.add(distMesh);

        proxGroup.add(distGroup);
        wrist.add(proxGroup);
        fingerProximal.push(proxGroup);
        fingerDistal.push(distGroup);
      }

      return { shoulder, elbow, wrist, thumbPivot, fingerProximal, fingerDistal };
    };

    this.armL = buildArticulatedArm(-1);
    this.armR = buildArticulatedArm(1);

    // -------------------------------------------------------------------------
    // 6. Neck, Realistic Sculpted Head, Blinking Eyes, Glasses & Smooth Hair
    // -------------------------------------------------------------------------
    const neckGeo = new THREE.CylinderGeometry(0.048, 0.058, 0.125, 18);
    const neck = new THREE.Mesh(neckGeo, skinMat);
    neck.position.set(0, 0.512, 0.006);
    this.upperBodyGroup.add(neck);

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.568, 0.01);
    this.upperBodyGroup.add(this.headGroup);

    const headGeo = createSculptedHeadGeometry();
    const headMesh = new THREE.Mesh(headGeo, headSkinMat);
    headMesh.position.set(0, 0.128, 0);
    this.headGroup.add(headMesh);

    const earGeo = new THREE.SphereGeometry(0.025, 12, 10);
    const earInnerGeo = new THREE.SphereGeometry(0.014, 10, 8);
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(earGeo, skinMat);
      ear.scale.set(0.45, 1.15, 0.72);
      ear.position.set(side * 0.104, 0.124, -0.004);
      ear.rotation.y = side * -0.18;
      this.headGroup.add(ear);

      const earInner = new THREE.Mesh(earInnerGeo, lipMat);
      earInner.scale.set(0.32, 0.8, 0.5);
      earInner.position.set(side * 0.108, 0.122, -0.002);
      this.headGroup.add(earInner);
    }

    // Realistic sculpted nose (bridge + tip + nostril wings)
    const noseBridgeGeo = new THREE.CapsuleGeometry(0.0105, 0.032, 8, 10);
    const noseBridge = new THREE.Mesh(noseBridgeGeo, skinMat);
    noseBridge.position.set(0, 0.124, 0.112);
    noseBridge.rotation.x = -0.24;
    this.headGroup.add(noseBridge);

    const noseTipGeo = new THREE.SphereGeometry(0.013, 12, 10);
    const noseTip = new THREE.Mesh(noseTipGeo, skinMat);
    noseTip.scale.set(1.06, 0.84, 0.94);
    noseTip.position.set(0, 0.105, 0.123);
    this.headGroup.add(noseTip);

    const nostrilGeo = new THREE.SphereGeometry(0.0072, 8, 8);
    for (const side of [-1, 1] as const) {
      const wing = new THREE.Mesh(nostrilGeo, skinMat);
      wing.scale.set(1.0, 0.72, 0.85);
      wing.position.set(side * 0.0105, 0.102, 0.115);
      this.headGroup.add(wing);
    }

    // Realistic dark eyes + upper blinking eyelids + natural dark eyebrows
    const scleraGeo = new THREE.SphereGeometry(0.0148, 14, 12);
    const irisGeo = new THREE.SphereGeometry(0.0102, 14, 12);
    const catchGeo = new THREE.SphereGeometry(0.0031, 8, 8);
    const eyelidGeo = new THREE.SphereGeometry(
      0.016,
      14,
      10,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.56,
    );
    const browGeo = new THREE.CapsuleGeometry(0.005, 0.031, 6, 10);
    browGeo.rotateZ(Math.PI / 2);

    const buildEye = (side: -1 | 1): THREE.Mesh => {
      const ex = side * 0.038;
      const ey = 0.142;
      const ez = 0.102;

      const sclera = new THREE.Mesh(scleraGeo, scleraMat);
      sclera.scale.set(1.08, 0.82, 0.62);
      sclera.position.set(ex, ey, ez);
      this.headGroup.add(sclera);

      const iris = new THREE.Mesh(irisGeo, irisMat);
      iris.scale.set(1.0, 0.96, 0.65);
      iris.position.set(ex, ey, ez + 0.0068);
      this.headGroup.add(iris);

      const catchlight = new THREE.Mesh(catchGeo, catchlightMat);
      catchlight.position.set(ex + 0.0034, ey + 0.003, ez + 0.0138);
      this.headGroup.add(catchlight);

      const eyelid = new THREE.Mesh(eyelidGeo, skinMat);
      eyelid.scale.set(1.1, 0.9, 0.72);
      eyelid.position.set(ex, ey + 0.001, ez + 0.001);
      eyelid.rotation.x = -0.35;
      this.headGroup.add(eyelid);

      const brow = new THREE.Mesh(browGeo, hairMat);
      brow.position.set(ex, ey + 0.022, ez + 0.008);
      brow.rotation.set(0.08, side * 0.12, side * -0.08);
      this.headGroup.add(brow);

      return eyelid;
    };

    this.eyelidL = buildEye(-1);
    this.eyelidR = buildEye(1);

    // Subtle sculpted natural lips & neatly recessed speaking mouth opening
    const upperLipGeo = new THREE.CapsuleGeometry(0.0044, 0.032, 6, 12);
    upperLipGeo.rotateZ(Math.PI / 2);
    const upperLip = new THREE.Mesh(upperLipGeo, lipMat);
    upperLip.position.set(0, 0.072, 0.109);
    upperLip.scale.set(1.0, 0.72, 0.65);
    this.headGroup.add(upperLip);

    const mouthGeo = new THREE.SphereGeometry(0.016, 12, 10);
    this.mouthMesh = new THREE.Mesh(mouthGeo, mouthInnerMat);
    this.mouthMesh.position.set(0, 0.067, 0.1045);
    this.mouthMesh.scale.set(1.05, 0.18, 0.35);
    this.headGroup.add(this.mouthMesh);

    const lowerLipGeo = new THREE.CapsuleGeometry(0.0048, 0.027, 6, 12);
    lowerLipGeo.rotateZ(Math.PI / 2);
    this.lowerLipMesh = new THREE.Mesh(lowerLipGeo, lipMat);
    this.lowerLipMesh.position.set(0, 0.064, 0.108);
    this.lowerLipMesh.scale.set(1.0, 0.76, 0.65);
    this.headGroup.add(this.lowerLipMesh);

    // -------------------------------------------------------------------------
    // 7. Iconic Thin Dark Geometric Wire-Frame Glasses (Photos 1 & 3)
    // -------------------------------------------------------------------------
    const glassesGroup = new THREE.Group();
    glassesGroup.position.set(0, 0.141, 0.119);
    this.headGroup.add(glassesGroup);

    const rimGeo = createEyeglassRimGeometry(0.056, 0.044);
    const lensGeo = createEyeglassLensGeometry(0.056, 0.044);
    const templeCurveL = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.074, 0.009, -0.001),
      new THREE.Vector3(-0.098, 0.008, -0.032),
      new THREE.Vector3(-0.105, 0.004, -0.108),
      new THREE.Vector3(-0.104, -0.016, -0.132),
    ]);
    const templeCurveR = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.074, 0.009, -0.001),
      new THREE.Vector3(0.098, 0.008, -0.032),
      new THREE.Vector3(0.105, 0.004, -0.108),
      new THREE.Vector3(0.104, -0.016, -0.132),
    ]);
    const templeGeoL = new THREE.TubeGeometry(templeCurveL, 20, 0.0016, 6, false);
    const templeGeoR = new THREE.TubeGeometry(templeCurveR, 20, 0.0016, 6, false);

    const bridgeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.012, 0.008, 0.0),
      new THREE.Vector3(0, 0.012, 0.006),
      new THREE.Vector3(0.012, 0.008, 0.0),
    ]);
    const bridgeGeo = new THREE.TubeGeometry(bridgeCurve, 12, 0.0017, 6, false);

    for (const side of [-1, 1] as const) {
      const rim = new THREE.Mesh(rimGeo, glassesFrameMat);
      rim.position.set(side * 0.04, 0, 0);
      rim.rotation.y = side * -0.08;
      glassesGroup.add(rim);

      const lens = new THREE.Mesh(lensGeo, glassesLensMat);
      lens.position.set(side * 0.04, 0, -0.0005);
      lens.rotation.y = side * -0.08;
      glassesGroup.add(lens);
    }
    glassesGroup.add(new THREE.Mesh(bridgeGeo, glassesFrameMat));
    glassesGroup.add(new THREE.Mesh(templeGeoL, glassesFrameMat));
    glassesGroup.add(new THREE.Mesh(templeGeoR, glassesFrameMat));

    // -------------------------------------------------------------------------
    // 8. Smooth Straight-Wavy Jet-Black Hair & Feathered Bangs (Photos 1–3)
    // -------------------------------------------------------------------------
    const hairGroup = new THREE.Group();
    this.headGroup.add(hairGroup);

    // Continuous smooth sculpted hair crown hugging the skull cleanly above eyebrows
    const hairCrownGeo = createSculptedHairCrownGeometry();
    const hairCrown = new THREE.Mesh(hairCrownGeo, hairMat);
    hairCrown.position.set(0, 0.15, -0.012);
    hairCrown.rotation.x = -0.44;
    hairGroup.add(hairCrown);

    // Smooth back nape taper
    const hairBackGeo = new THREE.SphereGeometry(0.114, 18, 16);
    const hairBack = new THREE.Mesh(hairBackGeo, hairMat);
    hairBack.scale.set(0.92, 0.96, 0.78);
    hairBack.position.set(0, 0.132, -0.04);
    hairGroup.add(hairBack);

    // Sleek, thin, flat feathered fringe locks sweeping softly across the upper forehead
    const strandGeo = new THREE.ConeGeometry(0.017, 0.062, 8);
    const fringeSpecs: Array<{
      pos: [number, number, number];
      rot: [number, number, number];
      scale: [number, number, number];
    }> = [
      { pos: [-0.072, 0.21, 0.068], rot: [2.85, 0.45, 0.32], scale: [1.02, 0.95, 0.34] },
      { pos: [-0.044, 0.216, 0.088], rot: [2.9, 0.24, 0.24], scale: [1.14, 1.0, 0.34] },
      { pos: [-0.015, 0.219, 0.098], rot: [2.94, 0.08, 0.18], scale: [1.18, 1.02, 0.34] },
      { pos: [0.016, 0.22, 0.098], rot: [2.94, -0.06, -0.14], scale: [1.18, 1.02, 0.34] },
      { pos: [0.045, 0.215, 0.088], rot: [2.9, -0.24, -0.24], scale: [1.12, 0.98, 0.34] },
      { pos: [0.072, 0.209, 0.068], rot: [2.85, -0.42, -0.32], scale: [1.0, 0.94, 0.34] },
    ];
    for (const s of fringeSpecs) {
      const strand = new THREE.Mesh(strandGeo, hairMat);
      strand.position.set(...s.pos);
      strand.rotation.set(...s.rot);
      strand.scale.set(...s.scale);
      hairGroup.add(strand);
    }

    // Tapered textured temples & neat sideburns framing the sides cleanly
    const sideHairGeo = new THREE.CapsuleGeometry(0.015, 0.058, 8, 10);
    for (const side of [-1, 1] as const) {
      const temple = new THREE.Mesh(sideHairGeo, hairMat);
      temple.position.set(side * 0.101, 0.166, 0.014);
      temple.rotation.set(0.12, 0, side * -0.06);
      temple.scale.set(0.68, 1.0, 1.15);
      hairGroup.add(temple);
    }

    this.disposables.push(
      neckGeo,
      headGeo,
      earGeo,
      earInnerGeo,
      noseBridgeGeo,
      noseTipGeo,
      nostrilGeo,
      scleraGeo,
      irisGeo,
      catchGeo,
      eyelidGeo,
      browGeo,
      upperLipGeo,
      mouthGeo,
      lowerLipGeo,
      rimGeo,
      lensGeo,
      templeGeoL,
      templeGeoR,
      bridgeGeo,
      hairCrownGeo,
      hairBackGeo,
      strandGeo,
      sideHairGeo,
    );

    // -------------------------------------------------------------------------
    // 9. Floor-Level Architectural Nameplate ("Ansh — Editorial Host")
    // -------------------------------------------------------------------------
    const nameplateGroup = new THREE.Group();
    nameplateGroup.position.set(0.46, 0, 0.26);
    nameplateGroup.rotation.y = -0.22;
    this.root.add(nameplateGroup);

    const standBaseGeo = new THREE.BoxGeometry(0.36, 0.028, 0.18);
    const standBase = new THREE.Mesh(standBaseGeo, bronzeStandMat);
    standBase.position.y = 0.014;
    nameplateGroup.add(standBase);

    const standPostGeo = new THREE.CylinderGeometry(0.012, 0.014, 0.24, 10);
    const standPost = new THREE.Mesh(standPostGeo, bronzeStandMat);
    standPost.position.set(0, 0.13, -0.015);
    nameplateGroup.add(standPost);

    const platePivot = new THREE.Group();
    platePivot.position.set(0, 0.255, 0);
    platePivot.rotation.x = -0.58;
    nameplateGroup.add(platePivot);

    const plateBackGeo = new THREE.BoxGeometry(0.46, 0.155, 0.014);
    const plateBack = new THREE.Mesh(plateBackGeo, bronzeStandMat);
    platePivot.add(plateBack);

    const plaqueCanvas = createNameplateCanvas(ANSH_CONFIG.name, ANSH_CONFIG.role);
    const plaqueTex = new THREE.CanvasTexture(plaqueCanvas);
    plaqueTex.colorSpace = THREE.SRGBColorSpace;
    plaqueTex.anisotropy = maxAnisotropy;

    this.plaqueFaceMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: plaqueTex,
      roughness: 0.9,
      metalness: 0.0,
      envMapIntensity: 0.15,
    });
    const plateFaceGeo = new THREE.PlaneGeometry(0.44, 0.138);
    const plateFace = new THREE.Mesh(plateFaceGeo, this.plaqueFaceMat);
    plateFace.position.z = 0.008;
    platePivot.add(plateFace);

    this.disposables.push(
      standBaseGeo,
      standPostGeo,
      plateBackGeo,
      plaqueTex,
      this.plaqueFaceMat,
      plateFaceGeo,
    );

    // -------------------------------------------------------------------------
    // 10. Invisible Raycast Hit Proxy Covering Taller Ansh + Nameplate
    // -------------------------------------------------------------------------
    const hitGeo = new THREE.BoxGeometry(0.92, ANSH_CONFIG.height + 0.08, 0.7);
    const hitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    });
    this.hitMesh = new THREE.Mesh(hitGeo, hitMat);
    this.hitMesh.position.set(0.08, (ANSH_CONFIG.height + 0.08) * 0.5, 0.04);
    this.root.add(this.hitMesh);
    this.disposables.push(hitGeo, hitMat);
  }

  /**
   * Injects lightweight GPU vertex-shader rigging into the PBR GLB material via
   * `onBeforeCompile` so the unrigged high-poly mesh naturally relaxes out of its
   * A-pose, breathes, nods, and performs expressive talking hand/arm gestures at
   * full 60fps while preserving 100% of Three.js PBR lighting and normal maps.
   */
  private attachGlbRigShader(mat: THREE.MeshStandardMaterial) {
    const uniforms = this.glbUniforms;
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);

      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
        uniform float uBreath;
        uniform float uTorsoPitch;
        uniform float uTorsoYaw;
        uniform float uHeadPitch;
        uniform float uHeadYaw;
        uniform float uHeadRoll;
        uniform float uArmRelax;
        uniform float uArmPitchR;
        uniform float uArmRollR;
        uniform float uForearmPitchR;
        uniform float uForearmYawR;
        uniform float uArmPitchL;
        uniform float uArmRollL;
        uniform float uForearmPitchL;
        uniform float uForearmYawL;

        vec3 anshRotX(vec3 v, float a) {
          float c = cos(a); float s = sin(a);
          return vec3(v.x, v.y * c - v.z * s, v.y * s + v.z * c);
        }
        vec3 anshRotY(vec3 v, float a) {
          float c = cos(a); float s = sin(a);
          return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c);
        }
        vec3 anshRotZ(vec3 v, float a) {
          float c = cos(a); float s = sin(a);
          return vec3(v.x * c - v.y * s, v.x * s + v.y * c, v.z);
        }

        void anshDeform(vec3 pIn, vec3 nIn, out vec3 pOut, out vec3 nOut) {
          vec3 p = pIn;
          vec3 n = nIn;

          // 1. Exact spatial body masks measured from ansh_pbr.glb (height 1.77m, A-pose arms)
          float sideSign = pIn.x >= 0.0 ? 1.0 : -1.0;
          float absX = abs(pIn.x);

          // Diagonal torso-to-arm boundary: cleanly excludes flared hoodie pockets (|x| <= 0.22 at y=0.85)
          // while smoothly capturing upper arms & shoulders (y=1.12..1.30)
          float torsoEdge = mix(0.285, 0.145, smoothstep(0.84, 1.24, pIn.y));
          float wArm = smoothstep(torsoEdge, torsoEdge + 0.065, absX)
            * smoothstep(0.81, 0.87, pIn.y)
            * (1.0 - smoothstep(1.31, 1.38, pIn.y));

          // Distance along A-pose arm axis from shoulder (0.165, 1.255) toward hand (0.60, 0.88)
          vec2 relArm = vec2(absX - 0.165, pIn.y - 1.255);
          float alongArm = dot(relArm, vec2(0.755, -0.655));
          float wForearm = wArm * smoothstep(0.20, 0.31, alongArm);

          // Select left (+X) vs right (-X) arm gesture parameters
          float isLeft = step(0.0, pIn.x);
          float armPitch = mix(uArmPitchR, uArmPitchL, isLeft);
          float armRoll = mix(uArmRollR, uArmRollL, isLeft);
          float forePitch = mix(uForearmPitchR, uForearmPitchL, isLeft);
          float foreYaw = mix(uForearmYawR, uForearmYawL, isLeft);

          // 2. Forearm + hand flexion & inward conversational gesture around measured elbow pivot
          if (wForearm > 0.001) {
            vec3 elbowPivot = vec3(sideSign * 0.355, 1.07, 0.0);
            vec3 localF = p - elbowPivot;
            float foldZ = sideSign * max(0.0, -forePitch) * 0.22 * wForearm;
            vec3 rotF = anshRotY(
              anshRotX(anshRotZ(localF, foldZ), forePitch * wForearm),
              foreYaw * wForearm
            );
            p = elbowPivot + rotF;
            n = anshRotY(
              anshRotX(anshRotZ(n, foldZ), forePitch * wForearm),
              foreYaw * wForearm
            );
          }

          // 3. Whole-arm relax out of A-pose + expressive shoulder lift around measured shoulder pivot
          if (wArm > 0.001) {
            vec3 shPivot = vec3(sideSign * 0.165, 1.255, -0.01);
            vec3 localA = p - shPivot;
            float dropAngle = (-sideSign * uArmRelax + armRoll) * wArm;
            float liftAngle = armPitch * wArm;
            vec3 rotA = anshRotX(anshRotZ(localA, dropAngle), liftAngle);
            p = shPivot + rotA;
            n = anshRotX(anshRotZ(n, dropAngle), liftAngle);
          }

          // 4. Head nod, turn & tilt pivoted smoothly at anatomical neck (y = 1.39)
          float wHead = smoothstep(1.35, 1.44, pIn.y) * (1.0 - smoothstep(0.20, 0.27, absX));
          if (wHead > 0.001) {
            vec3 neckPivot = vec3(0.0, 1.39, 0.01);
            vec3 localH = p - neckPivot;
            vec3 rotH = anshRotY(anshRotX(anshRotZ(localH, uHeadRoll * wHead), uHeadPitch * wHead), uHeadYaw * wHead);
            p = neckPivot + rotH;
            n = anshRotY(anshRotX(anshRotZ(n, uHeadRoll * wHead), uHeadPitch * wHead), uHeadYaw * wHead);
          }

          // 5. Gentle breathing lift & subtle upper-body sway (feet y < 0.76 stay 100% locked!)
          float wUpper = smoothstep(0.76, 1.02, pIn.y);
          if (wUpper > 0.001) {
            vec3 waistPivot = vec3(0.0, 0.88, 0.0);
            vec3 localU = p - waistPivot;
            vec3 rotU = anshRotY(anshRotX(localU, uTorsoPitch * wUpper), uTorsoYaw * wUpper);
            p = waistPivot + rotU;
            p.y += uBreath * wUpper;
            float chestMask = smoothstep(1.02, 1.22, pIn.y) * (1.0 - smoothstep(1.30, 1.40, pIn.y));
            p.z += uBreath * 0.4 * chestMask * smoothstep(0.0, 0.12, pIn.z);
            n = anshRotY(anshRotX(n, uTorsoPitch * wUpper), uTorsoYaw * wUpper);
          }

          pOut = p;
          nOut = normalize(n);
        }
        `,
      );

      shader.vertexShader = shader.vertexShader.replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        vec3 _anshPosTmp;
        vec3 _anshNormTmp;
        anshDeform(position, objectNormal, _anshPosTmp, _anshNormTmp);
        objectNormal = _anshNormTmp;
        `,
      );

      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        transformed = _anshPosTmp;
        `,
      );
    };
    mat.customProgramCacheKey = () => 'ansh-pbr-rig-v2';
    mat.needsUpdate = true;
  }

  private loadGlbModel(
    maxAnisotropy: number,
    onModelReady?: (kind: 'glb' | 'procedural') => void,
  ) {
    const loader = new GLTFLoader();
    loader.load(
      ANSH_GLB_URL,
      (gltf) => {
        if (this.disposed) {
          this.disposeObject3D(gltf.scene);
          return;
        }

        const model = gltf.scene;
        // Measure native bounds, ground flush at y = 0, center horizontally, and scale to 1.96m
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const nativeH = Math.max(0.1, size.y);
        const scale = ANSH_CONFIG.height / nativeH;

        model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
        model.scale.setScalar(scale);

        model.traverse((child) => {
          if (!(child instanceof THREE.Mesh)) return;
          child.frustumCulled = false;
          child.castShadow = true;
          child.receiveShadow = true;

          const mats = Array.isArray(child.material) ? child.material : [child.material];
          for (const rawMat of mats) {
            if (!(rawMat instanceof THREE.MeshStandardMaterial)) continue;
            if (rawMat.map) {
              rawMat.map.colorSpace = THREE.SRGBColorSpace;
              rawMat.map.anisotropy = maxAnisotropy;
              rawMat.map.needsUpdate = true;
            }
            if (rawMat.normalMap) {
              rawMat.normalMap.anisotropy = maxAnisotropy;
            }
            if (rawMat.roughnessMap) {
              rawMat.roughnessMap.anisotropy = maxAnisotropy;
            }
            rawMat.envMapIntensity = 0.55;
            rawMat.emissive = new THREE.Color(0xffe0b2);
            rawMat.emissiveIntensity = 0;
            this.attachGlbRigShader(rawMat);
            this.glbMaterials.push(rawMat);
          }
        });

        const wrapper = new THREE.Group();
        wrapper.add(model);
        this.glbGroup = wrapper;
        this.root.add(wrapper);

        // Hide procedural placeholder seamlessly once PBR GLB model is mounted
        this.bodyRoot.visible = false;
        onModelReady?.('glb');
      },
      undefined,
      () => {
        // Keep procedural fallback seamlessly if GLB is unavailable
        onModelReady?.('procedural');
      },
    );
  }

  private disposeObject3D(obj: THREE.Object3D) {
    obj.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.geometry?.dispose();
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats) {
        if (m instanceof THREE.MeshStandardMaterial) {
          m.map?.dispose();
          m.normalMap?.dispose();
          m.roughnessMap?.dispose();
          m.metalnessMap?.dispose();
          m.aoMap?.dispose();
        }
        m?.dispose?.();
      }
    });
  }

  private applyArmRig(
    rig: ArticulatedArmRig,
    side: -1 | 1,
    armPitch: number,
    armRoll: number,
    armYaw: number,
    forearmPitch: number,
    wristPitch: number,
    wristTwist: number,
    fingerCurl: number,
    smooth: number,
  ) {
    rig.shoulder.rotation.x += (armPitch - rig.shoulder.rotation.x) * smooth;
    rig.shoulder.rotation.z += (armRoll - rig.shoulder.rotation.z) * smooth;
    rig.shoulder.rotation.y += (armYaw - rig.shoulder.rotation.y) * smooth;

    rig.elbow.rotation.x += (forearmPitch - rig.elbow.rotation.x) * smooth;

    rig.wrist.rotation.x += (wristPitch - rig.wrist.rotation.x) * smooth;
    rig.wrist.rotation.y += (wristTwist - rig.wrist.rotation.y) * smooth;

    const targetThumbZ = side * (-0.52 - (1 - fingerCurl) * 0.24);
    rig.thumbPivot.rotation.z += (targetThumbZ - rig.thumbPivot.rotation.z) * smooth;

    for (let i = 0; i < rig.fingerProximal.length; i++) {
      const cascade = 1 + i * 0.14;
      const proxTargetX = -fingerCurl * 0.62 * cascade;
      const distTargetX = -fingerCurl * 0.78 * cascade;
      rig.fingerProximal[i].rotation.x +=
        (proxTargetX - rig.fingerProximal[i].rotation.x) * smooth;
      rig.fingerDistal[i].rotation.x +=
        (distTargetX - rig.fingerDistal[i].rotation.x) * smooth;
    }
  }

  /**
   * Per-frame procedural animation update:
   * breathing, natural torso sway, periodic eye blinks, expressive talking hand/wrist/finger
   * gestures, head nods/tilts, and natural jaw/lip speech articulation.
   */
  public update(
    dt: number,
    isHovered: boolean,
    isConversing: boolean,
    isSpeaking: boolean,
    nightMix: number,
  ) {
    this.elapsedSec += dt;
    this.nightMix = nightMix;

    const targetHover = isHovered && !isConversing ? 1 : 0;
    this.hoverAmount += (targetHover - this.hoverAmount) * (1 - Math.exp(-8.5 * dt));

    const motion = computeCharacterSpeechMotion(
      this.elapsedSec,
      isSpeaking,
      isConversing,
    );

    const smooth = 1 - Math.exp(-9.0 * dt);

    if (this.glbGroup) {
      // Smoothly drive GPU PBR vertex-shader uniforms (relaxed idle posture + talking hand gestures)
      const u = this.glbUniforms;
      u.uBreath.value = motion.breathOffsetY;
      u.uTorsoPitch.value += (motion.torsoPitch - u.uTorsoPitch.value) * smooth;
      u.uTorsoYaw.value += (motion.torsoYaw - u.uTorsoYaw.value) * smooth;
      u.uHeadPitch.value += (motion.headPitch - u.uHeadPitch.value) * smooth;
      u.uHeadYaw.value += (motion.headYaw - u.uHeadYaw.value) * smooth;
      u.uHeadRoll.value += (motion.headRoll - u.uHeadRoll.value) * smooth;

      // Relax A-pose arms comfortably downward at sides (0.50 rad idle, 0.42 rad speaking)
      const targetRelax = isSpeaking ? 0.42 : isConversing ? 0.47 : 0.5;
      u.uArmRelax.value += (targetRelax - u.uArmRelax.value) * smooth;

      // Expressive, asymmetric conversational hand gestures alternating naturally across phrases
      const leadWave = 0.5 + 0.5 * Math.sin(this.elapsedSec * 1.15);
      const rightBeat = Math.sin(this.elapsedSec * 2.85);
      const leftBeat = Math.sin(this.elapsedSec * 2.15 + 2.05);

      const targetArmPitchR = isSpeaking
        ? -0.22 - 0.24 * leadWave - rightBeat * 0.14
        : motion.rightArmPitch * 0.4;
      const targetArmRollR = isSpeaking ? 0.04 + 0.1 * leadWave : 0;
      const targetForePitchR = isSpeaking
        ? -0.82 - 0.42 * leadWave - Math.sin(this.elapsedSec * 2.85 + 0.6) * 0.26
        : motion.rightForearmPitch * 0.35;
      const targetForeYawR = isSpeaking
        ? 0.46 + 0.24 * leadWave + Math.sin(this.elapsedSec * 2.2) * 0.14
        : 0.08;

      const targetArmPitchL = isSpeaking
        ? -0.14 - 0.22 * (1 - leadWave) - leftBeat * 0.12
        : motion.leftArmPitch * 0.4;
      const targetArmRollL = isSpeaking ? -(0.03 + 0.09 * (1 - leadWave)) : 0;
      const targetForePitchL = isSpeaking
        ? -0.34 - 0.58 * (1 - leadWave) - Math.sin(this.elapsedSec * 2.15 + 2.4) * 0.24
        : motion.leftForearmPitch * 0.35;
      const targetForeYawL = isSpeaking
        ? -0.22 - 0.38 * (1 - leadWave) - Math.cos(this.elapsedSec * 1.9) * 0.14
        : -0.08;

      u.uArmPitchR.value += (targetArmPitchR - u.uArmPitchR.value) * smooth;
      u.uArmRollR.value += (targetArmRollR - u.uArmRollR.value) * smooth;
      u.uForearmPitchR.value += (targetForePitchR - u.uForearmPitchR.value) * smooth;
      u.uForearmYawR.value += (targetForeYawR - u.uForearmYawR.value) * smooth;

      u.uArmPitchL.value += (targetArmPitchL - u.uArmPitchL.value) * smooth;
      u.uArmRollL.value += (targetArmRollL - u.uArmRollL.value) * smooth;
      u.uForearmPitchL.value += (targetForePitchL - u.uForearmPitchL.value) * smooth;
      u.uForearmYawL.value += (targetForeYawL - u.uForearmYawL.value) * smooth;

      const hoverEmissive = this.hoverAmount * (0.06 + this.nightMix * 0.05);
      for (const m of this.glbMaterials) {
        m.emissiveIntensity = hoverEmissive;
      }
    } else {
      this.upperBodyGroup.position.y = 0.91 + motion.breathOffsetY;
      this.upperBodyGroup.rotation.x += (motion.torsoPitch - this.upperBodyGroup.rotation.x) * smooth;
      this.upperBodyGroup.rotation.y += (motion.torsoYaw - this.upperBodyGroup.rotation.y) * smooth;

      this.headGroup.rotation.x += (motion.headPitch - this.headGroup.rotation.x) * smooth;
      this.headGroup.rotation.y += (motion.headYaw - this.headGroup.rotation.y) * smooth;
      this.headGroup.rotation.z += (motion.headRoll - this.headGroup.rotation.z) * smooth;

      const lidPitch = -0.35 + motion.blinkAmount * 0.85;
      this.eyelidL.rotation.x = lidPitch;
      this.eyelidR.rotation.x = lidPitch;

      this.applyArmRig(
        this.armR,
        1,
        motion.rightArmPitch,
        motion.rightArmRoll,
        motion.rightArmYaw,
        motion.rightForearmPitch,
        motion.rightWristPitch,
        motion.rightWristTwist,
        motion.rightFingerCurl,
        smooth,
      );
      this.applyArmRig(
        this.armL,
        -1,
        motion.leftArmPitch,
        motion.leftArmRoll,
        motion.leftArmYaw,
        motion.leftForearmPitch,
        motion.leftWristPitch,
        motion.leftWristTwist,
        motion.leftFingerCurl,
        smooth,
      );

      const mouthSmooth = 1 - Math.exp(-18 * dt);
      const openAmount = Math.max(0, (motion.mouthScaleY - 0.36) / 0.96);
      const targetMouthY = 0.14 + openAmount * 0.42;
      this.mouthMesh.scale.y += (targetMouthY - this.mouthMesh.scale.y) * mouthSmooth;
      const targetLowerLipY = 0.064 - openAmount * 0.008;
      this.lowerLipMesh.position.y +=
        (targetLowerLipY - this.lowerLipMesh.position.y) * mouthSmooth;

      this.shirtMat.emissiveIntensity =
        this.hoverAmount * (0.07 + this.nightMix * 0.06);
    }

    const baseFloorGlow = isConversing ? 0.22 : 0.08 + this.nightMix * 0.14;
    this.hoverRingMat.opacity = baseFloorGlow + this.hoverAmount * 0.34;
  }

  public dispose() {
    this.disposed = true;
    if (this.glbGroup) {
      this.disposeObject3D(this.glbGroup);
      this.root.remove(this.glbGroup);
      this.glbGroup = null;
      this.glbMaterials = [];
    }
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables = [];
  }
}
