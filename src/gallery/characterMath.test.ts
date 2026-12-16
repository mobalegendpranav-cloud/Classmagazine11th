import test from 'node:test';
import assert from 'node:assert/strict';
import { ANSH_CONFIG, ANSH_SCRIPT } from '../data/anshScript';
import { MAGAZINE_BOOKS } from '../data/magazineBooks';
import { computeWalkingRadiusAtTheta } from './bookMath';
import {
  computeCharacterConversationPose,
  computeCharacterSpeechMotion,
  getCharacterWorldPosition,
  stepDialogueIndex,
} from './characterMath';
import { INNER_WALL_RADIUS, OUTER_WALL_RADIUS, getRingPoint } from './ringMath';

test('Ansh conversational camera pose stays inside corridor walls and scales standoff cleanly on portrait screens', () => {
  const charPos = getCharacterWorldPosition(ANSH_CONFIG, 0);

  for (const { aspect, fov, maxDist } of [
    { aspect: 16 / 9, fov: 50, maxDist: 3.0 },
    { aspect: 4 / 3, fov: 62.5, maxDist: 3.0 },
    { aspect: 768 / 1024, fov: 88, maxDist: 3.5 },
    { aspect: 390 / 844, fov: 88, maxDist: 4.2 },
  ]) {
    const pose = computeCharacterConversationPose(ANSH_CONFIG, aspect, fov);
    const camR = Math.hypot(pose.position.x, pose.position.z);

    assert.ok(
      camR >= INNER_WALL_RADIUS + 1.0 && camR <= OUTER_WALL_RADIUS - 1.0,
      `Camera radius ${camR} must stay strictly inside corridor walls for aspect ${aspect}`,
    );

    const dist = Math.hypot(
      pose.position.x - charPos.x,
      pose.position.z - charPos.z,
    );
    assert.ok(
      dist >= 1.65 && dist <= maxDist,
      `Conversational distance ${dist.toFixed(2)}m should stay within [1.65m, ${maxDist}m] for aspect ${aspect}`,
    );
    assert.ok(
      pose.position.y >= 1.45 && pose.position.y <= 1.72,
      `Eye-level height ${pose.position.y} should feel natural for Ansh's height`,
    );
  }

  const deskPose = computeCharacterConversationPose(ANSH_CONFIG, 16 / 9, 50);
  const portPose = computeCharacterConversationPose(ANSH_CONFIG, 390 / 844, 88);
  const deskDist = Math.hypot(deskPose.position.x - charPos.x, deskPose.position.z - charPos.z);
  const portDist = Math.hypot(portPose.position.x - charPos.x, portPose.position.z - charPos.z);
  assert.ok(
    portDist > deskDist * 1.4,
    `Portrait standoff (${portDist.toFixed(2)}m) should increase cleanly over desktop (${deskDist.toFixed(2)}m)`,
  );
});

test('walking path weaves safely around both reading pedestals and Ansh without clipping', () => {
  const obstacles = [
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
  ];

  const anshPos = getCharacterWorldPosition(ANSH_CONFIG, 0);
  const walkR = computeWalkingRadiusAtTheta(ANSH_CONFIG.theta, obstacles);
  const camPt = getRingPoint(ANSH_CONFIG.theta, walkR, 0);
  const clearance = Math.hypot(camPt.x - anshPos.x, camPt.z - anshPos.z);

  assert.ok(
    clearance >= 2.0,
    `Walking path clearance from Ansh (${clearance.toFixed(2)}m) must be >= 2.0m`,
  );
  assert.ok(
    walkR >= INNER_WALL_RADIUS + 1.5 && walkR <= OUTER_WALL_RADIUS - 1.5,
    'Walking radius stays safely inside corridor walls',
  );
});

test('Ansh dialogue stepper advances, replays, and signals finish cleanly', () => {
  assert.ok(ANSH_SCRIPT.length >= 4, 'ANSH_SCRIPT should include multiple intro lines');

  const s1 = stepDialogueIndex(0, 'next', ANSH_SCRIPT.length);
  assert.equal(s1.nextIndex, 1);
  assert.equal(s1.finished, false);

  const sEnd = stepDialogueIndex(ANSH_SCRIPT.length - 1, 'next', ANSH_SCRIPT.length);
  assert.equal(sEnd.nextIndex, ANSH_SCRIPT.length - 1);
  assert.equal(sEnd.finished, true);

  const sReplay = stepDialogueIndex(ANSH_SCRIPT.length - 1, 'replay', ANSH_SCRIPT.length);
  assert.equal(sReplay.nextIndex, 0);
  assert.equal(sReplay.finished, false);
});

test('speech motion produces bounded breathing, expressive hand gestures, and mouth articulation', () => {
  const idle = computeCharacterSpeechMotion(1.2, false, false);
  const speaking = computeCharacterSpeechMotion(1.2, true, true);

  assert.ok(Math.abs(idle.breathOffsetY) <= 0.01);
  assert.ok(idle.mouthScaleY <= 0.45);
  assert.ok(
    speaking.mouthScaleY >= 0.4 && speaking.mouthScaleY <= 1.35,
    'Speaking mouth scale stays within natural range',
  );
  assert.ok(
    Math.abs(speaking.rightArmPitch) > Math.abs(idle.rightArmPitch) + 0.25,
    'Speaking triggers clear expressive arm gesture lift relative to idle',
  );
  assert.ok(
    Math.abs(speaking.rightForearmPitch) > Math.abs(idle.rightForearmPitch) + 0.4,
    'Speaking bends forearm upward into visible conversational space',
  );
  assert.ok(
    Math.abs(speaking.rightWristTwist) > Math.abs(idle.rightWristTwist),
    'Speaking adds natural open-palm wrist supination',
  );
  assert.ok(
    speaking.rightFingerCurl < idle.rightFingerCurl,
    'Speaking opens fingers smoothly compared to relaxed idle curl',
  );
});
