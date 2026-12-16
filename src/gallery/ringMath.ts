export type WallSide = 'inner' | 'outer';

export const RING_CONFIG = {
  centerRadius: 38.0,
  corridorWidth: 8.4,
  corridorHeight: 4.9,
  cameraEyeHeight: 1.74,
  artworkCenterY: 2.06,
  bayCount: 24,
  initialTheta: -0.14,
  fogNear: 12,
  fogFar: 42,
  maxYawRad: 0.62,
  maxPitchRad: 0.3,
} as const;

export const INNER_WALL_RADIUS =
  RING_CONFIG.centerRadius - RING_CONFIG.corridorWidth / 2;
export const OUTER_WALL_RADIUS =
  RING_CONFIG.centerRadius + RING_CONFIG.corridorWidth / 2;

export const TWO_PI = Math.PI * 2;

/** Maximum horizontal look yaw offset on touch devices (±18 degrees) */
export const TOUCH_MAX_YAW_RAD = (18 * Math.PI) / 180;

/**
 * Computes a responsive vertical FOV (in degrees) that preserves a consistent
 * horizontal viewing angle (default 78°) across portrait phones, tablets, and
 * wide desktop screens, clamped cleanly between 50° and 88°.
 */
export function computeResponsiveVerticalFov(
  aspectRatio: number,
  targetHFovDeg = 78,
  minVFovDeg = 50,
  maxVFovDeg = 88,
): number {
  const safeAspect = Math.max(0.25, aspectRatio);
  const targetHFovRad = (targetHFovDeg * Math.PI) / 180;
  const vFovRad = 2 * Math.atan(Math.tan(targetHFovRad / 2) / safeAspect);
  const vFovDeg = (vFovRad * 180) / Math.PI;
  return Math.max(minVFovDeg, Math.min(maxVFovDeg, vFovDeg));
}

/**
 * Returns a portrait standoff distance multiplier (`1 / Math.max(aspect, 0.58)`)
 * when viewing on portrait screens (`aspect < 1`), and `1` on desktop/landscape.
 */
export function computePortraitStandoffMultiplier(aspectRatio: number): number {
  if (aspectRatio >= 1) return 1;
  return 1 / Math.max(aspectRatio, 0.58);
}

export interface TouchWalkAndLookStep {
  deltaTheta: number;
  nextDragYawOffset: number;
  angularVelocitySample: number;
}

/**
 * Separates vertical finger swipes (smooth corridor walking forward/backward)
 * from horizontal finger drags (gentle ±18° clamped yaw glance).
 */
export function computeTouchWalkAndLookStep(
  dx: number,
  dy: number,
  dtSec: number,
  currentDragYawOffset: number,
  centerRadius: number = RING_CONFIG.centerRadius,
): TouchWalkAndLookStep {
  const safeDt = Math.max(0.008, Math.min(0.1, dtSec));
  // Swiping finger up (dy < 0) moves forward (+theta); swiping down moves backward (-theta)
  const deltaTheta = -(dy * 0.036) / centerRadius;

  // Attenuate slight horizontal drift during predominantly vertical walking swipes
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);
  const horizWeight = absDy > absDx * 2.2 ? 0.22 : 1.0;
  const nextDragYawOffset = Math.max(
    -TOUCH_MAX_YAW_RAD,
    Math.min(TOUCH_MAX_YAW_RAD, currentDragYawOffset + dx * 0.0022 * horizWeight),
  );

  const rawVelocity = deltaTheta / safeDt;
  const angularVelocitySample = Math.max(-0.32, Math.min(0.32, rawVelocity));

  return {
    deltaTheta,
    nextDragYawOffset,
    angularVelocitySample,
  };
}

export interface RingPoint3 {
  x: number;
  y: number;
  z: number;
}

export interface WallSlotPlacement {
  slotId: number;
  bayIndex: number;
  wallSide: WallSide;
  theta: number;
  artworkIndex: number;
  position: RingPoint3;
  inwardNormal: RingPoint3;
  rotationY: number;
}

export interface AngularLocomotionState {
  currentTheta: number;
  targetTheta: number;
  angularVelocity: number;
}

export interface FocusCameraPose {
  position: RingPoint3;
  lookTarget: RingPoint3;
  yaw: number;
  pitch: number;
}

export function positiveMod(value: number, modulus: number): number {
  if (modulus <= 0) return 0;
  return ((value % modulus) + modulus) % modulus;
}

export function normalizeSignedAngle(angle: number): number {
  let a = positiveMod(angle + Math.PI, TWO_PI) - Math.PI;
  if (a === -Math.PI) a = Math.PI;
  return a;
}

