/**
 * 100% procedural Web Audio API sound & seamless Sci-Fi music synthesizer.
 * Zero external MP3/WAV files or 404 requests. Desktop & mobile compatible.
 */

const AUDIO_SETTINGS_KEY = 'orion9_audio_settings_v1';

export interface AudioSettings {
  muted: boolean;
  musicEnabled: boolean;
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
}

function clamp01(val: number): number {
  return Math.min(1, Math.max(0, Number.isFinite(val) ? val : 0.7));
}

function loadAudioSettings(): AudioSettings {
  const defaults: AudioSettings = {
    muted: false,
    musicEnabled: true,
    musicVolume: 0.55,
    sfxVolume: 0.75,
  };
  try {
    const raw = window.localStorage.getItem(AUDIO_SETTINGS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AudioSettings>;
    return {
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : defaults.muted,
      musicEnabled: typeof parsed.musicEnabled === 'boolean' ? parsed.musicEnabled : defaults.musicEnabled,
      musicVolume: typeof parsed.musicVolume === 'number' ? clamp01(parsed.musicVolume) : defaults.musicVolume,
      sfxVolume: typeof parsed.sfxVolume === 'number' ? clamp01(parsed.sfxVolume) : defaults.sfxVolume,
    };
  } catch {
    return defaults;
  }
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private musicBusGain: GainNode | null = null;
  private sfxBusGain: GainNode | null = null;

  // Seamless Background Sci-Fi Music Loop (Singleton Source)
  private musicBuffer: AudioBuffer | null = null;
  private musicSource: AudioBufferSourceNode | null = null;

  // Continuous Procedural Soundscapes
  private engineOsc: OscillatorNode | null = null;
  private engineHarmOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;

  private laserOsc: OscillatorNode | null = null;
  private laserSubOsc: OscillatorNode | null = null;
  private laserGain: GainNode | null = null;

  private droneHumOsc: OscillatorNode | null = null;
  private droneHumSubOsc: OscillatorNode | null = null;
  private droneHumGain: GainNode | null = null;

  private smelterHumOsc: OscillatorNode | null = null;
  private smelterHumGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;

  private settings: AudioSettings;
  private initialized = false;
  private unlocking = false;
  private disposed = false;
  private readonly onVisibilityBound: () => void;

  constructor() {
    this.settings = loadAudioSettings();

    this.onVisibilityBound = () => {
      if (!this.ctx || this.disposed) return;
      if (document.hidden) {
        if (this.ctx.state === 'running') {
          void this.ctx.suspend();
        }
      } else if (this.initialized && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    };
    document.addEventListener('visibilitychange', this.onVisibilityBound);
  }

  private persistSettings(): void {
    try {
      window.localStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify(this.settings));
    } catch {
      // Ignore storage quota errors
    }
  }

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  public isMuted(): boolean {
    return this.settings.muted;
  }

  public isMusicEnabled(): boolean {
    return this.settings.musicEnabled;
  }

  public getMusicVolume(): number {
    return this.settings.musicVolume;
  }

  public getSfxVolume(): number {
    return this.settings.sfxVolume;
  }

  public setMuted(muted: boolean): void {
    this.settings.muted = muted;
    this.persistSettings();
    this.applyGainTargets();
  }

  public toggleMute(): boolean {
    this.setMuted(!this.settings.muted);
    return this.settings.muted;
  }

  public setMusicEnabled(enabled: boolean): void {
    this.settings.musicEnabled = enabled;
    this.persistSettings();
    if (this.initialized) {
      if (enabled) {
        this.ensureMusicStarted();
      } else {
        this.stopMusicLoop();
      }
    }
    this.applyGainTargets();
  }

  public toggleMusic(): boolean {
    this.setMusicEnabled(!this.settings.musicEnabled);
    return this.settings.musicEnabled;
  }

  public setMusicVolume(volume: number): void {
    this.settings.musicVolume = clamp01(volume);
    this.persistSettings();
    this.applyGainTargets();
  }

  public setSfxVolume(volume: number): void {
    this.settings.sfxVolume = clamp01(volume);
    this.persistSettings();
    this.applyGainTargets();
  }

  private applyGainTargets(): void {
    if (!this.ctx || !this.masterGain || !this.musicBusGain || !this.sfxBusGain) return;
    const now = this.ctx.currentTime;
    const masterTarget = this.settings.muted ? 0 : 0.72;
    const musicTarget = this.settings.musicEnabled ? this.settings.musicVolume * 0.42 : 0;
    const sfxTarget = this.settings.sfxVolume * 0.55;

    this.masterGain.gain.setTargetAtTime(masterTarget, now, 0.04);
    this.musicBusGain.gain.setTargetAtTime(musicTarget, now, 0.06);
    this.sfxBusGain.gain.setTargetAtTime(sfxTarget, now, 0.04);
  }

  public unlock(): void {
    if (this.disposed) return;
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended' && !document.hidden) {
        void this.ctx.resume().then(() => {
          if (this.settings.musicEnabled) {
            this.ensureMusicStarted();
          }
        });
      } else if (this.settings.musicEnabled && !this.musicSource) {
        this.ensureMusicStarted();
      }
      return;
    }

    if (this.unlocking) return;
    this.unlocking = true;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      this.unlocking = false;
      return;
    }

    try {
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.005;
      this.compressor.release.value = 0.18;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.settings.muted ? 0 : 0.72;

      this.musicBusGain = this.ctx.createGain();
      this.musicBusGain.gain.value = this.settings.musicEnabled ? this.settings.musicVolume * 0.42 : 0;

      this.sfxBusGain = this.ctx.createGain();
      this.sfxBusGain.gain.value = this.settings.sfxVolume * 0.55;

      this.musicBusGain.connect(this.masterGain);
      this.sfxBusGain.connect(this.masterGain);
      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      this.setupContinuousLoops(this.ctx);

      this.initialized = true;
      this.unlocking = false;

      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (this.settings.musicEnabled) {
        this.ensureMusicStarted();
      }
    } catch {
      this.unlocking = false;
    }
  }

  private setupContinuousLoops(ctx: AudioContext): void {
    if (!this.sfxBusGain) return;

    // 1. Rover Electric Drive & Harmonic Motor Whine
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'triangle';
    this.engineOsc.frequency.value = 46;

    this.engineHarmOsc = ctx.createOscillator();
    this.engineHarmOsc.type = 'sine';
    this.engineHarmOsc.frequency.value = 92;

    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 260;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineOsc.connect(engineFilter);
    this.engineHarmOsc.connect(engineFilter);
    engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.sfxBusGain);
    this.engineOsc.start();
    this.engineHarmOsc.start();

    // 2. Mining Plasma Drill Dual-Oscillator
    this.laserOsc = ctx.createOscillator();
    this.laserOsc.type = 'sawtooth';
    this.laserOsc.frequency.value = 148;

    this.laserSubOsc = ctx.createOscillator();
    this.laserSubOsc.type = 'sine';
    this.laserSubOsc.frequency.value = 296;

    const laserFilter = ctx.createBiquadFilter();
    laserFilter.type = 'bandpass';
    laserFilter.frequency.value = 460;
    laserFilter.Q.value = 2.4;

    this.laserGain = ctx.createGain();
    this.laserGain.gain.value = 0;

    this.laserOsc.connect(laserFilter);
    this.laserSubOsc.connect(laserFilter);
    laserFilter.connect(this.laserGain);
    this.laserGain.connect(this.sfxBusGain);
    this.laserOsc.start();
    this.laserSubOsc.start();

    // 3. Autonomous Escort Drone Quad-Rotor Hover Hum
    this.droneHumOsc = ctx.createOscillator();
    this.droneHumOsc.type = 'sine';
    this.droneHumOsc.frequency.value = 112;

    this.droneHumSubOsc = ctx.createOscillator();
    this.droneHumSubOsc.type = 'triangle';
    this.droneHumSubOsc.frequency.value = 168;

    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 340;

    this.droneHumGain = ctx.createGain();
    this.droneHumGain.gain.value = 0;

    this.droneHumOsc.connect(droneFilter);
    this.droneHumSubOsc.connect(droneFilter);
    droneFilter.connect(this.droneHumGain);
    this.droneHumGain.connect(this.sfxBusGain);
    this.droneHumOsc.start();
    this.droneHumSubOsc.start();

    // 4. Base Industrial Refinery Smelter Rumble
    this.smelterHumOsc = ctx.createOscillator();
    this.smelterHumOsc.type = 'sawtooth';
    this.smelterHumOsc.frequency.value = 56;

    const smelterFilter = ctx.createBiquadFilter();
    smelterFilter.type = 'lowpass';
    smelterFilter.frequency.value = 135;

    this.smelterHumGain = ctx.createGain();
    this.smelterHumGain.gain.value = 0;

    this.smelterHumOsc.connect(smelterFilter);
    smelterFilter.connect(this.smelterHumGain);
    this.smelterHumGain.connect(this.sfxBusGain);
    this.smelterHumOsc.start();
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 1.5);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.08 * white) / 1.08;
      data[i] = lastOut * 2.5;
    }
    return buffer;
  }

  /**
   * Generates a 24-second mathematically phase-wrapped stereo Sci-Fi synth composition.
   * Because every harmonic, arpeggio echo, and cosmic breeze wraps seamlessly modulo 24s,
   * looping AudioBufferSourceNode produces zero clicks, zero seams, and zero overlap.
   */
  private createSeamlessMusicBuffer(ctx: AudioContext): AudioBuffer {
    const durationSec = 24;
    const sr = ctx.sampleRate;
    const totalSamples = Math.floor(sr * durationSec);
    const buffer = ctx.createBuffer(2, totalSamples, sr);
    const left = buffer.getChannelData(0);
    const right = buffer.getChannelData(1);

    // 4 atmospheric D-Dorian Space-Synth chord bars (6s each)
    const bars = [
      { bass: 73.416, notes: [146.83, 220.0, 261.63, 329.63] }, // Dm9
      { bass: 58.27, notes: [116.54, 174.61, 220.0, 293.66] }, // Bbmaj7
      { bass: 97.999, notes: [196.0, 233.08, 293.66, 392.0] }, // Gm7
      { bass: 55.0, notes: [110.0, 164.81, 220.0, 261.63] }, // Am7/A
    ];

    const barDur = 6.0;
    const arpOrder = [0, 2, 1, 3];
    const arpDelaySamples = Math.floor(0.375 * sr);

    // Phase 1: Deep Sub-Bass & Warm Detuned Poly-Synth Pad
    for (let i = 0; i < totalSamples; i++) {
      const t = i / sr;
      const barIdx = Math.min(3, Math.floor(t / barDur));
      const localT = t - barIdx * barDur;
      const bar = bars[barIdx];

      // Smooth crossfade envelope at bar boundaries (zero abrupt transients)
      const fadeIn = Math.min(1, localT / 1.15);
      const fadeOut = Math.min(1, (barDur - localT) / 1.15);
      const barEnv = Math.sin(Math.min(fadeIn, fadeOut) * (Math.PI * 0.5));

      // Warm sub-bass with slow breathing modulation
      const subFreq = bar.bass;
      const sub =
        Math.sin(2 * Math.PI * subFreq * t) * 0.24 +
        Math.sin(2 * Math.PI * subFreq * 2 * t) * 0.06;

      // Detuned stereo chord pad
      let padL = 0;
      let padR = 0;
      for (let n = 0; n < bar.notes.length; n++) {
        const f = bar.notes[n];
        // Slight L/R detune and shimmer
        const drift = Math.sin(2 * Math.PI * (1 / durationSec) * t + n * 1.3) * 0.35;
        const waveL = Math.sin(2 * Math.PI * (f - 0.22 + drift) * t);
        const waveR = Math.sin(2 * Math.PI * (f + 0.22 - drift) * t);
        const harmonic = Math.sin(2 * Math.PI * f * 2 * t) * 0.16;
        const amp = 0.072 / (1 + n * 0.15);
        padL += (waveL + harmonic) * amp;
        padR += (waveR + harmonic) * amp;
      }

      // Phase-locked cosmic solar wind shimmer (exact integer cycles in 24s)
      const windMod = 0.5 + 0.5 * Math.sin(2 * Math.PI * (2 / durationSec) * t);
      const shimmerL = Math.sin(2 * Math.PI * 587.33 * t) * 0.012 * windMod;
      const shimmerR = Math.sin(2 * Math.PI * 587.33 * t + 0.9) * 0.012 * windMod;

      left[i] = (sub * 0.85 + padL) * barEnv + shimmerL;
      right[i] = (sub * 0.85 + padR) * barEnv + shimmerR;
    }

    // Phase 2: Crystalline Sci-Fi Arpeggio Plucks + Circular Ping-Pong Delay (Wraps seamlessly modulo 24s!)
    const stepDur = 1.5; // 16 plucks across 24s
    const totalSteps = Math.floor(durationSec / stepDur);
    const pluckLen = Math.floor(1.8 * sr);

    for (let s = 0; s < totalSteps; s++) {
      const startTime = s * stepDur;
      const barIdx = Math.min(3, Math.floor(startTime / barDur));
      const bar = bars[barIdx];
      const noteIdx = arpOrder[s % arpOrder.length];
      const freq = bar.notes[noteIdx] * (s % 4 === 3 ? 2 : 1);
      const pan = (s % 2 === 0 ? -0.35 : 0.35);
      const gainL = 0.5 - pan * 0.5;
      const gainR = 0.5 + pan * 0.5;
      const startSample = Math.floor(startTime * sr);

      for (let k = 0; k < pluckLen; k++) {
        const dt = k / sr;
        const env = (1 - Math.exp(-dt * 95)) * Math.exp(-dt * 3.1);
        const tone =
          (Math.sin(2 * Math.PI * freq * dt) * 0.72 +
            Math.sin(2 * Math.PI * freq * 2.0 * dt) * 0.2 +
            Math.sin(2 * Math.PI * freq * 3.0 * dt) * 0.08) *
          env *
          0.085;

        const idx0 = (startSample + k) % totalSamples;
        left[idx0] += tone * gainL;
        right[idx0] += tone * gainR;

        // First circular ping-pong echo
        const idx1 = (startSample + k + arpDelaySamples) % totalSamples;
        left[idx1] += tone * gainR * 0.38;
        right[idx1] += tone * gainL * 0.38;

        // Second circular echo
        const idx2 = (startSample + k + arpDelaySamples * 2) % totalSamples;
        left[idx2] += tone * gainL * 0.16;
        right[idx2] += tone * gainR * 0.16;
      }
    }

    // Soft peak limiter across buffer to guarantee headroom
    for (let i = 0; i < totalSamples; i++) {
      left[i] = Math.tanh(left[i]);
      right[i] = Math.tanh(right[i]);
    }

    return buffer;
  }

  private ensureMusicStarted(): void {
    if (!this.ctx || !this.musicBusGain || this.disposed || !this.settings.musicEnabled) return;
    // Strict singleton guard: never allow duplicate simultaneous background tracks
    if (this.musicSource) return;

    if (!this.musicBuffer) {
      this.musicBuffer = this.createSeamlessMusicBuffer(this.ctx);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = this.musicBuffer;
    src.loop = true;
    src.loopStart = 0;
    src.loopEnd = this.musicBuffer.duration;
    src.connect(this.musicBusGain);
    src.onended = () => {
      if (this.musicSource === src) {
        this.musicSource = null;
      }
    };
    src.start(0);
    this.musicSource = src;
  }

  private stopMusicLoop(): void {
    if (!this.musicSource) return;
    try {
      this.musicSource.onended = null;
      this.musicSource.stop();
      this.musicSource.disconnect();
    } catch {
      // Ignore already stopped
    }
    this.musicSource = null;
  }

  public updateContinuous(
    speedRatio: number,
    isBoosting: boolean,
    isMining: boolean,
    activeDroneCount = 0,
    refineryActive = false,
    distToBase = 50,
    refineryTurboActive = false,
  ): void {
    if (!this.ctx || !this.initialized) return;
    const now = this.ctx.currentTime;

    // 1. Rover motor & boost resonance
    if (this.engineOsc && this.engineHarmOsc && this.engineGain) {
      const clampedSpeed = Math.min(1.5, Math.max(0, speedRatio));
      const targetFreq = 44 + clampedSpeed * 64 + (isBoosting ? 32 : 0);
      const targetEngineVol =
        clampedSpeed > 0.03 ? 0.05 + clampedSpeed * 0.065 + (isBoosting ? 0.05 : 0) : 0.01;

      this.engineOsc.frequency.setTargetAtTime(targetFreq, now, 0.08);
      this.engineHarmOsc.frequency.setTargetAtTime(targetFreq * 2.02, now, 0.08);
      this.engineGain.gain.setTargetAtTime(targetEngineVol, now, 0.08);
    }

    // 2. Active Mining Plasma Beam
    if (this.laserOsc && this.laserSubOsc && this.laserGain) {
      const targetLaserVol = isMining ? 0.11 : 0.0;
      const jitter = isMining ? Math.sin(now * 28) * 16 : 0;
      this.laserOsc.frequency.setTargetAtTime(148 + jitter, now, 0.04);
      this.laserSubOsc.frequency.setTargetAtTime(296 - jitter * 0.5, now, 0.04);
      this.laserGain.gain.setTargetAtTime(targetLaserVol, now, 0.05);
    }

    // 3. Autonomous Drones Hover Thruster Chorus
    if (this.droneHumOsc && this.droneHumSubOsc && this.droneHumGain) {
      const hasDrones = activeDroneCount > 0;
      const droneVol = hasDrones ? Math.min(0.055, 0.016 + activeDroneCount * 0.009) : 0;
      const dronePitch = 108 + Math.sin(now * 2.4) * 5 + Math.min(1, speedRatio) * 18;
      this.droneHumOsc.frequency.setTargetAtTime(dronePitch, now, 0.1);
      this.droneHumSubOsc.frequency.setTargetAtTime(dronePitch * 1.5, now, 0.1);
      this.droneHumGain.gain.setTargetAtTime(droneVol, now, 0.12);
    }

    // 4. Industrial Refinery Smelter Proximity Hum
    if (this.smelterHumOsc && this.smelterHumGain) {
      const proximity = Math.max(0, 1 - distToBase / 42);
      const smelterVol = refineryActive
        ? (refineryTurboActive ? 0.085 : 0.048) * (0.3 + proximity * 0.7)
        : proximity * 0.018;
      const smelterFreq = refineryTurboActive ? 74 + Math.sin(now * 8) * 4 : 56;
      this.smelterHumOsc.frequency.setTargetAtTime(smelterFreq, now, 0.1);
      this.smelterHumGain.gain.setTargetAtTime(smelterVol, now, 0.15);
    }
  }

  // --- Gameplay & Industrial SFX ---

  public playBoostEngage(): void {
    this.playNoiseBurst(0.24, 900, 0.14);
    this.playTone(110, 260, 0.22, 'sawtooth', 0.11);
  }

  public playOrePickup(): void {
    this.playTone(587.33, 880, 0.09, 'sine', 0.14);
  }

  public playNodeBreak(isRare = false): void {
    this.playNoiseBurst(0.18, 420, 0.18);
    this.playTone(300, 110, 0.24, 'triangle', 0.22);
    window.setTimeout(() => this.playTone(659.25, 987.77, 0.14, 'sine', 0.16), 45);
    if (isRare) {
      window.setTimeout(() => this.playTone(987.77, 1480, 0.22, 'sine', 0.16), 110);
    }
  }

  public playDroneDispatch(): void {
    this.playTone(740, 1046.5, 0.07, 'sine', 0.08);
  }

  public playDroneDeliver(): void {
    this.playTone(493.88, 659.25, 0.09, 'triangle', 0.1);
    window.setTimeout(() => this.playTone(659.25, 987.77, 0.11, 'sine', 0.09), 65);
  }

  public playDockStateChange(docked: boolean): void {
    if (docked) {
      this.playNoiseBurst(0.16, 600, 0.12);
      this.playTone(140, 220, 0.15, 'triangle', 0.15);
    } else {
      this.playTone(220, 140, 0.12, 'triangle', 0.1);
    }
  }

  public playRefineryDeposit(): void {
    this.playTone(440, 659.25, 0.12, 'sine', 0.14);
    window.setTimeout(() => this.playTone(659.25, 880, 0.14, 'sine', 0.12), 75);
  }

  public playCreditEarned(): void {
    this.playTone(783.99, 1046.5, 0.08, 'sine', 0.085);
  }

  public playTurboSmelt(): void {
    this.playNoiseBurst(0.32, 1200, 0.16);
    this.playTone(165, 440, 0.28, 'sawtooth', 0.13);
    window.setTimeout(() => this.playTone(440, 659.25, 0.22, 'triangle', 0.16), 120);
  }

  // --- UI & Economy SFX ---

  public playUiClick(): void {
    this.playTone(620, 480, 0.045, 'sine', 0.08);
  }

  public playUpgradeBuy(): void {
    this.playTone(392, 523.25, 0.11, 'triangle', 0.18);
    window.setTimeout(() => this.playTone(523.25, 783.99, 0.16, 'triangle', 0.18), 85);
    window.setTimeout(() => this.playTone(783.99, 1046.5, 0.18, 'sine', 0.13), 165);
  }

  public playError(): void {
    this.playTone(185, 130, 0.12, 'sawtooth', 0.11);
    window.setTimeout(() => this.playTone(150, 110, 0.14, 'sawtooth', 0.1), 100);
  }

  private playTone(
    startFreq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
  ): void {
    if (!this.ctx || !this.sfxBusGain || this.settings.muted || this.disposed) return;
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.sfxBusGain);

    osc.start(now);
    osc.stop(now + duration + 0.025);
  }

  private playNoiseBurst(duration: number, filterFreq: number, volume: number): void {
    if (!this.ctx || !this.sfxBusGain || !this.noiseBuffer || this.settings.muted || this.disposed) return;
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.value = 1.1;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBusGain);

    src.start(now);
    src.stop(now + duration + 0.02);
  }

  public dispose(): void {
    this.disposed = true;
    document.removeEventListener('visibilitychange', this.onVisibilityBound);
    this.stopMusicLoop();
    try {
      this.engineOsc?.stop();
      this.engineHarmOsc?.stop();
      this.laserOsc?.stop();
      this.laserSubOsc?.stop();
      this.droneHumOsc?.stop();
      this.droneHumSubOsc?.stop();
      this.smelterHumOsc?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore close errors
    }
    this.ctx = null;
    this.musicBuffer = null;
    this.noiseBuffer = null;
    this.initialized = false;
  }
}
