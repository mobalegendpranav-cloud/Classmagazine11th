import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INNER_WALL_RADIUS,
  OUTER_WALL_RADIUS,
  RING_CONFIG,
  TWO_PI,
  computeCurvedWallStandoff,
  computeFocusCameraPose,
  createRingArtworkSlots,
  findNearestSlotForArtwork,
  getAdjacentArtworkIndex,
  getNearestRingBays,
  getRingPoint,
  getRingTangent,
  shortestAngleDelta,
  stepAngularLocomotion,
} from './ringMath';

test('ring centerline and tangent vectors are orthogonal and unit-length', () => {
  for (const theta of [0, Math.PI / 4, Math.PI / 2, Math.PI, -Math.PI / 3, 5.1]) {
    const p = getRingPoint(theta, RING_CONFIG.centerRadius, 0);
    const t = getRingTangent(theta);

    const radius = Math.hypot(p.x, p.z);
    const tangentLen = Math.hypot(t.x, t.z);
    const dot = p.x * t.x + p.z * t.z;

    assert.ok(Math.abs(radius - RING_CONFIG.centerRadius) < 1e-6);
    assert.ok(Math.abs(tangentLen - 1) < 1e-6);
    assert.ok(Math.abs(dot) < 1e-6, 'Tangent must be perpendicular to radial vector');
  }
});

test('curved wall standoff guarantees flat frame corners never clip concave or convex plaster', () => {
  const maxFrameWidth = 2.64;
  const halfW = maxFrameWidth / 2;

  const outerStandoff = computeCurvedWallStandoff('outer', maxFrameWidth, OUTER_WALL_RADIUS);
  const outerMountR = OUTER_WALL_RADIUS - outerStandoff;
  const outerCornerR = Math.hypot(outerMountR, halfW);
  assert.ok(outerCornerR < OUTER_WALL_RADIUS);

  const innerStandoff = computeCurvedWallStandoff('inner', maxFrameWidth, INNER_WALL_RADIUS);
  const innerMountR = INNER_WALL_RADIUS + innerStandoff;
  assert.ok(innerMountR > INNER_WALL_RADIUS);
});

test('ring artwork slots distribute all 12 artworks evenly across inner and outer walls', () => {
  const widths = Array.from({ length: 12 }, () => 2.1);
  const slots = createRingArtworkSlots(widths, RING_CONFIG.bayCount);
  assert.equal(slots.length, RING_CONFIG.bayCount * 2);

  const seenArtworks = new Set(slots.map((s) => s.artworkIndex));
  assert.equal(seenArtworks.size, 12);

  for (const slot of slots) {
    const len = Math.hypot(slot.inwardNormal.x, slot.inwardNormal.z);
    assert.ok(Math.abs(len - 1) < 1e-6);
    const dotCenter =
      slot.position.x * slot.inwardNormal.x + slot.position.z * slot.inwardNormal.z;
    if (slot.wallSide === 'inner') {
      assert.ok(dotCenter > 0);
    } else {
      assert.ok(dotCenter < 0);
    }
  }
});

test('Focus Mode camera pose stays strictly inside the corridor and faces painting dead-on', () => {
  const widths = Array.from({ length: 12 }, () => 2.4);
  const slots = createRingArtworkSlots(widths, RING_CONFIG.bayCount);

  for (const aspect of [1440 / 900, 390 / 844]) {
    for (const slot of slots.slice(0, 6)) {
      const pose = computeFocusCameraPose(slot, 2.4, 2.2, aspect);
      const camR = Math.hypot(pose.position.x, pose.position.z);

      assert.ok(camR > INNER_WALL_RADIUS + 0.5 && camR < OUTER_WALL_RADIUS - 0.5);

      const fwdX = -Math.sin(pose.yaw);
      const fwdZ = -Math.cos(pose.yaw);
      const dot = fwdX * -slot.inwardNormal.x + fwdZ * -slot.inwardNormal.z;
      assert.ok(dot > 0.9999);
    }
  }
});

test('angular locomotion wraps seamlessly forward and backward across 2π', () => {
  let state = { currentTheta: TWO_PI - 0.05, targetTheta: TWO_PI - 0.05, angularVelocity: 0 };
  for (let i = 0; i < 60; i++) {
    state = stepAngularLocomotion(state, 1, 1 / 60);
  }
  assert.ok(state.currentTheta > TWO_PI);

  const nearest = getNearestRingBays(TWO_PI + 0.02, 24, 2);
  assert.equal(nearest[0], 0);
});

