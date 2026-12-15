/**
 * ============================================================================
 * AMBIENT MUSEUM BACKGROUND MUSIC (WEB AUDIO API SOUNDSCAPE)
 * ============================================================================
 *
 * Self-contained, soothing ambient piano & warm pad chord progression built
 * purely with the Web Audio API (zero external audio URLs or CORS issues).
 *
 * OPTIONAL CUSTOM TRACK:
 * To replace the procedural soundscape with your own local audio file later,
 * place an MP3 in `/public/ambient-gallery.mp3` and set `CUSTOM_AUDIO_URL` below:
 */
const CUSTOM_AUDIO_URL: string | null = null;
// Example: const CUSTOM_AUDIO_URL: string | null = '/ambient-gallery.mp3';

/**
 * Calm museum progression in F Major / D Minor (Hz):
 * Fmaj9 -> Dm9 -> Bbmaj7 -> C6/9
 */
const AMBIENT_CHORDS: ReadonlyArray<{
  pad: readonly number[];
  arp: readonly number[];
}> = [
  {
    // Fmaj9
    pad: [174.61, 220.0, 261.63, 329.63, 392.0],
    arp: [349.23, 440.0, 523.25, 659.25],
  },
  {
    // Dm9
    pad: [146.83, 220.0, 261.63, 329.63, 349.23],
    arp: [329.63, 349.23, 440.0, 523.25],
  },
  {
    // Bbmaj7
    pad: [116.54, 174.61, 220.0, 293.66, 349.23],
    arp: [293.66, 349.23, 440.0, 587.33],
  },
  {
    // C6/9
    pad: [130.81, 196.0, 220.0, 293.66, 329.63],
    arp: [329.63, 392.0, 440.0, 523.25],
  },
];

const CHORD_INTERVAL_MS = 7400;
const BASE_MASTER_GAIN = 0.24;
const DUCKED_MASTER_GAIN = 0.065;

