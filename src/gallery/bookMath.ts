import {
  INNER_WALL_RADIUS,
  OUTER_WALL_RADIUS,
  RING_CONFIG,
  RingPoint3,
  computePortraitStandoffMultiplier,
  getRingPoint,
  shortestAngleDelta,
} from './ringMath';

export interface PedestalPlacementInput {
  id: string;
  theta: number;
  radialOffset: number;
}

export interface BookReadingPose {
  position: RingPoint3;
  lookTarget: RingPoint3;
}

export const BOOK_DIMENSIONS = {
  /** Pedestal tabletop height from floor (meters) */
  pedestalHeight: 0.96,
  /** Pedestal footprint width (tangential, meters) */
  pedestalWidth: 1.18,
  /** Pedestal footprint depth (radial, meters) */
  pedestalDepth: 0.86,
  /** Book reading incline angle (14 degrees in radians) */
  inclineRad: (14 * Math.PI) / 180,
  /** Single page width (meters) */
  pageWidth: 0.39,
  /** Single page height (meters) */
  pageHeight: 0.535,
  /** Full open spread width including spine gutter (meters) */
  spreadWidth: 0.82,
  /** Full open spread height including cover edges (meters) */
  spreadHeight: 0.575,
  /** Height of open book spine center above floor (meters) */
  bookCenterY: 1.08,
} as const;

export const BOOK_ZOOM_CONFIG = {
  minZoom: 1.0,
  maxZoom: 2.25,
  step: 0.3,
} as const;

export function clampBookZoom(zoom: number): number {
  return Math.max(BOOK_ZOOM_CONFIG.minZoom, Math.min(BOOK_ZOOM_CONFIG.maxZoom, zoom));
}

export function getMaxBookPan(zoom: number): { maxPanX: number; maxPanY: number } {
  const z = clampBookZoom(zoom);
  const factor = Math.max(0, 1 - 1 / z);
  return {
    maxPanX: BOOK_DIMENSIONS.spreadWidth * 0.54 * factor,
    maxPanY: BOOK_DIMENSIONS.spreadHeight * 0.58 * factor,
  };
}

export function clampBookPan(
  panX: number,
  panY: number,
  zoom: number,
): { panX: number; panY: number } {
  const { maxPanX, maxPanY } = getMaxBookPan(zoom);
  return {
    panX: Math.max(-maxPanX, Math.min(maxPanX, panX)) || 0,
    panY: Math.max(-maxPanY, Math.min(maxPanY, panY)) || 0,
  };
}

/**
 * Computes a smooth walking radius along the curved ring so the visitor glides
 * gracefully around every reading pedestal with generous clearance and never
 * clips through a table.
 */
export function computeWalkingRadiusAtTheta(
  theta: number,
  pedestals: readonly PedestalPlacementInput[],
  centerRadius: number = RING_CONFIG.centerRadius,
): number {
  let radialShift = 0;

  for (const ped of pedestals) {
    const dTheta = shortestAngleDelta(theta, ped.theta);
    // Gaussian weave peaking when passing alongside the pedestal (~0.16 rad ≈ 6m spread)
    const sigma = 0.16;
    const influence = Math.exp(-0.5 * (dTheta / sigma) * (dTheta / sigma));
    // Curve gently toward the opposite side of the corridor from the pedestal
    const dodgeDir = ped.radialOffset >= 0 ? -1 : 1;
    radialShift += dodgeDir * 1.15 * influence;
  }

  // Clamp strictly inside safe walking corridor bounds (at least 1.5m from walls)
  const minSafeR = INNER_WALL_RADIUS + 1.55;
  const maxSafeR = OUTER_WALL_RADIUS - 1.55;
  return Math.max(minSafeR, Math.min(maxSafeR, centerRadius + radialShift));
}

/**
 * Computes the world center position of a reading pedestal along the curved ring.
 */
export function getPedestalWorldPosition(
  pedestal: PedestalPlacementInput,
  y = 0,
  centerRadius: number = RING_CONFIG.centerRadius,
): RingPoint3 {
  return getRingPoint(pedestal.theta, centerRadius + pedestal.radialOffset, y);
}

/**
 * Computes the ideal top-down reading camera pose directly over an inclined
 * 3D open book so both left and right pages fill the viewport crisply across
 * desktop and mobile aspect ratios.
 *
 * The book faces backward along the corridor tangent (`-tangent(theta)`), so a
 * visitor walking forward along `+theta` approaches the front of the pedestal
 * and sees the open book right-side-up, tilted 14° toward them.
 */