test('shortestAngleDelta always picks the shortest path around the ring', () => {
  const d1 = shortestAngleDelta(TWO_PI - 0.1, 0.1);
  assert.ok(Math.abs(d1 - 0.2) < 1e-6);

  const d2 = shortestAngleDelta(0.1, TWO_PI - 0.1);
  assert.ok(Math.abs(d2 - -0.2) < 1e-6);
});

test('findNearestSlotForArtwork finds closest looped instance without spinning around ring', () => {
  const widths = Array.from({ length: 12 }, () => 2.1);
  const slots = createRingArtworkSlots(widths, 24);
  const found = findNearestSlotForArtwork(slots, 0, Math.PI + 0.08);
  assert.ok(found !== null);
  assert.ok(Math.abs(found.targetTheta - (Math.PI + 0.08)) < 0.25);
});

test('adjacent artwork navigation wraps cleanly', () => {
  assert.equal(getAdjacentArtworkIndex(0, -1, 12), 11);
  assert.equal(getAdjacentArtworkIndex(11, 1, 12), 0);
});

test('Editorial Board focus pose frames the outer wall straight-on while staying unobstructed clear of Ansh', async () => {
  const { computeEditorialBoardFocusPose } = await import('./ringMath');
  const boardTheta = 4.02;

  for (const aspect of [1440 / 900, 390 / 844]) {
    const pose = computeEditorialBoardFocusPose(boardTheta, 2.06, 2.54, aspect, 50);
    const camR = Math.hypot(pose.position.x, pose.position.z);

    // Ansh stands on the inner side around r = 36.65; camera must stay clearly on the outer corridor side
    assert.ok(
      camR >= 37.9 && camR < OUTER_WALL_RADIUS - 0.8,
      `Editorial camera radius ${camR.toFixed(2)} must remain clear of Ansh and inside outer wall`,
    );

    // Facing straight toward outer wall at boardTheta
    const fwdX = -Math.sin(pose.yaw);
    const fwdZ = -Math.cos(pose.yaw);
    const radialOutX = Math.cos(boardTheta);
    const radialOutZ = -Math.sin(boardTheta);
    const dot = fwdX * radialOutX + fwdZ * radialOutZ;
    assert.ok(dot > 0.999, `Editorial focus yaw must look straight at the board (dot=${dot})`);
  }
});

test('computeResponsiveVerticalFov preserves horizontal framing on portrait mobile and tablet screens while clamping [50, 88]', async () => {
  const { computeResponsiveVerticalFov } = await import('./ringMath');

  // 16:9 desktop clamps to 50° (unchanged desktop experience)
  assert.equal(computeResponsiveVerticalFov(1920 / 1080), 50);
  // Landscape phone clamps to 50°
  assert.equal(computeResponsiveVerticalFov(844 / 390), 50);
  // Landscape tablet widens gently (~62.5°)
  const tabletLandFov = computeResponsiveVerticalFov(1024 / 768);
  assert.ok(tabletLandFov > 60 && tabletLandFov < 65, `Expected ~62.5°, got ${tabletLandFov}`);
  // Portrait tablet & phone widen up to 88° ceiling to eliminate tunnel vision
  assert.equal(computeResponsiveVerticalFov(768 / 1024), 88);
  assert.equal(computeResponsiveVerticalFov(390 / 844), 88);
});

test('computePortraitStandoffMultiplier leaves desktop untouched and increases standoff on portrait screens', async () => {
  const { computePortraitStandoffMultiplier } = await import('./ringMath');

  assert.equal(computePortraitStandoffMultiplier(1440 / 900), 1);
  assert.equal(computePortraitStandoffMultiplier(1.0), 1);
  assert.ok(Math.abs(computePortraitStandoffMultiplier(0.75) - 1 / 0.75) < 1e-6);
  assert.ok(Math.abs(computePortraitStandoffMultiplier(390 / 844) - 1 / 0.58) < 1e-6);

  // Portrait painting focus pulls back further than desktop at same FOV to avoid horizontal clipping
  const slots = createRingArtworkSlots([2.64], 24);
  const desktopPose = computeFocusCameraPose(slots[0], 2.64, 1.98, 16 / 9, 50);
  const portraitPose = computeFocusCameraPose(slots[0], 2.64, 1.98, 390 / 844, 88);
  const deskDist = Math.hypot(
    desktopPose.position.x - slots[0].position.x,
    desktopPose.position.z - slots[0].position.z,
  );
  const portDist = Math.hypot(
    portraitPose.position.x - slots[0].position.x,
    portraitPose.position.z - slots[0].position.z,
  );
  assert.ok(portDist > deskDist, `Portrait standoff (${portDist.toFixed(2)}m) must exceed desktop (${deskDist.toFixed(2)}m)`);
});

