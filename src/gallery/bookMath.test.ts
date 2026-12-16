import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOOK_DIMENSIONS,
  computeBookReadingPose,
  computeCurvedPageRow,
  computeSectionJumpTheta,
  computeWalkingRadiusAtTheta,
  easePageTurn,
  formatSpreadRange,
  getPedestalWorldPosition,
  getSpreadCount,
  mapDragDeltaToTurnAmount,
  shouldCommitPageTurn,
  stepSpreadIndex,
} from './bookMath';
import {
  INNER_WALL_RADIUS,
  OUTER_WALL_RADIUS,
  RING_CONFIG,
  TWO_PI,
  getRingPoint,
} from './ringMath';
import { MAGAZINE_BOOKS } from '../data/magazineBooks';

test('walking path smoothly curves around all pedestals with safe clearance and stays inside corridor walls', () => {
  const pedestals = MAGAZINE_BOOKS.map((b) => ({
    id: b.id,
    theta: b.theta,
    radialOffset: b.radialOffset,
  }));

  for (let i = 0; i < 360; i++) {
    const theta = (i / 360) * TWO_PI;
    const walkR = computeWalkingRadiusAtTheta(theta, pedestals);

    assert.ok(
      walkR > INNER_WALL_RADIUS + 1.2 && walkR < OUTER_WALL_RADIUS - 1.2,
      `Walking radius ${walkR} must stay well inside walls`,
    );

    const camPt = getRingPoint(theta, walkR, RING_CONFIG.cameraEyeHeight);
    for (const ped of pedestals) {
      const pedPt = getPedestalWorldPosition(ped, 0);
      const horizontalDist = Math.hypot(camPt.x - pedPt.x, camPt.z - pedPt.z);
      assert.ok(
        horizontalDist > 2.0,
        `Camera clipped too close (${horizontalDist.toFixed(2)}m) to pedestal ${ped.id} at theta=${theta.toFixed(2)}`,
      );
    }
  }
});

test('book reading camera pose positions above the inclined open book without clipping walls or pedestal', () => {
  for (const book of MAGAZINE_BOOKS) {
    for (const { aspect, fov } of [
      { aspect: 1440 / 900, fov: 53.7 },
      { aspect: 390 / 844, fov: 88 },
      { aspect: 390 / 844, fov: 50 },
    ]) {
      const pose = computeBookReadingPose(book, aspect, fov);
      const camR = Math.hypot(pose.position.x, pose.position.z);

      assert.ok(
        camR > INNER_WALL_RADIUS + 0.4 && camR < OUTER_WALL_RADIUS - 0.4,
        `Book reading camera must remain inside corridor walls`,
      );
      assert.ok(
        pose.position.y > BOOK_DIMENSIONS.bookCenterY + 0.5,
        `Book reading camera must sit comfortably above the book`,
      );
      assert.ok(
        pose.position.y < RING_CONFIG.corridorHeight - 0.5,
        `Book reading camera must stay below ceiling`,
      );
    }

    // Portrait mobile pulls back further than desktop so full two-page spread fits horizontally
    const desktopPose = computeBookReadingPose(book, 16 / 9, 50);
    const portraitPose = computeBookReadingPose(book, 390 / 844, 88);
    assert.ok(
      portraitPose.position.y > desktopPose.position.y + 0.25,
      'Portrait book reading camera must pull back further than desktop',
    );
  }
});

test('spread pagination clamps cleanly at book boundaries and formats page ranges', () => {
  assert.equal(getSpreadCount(8), 4);
  assert.equal(stepSpreadIndex(0, -1, 8), 0);
  assert.equal(stepSpreadIndex(0, 1, 8), 1);
  assert.equal(stepSpreadIndex(3, 1, 8), 3);
  assert.equal(stepSpreadIndex(3, -1, 8), 2);

  assert.equal(formatSpreadRange(0, 8), 'Page 1–2 of 8');
  assert.equal(formatSpreadRange(2, 8), 'Page 5–6 of 8');
  assert.equal(formatSpreadRange(3, 8), 'Page 7–8 of 8');
});

test('page turn easing is monotonic and bounded [0, 1]', () => {
  assert.equal(easePageTurn(0), 0);
  assert.equal(easePageTurn(0.5), 0.5);
  assert.equal(easePageTurn(1), 1);
  assert.ok(easePageTurn(0.25) < 0.25);
  assert.ok(easePageTurn(0.75) > 0.75);
});