export function shortestAngleDelta(fromAngle: number, toAngle: number): number {
  return normalizeSignedAngle(toAngle - fromAngle);
}

export function dampValue(
  current: number,
  target: number,
  lambda: number,
  dt: number,
): number {
  const clampedDt = Math.min(Math.max(dt, 0), 0.1);
  return current + (target - current) * (1 - Math.exp(-lambda * clampedDt));
}

export function dampAngle(
  current: number,
  target: number,
  lambda: number,
  dt: number,
): number {
  const clampedDt = Math.min(Math.max(dt, 0), 0.1);
  const delta = shortestAngleDelta(current, target);
  return current + delta * (1 - Math.exp(-lambda * clampedDt));
}

export function getRingPoint(
  theta: number,
  radius: number = RING_CONFIG.centerRadius,
  y: number = RING_CONFIG.cameraEyeHeight,
): RingPoint3 {
  const z = -radius * Math.sin(theta);
  return {
    x: radius * Math.cos(theta),
    y,
    z: z === 0 ? 0 : z,
  };
}

export function getRingTangent(theta: number): RingPoint3 {
  const x = -Math.sin(theta);
  const z = -Math.cos(theta);
  return {
    x: x === 0 ? 0 : x,
    y: 0,
    z: z === 0 ? 0 : z,
  };
}

export function computeCurvedWallStandoff(
  wallSide: WallSide,
  frameOuterWidth: number,
  wallRadius: number = wallSide === 'inner' ? INNER_WALL_RADIUS : OUTER_WALL_RADIUS,
): number {
  const halfW = Math.min(frameOuterWidth / 2, wallRadius * 0.5);
  const sagitta = wallRadius - Math.sqrt(wallRadius * wallRadius - halfW * halfW);
  if (wallSide === 'outer') {
    return sagitta + 0.024;
  }
  return 0.024;
}

export function computeWallSlotPlacement(
  slotId: number,
  bayIndex: number,
  wallSide: WallSide,
  theta: number,
  artworkIndex: number,
  frameOuterWidth: number,
): WallSlotPlacement {
  const wallRadius = wallSide === 'inner' ? INNER_WALL_RADIUS : OUTER_WALL_RADIUS;
  const standoff = computeCurvedWallStandoff(wallSide, frameOuterWidth, wallRadius);
  const mountRadius =
    wallSide === 'inner' ? wallRadius + standoff : wallRadius - standoff;

  const position = getRingPoint(theta, mountRadius, RING_CONFIG.artworkCenterY);

  const dirSign = wallSide === 'inner' ? 1 : -1;
  const nx = dirSign * Math.cos(theta);
  const nz = dirSign * -Math.sin(theta);

  const rotationY =
    wallSide === 'inner' ? theta + Math.PI / 2 : theta - Math.PI / 2;

  return {
    slotId,
    bayIndex,
    wallSide,
    theta,
    artworkIndex,
    position,
    inwardNormal: {
      x: nx === 0 ? 0 : nx,
      y: 0,
      z: nz === 0 ? 0 : nz,
    },
    rotationY,
  };
}

export function createRingArtworkSlots(
  artworkWidths: readonly number[],
  bayCount: number = RING_CONFIG.bayCount,
): WallSlotPlacement[] {
  const slots: WallSlotPlacement[] = [];
  const totalArtworks = Math.max(1, artworkWidths.length);
  const stepTheta = TWO_PI / bayCount;

  let slotId = 0;
  for (let bay = 0; bay < bayCount; bay++) {
    const theta = bay * stepTheta;
    const innerArtIdx = positiveMod(bay * 2, totalArtworks);
    const outerArtIdx = positiveMod(bay * 2 + 1, totalArtworks);

    slots.push(
      computeWallSlotPlacement(
        slotId++,
        bay,
        'inner',
        theta,
        innerArtIdx,
        artworkWidths[innerArtIdx] ?? 2.0,
      ),
    );
    slots.push(
      computeWallSlotPlacement(
        slotId++,
        bay,
        'outer',
        theta,
        outerArtIdx,
        artworkWidths[outerArtIdx] ?? 2.0,
      ),
    );
  }
  return slots;
}

export function stepAngularLocomotion(
  state: AngularLocomotionState,
  keyboardDirection: -1 | 0 | 1,
  dt: number,
  linearSpeed = 5.8,
  damping = 6.2,
  centerRadius: number = RING_CONFIG.centerRadius,
): AngularLocomotionState {
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  const angularSpeed = linearSpeed / centerRadius;
  const nextTarget = state.targetTheta + keyboardDirection * angularSpeed * clampedDt;
  const nextCurrent = dampValue(state.currentTheta, nextTarget, damping, clampedDt);
  const angularVelocity =
    clampedDt > 0 ? (nextCurrent - state.currentTheta) / clampedDt : 0;

  return {
    currentTheta: nextCurrent,
    targetTheta: nextTarget,
    angularVelocity,
  };
}