export function computeBookReadingPose(
  pedestal: PedestalPlacementInput,
  aspectRatio = 16 / 9,
  fovDegrees = 50,
  centerRadius: number = RING_CONFIG.centerRadius,
  zoom = 1.0,
  panX = 0,
  panY = 0,
): BookReadingPose {
  const halfFovRad = ((fovDegrees / 2) * Math.PI) / 180;
  const tanHalfV = Math.tan(halfFovRad);
  const tanHalfH = tanHalfV * Math.max(0.42, aspectRatio);

  // Frame the entire open two-page spread with generous museum margin
  // between the top masthead bar and the bottom page-turn controls
  const distForHeight = BOOK_DIMENSIONS.spreadHeight / (2 * tanHalfV * 0.61);
  const distForWidth = BOOK_DIMENSIONS.spreadWidth / (2 * tanHalfH * 0.78);
  const portraitScale = computePortraitStandoffMultiplier(aspectRatio);
  const baseDistance = Math.max(
    Math.max(distForHeight, 0.78) * portraitScale,
    distForWidth,
  );
  const clampedZoom = clampBookZoom(zoom);
  const distance = Math.max(0.32, baseDistance / clampedZoom);
  const clampedPan = clampBookPan(panX, panY, clampedZoom);

  const bookCenter = getRingPoint(
    pedestal.theta,
    centerRadius + pedestal.radialOffset,
    BOOK_DIMENSIONS.bookCenterY,
  );

  // Approach direction (toward the reader standing slightly behind the pedestal in -theta)
  // Ring tangent at theta is (-sin(theta), 0, -cos(theta)); reader side is -tangent = (+sin(theta), 0, +cos(theta))
  const readerDirX = Math.sin(pedestal.theta);
  const readerDirZ = Math.cos(pedestal.theta);

  // Screen-right unit vector along the open spread width (book local +X)
  const rightX = Math.cos(pedestal.theta);
  const rightZ = -Math.sin(pedestal.theta);

  // Normal to the 14°-inclined open book surface points upward (cos(incline))
  // and slightly toward the reader (sin(incline))
  const incline = BOOK_DIMENSIONS.inclineRad;
  const normalY = Math.cos(incline);
  const normalHoriz = Math.sin(incline);

  // Screen-down unit vector parallel to the inclined page plane (book local +Z tilted down)
  const pageDownX = readerDirX * Math.cos(incline);
  const pageDownY = -Math.sin(incline);
  const pageDownZ = readerDirZ * Math.cos(incline);

  // Center the spread slightly below the top header and cleanly above the bottom bar,
  // offset smoothly by the zoomed pan coordinates along the inclined paper plane
  const lookTarget: RingPoint3 = {
    x:
      bookCenter.x +
      readerDirX * 0.01 +
      rightX * clampedPan.panX +
      pageDownX * clampedPan.panY,
    y: bookCenter.y + 0.015 + pageDownY * clampedPan.panY,
    z:
      bookCenter.z +
      readerDirZ * 0.01 +
      rightZ * clampedPan.panX +
      pageDownZ * clampedPan.panY,
  };

  const position: RingPoint3 = {
    x: lookTarget.x + readerDirX * normalHoriz * distance,
    y: lookTarget.y + normalY * distance,
    z: lookTarget.z + readerDirZ * normalHoriz * distance,
  };

  return { position, lookTarget };
}

/**
 * Total number of two-page spreads in a book.
 */
export function getSpreadCount(totalPages: number): number {
  return Math.max(1, Math.ceil(totalPages / 2));
}

/**
 * Clamps and steps the current spread index (`0 .. spreadCount - 1`).
 */
export function stepSpreadIndex(
  currentSpread: number,
  delta: 1 | -1,
  totalPages: number,
): number {
  const maxSpread = getSpreadCount(totalPages) - 1;
  return Math.max(0, Math.min(maxSpread, currentSpread + delta));
}

/**
 * Formats the current spread label (`Page 1–2 of 8`).
 */
export function formatSpreadRange(
  spreadIndex: number,
  totalPages: number,
): string {
  const clamped = Math.max(0, Math.min(getSpreadCount(totalPages) - 1, spreadIndex));
  const leftPage = clamped * 2 + 1;
  const rightPage = Math.min(totalPages, leftPage + 1);
  return `Page ${leftPage}–${rightPage} of ${totalPages}`;
}

/**
 * Smooth cubic ease-in-out curve for the 3D curving page-turn animation.
 */
