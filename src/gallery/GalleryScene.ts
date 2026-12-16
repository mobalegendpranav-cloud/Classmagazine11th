import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ARTWORKS,
  ArtworkData,
  getArtworkPhysicalSize,
} from '../data/artworks';
import {
  createArchitecturalWashCanvas,
  createBacklitGlowCanvas,
  createDustMoteCanvas,
  createFrameShadowCanvas,
  createLightOakFloorTextures,
  createPlasterTextures,
  renderPlaqueCanvas,
  renderProceduralArtworkCanvas,
} from './artworkGenerator';
import {
  MAGAZINE_BOOKS,
  MAGAZINE_SECTIONS,
  MagazineBookData,
  MagazineSectionId,
} from '../data/magazineBooks';
import { ANSH_CONFIG } from '../data/anshScript';
import {
  BOOK_DIMENSIONS,
  BOOK_ZOOM_CONFIG,
  PedestalPlacementInput,
  clampBookPan,
  clampBookZoom,
  computeBookReadingPose,
  computeSectionJumpTheta,
  computeWalkingRadiusAtTheta,
  getPedestalWorldPosition,
  mapDragDeltaToTurnAmount,
  shouldCommitPageTurn,
} from './bookMath';
import { BookPedestal, BookSpreadState } from './BookPedestal';
import { AnshCharacter } from './AnshCharacter';
import { computeCharacterConversationPose } from './characterMath';
import { renderEditorialPanelCanvas } from './bookPageRenderer';
import {
  GALLERY_BENCH_SPECS,
  GalleryAtmosphereHandle,
  buildGalleryAtmosphere,
} from './galleryAtmosphere';
import {
  AngularLocomotionState,
  INNER_WALL_RADIUS,
  OUTER_WALL_RADIUS,
  RING_CONFIG,
  RingPoint3,
  SPOTLIGHT_POOL_SIZE,
  TWO_PI,
  WallSide,
  WallSlotPlacement,
  computeBacklitGlowOpacity,
  computeClampedLookAngles,
  computeCurvedWallStandoff,
  computeEditorialBoardFocusPose,
  computeFocusCameraPose,
  computeResponsiveVerticalFov,
  computeTouchWalkAndLookStep,
  createRingArtworkSlots,
  dampAngle,
  dampValue,
  findNearestSlotForArtwork,
  getRingPoint,
  selectNearestSpotlightTargets,
  shortestAngleDelta,
  stepAngularLocomotion,
} from './ringMath';

export type GalleryViewMode =
  | 'walking'
  | 'focused'
  | 'book'
  | 'character'
  | 'editorial'
  | 'intro';
export type GalleryThemeMode = 'day' | 'night';

export interface GalleryCallbacks {
  onFocusChange: (artwork: ArtworkData | null, artworkIndex: number | null) => void;
  onInspectArtwork: (artworkIndex: number) => void;
  onHoverArtwork: (artwork: ArtworkData | null) => void;
  onHoverBook: (book: MagazineBookData | null) => void;
  onBookModeChange: (bookState: BookSpreadState | null) => void;
  onBookZoomChange?: (zoom: number) => void;
  onPageTurnSound?: (direction: 1 | -1) => void;
  onHoverCharacter: (hovered: boolean) => void;
  onCharacterModeChange: (active: boolean) => void;
  onCharacterModelReady?: (kind: 'glb' | 'procedural') => void;
  onHoverEditorial?: (hovered: boolean) => void;
  onEditorialFocusChange?: (focused: boolean) => void;
  onIntroComplete?: () => void;
  onFirstMove: () => void;
  onCameraUpdate?: (theta: number, mode: GalleryViewMode) => void;
}

const EDITORIAL_BOARD_THETA = 4.02;
const EDITORIAL_BOARD_W = 1.92;
const EDITORIAL_BOARD_H = 2.4;
const INTRO_START_THETA = ANSH_CONFIG.theta - 0.44;
const INTRO_SWOOP_DURATION_SEC = 2.75;

interface ArtworkVisualRef {
  slot: WallSlotPlacement;
  artwork: ArtworkData;
  outerW: number;
  outerH: number;
  frameRoot: THREE.Group;
  hitMesh: THREE.Mesh;
  artMaterial: THREE.MeshStandardMaterial;
  haloMaterial: THREE.MeshBasicMaterial;
  hoverAmount: number;
  glowAmount: number;
}

interface SpotlightTargetEntry {
  id: string;
  kind: 'painting' | 'editorial' | 'pedestal' | 'ansh';
  theta: number;
  lampPos: RingPoint3;
  aimPos: RingPoint3;
  slotId?: number;
  pedestal?: BookPedestal;
}

const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

// Walking obstacles: reading pedestals, Ansh, and museum benches so path weaves smoothly past all
const WALKING_OBSTACLES: readonly PedestalPlacementInput[] = [
  ...MAGAZINE_BOOKS.map((b) => ({
    id: b.id,
    theta: b.theta,
    radialOffset: b.radialOffset,
  })),
  {
    id: 'ansh',
    theta: ANSH_CONFIG.theta,
    radialOffset: ANSH_CONFIG.radialOffset,
  },
  ...GALLERY_BENCH_SPECS,
];

