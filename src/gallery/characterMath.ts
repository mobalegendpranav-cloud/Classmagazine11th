import {
  INNER_WALL_RADIUS,
  OUTER_WALL_RADIUS,
  RING_CONFIG,
  RingPoint3,
  computePortraitStandoffMultiplier,
  getRingPoint,
  shortestAngleDelta,
} from './ringMath';

export interface CharacterPlacementInput {
  theta: number;
  radialOffset: number;
  height: number;
}

export interface CharacterConversationPose {
  position: RingPoint3;
  lookTarget: RingPoint3;
  yaw: number;
  pitch: number;
}

export interface CharacterSpeechMotion {
  /** Gentle vertical chest breathing offset (meters) */
  breathOffsetY: number;
  /** Natural upper-torso conversational lean/sway */
  torsoPitch: number;
  torsoYaw: number;
  /** Subtle head pitch nod, yaw glance & conversational tilt (radians) */
  headPitch: number;
  headYaw: number;
  headRoll: number;
  /** Periodic natural eyelid blink [0 = open, 1 = closed] */
  blinkAmount: number;
  /** Right shoulder pitch (forward lift), roll (outward abduction), yaw (inward turn) */
  rightArmPitch: number;
  rightArmRoll: number;
  rightArmYaw: number;
  /** Right elbow flexion pitch (negative bends forearm upward) */
  rightForearmPitch: number;
  /** Right wrist expressive tilt & palm-up supination twist */
  rightWristPitch: number;
  rightWristTwist: number;
  /** Right hand finger curl [0 = open palm, 1 = relaxed curl] */
  rightFingerCurl: number;
  /** Left shoulder pitch, roll, yaw */
  leftArmPitch: number;
  leftArmRoll: number;
  leftArmYaw: number;
  /** Left elbow flexion pitch */
  leftForearmPitch: number;
  /** Left wrist expressive tilt & palm-up twist */
  leftWristPitch: number;
  leftWristTwist: number;
  /** Left hand finger curl [0 = open palm, 1 = relaxed curl] */
  leftFingerCurl: number;
  /** Speaking mouth vertical scale factor [0.32, 1.35] */
  mouthScaleY: number;
}

/**
 * Computes the world floor position `(x, 0, z)` of a standing gallery character.
 */
export function getCharacterWorldPosition(
  character: CharacterPlacementInput,
  y = 0,
  centerRadius: number = RING_CONFIG.centerRadius,
): RingPoint3 {
  return getRingPoint(character.theta, centerRadius + character.radialOffset, y);
}

/**
 * Computes the facing yaw (Three.js Y-rotation where local +Z is forward) so a
 * character stands naturally turned toward approaching visitors walking in `+theta`
 * while angling slightly across the corridor center.
 */
export function computeCharacterFacingYaw(
  character: CharacterPlacementInput,
  centerRadius: number = RING_CONFIG.centerRadius,
): number {
  const charPos = getCharacterWorldPosition(character, 0, centerRadius);
  // Look toward an approaching visitor standing ~2.2m earlier along the corridor centerline
  const approachTheta = character.theta - 0.068;
  const visitorR =
    character.radialOffset < 0 ? centerRadius + 0.45 : centerRadius - 0.45;
  const visitorPos = getRingPoint(approachTheta, visitorR, 0);

  return Math.atan2(visitorPos.x - charPos.x, visitorPos.z - charPos.z);
}

/**
 * Computes a comfortable, eye-level conversational camera pose facing the character,
 * keeping the camera strictly inside the curved corridor walls while framing his
 * face, glasses, shirt, and talking hand gestures clearly above the bottom dialogue card.
 */
