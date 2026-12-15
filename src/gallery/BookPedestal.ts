import * as THREE from 'three';
import { MagazineBookData } from '../data/magazineBooks';
import {
  BOOK_DIMENSIONS,
  computeCurvedPageRow,
  easePageTurn,
  getPedestalWorldPosition,
  getSpreadCount,
  stepSpreadIndex,
} from './bookMath';
import {
  renderMagazinePageCanvas,
  renderPedestalPlaqueCanvas,
} from './bookPageRenderer';
import { RING_CONFIG } from './ringMath';

const LEAF_SEGMENTS_X = 28;
const LEAF_SEGMENTS_Y = 16;

export interface BookSpreadState {
  bookId: 'articles' | 'stories';
  spreadIndex: number;
  totalPages: number;
  isTurning: boolean;
  /** Live normalized drag/turn progress [0, 1] when a page is mid-turn */
  turnProgress: number;
}

interface ActivePageTurn {
  direction: 1 | -1;
  fromSpread: number;
  toSpread: number;
  /** Normalized progress in [0, 1] where 0 = start position, 1 = destination position */
  progress: number;
  /** Current mode: live pointer drag vs. eased release/click animation */
  mode: 'dragging' | 'animating';
  /** Target endpoint (1 = commit turn, 0 = cancel back to original spread) */
  targetProgress: 0 | 1;
  /** Starting progress at moment animation began */
  animStartProgress: number;
  /** Animation elapsed / duration (seconds) */
  animElapsed: number;
  animDuration: number;
  /** Grab vertical bias [-0.5, +0.5] so pulled corner subtly leads */
  verticalBias: number;
}

/**
 * Self-contained 3D architectural reading pedestal + open hardcover magazine
 * book with a subdivided 28×16 deformable curving 3D page mesh supporting
 * real-time drag-to-turn, release physics, click-to-turn, and keyboard flips.
 */
export class BookPedestal {
  public readonly book: MagazineBookData;
  public readonly root: THREE.Group;

  /** Raycast target for hovering & entering Book Mode while walking */
  public readonly bookOverviewHitMesh: THREE.Mesh;
  /** Raycast targets for clicking & dragging pages inside Book Mode */
  public readonly leftPageHitMesh: THREE.Mesh;
  public readonly rightPageHitMesh: THREE.Mesh;

  private spreadIndex = 0;
  private pageTextures: Array<{ left: THREE.CanvasTexture; right: THREE.CanvasTexture }> = [];
  private leftStaticMat: THREE.MeshStandardMaterial;
  private rightStaticMat: THREE.MeshStandardMaterial;
  private turnFrontMat: THREE.MeshStandardMaterial;
  private turnBackMat: THREE.MeshStandardMaterial;

  private turnGroup: THREE.Group;
  private turnFrontGeo: THREE.PlaneGeometry;
  private turnBackGeo: THREE.PlaneGeometry;
  private turnShadowMesh: THREE.Mesh;
  private turnShadowMat: THREE.MeshBasicMaterial;

  private hoverGlowMat: THREE.MeshBasicMaterial;
  private coverHighlightMat: THREE.MeshStandardMaterial;
  private spotlightLensMat: THREE.MeshStandardMaterial;