export function computeClampedLookAngles(
  pointerNormX: number,
  pointerNormY: number,
  dragOffsetYaw = 0,
  dragOffsetPitch = 0,
  maxYaw: number = RING_CONFIG.maxYawRad,
  maxPitch: number = RING_CONFIG.maxPitchRad,
): { targetYaw: number; targetPitch: number } {
  const clampedX = Math.max(-1, Math.min(1, pointerNormX));
  const clampedY = Math.max(-1, Math.min(1, pointerNormY));

  const rawYaw = -clampedX * (maxYaw * 0.62) + dragOffsetYaw;
  const rawPitch = -clampedY * (maxPitch * 0.56) + dragOffsetPitch;

  return {
    targetYaw: Math.max(-maxYaw, Math.min(maxYaw, rawYaw)),
    targetPitch: Math.max(-maxPitch, Math.min(maxPitch, rawPitch)),
  };
}

export function computeFocusCameraPose(
  slot: WallSlotPlacement,
  frameOuterWidth: number,
  frameOuterHeight: number,
  aspectRatio = 16 / 9,
  fovDegrees = 50,
): FocusCameraPose {
  const halfFovRad = ((fovDegrees / 2) * Math.PI) / 180;
  const tanHalfV = Math.tan(halfFovRad);
  const tanHalfH = tanHalfV * Math.max(0.4, aspectRatio);

  const distForHeight = frameOuterHeight / (2 * tanHalfV * 0.62);
  const distForWidth = frameOuterWidth / (2 * tanHalfH * 0.68);
  const portraitScale = computePortraitStandoffMultiplier(aspectRatio);
  const baseDistance = Math.max(distForHeight, 2.7) * portraitScale;

  const focusDistance = Math.min(
    Math.max(baseDistance, distForWidth),
    RING_CONFIG.corridorWidth - 1.6,
  );

  const focusY = slot.position.y - 0.06;

  const position: RingPoint3 = {
    x: slot.position.x + slot.inwardNormal.x * focusDistance,
    y: focusY,
    z: slot.position.z + slot.inwardNormal.z * focusDistance,
  };

  const lookTarget: RingPoint3 = {
    x: slot.position.x,
    y: focusY,
    z: slot.position.z,
  };

  const yaw =
    slot.wallSide === 'inner'
      ? slot.theta + Math.PI / 2
      : slot.theta - Math.PI / 2;

  return {
    position,
    lookTarget,
    yaw,
    pitch: 0,
  };
}

/**
 * Computes an unobstructed, dead-on reading camera pose for the Editorial Foreword
 * wall display on the outer curved wall. Keeps the camera strictly on the outer
 * half of the corridor (`r >= centerRadius - 0.15`) so Ansh (standing near the
 * inner wall at `radialOffset = -1.35`) never enters the frame.
 */
export function computeEditorialBoardFocusPose(
  boardTheta: number,
  boardOuterWidth: number,
  boardOuterHeight: number,
  aspectRatio = 16 / 9,
  fovDegrees = 50,
): FocusCameraPose {
  const standoff = computeCurvedWallStandoff('outer', boardOuterWidth, OUTER_WALL_RADIUS);
  const mountR = OUTER_WALL_RADIUS - standoff;
  const boardPos = getRingPoint(boardTheta, mountR, RING_CONFIG.artworkCenterY);

  const halfFovRad = ((fovDegrees / 2) * Math.PI) / 180;
  const tanHalfV = Math.tan(halfFovRad);
  const tanHalfH = tanHalfV * Math.max(0.42, aspectRatio);

  const distForHeight = boardOuterHeight / (2 * tanHalfV * 0.72);
  const distForWidth = boardOuterWidth / (2 * tanHalfH * 0.76);
  const portraitScale = computePortraitStandoffMultiplier(aspectRatio);
  const baseDistance = Math.max(distForHeight, 2.5) * portraitScale;
  // Clamp <= 4.1m so camera stays strictly clear of Ansh on the inner side (r ≈ 36.65)
  const focusDistance = Math.min(Math.max(baseDistance, distForWidth), 4.1);

  const inwardNx = -Math.cos(boardTheta);
  const inwardNz = Math.sin(boardTheta);
  const focusY = boardPos.y - 0.03;

  const position: RingPoint3 = {
    x: boardPos.x + inwardNx * focusDistance,
    y: focusY,
    z: boardPos.z + inwardNz * focusDistance,
  };

  const lookTarget: RingPoint3 = {
    x: boardPos.x,
    y: focusY,
    z: boardPos.z,
  };

  const yaw = boardTheta - Math.PI / 2;

  return {
    position,
    lookTarget,
    yaw,
    pitch: 0,
  };
}