export function computeCharacterConversationPose(
  character: CharacterPlacementInput,
  aspectRatio = 16 / 9,
  fovDegrees = 50,
  centerRadius: number = RING_CONFIG.centerRadius,
): CharacterConversationPose {
  const charPos = getCharacterWorldPosition(character, 0, centerRadius);
  const facingYaw = computeCharacterFacingYaw(character, centerRadius);
  const fwdX = Math.sin(facingYaw);
  const fwdZ = Math.cos(facingYaw);

  // Scale distance smoothly with character height & viewport aspect so head-to-waist
  // and expressive hand gestures stay generously framed above the dialogue card
  const halfFovRad = ((fovDegrees / 2) * Math.PI) / 180;
  const tanHalfH = Math.tan(halfFovRad) * Math.max(0.42, aspectRatio);
  const minDistForWidth = (0.46 * character.height) / tanHalfH;
  const portraitScale = computePortraitStandoffMultiplier(aspectRatio);
  const baseDist = Math.max(2.22, character.height * 1.18) * portraitScale;
  const desiredDist = Math.max(baseDist, Math.min(3.95, minDistForWidth));

  // Position camera directly in front of the character along his facing vector
  let camX = charPos.x + fwdX * desiredDist;
  let camZ = charPos.z + fwdZ * desiredDist;

  // Clamp camera radius strictly inside corridor bounds (at least 1.05m from walls)
  const camR = Math.hypot(camX, camZ);
  const minSafeR = INNER_WALL_RADIUS + 1.05;
  const maxSafeR = OUTER_WALL_RADIUS - 1.05;
  if (camR > 0.001 && (camR < minSafeR || camR > maxSafeR)) {
    const clampedR = Math.max(minSafeR, Math.min(maxSafeR, camR));
    const scale = clampedR / camR;
    camX *= scale;
    camZ *= scale;
  }

  // Comfortable eye-level height proportional to Ansh's taller stature, looking at upper chest
  // so his head, glasses, shoulders, and gesturing hands sit in the upper two-thirds above the card
  const eyeHeight = Math.min(1.66, character.height * 0.84);
  const lookY = character.height * 0.69;

  const position: RingPoint3 = { x: camX, y: eyeHeight, z: camZ };
  const lookTarget: RingPoint3 = { x: charPos.x, y: lookY, z: charPos.z };

  const dx = lookTarget.x - position.x;
  const dy = lookTarget.y - position.y;
  const dz = lookTarget.z - position.z;
  const horizDist = Math.max(0.001, Math.hypot(dx, dz));

  const yaw = Math.atan2(-dx, -dz);
  const pitch = Math.atan2(dy, horizDist);

  return { position, lookTarget, yaw, pitch };
}

/**
 * Pure dialogue state transitions for Ansh's guided introduction.
 */
export function stepDialogueIndex(
  currentIndex: number,
  action: 'next' | 'prev' | 'replay',
  totalLines: number,
): { nextIndex: number; finished: boolean } {
  if (totalLines <= 0) return { nextIndex: 0, finished: true };
  if (action === 'replay') {
    return { nextIndex: 0, finished: false };
  }
  if (action === 'prev') {
    return { nextIndex: Math.max(0, currentIndex - 1), finished: false };
  }
  if (currentIndex + 1 >= totalLines) {
    return { nextIndex: totalLines - 1, finished: true };
  }
  return { nextIndex: currentIndex + 1, finished: false };
}

/**
 * Periodic natural human eye blink wave (brief ~0.16s blink every ~3.8 seconds).
 */
function computeNaturalBlink(elapsedSec: number): number {
  const cycle = 3.8;
  const phase = ((elapsedSec % cycle) + cycle) % cycle;
  if (phase > 0.16) return 0;
  return Math.sin((phase / 0.16) * Math.PI);
}

/**
 * Pure procedural idle & speaking kinematics for Ansh:
 * - Natural breathing, subtle weight shifts, and periodic eye blinks.
 * - Expressive, varied multi-joint conversational hand gestures (shoulder lift, elbow bend,
 *   open-palm wrist twist, and finger curl/spread) synchronized to speech cadence.
 */