test('curved page mesh keeps spine anchored, preserves physical paper width, and never clips below y=0', () => {
  const pageW = BOOK_DIMENSIONS.pageWidth;
  const segX = 28;

  for (const dir of [1, -1] as const) {
    for (const sweep of [0, 0.2, 0.5, 0.8, 1]) {
      const row = computeCurvedPageRow(pageW, segX, sweep, dir, 0.3, 0.4);
      assert.equal(row.length, segX + 1);
      // Spine pinned flat at origin
      assert.equal(row[0].x, 0);
      assert.equal(row[0].y, 0);

      let arcLength = 0;
      for (let i = 1; i < row.length; i++) {
        assert.ok(
          row[i].y >= -1e-6,
          `Page sample y=${row[i].y} clipped below book at sweep=${sweep}`,
        );
        arcLength += Math.hypot(row[i].x - row[i - 1].x, row[i].y - row[i - 1].y);
      }
      assert.ok(
        Math.abs(arcLength - pageW) < 1e-4,
        `Arc length ${arcLength} must equal physical page width ${pageW}`,
      );
    }

    const flatRight = computeCurvedPageRow(pageW, segX, 0, dir);
    assert.ok(Math.abs(flatRight[segX].x - pageW) < 1e-4);
    assert.ok(Math.abs(flatRight[segX].y) < 1e-4);

    const flatLeft = computeCurvedPageRow(pageW, segX, 1, dir);
    assert.ok(Math.abs(flatLeft[segX].x + pageW) < 1e-4);
    assert.ok(Math.abs(flatLeft[segX].y) < 1e-4);
  }
});

test('interactive drag mapping and 35% / flick release physics behave accurately in both directions', () => {
  // Forward turn (dragging left)
  assert.equal(mapDragDeltaToTurnAmount(0, 1, 400), 0);
  assert.equal(mapDragDeltaToTurnAmount(-200, 1, 400), 0.5);
  assert.equal(mapDragDeltaToTurnAmount(-500, 1, 400), 1);
  assert.equal(mapDragDeltaToTurnAmount(100, 1, 400), 0);

  // Backward turn (dragging right)
  assert.equal(mapDragDeltaToTurnAmount(200, -1, 400), 0.5);
  assert.equal(mapDragDeltaToTurnAmount(-80, -1, 400), 0);

  // Commit past 35% or quick flick; snap back below threshold
  assert.equal(shouldCommitPageTurn(0.36, 0, 1), true);
  assert.equal(shouldCommitPageTurn(0.2, -520, 1), true);
  assert.equal(shouldCommitPageTurn(0.2, -50, 1), false);
  assert.equal(shouldCommitPageTurn(0.38, 0, -1), true);
  assert.equal(shouldCommitPageTurn(0.18, 480, -1), true);
  assert.equal(shouldCommitPageTurn(0.18, 40, -1), false);
});

test('section jump always picks shortest angular route around the ring', () => {
  const jumped = computeSectionJumpTheta(TWO_PI - 0.15, 0.2);
  assert.ok(Math.abs(jumped - (TWO_PI + 0.2)) < 1e-6);
});

test('book zoom clamps cleanly up to 2.25x, moves camera significantly closer, and clamps pan inside page bounds', async () => {
  const { BOOK_ZOOM_CONFIG, clampBookZoom, clampBookPan } = await import('./bookMath');
  assert.equal(clampBookZoom(0.2), BOOK_ZOOM_CONFIG.minZoom);
  assert.equal(clampBookZoom(4.5), BOOK_ZOOM_CONFIG.maxZoom);
  assert.ok(BOOK_ZOOM_CONFIG.maxZoom >= 2.2);

  // At 1x zoom, pan is locked to center (0, 0)
  const panAtBase = clampBookPan(0.5, -0.5, 1.0);
  assert.equal(panAtBase.panX, 0);
  assert.equal(panAtBase.panY, 0);

  // At 2.0x zoom, pan is permitted within bounded page margins
  const panAtZoom = clampBookPan(5, -5, 2.0);
  assert.ok(panAtZoom.panX > 0.15 && panAtZoom.panX < 0.6);
  assert.ok(panAtZoom.panY < -0.1 && panAtZoom.panY > -0.45);

  const book = MAGAZINE_BOOKS[0];
  const basePose = computeBookReadingPose(
    book,
    1440 / 900,
    50,
    RING_CONFIG.centerRadius,
    1.0,
    0,
    0,
  );
  const zoomedPose = computeBookReadingPose(
    book,
    1440 / 900,
    50,
    RING_CONFIG.centerRadius,
    2.2,
    0.12,
    -0.08,
  );
  const bookCenter = getPedestalWorldPosition(book, BOOK_DIMENSIONS.bookCenterY);

  const baseDist = Math.hypot(
    basePose.position.x - bookCenter.x,
    basePose.position.y - bookCenter.y,
    basePose.position.z - bookCenter.z,
  );
  const zoomedDist = Math.hypot(
    zoomedPose.position.x - bookCenter.x,
    zoomedPose.position.y - bookCenter.y,
    zoomedPose.position.z - bookCenter.z,
  );

  assert.ok(
    zoomedDist < baseDist * 0.55,
    `Expected zoomed camera (${zoomedDist.toFixed(3)}m) to move much closer than base (${baseDist.toFixed(3)}m)`,
  );
  assert.ok(
    zoomedPose.position.y > BOOK_DIMENSIONS.bookCenterY + 0.3,
    'Zoomed book camera must never clip into the book pages',
  );
});

