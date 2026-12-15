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