export function computeCharacterSpeechMotion(
  elapsedSec: number,
  isSpeaking: boolean,
  isConversing: boolean,
): CharacterSpeechMotion {
  const breathOffsetY = Math.sin(elapsedSec * 1.6) * 0.008;
  const blinkAmount = computeNaturalBlink(elapsedSec);

  if (isSpeaking) {
    // Smooth phrase-level modulation so gestures vary naturally between right-lead,
    // open two-hand presentation, and calm explanatory beats
    const phraseWave = 0.5 + 0.5 * Math.sin(elapsedSec * 0.85);
    const emphasisBeat = Math.sin(elapsedSec * 2.75);
    const secondaryBeat = Math.sin(elapsedSec * 2.15 + 1.15);

    const torsoPitch = 0.035 + Math.sin(elapsedSec * 1.4) * 0.02;
    const torsoYaw = Math.sin(elapsedSec * 0.95) * 0.055;

    const headPitch =
      -0.015 + Math.sin(elapsedSec * 2.95) * 0.055 + Math.sin(elapsedSec * 5.2) * 0.018;
    const headYaw = Math.sin(elapsedSec * 1.35) * 0.09;
    const headRoll = Math.sin(elapsedSec * 1.1 + 0.5) * 0.045;

    // Right arm: primary expressive gesturing hand rising to chest/mid-torso height
    const rightArmPitch = -0.46 - 0.18 * phraseWave - emphasisBeat * 0.16;
    const rightArmRoll = 0.14 + 0.09 * phraseWave + Math.max(0, emphasisBeat) * 0.06;
    const rightArmYaw = -0.18 + Math.sin(elapsedSec * 1.6) * 0.12;
    const rightForearmPitch = -0.92 - 0.24 * phraseWave - Math.sin(elapsedSec * 2.75 + 0.65) * 0.22;
    const rightWristPitch = -0.12 + Math.sin(elapsedSec * 3.1) * 0.18;
    const rightWristTwist = 0.62 + Math.sin(elapsedSec * 2.0 + 0.4) * 0.34;
    const rightFingerCurl = 0.18 + (0.5 - 0.5 * emphasisBeat) * 0.24;

    // Left arm: supporting conversational hand balancing the gesture naturally
    const leftArmPitch = -0.34 - 0.16 * (1 - phraseWave) - secondaryBeat * 0.13;
    const leftArmRoll = -(0.12 + 0.08 * (1 - phraseWave) + Math.max(0, secondaryBeat) * 0.05);
    const leftArmYaw = 0.16 - Math.cos(elapsedSec * 1.45) * 0.1;
    const leftForearmPitch = -0.78 - 0.2 * (1 - phraseWave) - Math.sin(elapsedSec * 2.15 + 1.7) * 0.19;
    const leftWristPitch = -0.08 + Math.cos(elapsedSec * 2.6) * 0.15;
    const leftWristTwist = -0.52 - Math.cos(elapsedSec * 1.85) * 0.3;
    const leftFingerCurl = 0.22 + (0.5 - 0.5 * secondaryBeat) * 0.24;

    // Smooth syllable-like mouth motion bounded in [0.42, 1.32]
    const syllable =
      0.5 +
      0.32 * Math.sin(elapsedSec * 11.2) +
      0.18 * Math.sin(elapsedSec * 16.8 + 0.9);
    const mouthScaleY = 0.42 + Math.max(0, Math.min(1, syllable)) * 0.9;

    return {
      breathOffsetY,
      torsoPitch,
      torsoYaw,
      headPitch,
      headYaw,
      headRoll,
      blinkAmount,
      rightArmPitch,
      rightArmRoll,
      rightArmYaw,
      rightForearmPitch,
      rightWristPitch,
      rightWristTwist,
      rightFingerCurl,
      leftArmPitch,
      leftArmRoll,
      leftArmYaw,
      leftForearmPitch,
      leftWristPitch,
      leftWristTwist,
      leftFingerCurl,
      mouthScaleY,
    };
  }

  // Calm, relaxed natural posture (idle / attentive listening)
  const idleGlance = isConversing
    ? Math.sin(elapsedSec * 0.65) * 0.055
    : Math.sin(elapsedSec * 0.45) * 0.15 + Math.sin(elapsedSec * 0.2) * 0.06;

  return {
    breathOffsetY,
    torsoPitch: isConversing ? 0.015 : 0,
    torsoYaw: Math.sin(elapsedSec * 0.42) * 0.025,
    headPitch: isConversing
      ? -0.012 + Math.sin(elapsedSec * 1.05) * 0.02
      : Math.sin(elapsedSec * 0.6) * 0.022,
    headYaw: idleGlance,
    headRoll: Math.sin(elapsedSec * 0.55) * 0.02,
    blinkAmount,
    rightArmPitch: isConversing ? -0.14 + Math.sin(elapsedSec * 0.9) * 0.03 : -0.04 + Math.sin(elapsedSec * 0.85) * 0.02,
    rightArmRoll: 0.065,
    rightArmYaw: -0.04,
    rightForearmPitch: isConversing ? -0.32 : -0.16,
    rightWristPitch: 0.02,
    rightWristTwist: 0.12,
    rightFingerCurl: 0.46,
    leftArmPitch: isConversing ? -0.1 - Math.sin(elapsedSec * 0.82) * 0.025 : -0.03 - Math.sin(elapsedSec * 0.8) * 0.02,
    leftArmRoll: -0.065,
    leftArmYaw: 0.04,
    leftForearmPitch: isConversing ? -0.24 : -0.14,
    leftWristPitch: 0.02,
    leftWristTwist: -0.12,
    leftFingerCurl: 0.48,
    mouthScaleY: 0.36,
  };
}

/**
 * Helper to check if a camera theta is right inside Ansh's Editorial zone.
 */
export function isNearCharacterZone(
  cameraTheta: number,
  characterTheta: number,
  thresholdRad = 0.22,
): boolean {
  return Math.abs(shortestAngleDelta(cameraTheta, characterTheta)) <= thresholdRad;
}