  private hoverAmount = 0;
  private nightMix = 0;
  private activeTurn: ActivePageTurn | null = null;
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(
    book: MagazineBookData,
    maxAnisotropy: number,
    sharedMats: {
      plasterMat: THREE.MeshStandardMaterial;
      oakMat: THREE.MeshStandardMaterial;
      bronzeMat: THREE.MeshStandardMaterial;
      trackMat: THREE.MeshStandardMaterial;
    },
  ) {
    this.book = book;
    this.root = new THREE.Group();

    const worldPos = getPedestalWorldPosition(book, 0);
    this.root.position.set(worldPos.x, 0, worldPos.z);
    // Local +Z faces approaching visitor (-ring tangent); local +X points right
    this.root.rotation.y = book.theta;

    const pedW = BOOK_DIMENSIONS.pedestalWidth;
    const pedD = BOOK_DIMENSIONS.pedestalDepth;
    const pedH = BOOK_DIMENSIONS.pedestalHeight;

    // -------------------------------------------------------------------------
    // 1. Soft Floor Contact Shadow Disc (grounded architectural presence)
    // -------------------------------------------------------------------------
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 256;
    shadowCanvas.height = 256;
    const sCtx = shadowCanvas.getContext('2d');
    if (sCtx) {
      const g = sCtx.createRadialGradient(128, 128, 16, 128, 128, 122);
      g.addColorStop(0, 'rgba(18, 15, 12, 0.42)');
      g.addColorStop(0.62, 'rgba(18, 15, 12, 0.18)');
      g.addColorStop(1, 'rgba(18, 15, 12, 0)');
      sCtx.fillStyle = g;
      sCtx.fillRect(0, 0, 256, 256);
    }
    const contactTex = new THREE.CanvasTexture(shadowCanvas);
    const contactGeo = new THREE.PlaneGeometry(pedW + 0.72, pedD + 0.68);
    const contactMat = new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const contactMesh = new THREE.Mesh(contactGeo, contactMat);
    contactMesh.rotation.x = -Math.PI / 2;
    contactMesh.position.y = 0.012;
    this.root.add(contactMesh);
    this.disposables.push(contactTex, contactGeo, contactMat);

    // -------------------------------------------------------------------------
    // 2. Composite 5-Part Minimalist Gallery Reading Pedestal
    // -------------------------------------------------------------------------
    const plinthGeo = new THREE.BoxGeometry(pedW - 0.14, 0.08, pedD - 0.14);
    const plinthMesh = new THREE.Mesh(plinthGeo, sharedMats.bronzeMat);
    plinthMesh.position.y = 0.04;
    this.root.add(plinthMesh);

    const bodyH = pedH - 0.125;
    const bodyGeo = new THREE.BoxGeometry(pedW - 0.04, bodyH, pedD - 0.04);
    const bodyMesh = new THREE.Mesh(bodyGeo, sharedMats.plasterMat);
    bodyMesh.position.y = 0.08 + bodyH / 2;
    this.root.add(bodyMesh);

    const topGeo = new THREE.BoxGeometry(pedW, 0.045, pedD);
    const topMesh = new THREE.Mesh(topGeo, sharedMats.oakMat);
    topMesh.position.y = pedH - 0.0225;
    this.root.add(topMesh);

    const cradleGeo = new THREE.BoxGeometry(
      BOOK_DIMENSIONS.spreadWidth + 0.12,
      0.03,
      BOOK_DIMENSIONS.spreadHeight + 0.08,
    );
    const cradleMesh = new THREE.Mesh(cradleGeo, sharedMats.oakMat);
    cradleMesh.position.set(0, pedH + 0.052, 0.01);
    cradleMesh.rotation.x = BOOK_DIMENSIONS.inclineRad;
    this.root.add(cradleMesh);

    const propBarGeo = new THREE.BoxGeometry(
      BOOK_DIMENSIONS.spreadWidth + 0.04,
      0.115,
      0.06,
    );
    const propBarMesh = new THREE.Mesh(propBarGeo, sharedMats.bronzeMat);
    propBarMesh.position.set(0, pedH + 0.055, -0.22);
    this.root.add(propBarMesh);

    // Crisp Front Section Plaque ("SECTION II — ARTICLES" / "SECTION III — STORIES")
    const plaqueCanvas = renderPedestalPlaqueCanvas(book);
    const plaqueTex = new THREE.CanvasTexture(plaqueCanvas);
    plaqueTex.colorSpace = THREE.SRGBColorSpace;
    plaqueTex.anisotropy = maxAnisotropy;
    const plaqueFrontMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: plaqueTex,
      roughness: 0.9,
      metalness: 0.0,
      envMapIntensity: 0.18,
    });
    const plaqueGeo = new THREE.BoxGeometry(0.62, 0.185, 0.014);
    const plaqueMesh = new THREE.Mesh(plaqueGeo, [
      sharedMats.bronzeMat,
      sharedMats.bronzeMat,
      sharedMats.bronzeMat,
      sharedMats.bronzeMat,
      plaqueFrontMat,
      sharedMats.bronzeMat,
    ]);
    plaqueMesh.position.set(0, pedH - 0.24, (pedD - 0.04) / 2 + 0.008);
    this.root.add(plaqueMesh);

    this.disposables.push(
      plinthGeo,
      bodyGeo,
      topGeo,
      cradleGeo,
      propBarGeo,
      plaqueTex,
      plaqueFrontMat,
      plaqueGeo,
    );

    // -------------------------------------------------------------------------
    // 3. Dedicated Overhead Pendant Spotlight Aimed Directly at the Book
    // -------------------------------------------------------------------------
    const ceilingY = RING_CONFIG.corridorHeight - 0.24;
    const rodLen = 0.42;
    const rodGeo = new THREE.CylinderGeometry(0.012, 0.012, rodLen, 10);
    const rodMesh = new THREE.Mesh(rodGeo, sharedMats.trackMat);
    rodMesh.position.set(0, ceilingY - rodLen / 2, 0);
    this.root.add(rodMesh);

    const lampBodyGeo = new THREE.CylinderGeometry(0.052, 0.062, 0.2, 16);
    const lampBodyMesh = new THREE.Mesh(lampBodyGeo, sharedMats.trackMat);
    lampBodyMesh.position.set(0, ceilingY - rodLen - 0.09, 0);
    this.root.add(lampBodyMesh);

    this.spotlightLensMat = new THREE.MeshStandardMaterial({
      color: 0xfff4de,
      emissive: 0xffd699,
      emissiveIntensity: 1.2,
      roughness: 0.25,
    });
    const lampLensGeo = new THREE.CircleGeometry(0.05, 16);
    const lampLensMesh = new THREE.Mesh(lampLensGeo, this.spotlightLensMat);
    lampLensMesh.rotation.x = Math.PI / 2;
    lampLensMesh.position.set(0, ceilingY - rodLen - 0.192, 0);
    this.root.add(lampLensMesh);

    this.disposables.push(rodGeo, lampBodyGeo, lampLensGeo, this.spotlightLensMat);

    // -------------------------------------------------------------------------
    // 4. Realistic 3D Open Hardcover Book Resting on the 14° Reading Incline
    // -------------------------------------------------------------------------
    const bookRig = new THREE.Group();
    bookRig.position.set(0, BOOK_DIMENSIONS.bookCenterY, 0.01);
    bookRig.rotation.x = BOOK_DIMENSIONS.inclineRad;
    this.root.add(bookRig);

    const pageW = BOOK_DIMENSIONS.pageWidth;
    const pageH = BOOK_DIMENSIONS.pageHeight;
    const coverOverhang = 0.022;
    const blockThickness = 0.026;

    // Soft warm tabletop rim glow halo (brightens smoothly on hover & in Night Mode)
    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = 256;
    glowCanvas.height = 256;
    const gCtx = glowCanvas.getContext('2d');
    if (gCtx) {
      const grad = gCtx.createRadialGradient(128, 128, 28, 128, 128, 126);
      grad.addColorStop(0, 'rgba(255, 214, 148, 0.48)');
      grad.addColorStop(0.65, 'rgba(255, 206, 134, 0.18)');
      grad.addColorStop(1, 'rgba(255, 206, 134, 0)');
      gCtx.fillStyle = grad;
      gCtx.fillRect(0, 0, 256, 256);
    }
    const glowTex = new THREE.CanvasTexture(glowCanvas);
    glowTex.colorSpace = THREE.SRGBColorSpace;
    const glowGeo = new THREE.PlaneGeometry(
      BOOK_DIMENSIONS.spreadWidth + 0.36,
      BOOK_DIMENSIONS.spreadHeight + 0.3,
    );
    this.hoverGlowMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glowMesh = new THREE.Mesh(glowGeo, this.hoverGlowMat);
    glowMesh.rotation.x = -Math.PI / 2;
    glowMesh.position.y = -0.012;
    bookRig.add(glowMesh);
    this.disposables.push(glowTex, glowGeo, this.hoverGlowMat);

    // Linen-bound hardcover boards + spine trough
    this.coverHighlightMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(book.coverColor),
      roughness: 0.84,
      metalness: 0.0,
      envMapIntensity: 0.22,
      emissive: new THREE.Color(0xffdfa6),
      emissiveIntensity: 0,
    });
    const goldTrimMat = new THREE.MeshStandardMaterial({
      color: 0xc5a25d,
      roughness: 0.38,
      metalness: 0.65,
    });
    const paperEdgeMat = new THREE.MeshStandardMaterial({
      color: 0xe6dfd0,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.15,
    });

    const boardW = pageW + coverOverhang;
    const boardH = pageH + coverOverhang * 1.4;
    const coverBoardGeo = new THREE.BoxGeometry(boardW, 0.008, boardH);

    const leftBoard = new THREE.Mesh(coverBoardGeo, this.coverHighlightMat);
    leftBoard.position.set(-boardW / 2 - 0.006, -0.004, 0);
    bookRig.add(leftBoard);

    const rightBoard = new THREE.Mesh(coverBoardGeo, this.coverHighlightMat);
    rightBoard.position.set(boardW / 2 + 0.006, -0.004, 0);
    bookRig.add(rightBoard);

    const spineGeo = new THREE.BoxGeometry(0.028, 0.01, boardH);
    const spineMesh = new THREE.Mesh(spineGeo, this.coverHighlightMat);
    spineMesh.position.set(0, -0.005, 0);
    bookRig.add(spineMesh);

    const ribbonGeo = new THREE.BoxGeometry(0.014, 0.002, 0.09);
    const ribbonMesh = new THREE.Mesh(ribbonGeo, goldTrimMat);
    ribbonMesh.position.set(0, 0.001, boardH / 2 + 0.025);
    bookRig.add(ribbonMesh);

    const blockGeo = new THREE.BoxGeometry(pageW, blockThickness, pageH);
    const leftBlock = new THREE.Mesh(blockGeo, paperEdgeMat);
    leftBlock.position.set(-pageW / 2 - 0.004, blockThickness / 2, 0);
    bookRig.add(leftBlock);

    const rightBlock = new THREE.Mesh(blockGeo, paperEdgeMat);
    rightBlock.position.set(pageW / 2 + 0.004, blockThickness / 2, 0);
    bookRig.add(rightBlock);

    this.disposables.push(
      this.coverHighlightMat,
      goldTrimMat,
      paperEdgeMat,
      coverBoardGeo,
      spineGeo,
      ribbonGeo,
      blockGeo,
    );

    // -------------------------------------------------------------------------
    // 5. Pre-render High-Resolution (1024×1400) Canvas Textures for All Pages
    // -------------------------------------------------------------------------
    for (let i = 0; i < book.pages.length; i++) {
      const page = book.pages[i];
      const leftCanvas = renderMagazinePageCanvas(book.id, page, 'left');
      const rightCanvas = renderMagazinePageCanvas(book.id, page, 'right');

      const leftTex = new THREE.CanvasTexture(leftCanvas);
      leftTex.colorSpace = THREE.SRGBColorSpace;
      leftTex.anisotropy = maxAnisotropy;

      const rightTex = new THREE.CanvasTexture(rightCanvas);
      rightTex.colorSpace = THREE.SRGBColorSpace;
      rightTex.anisotropy = maxAnisotropy;

      this.pageTextures.push({ left: leftTex, right: rightTex });
      this.disposables.push(leftTex, rightTex);
    }

    // Matte glare-free book page materials (roughness 0.95, metalness 0)
    const staticPageGeo = new THREE.PlaneGeometry(pageW, pageH);
    staticPageGeo.rotateX(-Math.PI / 2);

    this.leftStaticMat = new THREE.MeshStandardMaterial({
      color: 0xf4f1eb,
      map: this.getPageTexture(0, 'left'),
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.1,
    });

    this.rightStaticMat = new THREE.MeshStandardMaterial({
      color: 0xf4f1eb,
      map: this.getPageTexture(1, 'right'),
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.1,
    });

    const pageSurfaceY = blockThickness + 0.0015;
    const leftStaticMesh = new THREE.Mesh(staticPageGeo, this.leftStaticMat);
    leftStaticMesh.position.set(-pageW / 2 - 0.004, pageSurfaceY, 0);
    bookRig.add(leftStaticMesh);

    const rightStaticMesh = new THREE.Mesh(staticPageGeo, this.rightStaticMat);
    rightStaticMesh.position.set(pageW / 2 + 0.004, pageSurfaceY, 0);
    bookRig.add(rightStaticMesh);

    this.disposables.push(staticPageGeo, this.leftStaticMat, this.rightStaticMat);

    // -------------------------------------------------------------------------
    // 6. Deformable 28×16 Curving 3D Turning Page Mesh (Anchored at Spine x = 0)
    // -------------------------------------------------------------------------
    this.turnGroup = new THREE.Group();
    this.turnGroup.position.set(0, pageSurfaceY + 0.0022, 0);
    this.turnGroup.visible = false;
    bookRig.add(this.turnGroup);

    this.turnFrontGeo = new THREE.PlaneGeometry(
      pageW,
      pageH,
      LEAF_SEGMENTS_X,
      LEAF_SEGMENTS_Y,
    );
    this.turnBackGeo = new THREE.PlaneGeometry(
      pageW,
      pageH,
      LEAF_SEGMENTS_X,
      LEAF_SEGMENTS_Y,
    );

    // Reverse back-face triangle winding and horizontally mirror UVs so the
    // underside reads completely upright and un-mirrored when landed on the left
    const backIdxAttr = this.turnBackGeo.getIndex();
    if (backIdxAttr) {
      const idxArr = backIdxAttr.array as Uint16Array | Uint32Array;
      for (let i = 0; i < idxArr.length; i += 3) {
        const tmp = idxArr[i + 1];
        idxArr[i + 1] = idxArr[i + 2];
        idxArr[i + 2] = tmp;
      }
      backIdxAttr.needsUpdate = true;
    }
    const backUvAttr = this.turnBackGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < backUvAttr.count; i++) {
      backUvAttr.setX(i, 1 - backUvAttr.getX(i));
    }
    backUvAttr.needsUpdate = true;

    // Attach vertex color buffers for smooth dynamic shading across the curving bend
    const vertCount = this.turnFrontGeo.attributes.position.count;
    const frontColors = new Float32Array(vertCount * 3).fill(1);
    const backColors = new Float32Array(vertCount * 3).fill(1);
    this.turnFrontGeo.setAttribute('color', new THREE.BufferAttribute(frontColors, 3));
    this.turnBackGeo.setAttribute('color', new THREE.BufferAttribute(backColors, 3));

    this.turnFrontMat = new THREE.MeshStandardMaterial({
      color: 0xf4f1eb,
      map: this.getPageTexture(1, 'right'),
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.1,
      vertexColors: true,
    });

    this.turnBackMat = new THREE.MeshStandardMaterial({
      color: 0xf4f1eb,
      map: this.getPageTexture(2, 'left'),
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.1,
      vertexColors: true,
    });

    const turnFrontMesh = new THREE.Mesh(this.turnFrontGeo, this.turnFrontMat);
    const turnBackMesh = new THREE.Mesh(this.turnBackGeo, this.turnBackMat);
    this.turnGroup.add(turnFrontMesh, turnBackMesh);

    // Subtle moving cast shadow underneath the arching page on the open spread
    const turnShadowCanvas = document.createElement('canvas');
    turnShadowCanvas.width = 128;
    turnShadowCanvas.height = 32;
    const tsCtx = turnShadowCanvas.getContext('2d');
    if (tsCtx) {
      const grad = tsCtx.createLinearGradient(0, 0, 128, 0);
      grad.addColorStop(0, 'rgba(18, 14, 10, 0)');
      grad.addColorStop(0.5, 'rgba(18, 14, 10, 0.38)');
      grad.addColorStop(1, 'rgba(18, 14, 10, 0)');
      tsCtx.fillStyle = grad;
      tsCtx.fillRect(0, 0, 128, 32);
    }
    const turnShadowTex = new THREE.CanvasTexture(turnShadowCanvas);
    const turnShadowGeo = new THREE.PlaneGeometry(pageW * 0.72, pageH * 0.98);
    turnShadowGeo.rotateX(-Math.PI / 2);
    this.turnShadowMat = new THREE.MeshBasicMaterial({
      map: turnShadowTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.turnShadowMesh = new THREE.Mesh(turnShadowGeo, this.turnShadowMat);
    this.turnShadowMesh.position.set(0, -0.0004, 0);
    this.turnGroup.add(this.turnShadowMesh);

    // Initialize neutral resting deformation
    this.applyCurvedPageGeometry(0, 1, 0);

    this.disposables.push(
      this.turnFrontGeo,
      this.turnBackGeo,
      this.turnFrontMat,
      this.turnBackMat,
      turnShadowTex,
      turnShadowGeo,
      this.turnShadowMat,
    );

    // -------------------------------------------------------------------------
    // 7. Raycast Hit Proxies (Overview for Walking + Left/Right for Book Mode)
    // -------------------------------------------------------------------------
    const invisibleHitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    });

    const overviewHitGeo = new THREE.BoxGeometry(
      BOOK_DIMENSIONS.spreadWidth + 0.24,
      0.32,
      BOOK_DIMENSIONS.spreadHeight + 0.22,
    );
    this.bookOverviewHitMesh = new THREE.Mesh(overviewHitGeo, invisibleHitMat);
    this.bookOverviewHitMesh.position.set(0, 0.06, 0);
    bookRig.add(this.bookOverviewHitMesh);

    const pageHitGeo = new THREE.PlaneGeometry(pageW + 0.05, pageH + 0.05);
    pageHitGeo.rotateX(-Math.PI / 2);

    this.leftPageHitMesh = new THREE.Mesh(pageHitGeo, invisibleHitMat);
    this.leftPageHitMesh.position.set(-pageW / 2 - 0.004, pageSurfaceY + 0.015, 0);
    bookRig.add(this.leftPageHitMesh);

    this.rightPageHitMesh = new THREE.Mesh(pageHitGeo, invisibleHitMat);
    this.rightPageHitMesh.position.set(pageW / 2 + 0.004, pageSurfaceY + 0.015, 0);
    bookRig.add(this.rightPageHitMesh);

    this.disposables.push(invisibleHitMat, overviewHitGeo, pageHitGeo);
  }

  private getPageTexture(pageIndex: number, side: 'left' | 'right'): THREE.CanvasTexture {
    const safeIdx = Math.max(0, Math.min(this.pageTextures.length - 1, pageIndex));
    return side === 'left'
      ? this.pageTextures[safeIdx].left
      : this.pageTextures[safeIdx].right;
  }

  public canTurn(direction: 1 | -1): boolean {
    const baseSpread =
      this.activeTurn && this.activeTurn.targetProgress === 1
        ? this.activeTurn.toSpread
        : this.spreadIndex;
    const nextSpread = stepSpreadIndex(baseSpread, direction, this.book.pages.length);
    return nextSpread !== baseSpread;
  }

  public getState(): BookSpreadState {
    const reportedSpread =
      this.activeTurn &&
      this.activeTurn.mode === 'animating' &&
      this.activeTurn.targetProgress === 1
        ? this.activeTurn.toSpread
        : this.spreadIndex;
    return {
      bookId: this.book.id,
      spreadIndex: reportedSpread,
      totalPages: this.book.pages.length,
      isTurning: this.activeTurn !== null,
      turnProgress: this.activeTurn ? this.activeTurn.progress : 0,
    };
  }

  private configureTurnTextures(direction: 1 | -1, fromSpread: number, toSpread: number) {
    const fromLeftIdx = fromSpread * 2;
    const fromRightIdx = fromLeftIdx + 1;
    const toLeftIdx = toSpread * 2;
    const toRightIdx = toLeftIdx + 1;

    if (direction === 1) {
      // Turning forward: right page lifts off right stack -> curves left
      this.leftStaticMat.map = this.getPageTexture(fromLeftIdx, 'left');
      this.rightStaticMat.map = this.getPageTexture(toRightIdx, 'right');
      this.turnFrontMat.map = this.getPageTexture(fromRightIdx, 'right');
      this.turnBackMat.map = this.getPageTexture(toLeftIdx, 'left');
    } else {
      // Turning backward: left page lifts off left stack -> curves right
      this.leftStaticMat.map = this.getPageTexture(toLeftIdx, 'left');
      this.rightStaticMat.map = this.getPageTexture(fromRightIdx, 'right');
      this.turnFrontMat.map = this.getPageTexture(toRightIdx, 'right');
      this.turnBackMat.map = this.getPageTexture(fromLeftIdx, 'left');
    }

    this.leftStaticMat.needsUpdate = true;
    this.rightStaticMat.needsUpdate = true;
    this.turnFrontMat.needsUpdate = true;
    this.turnBackMat.needsUpdate = true;
  }

  /**
   * Starts a live user-controlled drag turn (`turnProgress` driven directly by pointer).
   */
  public beginInteractiveTurn(direction: 1 | -1, verticalBias = 0): boolean {
    if (this.activeTurn) {
      this.settleActiveTurnImmediate();
    }

    const nextSpread = stepSpreadIndex(
      this.spreadIndex,
      direction,
      this.book.pages.length,
    );
    if (nextSpread === this.spreadIndex) return false;

    this.configureTurnTextures(direction, this.spreadIndex, nextSpread);
    this.turnGroup.visible = true;

    this.activeTurn = {
      direction,
      fromSpread: this.spreadIndex,
      toSpread: nextSpread,
      progress: 0,
      mode: 'dragging',
      targetProgress: 0,
      animStartProgress: 0,
      animElapsed: 0,
      animDuration: 0.55,
      verticalBias: Math.max(-0.5, Math.min(0.5, verticalBias)),
    };

    this.applyActiveTurnGeometry();
    return true;
  }

  /**
   * Updates live drag progress [0, 1] and immediately deforms the 28×16 curved page mesh.
   */
  public updateInteractiveTurnProgress(progress: number) {
    if (!this.activeTurn || this.activeTurn.mode !== 'dragging') return;
    this.activeTurn.progress = Math.max(0, Math.min(1, progress));
    this.applyActiveTurnGeometry();
  }

  /**
   * Releases an interactive drag: eases smoothly to 1 (`commit = true`) or back to 0 (`commit = false`).
   */
  public releaseInteractiveTurn(commit: boolean) {
    if (!this.activeTurn) return;
    this.activeTurn.mode = 'animating';
    this.activeTurn.targetProgress = commit ? 1 : 0;
    this.activeTurn.animStartProgress = this.activeTurn.progress;
    this.activeTurn.animElapsed = 0;

    const remaining = Math.abs(this.activeTurn.targetProgress - this.activeTurn.progress);
    this.activeTurn.animDuration = Math.max(0.16, Math.min(0.4, 0.16 + remaining * 0.28));
  }

  /**
   * Starts a smooth automated curving 3D page turn (used by single-click, buttons, and arrow keys).
   */
  public turnPage(direction: 1 | -1, verticalBias = 0.14): boolean {
    if (this.activeTurn) {
      this.settleActiveTurnImmediate();
    }

    const nextSpread = stepSpreadIndex(
      this.spreadIndex,
      direction,
      this.book.pages.length,
    );
    if (nextSpread === this.spreadIndex) return false;

    this.configureTurnTextures(direction, this.spreadIndex, nextSpread);
    this.turnGroup.visible = true;

    this.activeTurn = {
      direction,
      fromSpread: this.spreadIndex,
      toSpread: nextSpread,
      progress: 0,
      mode: 'animating',
      targetProgress: 1,
      animStartProgress: 0,
      animElapsed: 0,
      animDuration: 0.62,
      verticalBias: Math.max(-0.5, Math.min(0.5, verticalBias)),
    };

    this.applyActiveTurnGeometry();
    return true;
  }

  /**
   * Jumps directly to a spread index (used when changing pages inside HTML Reader View).
   */
  public setSpreadImmediate(targetSpread: number) {
    this.activeTurn = null;
    this.turnGroup.visible = false;
    const maxSpread = getSpreadCount(this.book.pages.length) - 1;
    this.spreadIndex = Math.max(0, Math.min(maxSpread, targetSpread));
    this.leftStaticMat.map = this.getPageTexture(this.spreadIndex * 2, 'left');
    this.rightStaticMat.map = this.getPageTexture(this.spreadIndex * 2 + 1, 'right');
    this.leftStaticMat.needsUpdate = true;
    this.rightStaticMat.needsUpdate = true;
  }

  private settleActiveTurnImmediate() {
    if (!this.activeTurn) return;
    if (this.activeTurn.targetProgress === 1) {
      this.spreadIndex = this.activeTurn.toSpread;
    } else {
      this.spreadIndex = this.activeTurn.fromSpread;
    }
    this.activeTurn = null;
    this.turnGroup.visible = false;
    this.turnShadowMat.opacity = 0;

    this.leftStaticMat.map = this.getPageTexture(this.spreadIndex * 2, 'left');
    this.rightStaticMat.map = this.getPageTexture(this.spreadIndex * 2 + 1, 'right');
    this.leftStaticMat.needsUpdate = true;
    this.rightStaticMat.needsUpdate = true;
  }

  private applyActiveTurnGeometry() {
    if (!this.activeTurn) return;
    const pageSweep =
      this.activeTurn.direction === 1
        ? this.activeTurn.progress
        : 1 - this.activeTurn.progress;
    this.applyCurvedPageGeometry(
      pageSweep,
      this.activeTurn.direction,
      this.activeTurn.verticalBias,
    );
  }

  /**
   * Dynamically deforms every vertex of the 28×16 turning page mesh so the spine
   * stays pinned flat at `x = 0` while the outer sheet lifts and arches smoothly.
   */
  private applyCurvedPageGeometry(
    pageSweep: number,
    curlDirection: 1 | -1,
    verticalBias: number,
  ) {
    const pageW = BOOK_DIMENSIONS.pageWidth;
    const pageH = BOOK_DIMENSIONS.pageHeight;
    const halfOffset = 0.0007;

    const frontPos = this.turnFrontGeo.attributes.position as THREE.BufferAttribute;
    const backPos = this.turnBackGeo.attributes.position as THREE.BufferAttribute;
    const frontCol = this.turnFrontGeo.attributes.color as THREE.BufferAttribute;
    const backCol = this.turnBackGeo.attributes.color as THREE.BufferAttribute;

    const fPosArr = frontPos.array as Float32Array;
    const bPosArr = backPos.array as Float32Array;
    const fColArr = frontCol.array as Float32Array;
    const bColArr = backCol.array as Float32Array;

    const cols = LEAF_SEGMENTS_X + 1;

    for (let iy = 0; iy <= LEAF_SEGMENTS_Y; iy++) {
      const vNorm = iy / LEAF_SEGMENTS_Y - 0.5; // -0.5 top -> +0.5 bottom
      const z = vNorm * pageH;
      const samples = computeCurvedPageRow(
        pageW,
        LEAF_SEGMENTS_X,
        pageSweep,
        curlDirection,
        vNorm,
        verticalBias,
      );

      for (let ix = 0; ix <= LEAF_SEGMENTS_X; ix++) {
        const s = samples[ix];
        const idx3 = (iy * cols + ix) * 3;

        // Spine clearance shift (4mm gap from exact 0 so edges align seamlessly with static blocks)
        const spineAnchorShift = (1 - 2 * pageSweep) * 0.004;
        const bx = s.x + spineAnchorShift;
        const by = s.y;

        // Offset front & back along local sheet normal so faces never Z-fight
        fPosArr[idx3] = bx + s.nx * halfOffset;
        fPosArr[idx3 + 1] = by + s.ny * halfOffset;
        fPosArr[idx3 + 2] = z;

        bPosArr[idx3] = bx - s.nx * halfOffset;
        bPosArr[idx3 + 1] = by - s.ny * halfOffset;
        bPosArr[idx3 + 2] = z;

        // Dynamic vertex shading across the curve for tactile paper depth
        fColArr[idx3] = s.shade;
        fColArr[idx3 + 1] = s.shade * 0.995;
        fColArr[idx3 + 2] = s.shade * 0.985;

        bColArr[idx3] = s.shade;
        bColArr[idx3 + 1] = s.shade * 0.995;
        bColArr[idx3 + 2] = s.shade * 0.985;
      }
    }

    frontPos.needsUpdate = true;
    backPos.needsUpdate = true;
    frontCol.needsUpdate = true;
    backCol.needsUpdate = true;
    this.turnFrontGeo.computeVertexNormals();
    this.turnBackGeo.computeVertexNormals();

    // Update subtle cast shadow beneath the lifting page
    const arcLift = Math.sin(pageSweep * Math.PI);
    this.turnShadowMat.opacity = arcLift * 0.36;
    this.turnShadowMesh.position.x = Math.cos(pageSweep * Math.PI) * pageW * 0.42;
  }

  /**
   * Per-frame animation update for hover spotlight glow, Night Mode warmth,
   * and curving 3D page-turn release/click physics.
   * Returns true if a page turn just finished on this frame.
   */
  public update(
    dt: number,
    isHovered: boolean,
    isReadingMode: boolean,
    nightMix = 0,
  ): boolean {
    const targetHover = isHovered && !isReadingMode ? 1 : 0;
    const hoverChanged = Math.abs(this.hoverAmount - targetHover) > 0.002;
    const themeChanged = Math.abs(this.nightMix - nightMix) > 0.002;

    if (hoverChanged || themeChanged) {
      this.hoverAmount += (targetHover - this.hoverAmount) * (1 - Math.exp(-8.5 * dt));
      this.nightMix = nightMix;

      const baseGlow = isReadingMode ? 0.12 : 0.18 + this.nightMix * 0.18;
      this.hoverGlowMat.opacity = baseGlow + this.hoverAmount * 0.42;
      this.coverHighlightMat.emissiveIntensity =
        this.hoverAmount * (0.14 + this.nightMix * 0.1);
      this.spotlightLensMat.emissiveIntensity =
        1.15 + this.nightMix * 1.15 + this.hoverAmount * 0.9;
    }

    if (!this.activeTurn || this.activeTurn.mode === 'dragging') {
      return false;
    }

    this.activeTurn.animElapsed += dt;
    const rawT = Math.min(1, this.activeTurn.animElapsed / this.activeTurn.animDuration);
    const eased = easePageTurn(rawT);
    this.activeTurn.progress =
      this.activeTurn.animStartProgress +
      (this.activeTurn.targetProgress - this.activeTurn.animStartProgress) * eased;

    this.applyActiveTurnGeometry();

    if (rawT >= 1) {
      this.settleActiveTurnImmediate();
      return true;
    }
    return false;
  }

  public dispose() {
    for (const item of this.disposables) {
      item.dispose();
    }
    this.disposables = [];
  }
}
