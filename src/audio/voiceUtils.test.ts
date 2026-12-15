import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANSH_VOICE_SETTINGS,
  PRONUNCIATION_MAP,
  applyPronunciationMap,
  selectBestIndianVoice,
} from './voiceUtils';

test('PRONUNCIATION_MAP maps Ansh to Unsh cleanly on whole words without altering other words', () => {
  assert.equal(PRONUNCIATION_MAP.Ansh, 'Unsh');
  const visible = 'Hello! I am Ansh, your editorial host for The Chronicle.';
  const spoken = applyPronunciationMap(visible);

  assert.ok(spoken.includes('Unsh'), 'Spoken text should pronounce Ansh as Unsh');
  assert.ok(!spoken.includes('Ansh'), 'Raw Ansh spelling should be replaced for TTS');
  assert.ok(visible.includes('Ansh'), 'Original visible string must remain unchanged');

  // Ensure substrings inside other words are not mangled
  const unrelated = applyPronunciationMap('Answering anshuman carefully', {
    Ansh: 'Unsh',
  });
  assert.equal(unrelated, 'Answering anshuman carefully');
});

test('selectBestIndianVoice prioritizes en-IN voices like Neerja, Prabhat, Google Indian English, or Rishi', () => {
  const voices = [
    { name: 'Google US English', lang: 'en-US' },
    { name: 'Samantha', lang: 'en-US' },
    { name: 'Daniel', lang: 'en-GB' },
    { name: 'Microsoft Prabhat Online (Natural) - English (India)', lang: 'en-IN' },
    { name: 'Microsoft Neerja Online (Natural) - English (India)', lang: 'en-IN' },
  ];

  const picked = selectBestIndianVoice(voices);
  assert.ok(picked !== null);
  assert.equal(picked.lang, 'en-IN');
  assert.ok(/prabhat|neerja/i.test(picked.name));
});

test('selectBestIndianVoice picks Rishi or Google en-IN when Neerja is absent, and falls back to English', () => {
  const withRishi = selectBestIndianVoice([
    { name: 'Alex', lang: 'en-US' },
    { name: 'Rishi', lang: 'en-IN' },
  ]);
  assert.equal(withRishi?.name, 'Rishi');

  const fallback = selectBestIndianVoice([
    { name: 'Amelie', lang: 'fr-FR' },
    { name: 'Google UK English Male', lang: 'en-GB' },
  ]);
  assert.equal(fallback?.lang, 'en-GB');

  assert.equal(selectBestIndianVoice([]), null);
});

test('ANSH_VOICE_SETTINGS configures youthful boyish pitch and Indian English locale', () => {
  assert.ok(ANSH_VOICE_SETTINGS.pitch >= 1.25 && ANSH_VOICE_SETTINGS.pitch <= 1.35);
  assert.equal(ANSH_VOICE_SETTINGS.rate, 1.02);
  assert.equal(ANSH_VOICE_SETTINGS.lang, 'en-IN');
});