export function easePageTurn(progress: number): number {
  const t = Math.max(0, Math.min(1, progress));
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Maps a horizontal pointer drag delta (in pixels) to a clamped turn amount [0, 1].
 * - Forward turn (`direction = 1`): dragging left (`dx < 0`) increases progress 0 -> 1.
 * - Backward turn (`direction = -1`): dragging right (`dx > 0`) increases progress 0 -> 1.
 */
export function mapDragDeltaToTurnAmount(
  deltaX: number,
  direction: 1 | -1,
  dragSpanPx: number,
): number {
  const span = Math.max(80, dragSpanPx);
  const signedDrag = direction === 1 ? -deltaX : deltaX;
  return Math.max(0, Math.min(1, signedDrag / span));
}

/**
 * Decides on pointer release whether a dragged page should complete the turn
 * (`true` -> animate to 1) or ease back down (`false` -> animate to 0).
 * Commits when dragged past 35% OR flicked briskly in the turn direction.
 */
export function shouldCommitPageTurn(
  turnAmount: number,
  velocityPxPerSec: number,
  direction: 1 | -1,
): boolean {
  if (turnAmount >= 0.35) return true;
  const forwardVelocity = direction === 1 ? -velocityPxPerSec : velocityPxPerSec;
  return turnAmount >= 0.06 && forwardVelocity >= 380;
}

export interface CurvedPageSample {
  x: number;
  y: number;
  /** Unit normal X component for the front (+Y at rest) face */
  nx: number;
  /** Unit normal Y component for the front (+Y at rest) face */
  ny: number;
  /** Subtle ambient curl shading multiplier [0.78, 1.0] */
  shade: number;
}

/**
 * Computes arc-length-preserving 2D cross-section samples `(x, y)` and normals
 * along the page width (`segmentsX + 1` points from spine `u = 0` to outer edge `u = 1`)
 * for a physically curving book page.
 *
 * - `pageSweep`: 0 = resting flat on right page, 1 = resting flat on left page.
 * - `curlDirection`: +1 when turning right-to-left, -1 when turning left-to-right.
 * - `vNorm`: vertical row coordinate in [-0.5, +0.5] (top to bottom).
 * - `verticalBias`: grab height in [-0.5, +0.5] causing subtle organic corner lead.
 */
export function computeCurvedPageRow(
  pageWidth: number,
  segmentsX: number,
  pageSweep: number,
  curlDirection: 1 | -1,
  vNorm = 0,
  verticalBias = 0,
): CurvedPageSample[] {
  const p = Math.max(0, Math.min(1, pageSweep));
  const sinArc = Math.sin(p * Math.PI);
  const mainAngle = p * Math.PI;
  const ds = pageWidth / segmentsX;

  // Paper curl peaks at mid-turn and settles completely flat at both 0 and 1
  const bendAmplitude = 1.08 * sinArc;
  // Subtle organic corner flex when pulling nearer top or bottom of page
  const cornerLead = vNorm * verticalBias * 0.42 * sinArc;

  const samples: CurvedPageSample[] = new Array(segmentsX + 1);
  let x = 0;
  let y = 0;

  for (let i = 0; i <= segmentsX; i++) {
    const u = i / segmentsX;
    // Tangent angle along the sheet: spine stays anchored, outer fore-edge arches smoothly
    const rawAngle =
      mainAngle +
      curlDirection * bendAmplitude * (u - 0.42) +
      curlDirection * cornerLead * u;
    const minAngle = sinArc > 0.0005 ? 0.015 * sinArc : 0;
    const maxAngle = Math.PI - minAngle;
    const phi = Math.max(minAngle, Math.min(maxAngle, rawAngle));

    const cosPhi = Math.cos(phi);
    const sinPhi = Math.sin(phi);

    // Front-face normal points perpendicular upward from tangent `(cosPhi, sinPhi)`
    const nx = -sinPhi;
    const ny = cosPhi;

    // Realistic paper curvature shading: slight darkening near tight spine bend & mid-arch crest
    const spineGutter = 0.09 * Math.exp(-u * 6.5) * (1 - 0.4 * sinArc);
    const archCrestShade = 0.14 * sinArc * Math.sin(u * Math.PI);
    const shade = Math.max(0.76, Math.min(1, 1 - spineGutter - archCrestShade));

    samples[i] = { x, y, nx, ny, shade };

    if (i < segmentsX) {
      x += ds * cosPhi;
      y += ds * sinPhi;
    }
  }

  return samples;
}

/**
 * Computes the unwrapped target theta for jumping smoothly from `currentTheta`
 * to a section's `sectionTheta` via the shortest path around the ring.
 */
export function computeSectionJumpTheta(
  currentTheta: number,
  sectionTheta: number,
): number {
  return currentTheta + shortestAngleDelta(currentTheta, sectionTheta);
}