// Pre-allocated Day & Night atmospheric palette (zero per-frame GC)
// Night Mode: warm architectural slate/charcoal plaster (#26282e–#2e3037),
// smoked walnut oak floor, warm hemisphere fill (#ffe6c4 / #1e1c1a), soft warm spotlights (#ffd79a)
const DAY_FOG_COLOR = new THREE.Color(0xe8e4dc);
const NIGHT_FOG_COLOR = new THREE.Color(0x212328);
const DAY_WALL_COLOR = new THREE.Color(0xf2efe9);
const NIGHT_WALL_COLOR = new THREE.Color(0x464850);
const DAY_CEILING_COLOR = new THREE.Color(0xf1eee7);
const NIGHT_CEILING_COLOR = new THREE.Color(0x282a30);
const DAY_FLOOR_COLOR = new THREE.Color(0xeae4d8);
const NIGHT_FLOOR_COLOR = new THREE.Color(0x645444);
const DAY_JOINT_COLOR = new THREE.Color(0xd5cfc3);
const NIGHT_JOINT_COLOR = new THREE.Color(0x3a3d45);
const DAY_COVE_COLOR = new THREE.Color(0xf6f0e6);
const NIGHT_COVE_COLOR = new THREE.Color(0x332e29);
const DAY_COVE_EMISSIVE = new THREE.Color(0xffe9c8);
const NIGHT_COVE_EMISSIVE = new THREE.Color(0xffe1b5);
const DAY_PED_PLASTER_COLOR = new THREE.Color(0xf1ede6);
const NIGHT_PED_PLASTER_COLOR = new THREE.Color(0x363840);
const DAY_PED_OAK_COLOR = new THREE.Color(0xc5a57a);
const NIGHT_PED_OAK_COLOR = new THREE.Color(0x886f53);
const DAY_HEMI_SKY = new THREE.Color(0xf0f3f7);
const NIGHT_HEMI_SKY = new THREE.Color(0xffe6c4);
const DAY_HEMI_GROUND = new THREE.Color(0xd0c4b2);
const NIGHT_HEMI_GROUND = new THREE.Color(0x1e1c1a);
const DAY_DIR_COLOR = new THREE.Color(0xfff4e4);
const NIGHT_DIR_COLOR = new THREE.Color(0xffe7c6);
const DAY_SPOT_COLOR = new THREE.Color(0xffe6ba);
const NIGHT_SPOT_COLOR = new THREE.Color(0xffcf7d);
const DAY_PED_SPOT_COLOR = new THREE.Color(0xffe9c2);
const NIGHT_PED_SPOT_COLOR = new THREE.Color(0xffcf7d);
const DAY_LENS_EMISSIVE = new THREE.Color(0xffebd0);
const NIGHT_LENS_EMISSIVE = new THREE.Color(0xffd28e);
const DAY_DUST_COLOR = new THREE.Color(0xfff4de);
const NIGHT_DUST_COLOR = new THREE.Color(0xffdca3);
const _tempColor = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function buildAnnularStripGeometry(
  innerRadius: number,
  outerRadius: number,
  radialSegments: number,
  faceDown: boolean,
  uRepeat: number,
  vRepeat: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const ny = faceDown ? -1 : 1;

  for (let i = 0; i <= radialSegments; i++) {
    const frac = i / radialSegments;
    const theta = frac * TWO_PI;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    positions.push(innerRadius * cos, 0, -innerRadius * sin);
    normals.push(0, ny, 0);
    uvs.push(0, frac * vRepeat);

    positions.push(outerRadius * cos, 0, -outerRadius * sin);
    normals.push(0, ny, 0);
    uvs.push(uRepeat, frac * vRepeat);
  }

  for (let i = 0; i < radialSegments; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    if (faceDown) {
      indices.push(a, c, b, b, c, d);
    } else {
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Builds an open cylindrical curved wall with explicit corridor-facing winding
 * and freshly computed smooth vertex normals (including seamless 0/2π seam
 * normal averaging) so neither inner nor outer curved walls rely on flipped
 * BackSide shading.
 */
function buildCurvedWallCylinderGeometry(
  radius: number,
  height: number,
  radialSegments: number,
  faceInward: boolean,
): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(
    radius,
    radius,
    height,
    radialSegments,
    1,
    true,
  );
  if (faceInward && geo.index) {
    const idx = geo.index.array;
    for (let i = 0; i < idx.length; i += 3) {
      const tmp = idx[i + 1];
      idx[i + 1] = idx[i + 2];
      idx[i + 2] = tmp;
    }
    geo.index.needsUpdate = true;
  }
  geo.computeVertexNormals();

  // Weld seam column normals (col 0 and col radialSegments) across 0/2π wrap
  const normAttr = geo.getAttribute('normal') as THREE.BufferAttribute;
  const cols = radialSegments + 1;
  for (let row = 0; row <= 1; row++) {
    const first = row * cols;
    const last = first + radialSegments;
    const nx = normAttr.getX(first) + normAttr.getX(last);
    const ny = normAttr.getY(first) + normAttr.getY(last);
    const nz = normAttr.getZ(first) + normAttr.getZ(last);
    const len = Math.hypot(nx, ny, nz) || 1;
    normAttr.setXYZ(first, nx / len, ny / len, nz / len);
    normAttr.setXYZ(last, nx / len, ny / len, nz / len);
  }
  normAttr.needsUpdate = true;

  return geo;
}

/**
 * Builds a subtly curved backing glow plane sized ~1.35x wider and taller than
 * its framed canvas, hugging the curved corridor plaster cleanly behind the 3D
 * frame without ever clipping into the concave outer wall or floating off the
 * convex inner wall.
 */
function buildCurvedBacklitPlaneGeometry(
  width: number,
  height: number,
  wallSide: WallSide,
  wallRadius: number,
  standoff: number,
  segments = 20,
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, segments, 1);
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  // Stays >10mm clear of inscribed curved-wall polygon chords while remaining
  // strictly behind the opaque frame backing panel at z = +0.002
  const wallClearance = 0.016;

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const sagitta =
      wallRadius - Math.sqrt(Math.max(0.01, wallRadius * wallRadius - x * x));
    const wallLocalZ =
      wallSide === 'inner' ? -standoff - sagitta : -standoff + sagitta;
    posAttr.setZ(i, wallLocalZ + wallClearance);
  }
  posAttr.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

export class GallerySceneEngine {
  private container: HTMLElement;
  private callbacks: GalleryCallbacks;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private slots: WallSlotPlacement[] = [];
  private artworkVisuals: ArtworkVisualRef[] = [];
  private interactableMeshes: THREE.Mesh[] = [];
  private artworkVisualByMesh = new Map<THREE.Object3D, ArtworkVisualRef>();

  private bookPedestals: BookPedestal[] = [];
  private bookByOverviewMesh = new Map<THREE.Object3D, BookPedestal>();
  private anshCharacter: AnshCharacter | null = null;
  private atmosphere: GalleryAtmosphereHandle | null = null;
  private editorialHitMesh: THREE.Mesh | null = null;
  private editorialPanelMat: THREE.MeshStandardMaterial | null = null;
  private editorialHaloMaterial: THREE.MeshBasicMaterial | null = null;
  private editorialFrameGroup: THREE.Group | null = null;
  private editorialHoverAmount = 0;
  private editorialGlowAmount = 0;

  private isCharacterSpeaking = false;

  private hemiLight: THREE.HemisphereLight | null = null;
  private dirLight: THREE.DirectionalLight | null = null;
  private pooledSpotLights: Array<{ light: THREE.SpotLight; target: THREE.Object3D }> = [];
  private spotlightTargets: SpotlightTargetEntry[] = [];
  private dustPoints: THREE.Points | null = null;
  private dustMat: THREE.PointsMaterial | null = null;
  private dustPolarData: Float32Array = new Float32Array(0);

  // References to theme-reactive materials for smooth Day <-> Night interpolation
  private themeMaterials: {
    innerWallMat: THREE.MeshStandardMaterial;
    outerWallMat: THREE.MeshStandardMaterial;
    floorMat: THREE.MeshStandardMaterial;
    ceilingMat: THREE.MeshStandardMaterial;
    ceilingBackMat: THREE.MeshStandardMaterial;
    coveGlowMat: THREE.MeshStandardMaterial;
    coveWashInnerMat: THREE.MeshBasicMaterial;
    coveWashOuterMat: THREE.MeshBasicMaterial;
    baseWashInnerMat: THREE.MeshBasicMaterial;
    baseWashOuterMat: THREE.MeshBasicMaterial;
    wallJointMat: THREE.MeshStandardMaterial;
    lampLensMat: THREE.MeshStandardMaterial;
    pedestalPlasterMat: THREE.MeshStandardMaterial;
    pedestalOakMat: THREE.MeshStandardMaterial;
  } | null = null;

  private targetNightMix = 0;
  private nightMix = 0;

  private disposables: Array<{ dispose: () => void }> = [];

  private viewMode: GalleryViewMode = 'walking';
  private focusedVisual: ArtworkVisualRef | null = null;
  private activeBookPedestal: BookPedestal | null = null;

  // Cinematic opening camera swoop state
  private introElapsedSec = 0;
  private introStartTheta = INTRO_START_THETA;

  // Closer Book Zoom & smooth surface pan state
  private bookZoomTarget = 1.0;
  private bookZoom = 1.0;
  private bookPanXTarget = 0;
  private bookPanYTarget = 0;
  private bookPanX = 0;
  private bookPanY = 0;
  private isBookPanning = false;
  private activeTouches = new Map<number, { x: number; y: number }>();
  private pinchStartDist = 0;
  private pinchStartZoom = 1.0;

  // Subtle focus-mode inspection drag pan/tilt
  private focusDragYaw = 0;
  private focusDragPitch = 0;

  private locomotion: AngularLocomotionState = {
    currentTheta: RING_CONFIG.initialTheta,
    targetTheta: RING_CONFIG.initialTheta,
    angularVelocity: 0,
  };

  private camPos = new THREE.Vector3();
  private camYaw: number = RING_CONFIG.initialTheta;
  private camPitch = 0;
  private camRoll = 0;

  private keysPressed = new Set<string>();
  private pointerNormX = 0;
  private pointerNormY = 0;
  private dragYawOffset = 0;
  private dragPitchOffset = 0;
  private hasMoved = false;

  private isPointerDown = false;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerDragDistance = 0;
  private pointerType = 'mouse';
  private touchWalkVelocity = 0;
  private lastTouchMoveMs = 0;
  private orientationResizeTimeout = 0;

  // Live Book Mode drag-to-turn state
  private bookPageDrag: {
    side: 'left' | 'right';
    direction: 1 | -1;
    active: boolean;
    startX: number;
    startY: number;
    lastX: number;
    lastTimeMs: number;
    velocityPxPerSec: number;
    verticalBias: number;
    dragSpanPx: number;
    progress: number;
    playedSound: boolean;
  } | null = null;
  private lastBookDragNotifyMs = 0;

  private hoveredVisual: ArtworkVisualRef | null = null;
  private hoveredBook: BookPedestal | null = null;
  private hoveredCharacter = false;
  private hoveredEditorial = false;
  private pointerDownHit: ArtworkVisualRef | null = null;
  private pointerDownBookHit: BookPedestal | null = null;
  private pointerDownCharacterHit = false;
  private pointerDownEditorialHit = false;
  private lastRaycastMs = 0;
  private lastHudNotifyMs = 0;

  private paused = false;
  private disposed = false;
  private frameId = 0;
  private lastTickMs = 0;
  private elapsedSec = 0;

  constructor(
    container: HTMLElement,
    callbacks: GalleryCallbacks,
    options?: { startAtIntroBackdrop?: boolean },
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const initialTheta = options?.startAtIntroBackdrop
      ? INTRO_START_THETA
      : RING_CONFIG.initialTheta;
    this.locomotion.currentTheta = initialTheta;
    this.locomotion.targetTheta = initialTheta;

    const fogColor = DAY_FOG_COLOR.clone();
    this.scene = new THREE.Scene();
    this.scene.background = fogColor;
    this.scene.fog = new THREE.Fog(
      fogColor,
      RING_CONFIG.fogNear,
      RING_CONFIG.fogFar,
    );

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);
    const aspect = width / height;
    const initialFov = computeResponsiveVerticalFov(aspect, 78, 50, 88);
    this.camera = new THREE.PerspectiveCamera(initialFov, aspect, 0.1, 85);
    this.camera.updateProjectionMatrix();
    const startRadius = computeWalkingRadiusAtTheta(
      initialTheta,
      WALKING_OBSTACLES,
    );
    const startPt = getRingPoint(
      initialTheta,
      startRadius,
      RING_CONFIG.cameraEyeHeight,
    );
    this.camPos.set(startPt.x, startPt.y, startPt.z);
    this.camYaw = initialTheta;
    this.camera.position.copy(this.camPos);
    this.camera.rotation.order = 'YXZ';
    _euler.set(0, this.camYaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(_euler);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.88;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.style.overscrollBehavior = 'none';
    this.renderer.domElement.setAttribute('data-testid', 'gallery-canvas');
    this.renderer.domElement.dataset.cameraFov = initialFov.toFixed(1);
    container.appendChild(this.renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = envTarget.texture;
    this.scene.environmentIntensity = 0.46;
    roomEnv.dispose();
    pmremGenerator.dispose();
    this.disposables.push(envTarget);

    this.setupLighting();
    this.buildCurvedRingGallery();
    this.buildDustMotes();
    this.applyThemeVisuals(0);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.lastTickMs = performance.now();
    this.tick();
  }

  public setThemeMode(theme: GalleryThemeMode) {
    this.targetNightMix = theme === 'night' ? 1 : 0;
  }

  public setCallbacks(callbacks: GalleryCallbacks) {
    this.callbacks = callbacks;
  }

  public setPaused(paused: boolean) {
    if (this.paused === paused) return;
    this.paused = paused;
    if (paused) {
      this.keysPressed.clear();
      this.isPointerDown = false;
      this.clearHover();
      cancelAnimationFrame(this.frameId);
      window.clearTimeout(this.frameId);
    } else if (!this.disposed) {
      this.lastTickMs = performance.now();
      this.tick();
    }
  }

  public playIntroSwoop() {
    if (this.viewMode === 'focused') this.exitFocusMode();
    if (this.viewMode === 'book') this.exitBookMode();
    if (this.viewMode === 'character') this.exitCharacterMode();
    if (this.viewMode === 'editorial') this.exitEditorialFocus();

    this.introStartTheta = INTRO_START_THETA;
    this.introElapsedSec = 0;
    this.locomotion.currentTheta = INTRO_START_THETA;
    this.locomotion.targetTheta = INTRO_START_THETA;
    this.locomotion.angularVelocity = 0;

    const r = computeWalkingRadiusAtTheta(INTRO_START_THETA, WALKING_OBSTACLES);
    const pt = getRingPoint(INTRO_START_THETA, r, RING_CONFIG.cameraEyeHeight + 0.14);
    this.camPos.set(pt.x, pt.y, pt.z);
    this.camYaw = INTRO_START_THETA;
    this.camPitch = -0.02;
    this.camRoll = 0;

    this.viewMode = 'intro';
    this.clearHover();
    this.renderer.domElement.style.cursor = 'default';
  }

  public skipIntro() {
    if (this.viewMode === 'intro') {
      const landTheta = ANSH_CONFIG.theta - 0.2;
      this.locomotion.currentTheta = landTheta;
      this.locomotion.targetTheta = landTheta;
      this.locomotion.angularVelocity = 0;
      this.viewMode = 'walking';
      this.dragYawOffset = 0;
      this.dragPitchOffset = 0;
      this.renderer.domElement.style.cursor = 'grab';
      this.callbacks.onIntroComplete?.();
      return;
    }
    if (this.viewMode === 'character') {
      this.exitCharacterMode();
    }
  }

  public enterEditorialFocus() {
    if (this.viewMode === 'focused') {
      this.focusedVisual = null;
      this.callbacks.onFocusChange(null, null);
    }
    if (this.viewMode === 'book') {
      this.activeBookPedestal = null;
      this.resetBookZoom();
      this.callbacks.onBookModeChange(null);
    }
    if (this.viewMode === 'character') {
      this.isCharacterSpeaking = false;
      this.callbacks.onCharacterModeChange(false);
    }

    const unwrapped = computeSectionJumpTheta(
      this.locomotion.currentTheta,
      EDITORIAL_BOARD_THETA,
    );
    this.locomotion.targetTheta = unwrapped;
    this.locomotion.currentTheta = unwrapped;
    this.locomotion.angularVelocity = 0;

    this.viewMode = 'editorial';
    this.focusDragYaw = 0;
    this.focusDragPitch = 0;
    this.dragYawOffset = 0;
    this.dragPitchOffset = 0;
    this.clearHover();
    this.markHasMoved();
    this.callbacks.onEditorialFocusChange?.(true);
    this.renderer.domElement.style.cursor = 'grab';
  }

  public exitEditorialFocus() {
    if (this.viewMode !== 'editorial') return;
    this.viewMode = 'walking';
    this.focusDragYaw = 0;
    this.focusDragPitch = 0;
    this.dragYawOffset = 0;
    this.dragPitchOffset = 0;
    this.callbacks.onEditorialFocusChange?.(false);
    this.renderer.domElement.style.cursor = 'grab';
  }

  public setBookZoom(nextZoom: number) {
    const clamped = clampBookZoom(nextZoom);
    this.bookZoomTarget = clamped;
    const clampedPan = clampBookPan(this.bookPanXTarget, this.bookPanYTarget, clamped);
    this.bookPanXTarget = clampedPan.panX;
    this.bookPanYTarget = clampedPan.panY;
    this.callbacks.onBookZoomChange?.(Math.round(clamped * 100) / 100);
  }

  public adjustBookZoom(delta: number) {
    this.setBookZoom(this.bookZoomTarget + delta);
  }

  public resetBookZoom() {
    this.bookZoomTarget = 1.0;
    this.bookZoom = 1.0;
    this.bookPanXTarget = 0;
    this.bookPanYTarget = 0;
    this.bookPanX = 0;
    this.bookPanY = 0;
    this.isBookPanning = false;
    this.callbacks.onBookZoomChange?.(1.0);
  }

  public exitFocusMode() {
    if (this.viewMode !== 'focused') return;
    this.viewMode = 'walking';
    this.focusedVisual = null;
    this.focusDragYaw = 0;
    this.focusDragPitch = 0;
    this.dragYawOffset = 0;
    this.dragPitchOffset = 0;
    this.callbacks.onFocusChange(null, null);
    this.renderer.domElement.style.cursor = 'grab';
  }

  public exitBookMode() {
    if (this.viewMode !== 'book') return;
    this.viewMode = 'walking';
    this.activeBookPedestal = null;
    this.resetBookZoom();
    this.dragYawOffset = 0;
    this.dragPitchOffset = 0;
    this.callbacks.onBookModeChange(null);
    this.renderer.domElement.style.cursor = 'grab';
  }

  public setCharacterSpeaking(speaking: boolean) {
    this.isCharacterSpeaking = speaking;
  }

  public enterCharacterMode() {
    if (!this.anshCharacter) return;
    if (this.viewMode === 'focused') {
      this.focusedVisual = null;
      this.callbacks.onFocusChange(null, null);
    }
    if (this.viewMode === 'editorial') {
      this.callbacks.onEditorialFocusChange?.(false);
    }
    if (this.viewMode === 'book') {
      this.activeBookPedestal = null;
      this.resetBookZoom();
      this.callbacks.onBookModeChange(null);
    }

    const approachTheta = ANSH_CONFIG.theta - 0.068;
    const unwrapped = computeSectionJumpTheta(
      this.locomotion.currentTheta,
      approachTheta,
    );
    this.locomotion.targetTheta = unwrapped;
    this.locomotion.currentTheta = unwrapped;
    this.locomotion.angularVelocity = 0;

    this.viewMode = 'character';
    this.dragYawOffset = 0;
    this.dragPitchOffset = 0;
    this.clearHover();
    this.markHasMoved();
    this.callbacks.onCharacterModeChange(true);
    this.renderer.domElement.style.cursor = 'default';
  }

  public exitCharacterMode() {
    if (this.viewMode !== 'character') return;
    this.viewMode = 'walking';
    this.isCharacterSpeaking = false;
    this.locomotion.targetTheta = computeSectionJumpTheta(
      this.locomotion.currentTheta,
      ANSH_CONFIG.theta - 0.2,
    );
    this.dragYawOffset = 0;
    this.dragPitchOffset = 0;
    this.callbacks.onCharacterModeChange(false);
    this.renderer.domElement.style.cursor = 'grab';
  }

  public turnActiveBookPage(direction: 1 | -1) {
    if (this.viewMode !== 'book' || !this.activeBookPedestal) return;
    const turned = this.activeBookPedestal.turnPage(direction);
    if (turned) {
      this.callbacks.onPageTurnSound?.(direction);
      this.callbacks.onBookModeChange(this.activeBookPedestal.getState());
    }
  }

  public setActiveBookSpread(spreadIndex: number) {
    if (!this.activeBookPedestal) return;
    this.activeBookPedestal.setSpreadImmediate(spreadIndex);
    this.callbacks.onBookModeChange(this.activeBookPedestal.getState());
  }

  public openBookById(bookId: 'articles' | 'stories') {
    const ped = this.bookPedestals.find((p) => p.book.id === bookId);
    if (ped) {
      this.enterBookMode(ped);
    }
  }

  /**
   * Smoothly glides the camera along the curved ring directly to a magazine
   * section's zone (or straight into its reading book / Editorial host if already beside them).
   */
  public jumpToSection(sectionId: MagazineSectionId) {
    const section = MAGAZINE_SECTIONS.find((s) => s.id === sectionId);
    if (!section) return;

    if (this.viewMode === 'intro') {
      this.viewMode = 'walking';
      this.callbacks.onIntroComplete?.();
    }

    this.touchWalkVelocity = 0;
    this.markHasMoved();

    if (section.bookId) {
      const ped = this.bookPedestals.find((p) => p.book.id === section.bookId);
      if (ped) {
        const distToPed = Math.abs(
          shortestAngleDelta(this.locomotion.currentTheta, ped.book.theta),
        );
        // If already standing right beside this reading pedestal, smoothly open its book
        if (this.viewMode === 'walking' && distToPed < 0.16) {
          this.enterBookMode(ped);
          return;
        }
        if (this.viewMode === 'focused') this.exitFocusMode();
        if (this.viewMode === 'editorial') this.exitEditorialFocus();
        if (this.viewMode === 'book') this.exitBookMode();
        if (this.viewMode === 'character') this.exitCharacterMode();
        const approachTheta = ped.book.theta - 0.088;
        this.locomotion.targetTheta = computeSectionJumpTheta(
          this.locomotion.currentTheta,
          approachTheta,
        );
        this.dragYawOffset = 0;
        this.dragPitchOffset = 0;
        return;
      }
    }

    if (sectionId === 'editorial' && this.anshCharacter) {
      const distToAnsh = Math.abs(
        shortestAngleDelta(this.locomotion.currentTheta, ANSH_CONFIG.theta),
      );
      if (this.viewMode === 'walking' && distToAnsh < 0.22) {
        this.enterCharacterMode();
        return;
      }
    }

    if (this.viewMode === 'focused') this.exitFocusMode();
    if (this.viewMode === 'editorial') this.exitEditorialFocus();
    if (this.viewMode === 'book') this.exitBookMode();
    if (this.viewMode === 'character') this.exitCharacterMode();
    this.locomotion.targetTheta = computeSectionJumpTheta(
      this.locomotion.currentTheta,
      section.targetTheta,
    );
    this.dragYawOffset = 0;
    this.dragPitchOffset = 0;
  }

  private enterBookMode(pedestal: BookPedestal) {
    if (this.viewMode === 'focused') {
      this.focusedVisual = null;
      this.callbacks.onFocusChange(null, null);
    }
    if (this.viewMode === 'editorial') {
      this.callbacks.onEditorialFocusChange?.(false);
    }
    if (this.viewMode === 'character') {
      this.isCharacterSpeaking = false;
      this.callbacks.onCharacterModeChange(false);
    }

    const approachTheta = pedestal.book.theta - 0.082;
    const unwrapped = computeSectionJumpTheta(
      this.locomotion.currentTheta,
      approachTheta,
    );
    this.locomotion.targetTheta = unwrapped;
    this.locomotion.currentTheta = unwrapped;
    this.locomotion.angularVelocity = 0;

    this.viewMode = 'book';
    this.activeBookPedestal = pedestal;
    this.resetBookZoom();
    this.dragYawOffset = 0;
    this.dragPitchOffset = 0;
    this.clearHover();
    this.markHasMoved();
    this.callbacks.onBookModeChange(pedestal.getState());
  }

  public focusArtworkByIndex(artworkIndex: number, enterFocus = true) {
    if (this.viewMode === 'book') this.exitBookMode();
    if (this.viewMode === 'character') this.exitCharacterMode();
    if (this.viewMode === 'editorial') this.exitEditorialFocus();
    const found = findNearestSlotForArtwork(
      this.slots,
      artworkIndex,
      this.locomotion.currentTheta,
    );
    if (!found) return;

    const visual = this.artworkVisuals.find(
      (v) => v.slot.slotId === found.slot.slotId,
    );
    if (!visual) return;

    this.locomotion.targetTheta = found.targetTheta;
    this.markHasMoved();

    if (enterFocus) {
      this.enterFocusOnVisual(visual, found.targetTheta);
    } else {
      this.exitFocusMode();
    }
  }

  private enterFocusOnVisual(visual: ArtworkVisualRef, unwrappedTheta?: number) {
    if (this.viewMode === 'book') {
      this.activeBookPedestal = null;
      this.resetBookZoom();
      this.callbacks.onBookModeChange(null);
    }
    if (this.viewMode === 'editorial') {
      this.callbacks.onEditorialFocusChange?.(false);
    }
    if (this.viewMode === 'character') {
      this.isCharacterSpeaking = false;
      this.callbacks.onCharacterModeChange(false);
    }
    const targetTheta =
      unwrappedTheta ??
      this.locomotion.currentTheta +
        shortestAngleDelta(this.locomotion.currentTheta, visual.slot.theta);

    this.locomotion.targetTheta = targetTheta;
    this.locomotion.currentTheta = targetTheta;
    this.locomotion.angularVelocity = 0;

    this.viewMode = 'focused';
    this.focusedVisual = visual;
    this.focusDragYaw = 0;
    this.focusDragPitch = 0;
    this.dragYawOffset = 0;
    this.dragPitchOffset = 0;
    this.markHasMoved();
    this.callbacks.onFocusChange(visual.artwork, visual.slot.artworkIndex);
  }

  private setupLighting() {
    this.hemiLight = new THREE.HemisphereLight(
      DAY_HEMI_SKY.getHex(),
      DAY_HEMI_GROUND.getHex(),
      0.64,
    );
    this.hemiLight.position.set(0, RING_CONFIG.corridorHeight, 0);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(DAY_DIR_COLOR.getHex(), 0.22);
    this.dirLight.position.set(14, 18, 10);
    this.scene.add(this.dirLight);

    // Unified pool of 6 active track SpotLights dynamically following the 6 closest
    // paintings, pedestals, Editorial Foreword board, and Ansh around the camera angle
    for (let i = 0; i < SPOTLIGHT_POOL_SIZE; i++) {
      const spot = new THREE.SpotLight(
        DAY_SPOT_COLOR.getHex(),
        2.2,
        14.0,
        Math.PI / 4,
        0.85,
        1.6,
      );
      const target = new THREE.Object3D();
      this.scene.add(target);
      spot.target = target;
      spot.position.set(RING_CONFIG.centerRadius, 4.46, 0);
      this.scene.add(spot);
      this.pooledSpotLights.push({ light: spot, target });
    }
  }

  private buildCurvedRingGallery() {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const radialSegments = 200;
    const height = RING_CONFIG.corridorHeight;
    const innerR = INNER_WALL_RADIUS;
    const outerR = OUTER_WALL_RADIUS;

    const plasterCanvases = createPlasterTextures();
    const plasterAlbedo = new THREE.CanvasTexture(plasterCanvases.albedo);
    plasterAlbedo.colorSpace = THREE.SRGBColorSpace;
    plasterAlbedo.wrapS = THREE.RepeatWrapping;
    plasterAlbedo.wrapT = THREE.RepeatWrapping;
    plasterAlbedo.repeat.set(54, 1.4);
    plasterAlbedo.anisotropy = maxAniso;

    const plasterBump = new THREE.CanvasTexture(plasterCanvases.bump);
    plasterBump.wrapS = THREE.RepeatWrapping;
    plasterBump.wrapT = THREE.RepeatWrapping;
    plasterBump.repeat.set(54, 1.4);

    const floorCanvases = createLightOakFloorTextures();
    const floorAlbedo = new THREE.CanvasTexture(floorCanvases.albedo);
    floorAlbedo.colorSpace = THREE.SRGBColorSpace;
    floorAlbedo.wrapS = THREE.RepeatWrapping;
    floorAlbedo.wrapT = THREE.RepeatWrapping;
    floorAlbedo.anisotropy = maxAniso;

    const floorRoughness = new THREE.CanvasTexture(floorCanvases.roughness);
    floorRoughness.wrapS = THREE.RepeatWrapping;
    floorRoughness.wrapT = THREE.RepeatWrapping;

    const floorBump = new THREE.CanvasTexture(floorCanvases.bump);
    floorBump.wrapS = THREE.RepeatWrapping;
    floorBump.wrapT = THREE.RepeatWrapping;

    const backlitGlowTexture = new THREE.CanvasTexture(createBacklitGlowCanvas());
    backlitGlowTexture.colorSpace = THREE.SRGBColorSpace;
    backlitGlowTexture.anisotropy = maxAniso;

    const frameShadowTexture = new THREE.CanvasTexture(createFrameShadowCanvas());

    this.disposables.push(
      plasterAlbedo,
      plasterBump,
      floorAlbedo,
      floorRoughness,
      floorBump,
      backlitGlowTexture,
      frameShadowTexture,
    );

    const innerWallMat = new THREE.MeshStandardMaterial({
      color: DAY_WALL_COLOR.clone(),
      map: plasterAlbedo,
      bumpMap: plasterBump,
      bumpScale: 0.008,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.2,
      side: THREE.FrontSide,
    });

    const outerWallMat = new THREE.MeshStandardMaterial({
      color: DAY_WALL_COLOR.clone(),
      map: plasterAlbedo,
      bumpMap: plasterBump,
      bumpScale: 0.008,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.2,
      side: THREE.FrontSide,
    });

    const floorMat = new THREE.MeshStandardMaterial({
      color: DAY_FLOOR_COLOR.clone(),
      map: floorAlbedo,
      roughnessMap: floorRoughness,
      bumpMap: floorBump,
      bumpScale: 0.004,
      roughness: 0.5,
      metalness: 0.02,
      envMapIntensity: 0.48,
    });

    const ceilingMat = new THREE.MeshStandardMaterial({
      color: DAY_CEILING_COLOR.clone(),
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.2,
    });

    const ceilingBackMat = new THREE.MeshStandardMaterial({
      color: DAY_CEILING_COLOR.clone(),
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.2,
      side: THREE.BackSide,
    });

    const coveGlowMat = new THREE.MeshStandardMaterial({
      color: DAY_COVE_COLOR.clone(),
      emissive: DAY_COVE_EMISSIVE.clone(),
      emissiveIntensity: 0.42,
      roughness: 0.5,
    });

    const baseboardInnerMat = new THREE.MeshStandardMaterial({
      color: 0x322e29,
      roughness: 0.88,
      metalness: 0.02,
      side: THREE.FrontSide,
    });

    const baseboardOuterMat = new THREE.MeshStandardMaterial({
      color: 0x322e29,
      roughness: 0.88,
      metalness: 0.02,
      side: THREE.BackSide,
    });

    const wallJointMat = new THREE.MeshStandardMaterial({
      color: DAY_JOINT_COLOR.clone(),
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.18,
    });

    const trackRailMat = new THREE.MeshStandardMaterial({
      color: 0x1e1d1c,
      roughness: 0.4,
      metalness: 0.5,
      side: THREE.DoubleSide,
    });

    const lampLensMat = new THREE.MeshStandardMaterial({
      color: 0xfff5e2,
      emissive: DAY_LENS_EMISSIVE.clone(),
      emissiveIntensity: 1.15,
      roughness: 0.25,
    });

    const blackFrameMat = new THREE.MeshStandardMaterial({
      color: 0x1b1a19,
      roughness: 0.42,
      metalness: 0.28,
    });

    const oakFrameMat = new THREE.MeshStandardMaterial({
      color: 0xb9966b,
      roughness: 0.55,
      metalness: 0.04,
    });

    const spacerCleatMat = new THREE.MeshStandardMaterial({
      color: 0x2c2824,
      roughness: 0.88,
      metalness: 0.05,
    });

    // Solid opaque dark backing panel material that strictly blocks the backlit halo
    // behind every framed canvas and mat board via hardware depth buffer occlusion
    const frameBackingMat = new THREE.MeshBasicMaterial({
      color: 0x141312,
      transparent: false,
      depthWrite: true,
    });

    // Low-glare archival cream-white mat board catching warm tungsten ambiance
    const linenMatBorderMat = new THREE.MeshStandardMaterial({
      color: 0xfff3db,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.08,
    });

    const plaqueSideMat = new THREE.MeshStandardMaterial({
      color: 0xddd7cc,
      roughness: 0.72,
      metalness: 0.05,
    });

    const frameShadowMat = new THREE.MeshBasicMaterial({
      map: frameShadowTexture,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    this.disposables.push(
      innerWallMat,
      outerWallMat,
      floorMat,
      ceilingMat,
      ceilingBackMat,
      coveGlowMat,
      baseboardInnerMat,
      baseboardOuterMat,
      wallJointMat,
      trackRailMat,
      lampLensMat,
      blackFrameMat,
      oakFrameMat,
      spacerCleatMat,
      frameBackingMat,
      linenMatBorderMat,
      plaqueSideMat,
      frameShadowMat,
    );

    const floorGeo = buildAnnularStripGeometry(
      innerR,
      outerR,
      radialSegments,
      false,
      2.2,
      58,
    );
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.y = 0;
    this.scene.add(floorMesh);

    const innerWallGeo = buildCurvedWallCylinderGeometry(
      innerR,
      height,
      radialSegments,
      false,
    );
    const innerWallMesh = new THREE.Mesh(innerWallGeo, innerWallMat);
    innerWallMesh.position.y = height / 2;
    this.scene.add(innerWallMesh);

    const outerWallGeo = buildCurvedWallCylinderGeometry(
      outerR,
      height,
      radialSegments,
      true,
    );
    const outerWallMesh = new THREE.Mesh(outerWallGeo, outerWallMat);
    outerWallMesh.position.y = height / 2;
    this.scene.add(outerWallMesh);

    const innerBaseGeo = new THREE.CylinderGeometry(
      innerR + 0.012,
      innerR + 0.012,
      0.068,
      radialSegments,
      1,
      true,
    );
    const innerBaseMesh = new THREE.Mesh(innerBaseGeo, baseboardInnerMat);
    innerBaseMesh.position.y = 0.034;
    this.scene.add(innerBaseMesh);

    const outerBaseGeo = new THREE.CylinderGeometry(
      outerR - 0.012,
      outerR - 0.012,
      0.068,
      radialSegments,
      1,
      true,
    );
    const outerBaseMesh = new THREE.Mesh(outerBaseGeo, baseboardOuterMat);
    outerBaseMesh.position.y = 0.034;
    this.scene.add(outerBaseMesh);

    const ceilingTopGeo = buildAnnularStripGeometry(
      innerR,
      outerR,
      radialSegments,
      true,
      1,
      1,
    );
    const ceilingTopMesh = new THREE.Mesh(ceilingTopGeo, ceilingMat);
    ceilingTopMesh.position.y = height;
    this.scene.add(ceilingTopMesh);

    const soffitInnerR = innerR + 0.72;
    const soffitOuterR = outerR - 0.72;
    const soffitDrop = 0.24;

    const soffitBottomGeo = buildAnnularStripGeometry(
      soffitInnerR,
      soffitOuterR,
      radialSegments,
      true,
      1,
      1,
    );
    const soffitBottomMesh = new THREE.Mesh(soffitBottomGeo, ceilingMat);
    soffitBottomMesh.position.y = height - soffitDrop;
    this.scene.add(soffitBottomMesh);

    const soffitInnerFasciaGeo = new THREE.CylinderGeometry(
      soffitInnerR,
      soffitInnerR,
      soffitDrop,
      radialSegments,
      1,
      true,
    );
    const soffitInnerFascia = new THREE.Mesh(soffitInnerFasciaGeo, ceilingBackMat);
    soffitInnerFascia.position.y = height - soffitDrop / 2;
    this.scene.add(soffitInnerFascia);

    const soffitOuterFasciaGeo = new THREE.CylinderGeometry(
      soffitOuterR,
      soffitOuterR,
      soffitDrop,
      radialSegments,
      1,
      true,
    );
    const soffitOuterFascia = new THREE.Mesh(soffitOuterFasciaGeo, ceilingMat);
    soffitOuterFascia.position.y = height - soffitDrop / 2;
    this.scene.add(soffitOuterFascia);

    // Sleek recessed warm cove light tucked cleanly inside the soffit pocket
    // (narrower strip so it never looks like a harsh flat yellow ceiling band)
    const innerCoveGeo = buildAnnularStripGeometry(
      innerR + 0.08,
      innerR + 0.26,
      radialSegments,
      true,
      1,
      1,
    );
    const innerCoveMesh = new THREE.Mesh(innerCoveGeo, coveGlowMat);
    innerCoveMesh.position.y = height - 0.02;
    this.scene.add(innerCoveMesh);

    const outerCoveGeo = buildAnnularStripGeometry(
      outerR - 0.26,
      outerR - 0.08,
      radialSegments,
      true,
      1,
      1,
    );
    const outerCoveMesh = new THREE.Mesh(outerCoveGeo, coveGlowMat);
    outerCoveMesh.position.y = height - 0.02;
    this.scene.add(outerCoveMesh);

    // Feathered architectural warm cove wall wash (top) & subtle baseboard wash (bottom)
    // so curved Dark Mode walls read with soft, realistic vertical light gradients
    const topWashTex = new THREE.CanvasTexture(createArchitecturalWashCanvas(true));
    topWashTex.colorSpace = THREE.SRGBColorSpace;
    const baseWashTex = new THREE.CanvasTexture(createArchitecturalWashCanvas(false));
    baseWashTex.colorSpace = THREE.SRGBColorSpace;

    const coveWashInnerMat = new THREE.MeshBasicMaterial({
      map: topWashTex,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const coveWashOuterMat = new THREE.MeshBasicMaterial({
      map: topWashTex,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const baseWashInnerMat = new THREE.MeshBasicMaterial({
      map: baseWashTex,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const baseWashOuterMat = new THREE.MeshBasicMaterial({
      map: baseWashTex,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    const topWashH = 1.05;
    const innerTopWashGeo = buildCurvedWallCylinderGeometry(
      innerR + 0.006,
      topWashH,
      radialSegments,
      false,
    );
    const innerTopWash = new THREE.Mesh(innerTopWashGeo, coveWashInnerMat);
    innerTopWash.position.y = height - topWashH / 2;
    this.scene.add(innerTopWash);

    const outerTopWashGeo = buildCurvedWallCylinderGeometry(
      outerR - 0.006,
      topWashH,
      radialSegments,
      true,
    );
    const outerTopWash = new THREE.Mesh(outerTopWashGeo, coveWashOuterMat);
    outerTopWash.position.y = height - topWashH / 2;
    this.scene.add(outerTopWash);

    const baseWashH = 0.42;
    const innerBaseWashGeo = buildCurvedWallCylinderGeometry(
      innerR + 0.007,
      baseWashH,
      radialSegments,
      false,
    );
    const innerBaseWash = new THREE.Mesh(innerBaseWashGeo, baseWashInnerMat);
    innerBaseWash.position.y = 0.07 + baseWashH / 2;
    this.scene.add(innerBaseWash);

    const outerBaseWashGeo = buildCurvedWallCylinderGeometry(
      outerR - 0.007,
      baseWashH,
      radialSegments,
      true,
    );
    const outerBaseWash = new THREE.Mesh(outerBaseWashGeo, baseWashOuterMat);
    outerBaseWash.position.y = 0.07 + baseWashH / 2;
    this.scene.add(outerBaseWash);

    this.disposables.push(
      topWashTex,
      baseWashTex,
      coveWashInnerMat,
      coveWashOuterMat,
      baseWashInnerMat,
      baseWashOuterMat,
      innerTopWashGeo,
      outerTopWashGeo,
      innerBaseWashGeo,
      outerBaseWashGeo,
    );

    const innerTrackR = innerR + 1.85;
    const outerTrackR = outerR - 1.85;
    const trackY = height - soffitDrop - 0.02;
    const trackHeight = 0.04;
    const trackHalfW = 0.032;

    const buildCurvedTrackRail = (r: number) => {
      const bottomGeo = buildAnnularStripGeometry(
        r - trackHalfW,
        r + trackHalfW,
        radialSegments,
        true,
        1,
        1,
      );
      const sideInGeo = new THREE.CylinderGeometry(
        r - trackHalfW,
        r - trackHalfW,
        trackHeight,
        radialSegments,
        1,
        true,
      );
      const sideOutGeo = new THREE.CylinderGeometry(
        r + trackHalfW,
        r + trackHalfW,
        trackHeight,
        radialSegments,
        1,
        true,
      );
      this.disposables.push(bottomGeo, sideInGeo, sideOutGeo);

      const bottom = new THREE.Mesh(bottomGeo, trackRailMat);
      bottom.position.y = trackY - trackHeight / 2;
      this.scene.add(bottom);

      const sIn = new THREE.Mesh(sideInGeo, trackRailMat);
      sIn.position.y = trackY;
      this.scene.add(sIn);

      const sOut = new THREE.Mesh(sideOutGeo, trackRailMat);
      sOut.position.y = trackY;
      this.scene.add(sOut);
    };

    buildCurvedTrackRail(innerTrackR);
    buildCurvedTrackRail(outerTrackR);

    this.disposables.push(
      floorGeo,
      innerWallGeo,
      outerWallGeo,
      innerBaseGeo,
      outerBaseGeo,
      ceilingTopGeo,
      soffitBottomGeo,
      soffitInnerFasciaGeo,
      soffitOuterFasciaGeo,
      innerCoveGeo,
      outerCoveGeo,
    );

    const wallJointGeo = new THREE.BoxGeometry(0.012, height, 0.016);
    this.disposables.push(wallJointGeo);
    const stepTheta = TWO_PI / RING_CONFIG.bayCount;
    for (let bay = 0; bay < RING_CONFIG.bayCount; bay++) {
      const midTheta = (bay + 0.5) * stepTheta;

      const inPt = getRingPoint(midTheta, innerR + 0.004, height / 2);
      const inJoint = new THREE.Mesh(wallJointGeo, wallJointMat);
      inJoint.position.set(inPt.x, inPt.y, inPt.z);
      inJoint.rotation.y = midTheta + Math.PI / 2;
      this.scene.add(inJoint);

      const outPt = getRingPoint(midTheta, outerR - 0.004, height / 2);
      const outJoint = new THREE.Mesh(wallJointGeo, wallJointMat);
      outJoint.position.set(outPt.x, outPt.y, outPt.z);
      outJoint.rotation.y = midTheta - Math.PI / 2;
      this.scene.add(outJoint);
    }

    const textureLoader = new THREE.TextureLoader();
    const sharedArtTextures: THREE.Texture[] = [];
    const sharedPlaqueFrontMats: THREE.MeshStandardMaterial[] = [];

    const matMargin = 0.095;
    const frameBorder = 0.048;
    const frameDepth = 0.072;

    const artworkOuterWidths: number[] = ARTWORKS.map((art) => {
      const { width: artW } = getArtworkPhysicalSize(art.aspectRatio, art.imageAspect);
      return artW + (matMargin + frameBorder) * 2;
    });

    const paperPlaceholderData = new Uint8Array([242, 237, 228, 255]);
    for (let i = 0; i < ARTWORKS.length; i++) {
      const artwork = ARTWORKS[i];
      let artTexture: THREE.Texture;
      const configureCrispArtTexture = (tex: THREE.Texture) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = maxAniso;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = true;
        tex.needsUpdate = true;
      };

      if (artwork.imageUrl) {
        const placeholder = new THREE.DataTexture(paperPlaceholderData, 1, 1, THREE.RGBAFormat);
        placeholder.colorSpace = THREE.SRGBColorSpace;
        placeholder.needsUpdate = true;
        artTexture = placeholder;
      } else {
        const proceduralCanvas = renderProceduralArtworkCanvas(artwork, 1);
        const canvasTex = new THREE.CanvasTexture(proceduralCanvas);
        configureCrispArtTexture(canvasTex);
        artTexture = canvasTex;
      }
      sharedArtTextures.push(artTexture);
      this.disposables.push(artTexture);

      if (artwork.imageUrl) {
        const idx = i;
        textureLoader.load(
          artwork.imageUrl,
          (loadedTex) => {
            configureCrispArtTexture(loadedTex);
            this.disposables.push(loadedTex);
            for (const visual of this.artworkVisuals) {
              if (visual.slot.artworkIndex === idx) {
                visual.artMaterial.map = loadedTex;
                visual.artMaterial.needsUpdate = true;
              }
            }
          },
          undefined,
          () => {
            const fallbackCanvas = renderProceduralArtworkCanvas(artwork, 1);
            const fallbackTex = new THREE.CanvasTexture(fallbackCanvas);
            configureCrispArtTexture(fallbackTex);
            this.disposables.push(fallbackTex);
            for (const visual of this.artworkVisuals) {
              if (visual.slot.artworkIndex === idx) {
                visual.artMaterial.map = fallbackTex;
                visual.artMaterial.needsUpdate = true;
              }
            }
          },
        );
      }

      const plaqueCanvas = renderPlaqueCanvas(artwork);
      const plaqueTex = new THREE.CanvasTexture(plaqueCanvas);
      plaqueTex.colorSpace = THREE.SRGBColorSpace;
      plaqueTex.anisotropy = maxAniso;
      const plaqueFrontMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: plaqueTex,
        roughness: 0.85,
        metalness: 0.02,
      });
      sharedPlaqueFrontMats.push(plaqueFrontMat);
      this.disposables.push(plaqueTex, plaqueFrontMat);
    }

    const lampStemGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.11, 10);
    const lampYokeGeo = new THREE.BoxGeometry(0.095, 0.016, 0.024);
    const lampBodyGeo = new THREE.CylinderGeometry(0.044, 0.048, 0.16, 14);
    const lampLensGeo = new THREE.CircleGeometry(0.038, 14);
    const plaqueGeo = new THREE.BoxGeometry(0.42, 0.145, 0.012);

    this.disposables.push(
      lampStemGeo,
      lampYokeGeo,
      lampBodyGeo,
      lampLensGeo,
      plaqueGeo,
    );

    this.slots = createRingArtworkSlots(artworkOuterWidths, RING_CONFIG.bayCount);
    this.spotlightTargets = [];
    const spotLampY = height - 0.44;

    const mountTrackFixture = (theta: number, wallSide: WallSide) => {
      const lampRadius = wallSide === 'inner' ? innerTrackR : outerTrackR;
      const lampPos = getRingPoint(theta, lampRadius, trackY - 0.015);
      const fixture = new THREE.Group();
      fixture.position.set(lampPos.x, lampPos.y, lampPos.z);
      fixture.rotation.y =
        wallSide === 'inner' ? theta - Math.PI / 2 : theta + Math.PI / 2;

      const stem = new THREE.Mesh(lampStemGeo, trackRailMat);
      stem.position.y = -0.055;
      fixture.add(stem);

      const yoke = new THREE.Mesh(lampYokeGeo, trackRailMat);
      yoke.position.y = -0.11;
      fixture.add(yoke);

      const head = new THREE.Group();
      head.position.y = -0.15;
      head.rotation.x = -0.62;

      const canister = new THREE.Mesh(lampBodyGeo, trackRailMat);
      head.add(canister);

      const lens = new THREE.Mesh(lampLensGeo, lampLensMat);
      lens.position.y = -0.081;
      lens.rotation.x = Math.PI / 2;
      head.add(lens);

      fixture.add(head);
      this.scene.add(fixture);
    };

    for (const slot of this.slots) {
      const artwork = ARTWORKS[slot.artworkIndex];
      const { width: artW, height: artH } = getArtworkPhysicalSize(
        artwork.aspectRatio,
        artwork.imageAspect,
      );
      const innerW = artW + matMargin * 2;
      const innerH = artH + matMargin * 2;
      const outerW = innerW + frameBorder * 2;
      const outerH = innerH + frameBorder * 2;
      const standoff = computeCurvedWallStandoff(slot.wallSide, outerW);

      mountTrackFixture(slot.theta, slot.wallSide);

      const lampRadius = slot.wallSide === 'inner' ? innerTrackR : outerTrackR;
      this.spotlightTargets.push({
        id: `painting-${slot.slotId}`,
        kind: 'painting',
        theta: slot.theta,
        lampPos: getRingPoint(slot.theta, lampRadius, spotLampY),
        aimPos: {
          x: slot.position.x,
          y: slot.position.y,
          z: slot.position.z,
        },
        slotId: slot.slotId,
      });

      const wallAnchor = new THREE.Group();
      wallAnchor.position.set(slot.position.x, slot.position.y, slot.position.z);
      wallAnchor.rotation.y = slot.rotationY;
      this.scene.add(wallAnchor);

      // Soft warm-white/soft-amber backlit halo plane (1.35x frame size) strictly
      // behind the opaque frame backing panel (depthTest: true, depthWrite: false, renderOrder: 1)
      const wallRadius = slot.wallSide === 'inner' ? innerR : outerR;
      const backlitGeo = buildCurvedBacklitPlaneGeometry(
        outerW * 1.35,
        outerH * 1.35,
        slot.wallSide,
        wallRadius,
        standoff,
        20,
      );
      const haloMaterial = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        map: backlitGlowTexture,
        transparent: true,
        opacity: computeBacklitGlowOpacity(0, 0),
        blending: THREE.AdditiveBlending,
        depthTest: true,
        depthWrite: false,
      });
      this.disposables.push(backlitGeo, haloMaterial);
      const backlitMesh = new THREE.Mesh(backlitGeo, haloMaterial);
      backlitMesh.renderOrder = 1;
      wallAnchor.add(backlitMesh);

      const shadowGeo = new THREE.PlaneGeometry(outerW + 0.28, outerH + 0.28);
      this.disposables.push(shadowGeo);
      const shadowPlane = new THREE.Mesh(shadowGeo, frameShadowMat);
      shadowPlane.position.set(0, -0.02, -0.004);
      shadowPlane.renderOrder = 0;
      wallAnchor.add(shadowPlane);

      const cleatDepth = standoff + 0.032;
      const cleatGeo = new THREE.BoxGeometry(outerW - 0.24, outerH - 0.24, cleatDepth);
      this.disposables.push(cleatGeo);
      const cleatMesh = new THREE.Mesh(cleatGeo, spacerCleatMat);
      cleatMesh.position.set(0, 0, -cleatDepth / 2 + 0.01);
      wallAnchor.add(cleatMesh);

      const frameRoot = new THREE.Group();
      wallAnchor.add(frameRoot);

      // Full-frame solid opaque dark backing panel (depthWrite: true, renderOrder: 2)
      // guarantees the backlit glow is 100% occluded behind the frame, mat, and drawing
      const backingGeo = new THREE.PlaneGeometry(outerW, outerH);
      this.disposables.push(backingGeo);
      const backingMesh = new THREE.Mesh(backingGeo, frameBackingMat);
      backingMesh.position.set(0, 0, 0.002);
      backingMesh.renderOrder = 2;
      frameRoot.add(backingMesh);

      const chosenFrameMat = artwork.frameStyle === 'oak' ? oakFrameMat : blackFrameMat;
      const topRailGeo = new THREE.BoxGeometry(outerW, frameBorder, frameDepth);
      const sideRailGeo = new THREE.BoxGeometry(frameBorder, innerH, frameDepth);
      this.disposables.push(topRailGeo, sideRailGeo);

      const topRail = new THREE.Mesh(topRailGeo, chosenFrameMat);
      topRail.position.set(0, innerH / 2 + frameBorder / 2, frameDepth / 2);
      topRail.renderOrder = 2;
      frameRoot.add(topRail);

      const bottomRail = new THREE.Mesh(topRailGeo, chosenFrameMat);
      bottomRail.position.set(0, -(innerH / 2 + frameBorder / 2), frameDepth / 2);
      bottomRail.renderOrder = 2;
      frameRoot.add(bottomRail);

      const leftRail = new THREE.Mesh(sideRailGeo, chosenFrameMat);
      leftRail.position.set(-(innerW / 2 + frameBorder / 2), 0, frameDepth / 2);
      leftRail.renderOrder = 2;
      frameRoot.add(leftRail);

      const rightRail = new THREE.Mesh(sideRailGeo, chosenFrameMat);
      rightRail.position.set(innerW / 2 + frameBorder / 2, 0, frameDepth / 2);
      rightRail.renderOrder = 2;
      frameRoot.add(rightRail);

      const matGeo = new THREE.PlaneGeometry(innerW, innerH);
      this.disposables.push(matGeo);
      const matMesh = new THREE.Mesh(matGeo, linenMatBorderMat);
      matMesh.position.set(0, 0, 0.032);
      matMesh.renderOrder = 2;
      frameRoot.add(matMesh);

      // Low-glare warm cream standard material preserving deep black pencil lines
      const artMaterial = new THREE.MeshStandardMaterial({
        color: 0xfff3db,
        map: sharedArtTextures[slot.artworkIndex],
        roughness: 0.96,
        metalness: 0.0,
        envMapIntensity: 0.08,
      });
      const artGeo = new THREE.PlaneGeometry(artW, artH);
      this.disposables.push(artMaterial, artGeo);

      const artMesh = new THREE.Mesh(artGeo, artMaterial);
      artMesh.position.set(0, 0, 0.044);
      artMesh.renderOrder = 2;
      frameRoot.add(artMesh);

      const hitGeo = new THREE.PlaneGeometry(outerW + 0.14, outerH + 0.14);
      const hitMat = new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        colorWrite: false,
      });
      this.disposables.push(hitGeo, hitMat);
      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.position.set(0, 0, frameDepth + 0.015);
      frameRoot.add(hitMesh);

      const plaqueFrontMat = sharedPlaqueFrontMats[slot.artworkIndex];
      const plaqueMesh = new THREE.Mesh(plaqueGeo, [
        plaqueSideMat,
        plaqueSideMat,
        plaqueSideMat,
        plaqueSideMat,
        plaqueFrontMat,
        plaqueSideMat,
      ]);
      plaqueMesh.position.set(0, -(outerH / 2 + 0.25), 0.008);
      wallAnchor.add(plaqueMesh);

      const visualRef: ArtworkVisualRef = {
        slot,
        artwork,
        outerW,
        outerH,
        frameRoot,
        hitMesh,
        artMaterial,
        haloMaterial,
        hoverAmount: 0,
        glowAmount: 0,
      };

      this.artworkVisuals.push(visualRef);
      this.interactableMeshes.push(hitMesh);
      this.artworkVisualByMesh.set(hitMesh, visualRef);
    }

    // -------------------------------------------------------------------------
    // Center Hallway Reading Pedestals & 3D Open Books (Articles & Stories)
    // -------------------------------------------------------------------------
    const pedestalPlasterMat = new THREE.MeshStandardMaterial({
      color: DAY_PED_PLASTER_COLOR.clone(),
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.2,
    });
    const pedestalOakMat = new THREE.MeshStandardMaterial({
      color: DAY_PED_OAK_COLOR.clone(),
      roughness: 0.62,
      metalness: 0.0,
      envMapIntensity: 0.28,
    });
    const pedestalBronzeMat = new THREE.MeshStandardMaterial({
      color: 0x26221e,
      roughness: 0.48,
      metalness: 0.3,
    });
    this.disposables.push(pedestalPlasterMat, pedestalOakMat, pedestalBronzeMat);

    this.themeMaterials = {
      innerWallMat,
      outerWallMat,
      floorMat,
      ceilingMat,
      ceilingBackMat,
      coveGlowMat,
      coveWashInnerMat,
      coveWashOuterMat,
      baseWashInnerMat,
      baseWashOuterMat,
      wallJointMat,
      lampLensMat,
      pedestalPlasterMat,
      pedestalOakMat,
    };

    for (const book of MAGAZINE_BOOKS) {
      const pedestal = new BookPedestal(book, maxAniso, {
        plasterMat: pedestalPlasterMat,
        oakMat: pedestalOakMat,
        bronzeMat: pedestalBronzeMat,
        trackMat: trackRailMat,
      });
      this.scene.add(pedestal.root);
      this.bookPedestals.push(pedestal);
      this.interactableMeshes.push(pedestal.bookOverviewHitMesh);
      this.bookByOverviewMesh.set(pedestal.bookOverviewHitMesh, pedestal);

      this.spotlightTargets.push({
        id: `pedestal-${book.id}`,
        kind: 'pedestal',
        theta: book.theta,
        lampPos: getPedestalWorldPosition(book, RING_CONFIG.corridorHeight - 0.88),
        aimPos: getPedestalWorldPosition(book, BOOK_DIMENSIONS.bookCenterY),
        pedestal,
      });
    }

    // -------------------------------------------------------------------------
    // 3D Character Guide — "Ansh" (Editorial Host, Section IV)
    // -------------------------------------------------------------------------
    this.anshCharacter = new AnshCharacter(maxAniso, (kind) => {
      this.callbacks.onCharacterModelReady?.(kind);
    });
    this.scene.add(this.anshCharacter.root);
    this.interactableMeshes.push(this.anshCharacter.hitMesh);

    this.spotlightTargets.push({
      id: 'ansh',
      kind: 'ansh',
      theta: ANSH_CONFIG.theta,
      lampPos: getRingPoint(
        ANSH_CONFIG.theta - 0.044,
        RING_CONFIG.centerRadius + ANSH_CONFIG.radialOffset + 0.78,
        RING_CONFIG.corridorHeight - 0.38,
      ),
      aimPos: {
        x: this.anshCharacter.worldPos.x,
        y: 1.44,
        z: this.anshCharacter.worldPos.z,
      },
    });

    // -------------------------------------------------------------------------
    // Section IV — Clickable Editorial Foreword Framed Feature Panel
    // -------------------------------------------------------------------------
    const editorialTheta = EDITORIAL_BOARD_THETA;
    const editorialCanvas = renderEditorialPanelCanvas();
    const editorialTex = new THREE.CanvasTexture(editorialCanvas);
    editorialTex.colorSpace = THREE.SRGBColorSpace;
    editorialTex.anisotropy = maxAniso;
    editorialTex.minFilter = THREE.LinearMipmapLinearFilter;
    editorialTex.magFilter = THREE.LinearFilter;
    editorialTex.generateMipmaps = true;
    editorialTex.needsUpdate = true;
    const editorialPanelMat = new THREE.MeshStandardMaterial({
      color: 0xfff3db,
      map: editorialTex,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.08,
    });
    this.editorialPanelMat = editorialPanelMat;

    const edW = EDITORIAL_BOARD_W;
    const edH = EDITORIAL_BOARD_H;
    const edOuterW = edW + 0.14;
    const edOuterH = edH + 0.14;
    const edStandoff = computeCurvedWallStandoff('outer', edW + 0.16);
    const edPos = getRingPoint(
      editorialTheta,
      outerR - edStandoff,
      RING_CONFIG.artworkCenterY,
    );
    mountTrackFixture(editorialTheta, 'outer');

    this.spotlightTargets.push({
      id: 'editorial',
      kind: 'editorial',
      theta: editorialTheta,
      lampPos: getRingPoint(editorialTheta, outerTrackR, spotLampY),
      aimPos: { x: edPos.x, y: edPos.y, z: edPos.z },
    });

    const edGroup = new THREE.Group();
    edGroup.position.set(edPos.x, edPos.y, edPos.z);
    edGroup.rotation.y = editorialTheta - Math.PI / 2;

    // Warm-white/soft-amber backlit halo strictly behind the Editorial Foreword backing panel
    const edBacklitGeo = buildCurvedBacklitPlaneGeometry(
      edOuterW * 1.35,
      edOuterH * 1.35,
      'outer',
      outerR,
      edStandoff,
      20,
    );
    const edHaloMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: backlitGlowTexture,
      transparent: true,
      opacity: computeBacklitGlowOpacity(0, 0),
      blending: THREE.AdditiveBlending,
      depthTest: true,
      depthWrite: false,
    });
    this.editorialHaloMaterial = edHaloMat;
    const edBacklitMesh = new THREE.Mesh(edBacklitGeo, edHaloMat);
    edBacklitMesh.renderOrder = 1;
    edGroup.add(edBacklitMesh);

    const edFrameGroup = new THREE.Group();
    edGroup.add(edFrameGroup);
    this.editorialFrameGroup = edFrameGroup;

    const edShadowGeo = new THREE.PlaneGeometry(edW + 0.44, edH + 0.44);
    const edShadow = new THREE.Mesh(edShadowGeo, frameShadowMat);
    edShadow.position.set(0, -0.02, -0.004);
    edShadow.renderOrder = 0;
    edGroup.add(edShadow);

    // Full-frame solid opaque dark backing panel occluding the backlit glow cleanly
    const edOpaqueBackingGeo = new THREE.PlaneGeometry(edOuterW, edOuterH);
    const edOpaqueBackingMesh = new THREE.Mesh(edOpaqueBackingGeo, frameBackingMat);
    edOpaqueBackingMesh.position.z = 0.002;
    edOpaqueBackingMesh.renderOrder = 2;
    edFrameGroup.add(edOpaqueBackingMesh);

    const edBackGeo = new THREE.BoxGeometry(edOuterW, edOuterH, 0.055);
    const edBackMesh = new THREE.Mesh(edBackGeo, oakFrameMat);
    edBackMesh.position.z = 0.03;
    edBackMesh.renderOrder = 2;
    edFrameGroup.add(edBackMesh);

    const edFaceGeo = new THREE.PlaneGeometry(edW, edH);
    const edFaceMesh = new THREE.Mesh(edFaceGeo, editorialPanelMat);
    edFaceMesh.position.z = 0.06;
    edFaceMesh.renderOrder = 2;
    edFrameGroup.add(edFaceMesh);

    const edHitGeo = new THREE.PlaneGeometry(edW + 0.24, edH + 0.24);
    const edHitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    });
    const edHitMesh = new THREE.Mesh(edHitGeo, edHitMat);
    edHitMesh.position.z = 0.085;
    edFrameGroup.add(edHitMesh);
    this.editorialHitMesh = edHitMesh;
    this.interactableMeshes.push(edHitMesh);

    this.scene.add(edGroup);
    this.disposables.push(
      editorialTex,
      editorialPanelMat,
      edBacklitGeo,
      edHaloMat,
      edShadowGeo,
      edOpaqueBackingGeo,
      edBackGeo,
      edFaceGeo,
      edHitGeo,
      edHitMat,
    );

    // -------------------------------------------------------------------------
    // Architectural Gallery Atmosphere (Benches, Ceramic Planters, Section Plaques)
    // -------------------------------------------------------------------------
    this.atmosphere = buildGalleryAtmosphere(maxAniso);
    this.scene.add(this.atmosphere.root);
  }

  private buildDustMotes() {
    const count = 220;
    const positions = new Float32Array(count * 3);
    this.dustPolarData = new Float32Array(count * 4);

    const rMin = INNER_WALL_RADIUS + 0.55;
    const rMax = OUTER_WALL_RADIUS - 0.55;

    for (let i = 0; i < count; i++) {
      const h1 = Math.sin(i * 12.9898) * 43758.5453;
      const h2 = Math.sin(i * 78.233) * 43758.5453;
      const h3 = Math.sin(i * 45.164) * 43758.5453;
      const r1 = h1 - Math.floor(h1);
      const r2 = h2 - Math.floor(h2);
      const r3 = h3 - Math.floor(h3);

      const radius = rMin + r1 * (rMax - rMin);
      const y = 0.55 + r2 * (RING_CONFIG.corridorHeight - 0.95);
      const theta = this.locomotion.currentTheta - 0.2 + r3 * 1.25;

      this.dustPolarData[i * 4] = radius;
      this.dustPolarData[i * 4 + 1] = y;
      this.dustPolarData[i * 4 + 2] = theta;
      this.dustPolarData[i * 4 + 3] = r1 * TWO_PI;

      positions[i * 3] = radius * Math.cos(theta);
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = -radius * Math.sin(theta);
    }

    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const moteTex = new THREE.CanvasTexture(createDustMoteCanvas());
    moteTex.colorSpace = THREE.SRGBColorSpace;

    this.dustMat = new THREE.PointsMaterial({
      color: DAY_DUST_COLOR.clone(),
      map: moteTex,
      size: 0.064,
      transparent: true,
      opacity: 0.4,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });

    this.dustPoints = new THREE.Points(dustGeo, this.dustMat);
    this.dustPoints.frustumCulled = false;
    this.scene.add(this.dustPoints);
    this.disposables.push(dustGeo, moteTex, this.dustMat);
  }

  /**
   * Smoothly applies interpolated Day (0) <-> Night (1) architectural atmosphere,
   * dark slate surfaces, low ambient fill, and warm focused tungsten spotlights.
   */
  private applyThemeVisuals(mix: number) {
    const t = Math.max(0, Math.min(1, mix));

    // Background & horizon fog
    _tempColor.copy(DAY_FOG_COLOR).lerp(NIGHT_FOG_COLOR, t);
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(_tempColor);
    }
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(_tempColor);
    }

    // Balanced ACESFilmic tone mapping exposure (0.88 Day / 0.95 Night for crisp slate depth)
    this.renderer.toneMappingExposure = 0.88 + t * 0.07;
    this.scene.environmentIntensity = 0.46 * (1 - t) + 0.25 * t;

    // Warm balanced architectural Hemisphere & subtle Directional bounce
    if (this.hemiLight) {
      this.hemiLight.color.copy(DAY_HEMI_SKY).lerp(NIGHT_HEMI_SKY, t);
      this.hemiLight.groundColor.copy(DAY_HEMI_GROUND).lerp(NIGHT_HEMI_GROUND, t);
      this.hemiLight.intensity = 0.66 * (1 - t) + 0.42 * t;
    }
    if (this.dirLight) {
      this.dirLight.color.copy(DAY_DIR_COLOR).lerp(NIGHT_DIR_COLOR, t);
      this.dirLight.intensity = 0.22 * (1 - t) + 0.11 * t;
    }

    // Architectural surfaces: warm matte slate plaster, smoked walnut oak, soft cove & baseboard washes
    if (this.themeMaterials) {
      const m = this.themeMaterials;
      m.innerWallMat.color.copy(DAY_WALL_COLOR).lerp(NIGHT_WALL_COLOR, t);
      m.outerWallMat.color.copy(DAY_WALL_COLOR).lerp(NIGHT_WALL_COLOR, t);
      m.ceilingMat.color.copy(DAY_CEILING_COLOR).lerp(NIGHT_CEILING_COLOR, t);
      m.ceilingBackMat.color.copy(DAY_CEILING_COLOR).lerp(NIGHT_CEILING_COLOR, t);
      m.floorMat.color.copy(DAY_FLOOR_COLOR).lerp(NIGHT_FLOOR_COLOR, t);
      m.floorMat.envMapIntensity = 0.48 * (1 - t) + 0.3 * t;
      m.wallJointMat.color.copy(DAY_JOINT_COLOR).lerp(NIGHT_JOINT_COLOR, t);
      m.coveGlowMat.color.copy(DAY_COVE_COLOR).lerp(NIGHT_COVE_COLOR, t);
      m.coveGlowMat.emissive.copy(DAY_COVE_EMISSIVE).lerp(NIGHT_COVE_EMISSIVE, t);
      // Soft recessed warm glow (never a flat harsh yellow band)
      m.coveGlowMat.emissiveIntensity = 0.38 * (1 - t) + 0.28 * t;
      m.coveWashInnerMat.opacity = 0.06 * (1 - t) + 0.56 * t;
      m.coveWashOuterMat.opacity = 0.06 * (1 - t) + 0.56 * t;
      m.baseWashInnerMat.opacity = 0.02 * (1 - t) + 0.26 * t;
      m.baseWashOuterMat.opacity = 0.02 * (1 - t) + 0.26 * t;
      m.lampLensMat.emissive.copy(DAY_LENS_EMISSIVE).lerp(NIGHT_LENS_EMISSIVE, t);
      m.lampLensMat.emissiveIntensity = 1.15 * (1 - t) + 2.1 * t;
      m.pedestalPlasterMat.color
        .copy(DAY_PED_PLASTER_COLOR)
        .lerp(NIGHT_PED_PLASTER_COLOR, t);
      m.pedestalOakMat.color.copy(DAY_PED_OAK_COLOR).lerp(NIGHT_PED_OAK_COLOR, t);
    }

    // Track spotlight warm tungsten gold (#ffcf7d) with wide soft penumbra (0.85)
    for (const entry of this.pooledSpotLights) {
      entry.light.color.copy(DAY_SPOT_COLOR).lerp(NIGHT_SPOT_COLOR, t);
      entry.light.angle = Math.PI / 4;
      entry.light.penumbra = 0.85;
    }

    // Warm golden-yellow backlit halo opacity behind every frame (0.18 Day -> 0.70 Night, 0.85 hover/focus)
    for (let i = 0; i < this.artworkVisuals.length; i++) {
      const ref = this.artworkVisuals[i];
      ref.haloMaterial.opacity = computeBacklitGlowOpacity(t, ref.glowAmount);
    }
    if (this.editorialHaloMaterial) {
      this.editorialHaloMaterial.opacity = computeBacklitGlowOpacity(
        t,
        this.editorialGlowAmount,
      );
    }

    if (this.dustMat) {
      this.dustMat.color.copy(DAY_DUST_COLOR).lerp(NIGHT_DUST_COLOR, t);
      this.dustMat.opacity = 0.36 * (1 - t) + 0.52 * t;
    }

    this.atmosphere?.updateTheme(t);
  }

  private updateDustMotes(centerTheta: number) {
    if (!this.dustPoints) return;
    const posAttr = this.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const minTheta = centerTheta - 0.22;
    const maxTheta = centerTheta + 1.05;
    const span = maxTheta - minTheta;
    const count = posAttr.count;

    for (let i = 0; i < count; i++) {
      const rBase = this.dustPolarData[i * 4];
      const yBase = this.dustPolarData[i * 4 + 1];
      let theta = this.dustPolarData[i * 4 + 2] + 0.00018;
      const phase = this.dustPolarData[i * 4 + 3];

      if (theta > maxTheta) theta -= span;
      if (theta < minTheta) theta += span;
      this.dustPolarData[i * 4 + 2] = theta;

      const r = rBase + Math.sin(this.elapsedSec * 0.28 + phase) * 0.14;
      const y = yBase + Math.cos(this.elapsedSec * 0.34 + phase * 1.3) * 0.1;

      arr[i * 3] = r * Math.cos(theta);
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = -r * Math.sin(theta);
    }
    posAttr.needsUpdate = true;
  }

  private markHasMoved() {
    if (!this.hasMoved) {
      this.hasMoved = true;
      this.callbacks.onFirstMove();
    }
  }

  private clearHover() {
    if (this.hoveredVisual) {
      this.hoveredVisual = null;
      this.callbacks.onHoverArtwork(null);
    }
    if (this.hoveredBook) {
      this.hoveredBook = null;
      this.callbacks.onHoverBook(null);
    }
    if (this.hoveredCharacter) {
      this.hoveredCharacter = false;
      this.callbacks.onHoverCharacter(false);
    }
    if (this.hoveredEditorial) {
      this.hoveredEditorial = false;
      this.callbacks.onHoverEditorial?.(false);
    }
    this.renderer.domElement.style.cursor =
      this.viewMode === 'walking' || this.viewMode === 'editorial' ? 'grab' : 'default';
  }

  private performRaycast(
    clientX: number,
    clientY: number,
  ): {
    artwork: ArtworkVisualRef | null;
    book: BookPedestal | null;
    character: boolean;
    editorial: boolean;
  } {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return { artwork: null, book: null, character: false, editorial: false };
    }

    _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    _raycaster.setFromCamera(_pointerNdc, this.camera);
    const hits = _raycaster.intersectObjects(this.interactableMeshes, false);

    if (hits.length > 0 && hits[0].distance < 34) {
      const obj = hits[0].object;
      if (this.anshCharacter && obj === this.anshCharacter.hitMesh) {
        return { artwork: null, book: null, character: true, editorial: false };
      }
      if (this.editorialHitMesh && obj === this.editorialHitMesh) {
        return { artwork: null, book: null, character: false, editorial: true };
      }
      const book = this.bookByOverviewMesh.get(obj) ?? null;
      if (book) return { artwork: null, book, character: false, editorial: false };
      const artwork = this.artworkVisualByMesh.get(obj) ?? null;
      if (artwork) return { artwork, book: null, character: false, editorial: false };
    }
    return { artwork: null, book: null, character: false, editorial: false };
  }

  private raycastActiveBookPage(
    clientX: number,
    clientY: number,
  ): { side: 'left' | 'right'; verticalBias: number } | null {
    if (!this.activeBookPedestal) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    _raycaster.setFromCamera(_pointerNdc, this.camera);
    const hits = _raycaster.intersectObjects(
      [
        this.activeBookPedestal.leftPageHitMesh,
        this.activeBookPedestal.rightPageHitMesh,
      ],
      false,
    );
    if (hits.length === 0) return null;
    const hit = hits[0];
    const side =
      hit.object === this.activeBookPedestal.leftPageHitMesh ? 'left' : 'right';
    // UV.y is 1 at top edge, 0 at bottom edge -> map to [-0.5, +0.5]
    const uvY = hit.uv ? hit.uv.y : 0.5;
    const verticalBias = 0.5 - uvY;
    return { side, verticalBias };
  }

  private handleWheel = (e: WheelEvent) => {
    if (this.paused || this.viewMode === 'intro') return;
    e.preventDefault();

    if (this.viewMode === 'character') return;

    const normalizedDelta =
      e.deltaMode === 1 ? e.deltaY * 24 : e.deltaMode === 2 ? e.deltaY * 300 : e.deltaY;

    // Book Mode: mouse wheel & trackpad pinch smoothly zoom in/out up to 2.25x closer!
    if (this.viewMode === 'book') {
      const zoomFactor = e.ctrlKey ? -normalizedDelta * 0.009 : -normalizedDelta * 0.0022;
      this.adjustBookZoom(zoomFactor);
      return;
    }

    if (this.viewMode === 'editorial') {
      this.exitEditorialFocus();
      this.locomotion.targetTheta +=
        (normalizedDelta * 0.0045) / RING_CONFIG.centerRadius;
      return;
    }

    if (this.viewMode === 'focused') {
      this.exitFocusMode();
      this.locomotion.targetTheta +=
        (normalizedDelta * 0.0045) / RING_CONFIG.centerRadius;
      return;
    }

    this.touchWalkVelocity = 0;
    this.locomotion.targetTheta +=
      (normalizedDelta * 0.0088) / RING_CONFIG.centerRadius;
    this.markHasMoved();
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (this.paused) return;

    if (this.viewMode === 'intro') {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.skipIntro();
      }
      return;
    }

    if (this.viewMode === 'book') {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.exitBookMode();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        this.turnActiveBookPage(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this.turnActiveBookPage(-1);
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        this.adjustBookZoom(BOOK_ZOOM_CONFIG.step);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        this.adjustBookZoom(-BOOK_ZOOM_CONFIG.step);
      } else if (e.key === '0') {
        e.preventDefault();
        this.resetBookZoom();
      }
      return;
    }

    if (this.viewMode === 'character') {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.exitCharacterMode();
      }
      return;
    }

    if (this.viewMode === 'editorial') {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.exitEditorialFocus();
        return;
      }
      if (
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'KeyW' ||
        e.code === 'KeyS'
      ) {
        this.exitEditorialFocus();
        this.keysPressed.add(e.code);
        this.markHasMoved();
      }
      return;
    }

    if (e.key === 'Escape' && this.viewMode === 'focused') {
      e.preventDefault();
      this.exitFocusMode();
      return;
    }

    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'KeyW' ||
      e.code === 'KeyS'
    ) {
      if (this.viewMode === 'focused') {
        this.exitFocusMode();
      }
      this.keysPressed.add(e.code);
      this.markHasMoved();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keysPressed.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent) => {
    if (this.paused || this.viewMode === 'intro') return;

    // Track multi-touch pointers for smooth pinch-to-zoom in Book Mode
    if (e.pointerType === 'touch') {
      this.pointerNormX = 0;
      this.pointerNormY = 0;
      this.touchWalkVelocity = 0;
      this.lastTouchMoveMs = performance.now();
      this.dragPitchOffset = 0;
      this.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activeTouches.size === 2 && this.viewMode === 'book') {
        const pts = Array.from(this.activeTouches.values());
        this.pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        this.pinchStartZoom = this.bookZoomTarget;
        this.bookPageDrag = null;
        this.isBookPanning = false;
        return;
      }
    }

    this.isPointerDown = true;
    this.pointerType = e.pointerType;
    this.pointerDownX = e.clientX;
    this.pointerDownY = e.clientY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.pointerDragDistance = 0;

    if (this.viewMode === 'book' && this.activeBookPedestal) {
      this.pointerDownHit = null;
      this.pointerDownBookHit = null;
      this.pointerDownEditorialHit = false;

      // When zoomed in closer (> 1.06x), dragging smoothly pans across the open spread
      // without accidentally turning a page!
      if (this.bookZoomTarget > 1.06) {
        this.bookPageDrag = null;
        this.isBookPanning = true;
        if (e.pointerType === 'mouse') {
          this.renderer.domElement.style.cursor = 'grabbing';
        }
        return;
      }

      this.isBookPanning = false;
      const pageHit = this.raycastActiveBookPage(e.clientX, e.clientY);
      if (pageHit) {
        const direction: 1 | -1 = pageHit.side === 'right' ? 1 : -1;
        if (this.activeBookPedestal.canTurn(direction)) {
          const rect = this.renderer.domElement.getBoundingClientRect();
          const dragSpanPx = Math.max(160, Math.min(440, rect.width * 0.44));
          this.bookPageDrag = {
            side: pageHit.side,
            direction,
            active: false,
            startX: e.clientX,
            startY: e.clientY,
            lastX: e.clientX,
            lastTimeMs: performance.now(),
            velocityPxPerSec: 0,
            verticalBias: pageHit.verticalBias,
            dragSpanPx,
            progress: 0,
            playedSound: false,
          };
          if (e.pointerType === 'mouse') {
            this.renderer.domElement.style.cursor = 'grabbing';
          }
        } else {
          this.bookPageDrag = null;
        }
      } else {
        this.bookPageDrag = null;
      }
      return;
    }

    const hit = this.performRaycast(e.clientX, e.clientY);
    this.pointerDownHit = hit.artwork ?? this.hoveredVisual;
    this.pointerDownBookHit = hit.book ?? this.hoveredBook;
    this.pointerDownCharacterHit = hit.character || this.hoveredCharacter;
    this.pointerDownEditorialHit = hit.editorial || this.hoveredEditorial;

    if (
      e.pointerType === 'mouse' &&
      !this.pointerDownHit &&
      !this.pointerDownBookHit &&
      !this.pointerDownCharacterHit &&
      !this.pointerDownEditorialHit &&
      (this.viewMode === 'walking' ||
        this.viewMode === 'focused' ||
        this.viewMode === 'editorial')
    ) {
      this.renderer.domElement.style.cursor = 'grabbing';
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (this.paused || this.viewMode === 'intro') return;

    if (e.pointerType === 'touch' && this.activeTouches.has(e.pointerId)) {
      this.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activeTouches.size === 2 && this.viewMode === 'book' && this.pinchStartDist > 10) {
        const pts = Array.from(this.activeTouches.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        this.setBookZoom(this.pinchStartZoom * (dist / this.pinchStartDist));
        return;
      }
    }

    if (e.pointerType !== 'touch') {
      const rect = this.renderer.domElement.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this.pointerNormX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        this.pointerNormY = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      }
    } else {
      this.pointerNormX = 0;
      this.pointerNormY = 0;
    }

    if (this.isPointerDown) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.pointerDragDistance += Math.hypot(dx, dy);

      if (this.viewMode === 'book') {
        if (this.isBookPanning) {
          const panSpeed = 0.00115 / Math.max(1, this.bookZoomTarget * 0.72);
          const nextPan = clampBookPan(
            this.bookPanXTarget - dx * panSpeed,
            this.bookPanYTarget - dy * panSpeed,
            this.bookZoomTarget,
          );
          this.bookPanXTarget = nextPan.panX;
          this.bookPanYTarget = nextPan.panY;
          return;
        }

        if (this.bookPageDrag && this.activeBookPedestal) {
          const now = performance.now();
          const dtSec = Math.max(0.008, (now - this.bookPageDrag.lastTimeMs) / 1000);
          const instVel = (e.clientX - this.bookPageDrag.lastX) / dtSec;
          this.bookPageDrag.velocityPxPerSec =
            this.bookPageDrag.velocityPxPerSec * 0.45 + instVel * 0.55;
          this.bookPageDrag.lastX = e.clientX;
          this.bookPageDrag.lastTimeMs = now;

          const totalDx = e.clientX - this.bookPageDrag.startX;
          const signedPull =
            this.bookPageDrag.direction === 1 ? -totalDx : totalDx;

          if (!this.bookPageDrag.active && signedPull >= 6) {
            const started = this.activeBookPedestal.beginInteractiveTurn(
              this.bookPageDrag.direction,
              this.bookPageDrag.verticalBias,
            );
            if (started) {
              this.bookPageDrag.active = true;
              if (!this.bookPageDrag.playedSound) {
                this.bookPageDrag.playedSound = true;
                this.callbacks.onPageTurnSound?.(this.bookPageDrag.direction);
              }
            }
          }

          if (this.bookPageDrag.active) {
            const progress = mapDragDeltaToTurnAmount(
              totalDx,
              this.bookPageDrag.direction,
              this.bookPageDrag.dragSpanPx,
            );
            this.bookPageDrag.progress = progress;
            this.activeBookPedestal.updateInteractiveTurnProgress(progress);

            if (now - this.lastBookDragNotifyMs > 60) {
              this.lastBookDragNotifyMs = now;
              this.callbacks.onBookModeChange(this.activeBookPedestal.getState());
            }
          }
        }
        return;
      }

      if (this.viewMode === 'focused' || this.viewMode === 'editorial') {
        if (this.pointerType === 'touch' && Math.abs(dy) > 16) {
          if (this.viewMode === 'focused') this.exitFocusMode();
          else this.exitEditorialFocus();
          return;
        }
        // Expressive subtle pan/tilt while inspecting an artwork or the Editorial Board
        this.focusDragYaw = THREE.MathUtils.clamp(
          this.focusDragYaw + dx * 0.0014,
          -0.22,
          0.22,
        );
        this.focusDragPitch = THREE.MathUtils.clamp(
          this.focusDragPitch + dy * 0.0012,
          -0.16,
          0.16,
        );
        return;
      }

      if (this.pointerType === 'touch') {
        if (this.viewMode === 'walking') {
          const now = performance.now();
          const dtSec = Math.max(0.008, (now - this.lastTouchMoveMs) / 1000);
          this.lastTouchMoveMs = now;

          const touchStep = computeTouchWalkAndLookStep(
            dx,
            dy,
            dtSec,
            this.dragYawOffset,
            RING_CONFIG.centerRadius,
          );
          this.locomotion.targetTheta += touchStep.deltaTheta;
          this.dragYawOffset = touchStep.nextDragYawOffset;
          this.dragPitchOffset = 0;
          this.touchWalkVelocity =
            this.touchWalkVelocity * 0.55 + touchStep.angularVelocitySample * 0.45;
          if (Math.abs(dy) > 1.5) this.markHasMoved();
        }
      } else if (this.viewMode === 'walking') {
        // Wider, more expressive click-and-drag look around the curved museum corridor
        this.dragYawOffset = THREE.MathUtils.clamp(
          this.dragYawOffset + dx * 0.0026,
          -RING_CONFIG.maxYawRad,
          RING_CONFIG.maxYawRad,
        );
        this.dragPitchOffset = THREE.MathUtils.clamp(
          this.dragPitchOffset + dy * 0.002,
          -RING_CONFIG.maxPitchRad,
          RING_CONFIG.maxPitchRad,
        );
      }
      return;
    }

    if (e.pointerType === 'mouse') {
      const now = performance.now();
      if (now - this.lastRaycastMs >= 32) {
        this.lastRaycastMs = now;

        if (this.viewMode === 'book') {
          if (this.bookZoomTarget > 1.06) {
            this.renderer.domElement.style.cursor = 'grab';
            return;
          }
          const pageHit = this.raycastActiveBookPage(e.clientX, e.clientY);
          if (pageHit && this.activeBookPedestal) {
            const canDrag = this.activeBookPedestal.canTurn(
              pageHit.side === 'right' ? 1 : -1,
            );
            this.renderer.domElement.style.cursor = canDrag ? 'grab' : 'default';
          } else {
            this.renderer.domElement.style.cursor = 'default';
          }
          return;
        }

        if (this.viewMode === 'character') {
          this.renderer.domElement.style.cursor = 'default';
          return;
        }

        const hit = this.performRaycast(e.clientX, e.clientY);
        if (hit.artwork !== this.hoveredVisual) {
          this.hoveredVisual = hit.artwork;
          this.callbacks.onHoverArtwork(hit.artwork ? hit.artwork.artwork : null);
        }
        if (hit.book !== this.hoveredBook) {
          this.hoveredBook = hit.book;
          this.callbacks.onHoverBook(hit.book ? hit.book.book : null);
        }
        if (hit.character !== this.hoveredCharacter) {
          this.hoveredCharacter = hit.character;
          this.callbacks.onHoverCharacter(hit.character);
        }
        if (hit.editorial !== this.hoveredEditorial) {
          this.hoveredEditorial = hit.editorial;
          this.callbacks.onHoverEditorial?.(hit.editorial);
        }
        this.renderer.domElement.style.cursor =
          hit.artwork || hit.book || hit.character || hit.editorial
            ? 'pointer'
            : this.viewMode === 'focused' || this.viewMode === 'editorial'
              ? 'grab'
              : 'grab';
      }
    }
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (e.pointerType === 'touch') {
      this.activeTouches.delete(e.pointerId);
      if (this.activeTouches.size < 2) {
        this.pinchStartDist = 0;
      }
      if (performance.now() - this.lastTouchMoveMs > 90) {
        this.touchWalkVelocity = 0;
      }
    }

    if (!this.isPointerDown) return;
    this.isPointerDown = false;

    const clickThreshold = this.pointerType === 'touch' ? 14 : 7;

    if (this.viewMode === 'book' && !this.paused) {
      if (this.isBookPanning) {
        this.isBookPanning = false;
        if (e.pointerType === 'mouse') {
          this.renderer.domElement.style.cursor = 'grab';
        }
        return;
      }

      const drag = this.bookPageDrag;
      this.bookPageDrag = null;

      if (drag && drag.active && this.activeBookPedestal) {
        const commit = shouldCommitPageTurn(
          drag.progress,
          drag.velocityPxPerSec,
          drag.direction,
        );
        this.activeBookPedestal.releaseInteractiveTurn(commit);
        this.callbacks.onBookModeChange(this.activeBookPedestal.getState());
        if (e.pointerType === 'mouse') {
          this.renderer.domElement.style.cursor = 'grab';
        }
        return;
      }

      const swipeDx = e.clientX - this.pointerDownX;
      const swipeDy = e.clientY - this.pointerDownY;

      // Fallback horizontal swipe anywhere on screen in Book Mode (at 1x zoom)
      if (
        this.bookZoomTarget <= 1.06 &&
        Math.abs(swipeDx) > 42 &&
        Math.abs(swipeDx) > Math.abs(swipeDy) * 1.4
      ) {
        this.turnActiveBookPage(swipeDx < 0 ? 1 : -1);
        return;
      }

      if (this.pointerDragDistance < clickThreshold) {
        const pageHit = this.raycastActiveBookPage(e.clientX, e.clientY);
        if (pageHit?.side === 'right') {
          this.turnActiveBookPage(1);
        } else if (pageHit?.side === 'left') {
          this.turnActiveBookPage(-1);
        } else {
          // Clicking empty floor or wall outside the open book exits Book Mode
          this.exitBookMode();
        }
      }
      if (e.pointerType === 'mouse') {
        this.renderer.domElement.style.cursor =
          this.bookZoomTarget > 1.06 ? 'grab' : 'default';
      }
      return;
    }

    if (this.pointerDragDistance < clickThreshold && !this.paused && this.viewMode !== 'intro') {
      const hit = this.performRaycast(e.clientX, e.clientY);
      const characterHit = hit.character || this.pointerDownCharacterHit;
      const editorialHit = hit.editorial || this.pointerDownEditorialHit;
      const bookHit = hit.book ?? this.pointerDownBookHit;
      const artHit = hit.artwork ?? this.pointerDownHit;

      if (this.viewMode === 'character') {
        if (!characterHit) {
          this.exitCharacterMode();
        }
      } else if (this.viewMode === 'editorial') {
        if (!editorialHit) {
          this.exitEditorialFocus();
        }
      } else if (characterHit) {
        this.enterCharacterMode();
      } else if (editorialHit) {
        this.enterEditorialFocus();
      } else if (bookHit) {
        this.enterBookMode(bookHit);
      } else if (this.viewMode === 'walking') {
        if (artHit) {
          this.enterFocusOnVisual(artHit);
        }
      } else if (this.viewMode === 'focused') {
        if (artHit && artHit === this.focusedVisual) {
          this.callbacks.onInspectArtwork(artHit.slot.artworkIndex);
        } else if (artHit && artHit !== this.focusedVisual) {
          this.enterFocusOnVisual(artHit);
        } else {
          this.exitFocusMode();
        }
      }
    }
    this.pointerDownHit = null;
    this.pointerDownBookHit = null;
    this.pointerDownCharacterHit = false;
    this.pointerDownEditorialHit = false;

    if (e.pointerType === 'mouse') {
      this.renderer.domElement.style.cursor =
        this.hoveredVisual ||
        this.hoveredBook ||
        this.hoveredCharacter ||
        this.hoveredEditorial
          ? 'pointer'
          : this.viewMode === 'walking' ||
              this.viewMode === 'focused' ||
              this.viewMode === 'editorial'
            ? 'grab'
            : 'default';
    }
  };

  private handlePointerLeave = () => {
    if (this.bookPageDrag?.active && this.activeBookPedestal) {
      const commit = shouldCommitPageTurn(
        this.bookPageDrag.progress,
        this.bookPageDrag.velocityPxPerSec,
        this.bookPageDrag.direction,
      );
      this.activeBookPedestal.releaseInteractiveTurn(commit);
      this.callbacks.onBookModeChange(this.activeBookPedestal.getState());
    }
    this.bookPageDrag = null;
    this.isBookPanning = false;
    this.activeTouches.clear();
    this.isPointerDown = false;
    this.clearHover();
  };

  private handleResize = () => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.fov = computeResponsiveVerticalFov(this.camera.aspect, 78, 50, 88);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.domElement.dataset.cameraFov = this.camera.fov.toFixed(1);
  };

  private handleOrientationChange = () => {
    this.handleResize();
    window.clearTimeout(this.orientationResizeTimeout);
    this.orientationResizeTimeout = window.setTimeout(() => {
      this.handleResize();
    }, 120);
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
  };

  private handleContextRestored = () => {
    if (!this.paused && !this.disposed) {
      this.lastTickMs = performance.now();
      this.tick();
    }
  };

  private bindEvents() {
    const dom = this.renderer.domElement;
    dom.style.cursor = 'grab';
    dom.addEventListener('wheel', this.handleWheel, { passive: false });
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerleave', this.handlePointerLeave);
    dom.addEventListener('webglcontextlost', this.handleContextLost);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleOrientationChange);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    if (!sync) {
      this.frameId = window.setTimeout(cb, 45);
      return;
    }
    const poll = () => {
      if (this.disposed || this.paused) {
        gl.deleteSync(sync);
        return;
      }
      const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 45);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed || this.paused) return;

    const now = performance.now();
    const maxDt = this.isSoftwareGl ? 0.14 : 0.05;
    const dt = Math.min(Math.max((now - this.lastTickMs) / 1000, 0.001), maxDt);
    this.lastTickMs = now;
    this.elapsedSec += dt;

    if (this.viewMode === 'intro' && this.anshCharacter) {
      // Smooth 2.75-second cinematic swoop curving down the corridor directly to Ansh
      this.introElapsedSec += dt;
      const rawT = Math.min(1, this.introElapsedSec / INTRO_SWOOP_DURATION_SEC);
      // Silky quintic/cubic ease-in-out curve
      const ease =
        rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

      const convPose = computeCharacterConversationPose(
        ANSH_CONFIG,
        this.camera.aspect,
        this.camera.fov,
      );
      const endTheta = ANSH_CONFIG.theta - 0.068;
      const curTheta = this.introStartTheta + (endTheta - this.introStartTheta) * ease;
      this.locomotion.currentTheta = curTheta;
      this.locomotion.targetTheta = curTheta;

      const walkR = computeWalkingRadiusAtTheta(curTheta, WALKING_OBSTACLES);
      const corridorPt = getRingPoint(
        curTheta,
        walkR,
        RING_CONFIG.cameraEyeHeight + 0.14 * (1 - ease),
      );

      // Blend seamlessly from curved corridor path into Ansh's conversational framing in the final 45%
      const finalBlend = THREE.MathUtils.smoothstep(ease, 0.55, 1.0);
      this.camPos.x = THREE.MathUtils.lerp(corridorPt.x, convPose.position.x, finalBlend);
      this.camPos.y = THREE.MathUtils.lerp(corridorPt.y, convPose.position.y, finalBlend);
      this.camPos.z = THREE.MathUtils.lerp(corridorPt.z, convPose.position.z, finalBlend);

      const corridorYaw = curTheta + 0.08 * (1 - finalBlend);
      const yawDelta = shortestAngleDelta(corridorYaw, convPose.yaw);
      this.camYaw = corridorYaw + yawDelta * finalBlend;
      this.camPitch = THREE.MathUtils.lerp(-0.025, convPose.pitch, finalBlend);
      this.camRoll = Math.sin(ease * Math.PI) * -0.024;

      if (rawT >= 1) {
        this.enterCharacterMode();
        this.callbacks.onIntroComplete?.();
      }
    } else if (this.viewMode === 'character' && this.anshCharacter) {
      const pose = computeCharacterConversationPose(
        ANSH_CONFIG,
        this.camera.aspect,
        this.camera.fov,
      );
      const microYaw = -THREE.MathUtils.clamp(this.pointerNormX, -1, 1) * 0.032;
      const microPitch = -THREE.MathUtils.clamp(this.pointerNormY, -1, 1) * 0.02;

      this.camPos.x = dampValue(this.camPos.x, pose.position.x, 7.4, dt);
      this.camPos.y = dampValue(this.camPos.y, pose.position.y, 7.4, dt);
      this.camPos.z = dampValue(this.camPos.z, pose.position.z, 7.4, dt);
      this.camYaw = dampAngle(this.camYaw, pose.yaw + microYaw, 7.8, dt);
      this.camPitch = dampValue(this.camPitch, pose.pitch + microPitch, 7.8, dt);
      this.camRoll = dampValue(this.camRoll, 0, 7.8, dt);
    } else if (this.viewMode === 'editorial') {
      const pose = computeEditorialBoardFocusPose(
        EDITORIAL_BOARD_THETA,
        EDITORIAL_BOARD_W + 0.14,
        EDITORIAL_BOARD_H + 0.14,
        this.camera.aspect,
        this.camera.fov,
      );
      if (!this.isPointerDown) {
        this.focusDragYaw = dampValue(this.focusDragYaw, 0, 2.2, dt);
        this.focusDragPitch = dampValue(this.focusDragPitch, 0, 2.2, dt);
      }
      const microYaw = -THREE.MathUtils.clamp(this.pointerNormX, -1, 1) * 0.05;
      const microPitch = -THREE.MathUtils.clamp(this.pointerNormY, -1, 1) * 0.036;

      this.camPos.x = dampValue(this.camPos.x, pose.position.x, 7.6, dt);
      this.camPos.y = dampValue(this.camPos.y, pose.position.y, 7.6, dt);
      this.camPos.z = dampValue(this.camPos.z, pose.position.z, 7.6, dt);
      this.camYaw = dampAngle(
        this.camYaw,
        pose.yaw + microYaw + this.focusDragYaw,
        7.8,
        dt,
      );
      this.camPitch = dampValue(
        this.camPitch,
        pose.pitch + microPitch + this.focusDragPitch,
        7.8,
        dt,
      );
      this.camRoll = dampValue(this.camRoll, 0, 7.8, dt);
    } else if (this.viewMode === 'book' && this.activeBookPedestal) {
      this.bookZoom = dampValue(this.bookZoom, this.bookZoomTarget, 9.5, dt);
      this.bookPanX = dampValue(this.bookPanX, this.bookPanXTarget, 11.0, dt);
      this.bookPanY = dampValue(this.bookPanY, this.bookPanYTarget, 11.0, dt);

      const pose = computeBookReadingPose(
        this.activeBookPedestal.book,
        this.camera.aspect,
        this.camera.fov,
        RING_CONFIG.centerRadius,
        this.bookZoom,
        this.bookPanX,
        this.bookPanY,
      );
      const readingPitch = -(Math.PI / 2 - BOOK_DIMENSIONS.inclineRad);
      const readingYaw = this.activeBookPedestal.book.theta;

      this.camPos.x = dampValue(this.camPos.x, pose.position.x, 9.6, dt);
      this.camPos.y = dampValue(this.camPos.y, pose.position.y, 9.6, dt);
      this.camPos.z = dampValue(this.camPos.z, pose.position.z, 9.6, dt);
      this.camYaw = dampAngle(this.camYaw, readingYaw, 9.5, dt);
      this.camPitch = dampValue(this.camPitch, readingPitch, 9.5, dt);
      this.camRoll = dampValue(this.camRoll, 0, 9.5, dt);
    } else if (this.viewMode === 'focused' && this.focusedVisual) {
      const pose = computeFocusCameraPose(
        this.focusedVisual.slot,
        this.focusedVisual.outerW,
        this.focusedVisual.outerH,
        this.camera.aspect,
        this.camera.fov,
      );

      if (!this.isPointerDown) {
        this.focusDragYaw = dampValue(this.focusDragYaw, 0, 2.2, dt);
        this.focusDragPitch = dampValue(this.focusDragPitch, 0, 2.2, dt);
      }

      const microYaw = -THREE.MathUtils.clamp(this.pointerNormX, -1, 1) * 0.068;
      const microPitch = -THREE.MathUtils.clamp(this.pointerNormY, -1, 1) * 0.045;

      this.camPos.x = dampValue(this.camPos.x, pose.position.x, 7.2, dt);
      this.camPos.y = dampValue(this.camPos.y, pose.position.y, 7.2, dt);
      this.camPos.z = dampValue(this.camPos.z, pose.position.z, 7.2, dt);
      this.camYaw = dampAngle(
        this.camYaw,
        pose.yaw + microYaw + this.focusDragYaw,
        7.6,
        dt,
      );
      this.camPitch = dampValue(
        this.camPitch,
        pose.pitch + microPitch + this.focusDragPitch,
        7.6,
        dt,
      );
      this.camRoll = dampValue(this.camRoll, 0, 7.6, dt);
    } else {
      const forward =
        this.keysPressed.has('ArrowUp') || this.keysPressed.has('KeyW') ? 1 : 0;
      const backward =
        this.keysPressed.has('ArrowDown') || this.keysPressed.has('KeyS') ? 1 : 0;
      const keyDir = (forward - backward) as -1 | 0 | 1;

      if (!this.isPointerDown && Math.abs(this.touchWalkVelocity) > 0.0005) {
        this.locomotion.targetTheta += this.touchWalkVelocity * dt;
        this.touchWalkVelocity = dampValue(this.touchWalkVelocity, 0, 3.8, dt);
        if (Math.abs(this.touchWalkVelocity) <= 0.0005) {
          this.touchWalkVelocity = 0;
        }
      }

      this.locomotion = stepAngularLocomotion(
        this.locomotion,
        keyDir,
        dt,
        5.8,
        6.2,
      );

      if (!this.isPointerDown) {
        const springLambda = this.pointerType === 'touch' ? 4.8 : 1.15;
        this.dragYawOffset = dampValue(this.dragYawOffset, 0, springLambda, dt);
        this.dragPitchOffset = dampValue(this.dragPitchOffset, 0, springLambda, dt);
      }

      const isHoveringTarget =
        this.hoveredVisual !== null ||
        this.hoveredBook !== null ||
        this.hoveredCharacter ||
        this.hoveredEditorial;
      const parallaxScale = isHoveringTarget ? 0.42 : 0.78;
      const { targetYaw: relYaw, targetPitch } = computeClampedLookAngles(
        this.pointerNormX * parallaxScale,
        this.pointerNormY * parallaxScale,
        this.dragYawOffset,
        this.dragPitchOffset,
      );

      const linearSpeed = Math.abs(
        this.locomotion.angularVelocity * RING_CONFIG.centerRadius,
      );
      const walkEnergy = Math.min(linearSpeed / 4.5, 1);
      const subtleStepBob = Math.sin(this.elapsedSec * 5.2) * 0.012 * walkEnergy;

      // Gently curve walking radius around reading pedestals, Ansh & museum benches
      const walkingRadius = computeWalkingRadiusAtTheta(
        this.locomotion.currentTheta,
        WALKING_OBSTACLES,
      );
      const targetPt = getRingPoint(
        this.locomotion.currentTheta,
        walkingRadius,
        RING_CONFIG.cameraEyeHeight + subtleStepBob,
      );

      this.camPos.x = dampValue(this.camPos.x, targetPt.x, 6.2, dt);
      this.camPos.y = dampValue(this.camPos.y, targetPt.y, 6.2, dt);
      this.camPos.z = dampValue(this.camPos.z, targetPt.z, 6.2, dt);

      const lookDamping = isHoveringTarget ? 2.8 : 5.2;
      const desiredYaw = this.locomotion.currentTheta + relYaw;
      this.camYaw = dampAngle(this.camYaw, desiredYaw, lookDamping, dt);
      this.camPitch = dampValue(this.camPitch, targetPitch, lookDamping, dt);
      this.camRoll = dampValue(this.camRoll, -relYaw * 0.028, 5.0, dt);
    }

    this.camera.position.copy(this.camPos);
    _euler.set(this.camPitch, this.camYaw, this.camRoll, 'YXZ');
    this.camera.quaternion.setFromEuler(_euler);

    // Smooth Day <-> Night architectural lighting transition
    if (Math.abs(this.nightMix - this.targetNightMix) > 0.001) {
      this.nightMix = dampValue(this.nightMix, this.targetNightMix, 5.2, dt);
      if (Math.abs(this.nightMix - this.targetNightMix) <= 0.002) {
        this.nightMix = this.targetNightMix;
      }
      this.applyThemeVisuals(this.nightMix);
    }

    const activeTheta =
      this.viewMode === 'character'
        ? ANSH_CONFIG.theta
        : this.viewMode === 'editorial'
          ? EDITORIAL_BOARD_THETA
          : this.viewMode === 'book' && this.activeBookPedestal
            ? this.activeBookPedestal.book.theta
            : this.viewMode === 'focused' && this.focusedVisual
              ? this.focusedVisual.slot.theta
              : this.locomotion.currentTheta;
    const priorityLightId =
      this.viewMode === 'character'
        ? 'ansh'
        : this.viewMode === 'editorial'
          ? 'editorial'
          : this.viewMode === 'book' && this.activeBookPedestal
            ? `pedestal-${this.activeBookPedestal.book.id}`
            : this.viewMode === 'focused' && this.focusedVisual
              ? `painting-${this.focusedVisual.slot.slotId}`
              : null;

    // Dynamically assign our unified pool of 6 active SpotLights to the 6 closest
    // exhibition subjects (paintings on both walls, Editorial board, pedestals, and Ansh)
    const nearestTargets = selectNearestSpotlightTargets(
      activeTheta,
      this.spotlightTargets,
      SPOTLIGHT_POOL_SIZE,
      priorityLightId,
    );
    const t = this.nightMix;

    for (let i = 0; i < this.pooledSpotLights.length; i++) {
      const slotLight = this.pooledSpotLights[i];
      const targetEntry = nearestTargets[i];
      if (!targetEntry) {
        slotLight.light.intensity = 0;
        continue;
      }

      slotLight.light.position.set(
        targetEntry.lampPos.x,
        targetEntry.lampPos.y,
        targetEntry.lampPos.z,
      );
      slotLight.target.position.set(
        targetEntry.aimPos.x,
        targetEntry.aimPos.y,
        targetEntry.aimPos.z,
      );
      slotLight.target.updateMatrixWorld();

      if (targetEntry.kind === 'ansh') {
        slotLight.light.color.copy(DAY_PED_SPOT_COLOR).lerp(NIGHT_PED_SPOT_COLOR, t);
        slotLight.light.distance = 12.0;
        slotLight.light.angle = 0.62 * (1 - t) + 0.58 * t;
        slotLight.light.penumbra = 0.75;
        const dayInt = this.hoveredCharacter || this.viewMode === 'character' ? 3.2 : 2.1;
        const nightInt = this.hoveredCharacter || this.viewMode === 'character' ? 11.5 : 8.8;
        slotLight.light.intensity = dayInt * (1 - t) + nightInt * t;
      } else if (targetEntry.kind === 'pedestal') {
        slotLight.light.color.copy(DAY_PED_SPOT_COLOR).lerp(NIGHT_PED_SPOT_COLOR, t);
        slotLight.light.distance = 10.5;
        slotLight.light.angle = 0.52 * (1 - t) + 0.44 * t;
        slotLight.light.penumbra = 0.75;
        const isReadingBook =
          this.viewMode === 'book' && this.activeBookPedestal === targetEntry.pedestal;
        const isHoveredBook = this.hoveredBook === targetEntry.pedestal;
        const dayInt = isReadingBook ? 0.95 : isHoveredBook ? 2.0 : 1.25;
        const nightInt = isReadingBook ? 4.6 : isHoveredBook ? 9.0 : 7.0;
        slotLight.light.intensity = dayInt * (1 - t) + nightInt * t;
      } else {
        // Wall painting or Editorial Foreword board: wide warm tungsten gold wash (#ffcf7d)
        slotLight.light.color.copy(DAY_SPOT_COLOR).lerp(NIGHT_SPOT_COLOR, t);
        slotLight.light.distance = 13.5 * (1 - t) + 15.5 * t;
        slotLight.light.angle = Math.PI / 4;
        slotLight.light.penumbra = 0.85;
        const isHighlighted =
          (targetEntry.kind === 'editorial' &&
            (this.hoveredEditorial || this.viewMode === 'editorial')) ||
          (targetEntry.kind === 'painting' &&
            ((this.hoveredVisual && this.hoveredVisual.slot.slotId === targetEntry.slotId) ||
              (this.focusedVisual && this.focusedVisual.slot.slotId === targetEntry.slotId)));
        const dayInt = isHighlighted ? 2.6 : 2.25;
        const nightInt = isHighlighted ? 8.8 : 7.6;
        slotLight.light.intensity = dayInt * (1 - t) + nightInt * t;
      }
    }

    // Update 3D book hover glow & deformable curving page-turn physics
    for (const ped of this.bookPedestals) {
      const turnFinished = ped.update(
        dt,
        this.hoveredBook === ped,
        this.viewMode === 'book' && this.activeBookPedestal === ped,
        this.nightMix,
      );
      if (turnFinished && this.activeBookPedestal === ped) {
        this.callbacks.onBookModeChange(ped.getState());
      }
    }

    // Update Ansh idle breathing, head turns, and speaking gestures
    if (this.anshCharacter) {
      this.anshCharacter.update(
        dt,
        this.hoveredCharacter,
        this.viewMode === 'character',
        this.viewMode === 'character' && this.isCharacterSpeaking,
        this.nightMix,
      );
    }

    // Smoothly animate frame hover lift & warm backlit halo opacity (0.10 Day -> 0.45 Night -> 0.58 Hover/Focus)
    for (let i = 0; i < this.artworkVisuals.length; i++) {
      const ref = this.artworkVisuals[i];
      const isFocused = this.focusedVisual === ref;
      const isHovered = this.hoveredVisual === ref;
      const targetHover = isHovered ? 1 : isFocused ? 0.55 : 0;
      const targetGlow = isHovered || isFocused ? 1 : 0;

      if (Math.abs(ref.hoverAmount - targetHover) > 0.002) {
        ref.hoverAmount = dampValue(ref.hoverAmount, targetHover, 9.0, dt);
        ref.frameRoot.position.z = ref.hoverAmount * 0.026;
      }

      if (Math.abs(ref.glowAmount - targetGlow) > 0.002) {
        ref.glowAmount = dampValue(ref.glowAmount, targetGlow, 8.5, dt);
        ref.haloMaterial.opacity = computeBacklitGlowOpacity(
          this.nightMix,
          ref.glowAmount,
        );
      }
    }

    // Smooth hover lift & warm backlit halo boost on the clickable Editorial Foreword board
    if (this.editorialPanelMat && this.editorialFrameGroup) {
      const isEdHighlighted =
        this.hoveredEditorial || this.viewMode === 'editorial';
      const targetEdHover =
        this.hoveredEditorial ? 1 : this.viewMode === 'editorial' ? 0.35 : 0;
      const targetEdGlow = isEdHighlighted ? 1 : 0;

      if (Math.abs(this.editorialHoverAmount - targetEdHover) > 0.002) {
        this.editorialHoverAmount = dampValue(
          this.editorialHoverAmount,
          targetEdHover,
          9.0,
          dt,
        );
        this.editorialFrameGroup.position.z = this.editorialHoverAmount * 0.022;
      }

      if (
        this.editorialHaloMaterial &&
        Math.abs(this.editorialGlowAmount - targetEdGlow) > 0.002
      ) {
        this.editorialGlowAmount = dampValue(
          this.editorialGlowAmount,
          targetEdGlow,
          8.5,
          dt,
        );
        this.editorialHaloMaterial.opacity = computeBacklitGlowOpacity(
          this.nightMix,
          this.editorialGlowAmount,
        );
      }
    }

    this.updateDustMotes(activeTheta);

    if (this.callbacks.onCameraUpdate && now - this.lastHudNotifyMs > 180) {
      this.lastHudNotifyMs = now;
      this.callbacks.onCameraUpdate(this.locomotion.currentTheta, this.viewMode);
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.clearTimeout(this.orientationResizeTimeout);

    const dom = this.renderer.domElement;
    dom.removeEventListener('wheel', this.handleWheel);
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerleave', this.handlePointerLeave);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleOrientationChange);

    for (const ped of this.bookPedestals) {
      ped.dispose();
    }
    this.bookPedestals = [];

    if (this.anshCharacter) {
      this.anshCharacter.dispose();
      this.anshCharacter = null;
    }

    if (this.atmosphere) {
      this.atmosphere.dispose();
      this.atmosphere = null;
    }

    for (const item of this.disposables) {
      item.dispose();
    }
    this.disposables = [];

    this.renderer.dispose();
    if (dom.parentNode) {
      dom.parentNode.removeChild(dom);
    }
  }
}
