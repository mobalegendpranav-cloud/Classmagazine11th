/**
 * ============================================================================
 * ANSH VOICE SELECTION & PRONUNCIATION DICTIONARY (INDIAN ENGLISH · BOYISH)
 * ============================================================================
 *
 * Edit `PRONUNCIATION_MAP` below to customize how specific Indian names or
 * school magazine terms are pronounced by `window.speechSynthesis`.
 * Replacements are applied ONLY to spoken audio — on-screen dialogue text
 * remains completely unchanged.
 */

export const PRONUNCIATION_MAP: Record<string, string> = {
  Ansh: 'Unsh',
  Chronicle: 'Kroni-kul',
};

export const ANSH_VOICE_SETTINGS = {
  /** Youthful, boyish pitch (~1.25–1.35) */
  pitch: 1.3,
  /** Friendly, lively conversational schoolboy pacing */
  rate: 1.02,
  /** Preferred language tag */
  lang: 'en-IN',
} as const;

export interface VoiceDescriptor {
  name: string;
  lang: string;
  localService?: boolean;
  default?: boolean;
}

/**
 * Escapes special RegExp characters in a dictionary key.
 */
function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Applies `PRONUNCIATION_MAP` replacements (whole-word, case-insensitive) to
 * produce phonetic speech text while leaving visible on-screen text untouched.
 */
export function applyPronunciationMap(
  text: string,
  map: Readonly<Record<string, string>> = PRONUNCIATION_MAP,
): string {
  let result = text;
  const entries = Object.entries(map).sort((a, b) => b[0].length - a[0].length);
  for (const [term, phonetic] of entries) {
    if (!term.trim()) continue;
    const regex = new RegExp(`\\b${escapeRegExp(term)}\\b`, 'gi');
    result = result.replace(regex, phonetic);
  }
  return result;
}

/**
 * Scores available browser `SpeechSynthesisVoice` candidates to strongly
 * prioritize natural Indian English (`en-IN`) voices (Microsoft Neerja/Prabhat,
 * Google Indian English, Rishi, Heera, Veena) before falling back gracefully
 * to other clear English voices.
 */
export function selectBestIndianVoice<T extends VoiceDescriptor>(
  voices: readonly T[],
): T | null {
  if (!voices || voices.length === 0) return null;

  const scoreVoice = (voice: T): number => {
    const name = (voice.name || '').toLowerCase();
    const lang = (voice.lang || '').toLowerCase().replace('_', '-');

    let score = 0;

    // 1. Primary priority: Indian English locale (`en-IN`) or explicit India label
    const isEnIN = lang === 'en-in' || lang.startsWith('en-in-');
    const mentionsIndia =
      name.includes('india') ||
      name.includes('indian') ||
      name.includes('neerja') ||
      name.includes('prabhat') ||
      name.includes('rishi') ||
      name.includes('veena') ||
      name.includes('heera') ||
      name.includes('ravi') ||
      name.includes('isha') ||
      name.includes('kajal');

    if (isEnIN) score += 1000;
    if (mentionsIndia) score += 600;

    // 2. Preferred high-quality Indian English neural/system voices
    if (name.includes('prabhat')) score += 260;
    if (name.includes('rishi')) score += 250;
    if (name.includes('neerja')) score += 235;
    if (name.includes('google') && (isEnIN || mentionsIndia)) score += 245;
    if (name.includes('natural') || name.includes('neural') || name.includes('online')) {
      score += 80;
    }
    if (name.includes('heera') || name.includes('veena') || name.includes('ravi')) {
      score += 190;
    }

    // 3. Fallback priority: general English voices (preferring bright/youthful over deep bass)
    if (lang.startsWith('en')) {
      score += 120;
      if (lang === 'en-gb') score += 20;
      if (lang === 'en-us') score += 10;
    }

    if (name.includes('google') && lang.startsWith('en')) score += 30;
    if (voice.default) score += 5;

    return score;
  };

  let bestVoice: T | null = null;
  let bestScore = -1;

  for (const v of voices) {
    const s = scoreVoice(v);
    if (s > bestScore) {
      bestScore = s;
      bestVoice = v;
    }
  }

  return bestScore > 0 ? bestVoice : voices[0];
}