test('touch walk/look math drives corridor locomotion vertically and clamps horizontal glance to ±18°', async () => {
  const { TOUCH_MAX_YAW_RAD, computeTouchWalkAndLookStep } = await import('./ringMath');

  assert.ok(Math.abs(TOUCH_MAX_YAW_RAD - (18 * Math.PI) / 180) < 1e-6);

  // Swiping up (dy < 0) advances forward (+theta) with positive inertia velocity
  const walkUp = computeTouchWalkAndLookStep(0, -120, 0.016, 0);
  assert.ok(walkUp.deltaTheta > 0);
  assert.ok(walkUp.angularVelocitySample > 0 && walkUp.angularVelocitySample <= 0.32);

  // Swiping down (dy > 0) moves backward (-theta) with negative inertia velocity
  const walkDown = computeTouchWalkAndLookStep(0, 120, 0.016, 0);
  assert.ok(walkDown.deltaTheta < 0);
  assert.ok(walkDown.angularVelocitySample < 0 && walkDown.angularVelocitySample >= -0.32);

  // Extreme horizontal drag stays strictly clamped within ±18°
  const lookRight = computeTouchWalkAndLookStep(2000, 0, 0.016, 0);
  assert.equal(lookRight.nextDragYawOffset, TOUCH_MAX_YAW_RAD);
  const lookLeft = computeTouchWalkAndLookStep(-2000, 0, 0.016, 0);
  assert.equal(lookLeft.nextDragYawOffset, -TOUCH_MAX_YAW_RAD);
});

test('selectNearestSpotlightTargets caps at 6 closest targets across 2π wrap and honors priority target', async () => {
  const { selectNearestSpotlightTargets, SPOTLIGHT_POOL_SIZE } = await import('./ringMath');
  assert.equal(SPOTLIGHT_POOL_SIZE, 6);

  const candidates = [
    { id: 'inner-0', theta: 0.0 },
    { id: 'outer-0', theta: 0.0 },
    { id: 'inner-1', theta: 0.26 },
    { id: 'outer-1', theta: 0.26 },
    { id: 'inner-23', theta: TWO_PI - 0.26 },
    { id: 'outer-23', theta: TWO_PI - 0.26 },
    { id: 'ped-1', theta: 0.12 },
    { id: 'editorial', theta: 4.02 },
    { id: 'far-1', theta: Math.PI },
  ];

  // Near theta = 0.05, wrap-around bay 23 and bay 0/1 + pedestal compete for top 6
  const nearZero = selectNearestSpotlightTargets(0.05, candidates, 6);
  assert.equal(nearZero.length, 6);
  assert.ok(nearZero.some((c) => c.id === 'inner-0'));
  assert.ok(nearZero.some((c) => c.id === 'outer-0'));
  assert.ok(nearZero.some((c) => c.id === 'ped-1'));
  assert.ok(!nearZero.some((c) => c.id === 'far-1'));

  // Priority target is always guaranteed a spotlight slot
  const withPriority = selectNearestSpotlightTargets(0.05, candidates, 6, 'editorial');
  assert.equal(withPriority.length, 6);
  assert.equal(withPriority[0].id, 'editorial');
});

test('computeBacklitGlowOpacity maps Day (0.18) -> Night (0.70) and boosts to 0.85 on hover/focus', async () => {
  const { computeBacklitGlowOpacity } = await import('./ringMath');

  assert.ok(Math.abs(computeBacklitGlowOpacity(0, 0) - 0.18) < 1e-6);
  assert.ok(Math.abs(computeBacklitGlowOpacity(1, 0) - 0.7) < 1e-6);
  assert.ok(Math.abs(computeBacklitGlowOpacity(0.5, 0) - 0.44) < 1e-6);
  assert.ok(Math.abs(computeBacklitGlowOpacity(1, 1) - 0.85) < 1e-6);
  assert.ok(Math.abs(computeBacklitGlowOpacity(0, 1) - 0.85) < 1e-6);
  // Clamping out-of-range inputs safely
  assert.ok(Math.abs(computeBacklitGlowOpacity(-2, -1) - 0.18) < 1e-6);
  assert.ok(Math.abs(computeBacklitGlowOpacity(5, 3) - 0.85) < 1e-6);
});