export class AmbientGalleryAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private padBus: GainNode | null = null;
  private pianoBus: GainNode | null = null;
  private customAudioEl: HTMLAudioElement | null = null;

  private isPlaying = false;
  private isDucked = false;
  private isMuted = false;
  private chordIndex = 0;
  private chordTimerId: number | null = null;
  private arpTimerIds: number[] = [];
  private noiseBuffer: AudioBuffer | null = null;
  private lastPageSfxMs = 0;

  public get playing(): boolean {
    return this.isPlaying;
  }

  /**
   * Ensures the AudioContext exists and is resumed after a user gesture
   * (e.g. clicking "Enter Gallery"), enabling both ambient music and SFX.
   */
  public ensureContext(): AudioContext | null {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;

      if (!this.ctx) {
        const ctx = new AudioCtx();
        this.ctx = ctx;

        const master = ctx.createGain();
        master.gain.setValueAtTime(0.0001, ctx.currentTime);
        master.connect(ctx.destination);
        this.masterGain = master;

        // Warm low-pass filtered bus for lush slow pads
        const padFilter = ctx.createBiquadFilter();
        padFilter.type = 'lowpass';
        padFilter.frequency.setValueAtTime(860, ctx.currentTime);
        padFilter.Q.setValueAtTime(0.7, ctx.currentTime);

        const padBus = ctx.createGain();
        padBus.gain.setValueAtTime(0.52, ctx.currentTime);
        padBus.connect(padFilter);
        padFilter.connect(master);
        this.padBus = padBus;

        // Gentle felt-piano bus with stereo reverb-like filtered feedback delay
        const pianoBus = ctx.createGain();
        pianoBus.gain.setValueAtTime(0.68, ctx.currentTime);

        const pianoFilter = ctx.createBiquadFilter();
        pianoFilter.type = 'lowpass';
        pianoFilter.frequency.setValueAtTime(1650, ctx.currentTime);

        const delayL = ctx.createDelay(1.5);
        delayL.delayTime.setValueAtTime(0.42, ctx.currentTime);
        const delayR = ctx.createDelay(1.5);
        delayR.delayTime.setValueAtTime(0.63, ctx.currentTime);

        const feedbackFilter = ctx.createBiquadFilter();
        feedbackFilter.type = 'lowpass';
        feedbackFilter.frequency.setValueAtTime(1050, ctx.currentTime);

        const feedbackGain = ctx.createGain();
        feedbackGain.gain.setValueAtTime(0.38, ctx.currentTime);

        const wetGain = ctx.createGain();
        wetGain.gain.setValueAtTime(0.42, ctx.currentTime);

        pianoBus.connect(pianoFilter);
        pianoFilter.connect(master);
        pianoFilter.connect(delayL);
        delayL.connect(delayR);
        delayR.connect(feedbackFilter);
        feedbackFilter.connect(feedbackGain);
        feedbackGain.connect(delayL);
        delayL.connect(wetGain);
        delayR.connect(wetGain);
        wetGain.connect(master);

        this.pianoBus = pianoBus;
      }

      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
  }

  /**
   * Synthesizes a realistic, tactile paper page-turn sound effect purely via
   * Web Audio API: soft pink-tinted noise passed through a sweeping bandpass
   * filter (paper lift & air glide) followed by a subtle soft settle flutter.
   * Respects the global mute state cleanly.
   */
  public playPageTurnSfx(direction: 1 | -1 = 1) {
    if (this.isMuted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastPageSfxMs < 140) return;
    this.lastPageSfxMs = nowMs;

    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      // Build reusable pink-tinted noise buffer once (0.55s)
      if (!this.noiseBuffer || this.noiseBuffer.sampleRate !== ctx.sampleRate) {
        const length = Math.floor(ctx.sampleRate * 0.55);
        const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        // Paul Kellet pink-noise approximation blended with gentle white crispness
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99765 * b0 + white * 0.099046;
          b1 = 0.963 * b1 + white * 0.2965164;
          b2 = 0.57 * b2 + white * 1.0526913;
          const pink = (b0 + b1 + b2 + white * 0.1848) * 0.16;
          data[i] = pink * 0.78 + white * 0.12;
        }
        this.noiseBuffer = buffer;
      }

      const now = ctx.currentTime;

      // Layer 1: Primary paper brush & air-whoosh sweep
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(340, now);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      const startFreq = direction === 1 ? 1150 : 1380;
      const peakFreq = direction === 1 ? 2650 : 2250;
      const settleFreq = 760;
      bp.frequency.setValueAtTime(startFreq, now);
      bp.frequency.exponentialRampToValueAtTime(peakFreq, now + 0.13);
      bp.frequency.exponentialRampToValueAtTime(settleFreq, now + 0.36);
      bp.Q.setValueAtTime(1.15, now);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.16, now + 0.045);
      env.gain.exponentialRampToValueAtTime(0.085, now + 0.17);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

      src.connect(hp);
      hp.connect(bp);
      bp.connect(env);
      env.connect(ctx.destination);

      src.start(now);
      src.stop(now + 0.4);

      // Layer 2: Soft paper-settle tap as page rests flat on the opposite leaf
      const settleSrc = ctx.createBufferSource();
      settleSrc.buffer = this.noiseBuffer;

      const settleLp = ctx.createBiquadFilter();
      settleLp.type = 'lowpass';
      settleLp.frequency.setValueAtTime(1180, now + 0.24);
      settleLp.frequency.exponentialRampToValueAtTime(420, now + 0.39);

      const settleEnv = ctx.createGain();
      settleEnv.gain.setValueAtTime(0.0001, now + 0.24);
      settleEnv.gain.linearRampToValueAtTime(0.062, now + 0.275);
      settleEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.41);

      settleSrc.connect(settleLp);
      settleLp.connect(settleEnv);
      settleEnv.connect(ctx.destination);

      settleSrc.start(now + 0.24, 0.08, 0.2);
    } catch {
      // Ignore audio errors in restricted headless environments
    }
  }

  /**
   * Starts or smoothly resumes the soothing ambient soundscape.
   * Must be triggered from a user gesture to satisfy browser autoplay rules.
   */
  public start(): boolean {
    if (this.isPlaying) return true;
    this.isMuted = false;

    if (CUSTOM_AUDIO_URL) {
      return this.startCustomAudio(CUSTOM_AUDIO_URL);
    }

    const ctx = this.ensureContext();
    if (!ctx) return false;

    this.isPlaying = true;
    this.applyMasterVolume(1.6);
    this.scheduleChordCycle();
    return true;
  }

  private startCustomAudio(url: string): boolean {
    try {
      if (!this.customAudioEl) {
        const el = new Audio(url);
        el.loop = true;
        el.volume = 0;
        this.customAudioEl = el;
      }
      this.isPlaying = true;
      this.customAudioEl.volume = this.isDucked ? 0.14 : 0.42;
      void this.customAudioEl.play();
      return true;
    } catch {
      this.isPlaying = false;
      return false;
    }
  }

  /**
   * Smoothly fades out and pauses the ambient soundscape.
   */
  public stop() {
    if (!this.isPlaying) return;
    this.isPlaying = false;
    this.clearTimers();

    if (this.customAudioEl) {
      this.customAudioEl.pause();
      return;
    }

    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(
        Math.max(0.0001, this.masterGain.gain.value),
        now,
      );
      this.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
    }
  }

  public toggle(): boolean {
    if (this.isPlaying) {
      this.stop();
      this.isMuted = true;
      return false;
    }
    this.isMuted = false;
    return this.start();
  }

  /**
   * Gently lowers background music volume while Ansh is speaking, then restores it.
   */
  public setDucked(ducked: boolean) {
    if (this.isDucked === ducked) return;
    this.isDucked = ducked;

    if (this.customAudioEl && this.isPlaying) {
      this.customAudioEl.volume = ducked ? 0.14 : 0.42;
      return;
    }
    if (this.isPlaying) {
      this.applyMasterVolume(0.75);
    }
  }

  private applyMasterVolume(rampSec: number) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = this.isDucked ? DUCKED_MASTER_GAIN : BASE_MASTER_GAIN;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(
      Math.max(0.0001, this.masterGain.gain.value),
      now,
    );
    this.masterGain.gain.linearRampToValueAtTime(target, now + rampSec);
  }

  private clearTimers() {
    if (this.chordTimerId !== null) {
      window.clearTimeout(this.chordTimerId);
      this.chordTimerId = null;
    }
    for (const id of this.arpTimerIds) {
      window.clearTimeout(id);
    }
    this.arpTimerIds = [];
  }

  private scheduleChordCycle() {
    this.clearTimers();
    if (!this.isPlaying) return;

    const chord = AMBIENT_CHORDS[this.chordIndex % AMBIENT_CHORDS.length];
    this.chordIndex = (this.chordIndex + 1) % AMBIENT_CHORDS.length;

    this.triggerPadChord(chord.pad, CHORD_INTERVAL_MS / 1000);

    // Trigger 3 delicate felt-piano notes softly spaced across the chord bar
    const noteOffsets = [650, 2550, 4850];
    noteOffsets.forEach((delayMs, idx) => {
      const id = window.setTimeout(() => {
        if (!this.isPlaying) return;
        const freq = chord.arp[(idx + this.chordIndex) % chord.arp.length];
        this.triggerFeltPianoNote(freq, 0.13 + (idx === 1 ? 0.03 : 0));
      }, delayMs);
      this.arpTimerIds.push(id);
    });

    this.chordTimerId = window.setTimeout(() => {
      this.scheduleChordCycle();
    }, CHORD_INTERVAL_MS);
  }

  private triggerPadChord(frequencies: readonly number[], durationSec: number) {
    if (!this.ctx || !this.padBus) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const perVoiceGain = 0.24 / frequencies.length;

    frequencies.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();

      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      // Subtle warm organic detune (+/- 3 cents)
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((i % 2 === 0 ? 1 : -1) * 3.5, now);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(perVoiceGain, now + 2.2);
      env.gain.setValueAtTime(perVoiceGain * 0.92, now + durationSec - 1.4);
      env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec + 1.6);

      osc.connect(env);
      env.connect(this.padBus!);

      osc.start(now);
      osc.stop(now + durationSec + 1.75);
    });
  }

  private triggerFeltPianoNote(freq: number, peakGain: number) {
    if (!this.ctx || !this.pianoBus) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Fundamental + soft warm overtone for felt-piano timbre
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const env = ctx.createGain();
    const overtoneGain = ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);

    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, now);
    overtoneGain.gain.setValueAtTime(0.18, now);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peakGain, now + 0.045);
    env.gain.exponentialRampToValueAtTime(peakGain * 0.35, now + 1.1);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 3.8);

    osc1.connect(env);
    osc2.connect(overtoneGain);
    overtoneGain.connect(env);
    env.connect(this.pianoBus);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 4.0);
    osc2.stop(now + 4.0);
  }

  public dispose() {
    this.stop();
    if (this.customAudioEl) {
      this.customAudioEl.pause();
      this.customAudioEl.src = '';
      this.customAudioEl = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
      this.padBus = null;
      this.pianoBus = null;
      this.noiseBuffer = null;
    }
  }
}