export function getNearestRingBays(
  cameraTheta: number,
  bayCount: number = RING_CONFIG.bayCount,
  count = 2,
): number[] {
  const stepTheta = TWO_PI / bayCount;
  const indices: Array<{ bay: number; dist: number }> = [];
  for (let bay = 0; bay < bayCount; bay++) {
    const bayTheta = bay * stepTheta;
    const dist = Math.abs(shortestAngleDelta(cameraTheta, bayTheta));
    indices.push({ bay, dist });
  }
  indices.sort((a, b) => a.dist - b.dist);
  return indices.slice(0, Math.max(0, count)).map((item) => item.bay);
}

export function findNearestSlotForArtwork(
  slots: readonly WallSlotPlacement[],
  artworkIndex: number,
  cameraTheta: number,
): { slot: WallSlotPlacement; targetTheta: number } | null {
  let bestSlot: WallSlotPlacement | null = null;
  let bestAbsDelta = Infinity;
  let bestDelta = 0;

  for (const slot of slots) {
    if (slot.artworkIndex !== artworkIndex) continue;
    const delta = shortestAngleDelta(cameraTheta, slot.theta);
    const absDelta = Math.abs(delta);
    if (absDelta < bestAbsDelta) {
      bestAbsDelta = absDelta;
      bestDelta = delta;
      bestSlot = slot;
    }
  }

  if (!bestSlot) return null;
  return {
    slot: bestSlot,
    targetTheta: cameraTheta + bestDelta,
  };
}

export function getAdjacentArtworkIndex(
  currentIndex: number,
  delta: 1 | -1,
  totalArtworks: number,
): number {
  if (totalArtworks <= 0) return 0;
  return positiveMod(currentIndex + delta, totalArtworks);
}

export const SPOTLIGHT_POOL_SIZE = 6;
export const BACKLIT_GLOW_DAY_OPACITY = 0.18;
export const BACKLIT_GLOW_NIGHT_OPACITY = 0.7;
export const BACKLIT_GLOW_HIGHLIGHT_OPACITY = 0.85;

/**
 * Selects up to `maxLights` (default 6) closest lighting targets around `activeTheta`
 * using shortest circular angular distance. An optional `priorityId` (such as a
 * currently focused painting, book pedestal, Editorial board, or Ansh) is guaranteed
 * inclusion in the active pool.
 */
export function selectNearestSpotlightTargets<
  T extends { readonly id: string; readonly theta: number },
>(
  activeTheta: number,
  candidates: readonly T[],
  maxLights: number = SPOTLIGHT_POOL_SIZE,
  priorityId?: string | null,
): T[] {
  if (maxLights <= 0 || candidates.length === 0) return [];

  const ranked = candidates.map((item) => ({
    item,
    isPriority: priorityId != null && item.id === priorityId,
    dist: Math.abs(shortestAngleDelta(activeTheta, item.theta)),
  }));

  ranked.sort((a, b) => {
    if (a.isPriority !== b.isPriority) return a.isPriority ? -1 : 1;
    if (Math.abs(a.dist - b.dist) > 1e-9) return a.dist - b.dist;
    return a.item.id < b.item.id ? -1 : a.item.id > b.item.id ? 1 : 0;
  });

  return ranked.slice(0, maxLights).map((entry) => entry.item);
}

/**
 * Computes backlit halo opacity behind each framed canvas / Editorial board:
 * - Day Mode (`nightMix = 0`): 0.18
 * - Night Mode (`nightMix = 1`): 0.70
 * - Hovered or focused (`highlightAmount -> 1`): smoothly boosts to 0.85
 */
export function computeBacklitGlowOpacity(
  nightMix: number,
  highlightAmount = 0,
): number {
  const t = Math.max(0, Math.min(1, nightMix));
  const h = Math.max(0, Math.min(1, highlightAmount));
  const baseOpacity =
    BACKLIT_GLOW_DAY_OPACITY * (1 - t) + BACKLIT_GLOW_NIGHT_OPACITY * t;
  return baseOpacity + (BACKLIT_GLOW_HIGHLIGHT_OPACITY - baseOpacity) * h;
}

