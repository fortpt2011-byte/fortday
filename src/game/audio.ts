import type { BuildMaterialType, MusicTrackDef, WeaponCategory, WeatherType } from './types';
import type { FootstepSurface } from './nextGen';

export interface AmbientContext {
  screen: 'title' | 'playing' | 'gameover';
  biome: string;
  weather: WeatherType;
  nearWater: boolean;
  inStorm: boolean;
  speed: number;
}

export class FortdayAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private volume = 0.55;
  private musicVolume = 0.42;
  private sfxVolume = 0.85;
  private ambientVolume = 0.52;
  private uiVolume = 0.65;
  private muted = false;

  // Procedural Web Audio Lobby Music loop
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private musicStep = 0;
  private activeTrack: MusicTrackDef | null = null;
  private musicPlaying = false;

  // Dynamic ambient soundscape timers
  private windPulseTimer = 0.4;
  private waterPulseTimer = 1.1;
  private rainPulseTimer = 0.15;
  private stormHumTimer = 0.6;

  setConfig(
    volume: number,
    muted: boolean,
    musicVolume?: number,
    sfxVolume?: number,
    ambientVolume?: number,
    uiVolume?: number,
  ): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.muted = muted;
    if (musicVolume !== undefined) this.musicVolume = Math.max(0, Math.min(1, musicVolume));
    if (sfxVolume !== undefined) this.sfxVolume = Math.max(0, Math.min(1, sfxVolume));
    if (ambientVolume !== undefined) this.ambientVolume = Math.max(0, Math.min(1, ambientVolume));
    if (uiVolume !== undefined) this.uiVolume = Math.max(0, Math.min(1, uiVolume));
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 1.4;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  private ready(): AudioContext | null {
    if (this.muted || this.volume <= 0.01) return null;
    if (!this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  private sfxGain(): number {
    return this.volume * this.sfxVolume;
  }

  private ambientGain(): number {
    return this.volume * this.ambientVolume;
  }

  private uiGain(): number {
    return this.volume * this.uiVolume;
  }

  private jitter(): number {
    return 0.92 + Math.random() * 0.16;
  }

  private connectWithPan(node: AudioNode, ctx: AudioContext, pan = 0): void {
    if (Math.abs(pan) > 0.02 && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.92, Math.min(0.92, pan));
      node.connect(panner);
      panner.connect(ctx.destination);
    } else {
      node.connect(ctx.destination);
    }
  }

  private playNoise(
    duration: number,
    filterFreq: number,
    q: number,
    gainPeak: number,
    type: BiquadFilterType = 'bandpass',
    pan = 0,
    channel: 'sfx' | 'ambient' | 'ui' = 'sfx',
    attack = 0.004,
  ): void {
    const ctx = this.ready();
    const gScale = channel === 'ambient' ? this.ambientGain() : channel === 'ui' ? this.uiGain() : this.sfxGain();
    if (!ctx || !this.noiseBuffer || gScale <= 0.005) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = duration > 1.25;

    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(Math.max(40, filterFreq * this.jitter()), now);
    filter.Q.value = q;

    const peak = Math.max(0.001, gainPeak * gScale);
    const gain = ctx.createGain();
    if (attack > 0.01) {
      gain.gain.setValueAtTime(0.0005, now);
      gain.gain.linearRampToValueAtTime(peak, now + Math.min(attack, duration * 0.45));
      gain.gain.exponentialRampToValueAtTime(0.0006, now + duration);
    } else {
      gain.gain.setValueAtTime(peak, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    }

    src.connect(filter);
    filter.connect(gain);
    this.connectWithPan(gain, ctx, pan);
    src.start(now);
    src.stop(now + duration);
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    gainPeak: number,
    wave: OscillatorType = 'triangle',
    delay = 0,
    isMusic = false,
    pan = 0,
    channel?: 'sfx' | 'ambient' | 'ui',
  ): void {
    const ctx = this.ready();
    const gScale = isMusic
      ? this.volume * this.musicVolume
      : channel === 'ambient'
        ? this.ambientGain()
        : channel === 'ui'
          ? this.uiGain()
          : this.sfxGain();
    if (!ctx || gScale <= 0.005) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.001, gainPeak * gScale), now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(gain);
    this.connectWithPan(gain, ctx, pan);
    osc.start(now);
    osc.stop(now + duration);
  }

  /** Lightweight dynamic ambient soundscape pulses (wind, ocean, rain, storm edge). */
  updateAmbient(dt: number, ambient: AmbientContext): void {
    if (!this.ready() || this.ambientGain() <= 0.01) return;
    const clampedDt = Math.min(0.1, dt);

    // Gentle wind / high-speed rush
    this.windPulseTimer -= clampedDt;
    if (this.windPulseTimer <= 0) {
      const gustBoost = ambient.weather === 'storm' ? 2.1 : ambient.weather === 'rain' || ambient.weather === 'snow' ? 1.45 : 1;
      const speedBoost = Math.min(1.8, ambient.speed * 0.055);
      const lobbyScale = ambient.screen === 'title' ? 0.55 : 1;
      const baseFreq = ambient.biome === 'snow' ? 480 : ambient.biome === 'forest' ? 620 : 380;
      this.playNoise(
        1.55,
        baseFreq + speedBoost * 240,
        0.9,
        0.024 * gustBoost * (1 + speedBoost * 0.65) * lobbyScale,
        'bandpass',
        (Math.random() - 0.5) * 0.45,
        'ambient',
        0.48,
      );
      // Soft forest bird chirp occasionally in clear forest daylight
      if (ambient.biome === 'forest' && ambient.weather === 'clear' && ambient.screen === 'playing' && Math.random() < 0.24) {
        const pan = (Math.random() - 0.5) * 1.1;
        this.playTone(2280, 2940, 0.09, 0.018, 'sine', 0.1, false, pan, 'ambient');
        this.playTone(2680, 2120, 0.11, 0.015, 'sine', 0.22, false, pan, 'ambient');
      }
      this.windPulseTimer = ambient.weather === 'storm' ? 1.05 : 1.7 + Math.random() * 1.1;
    }

    // Coastal ocean waves
    if (ambient.nearWater || ambient.biome === 'beach') {
      this.waterPulseTimer -= clampedDt;
      if (this.waterPulseTimer <= 0) {
        const lobbyScale = ambient.screen === 'title' ? 0.45 : 1;
        this.playNoise(1.8, 290, 0.55, 0.036 * lobbyScale, 'lowpass', (Math.random() - 0.5) * 0.5, 'ambient', 0.62);
        this.waterPulseTimer = 2.1 + Math.random() * 1.2;
      }
    }

    // Rain / storm patter
    if (ambient.weather === 'rain' || ambient.weather === 'storm') {
      this.rainPulseTimer -= clampedDt;
      if (this.rainPulseTimer <= 0) {
        const level = ambient.weather === 'storm' ? 0.045 : 0.028;
        this.playNoise(0.55, 2900, 0.65, level, 'highpass', (Math.random() - 0.5) * 0.35, 'ambient', 0.12);
        this.rainPulseTimer = 0.36;
      }
    }

    // Inside storm electric hum
    if (ambient.inStorm && ambient.screen === 'playing') {
      this.stormHumTimer -= clampedDt;
      if (this.stormHumTimer <= 0) {
        this.playTone(96, 72, 0.72, 0.042, 'sawtooth', 0, false, 0, 'ambient');
        this.playNoise(0.6, 520, 1.4, 0.038, 'bandpass', 0, 'ambient', 0.16);
        this.stormHumTimer = 0.78;
      }
    }
  }

  startLobbyMusic(track: MusicTrackDef): void {
    this.unlock();
    this.activeTrack = track;
    this.musicPlaying = true;
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    const stepMs = Math.max(120, Math.round((60000 / track.bpm) / 2));
    const arpPattern = [0, 2, 4, 2, 1, 3, 4, 3, 0, 4, 2, 1, 3, 2, 4, 5];
    this.musicTimer = setInterval(() => {
      if (!this.musicPlaying || !this.activeTrack) return;
      const scale = this.activeTrack.scale;
      if (!scale.length) return;
      const s = this.musicStep++;
      const note = scale[arpPattern[s % arpPattern.length] % scale.length];
      // Warm synth arpeggio pulse
      this.playTone(note, note, (stepMs / 1000) * 1.45, 0.075, 'triangle', 0, true);
      // Deep bass on downbeats
      if (s % 4 === 0) {
        const root = scale[Math.floor(s / 8) % Math.min(4, scale.length)] * 0.5;
        this.playTone(root, root * 0.99, (stepMs / 1000) * 3.6, 0.11, 'sine', 0, true);
      }
      // Subtle shimmer accent
      if (s % 8 === 4) {
        this.playTone(note * 2, note * 2, 0.28, 0.032, 'sine', 0, true);
      }
    }, stepMs);
  }

  stopLobbyMusic(): void {
    this.musicPlaying = false;
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  isMusicPlaying(): boolean {
    return this.musicPlaying;
  }

  playShot(category: WeaponCategory, distAtten = 1, pan = 0): void {
    const a = Math.max(0.06, Math.min(1, distAtten));
    const j = this.jitter();
    switch (category) {
      case 'ar':
        this.playNoise(0.11, 1300, 1.1, 0.24 * a, 'bandpass', pan);
        this.playTone(190 * j, 58, 0.09, 0.22 * a, 'sawtooth', 0, false, pan);
        break;
      case 'burst_ar':
        this.playNoise(0.085, 1650, 1.3, 0.21 * a, 'bandpass', pan);
        this.playTone(255 * j, 82, 0.07, 0.19 * a, 'sawtooth', 0, false, pan);
        this.playTone(620 * j, 240, 0.05, 0.08 * a, 'triangle', 0, false, pan);
        break;
      case 'shotgun':
        this.playNoise(0.24, 650, 0.65, 0.42 * a, 'lowpass', pan);
        this.playTone(130 * j, 34, 0.19, 0.36 * a, 'triangle', 0, false, pan);
        break;
      case 'smg':
        this.playNoise(0.065, 2200, 1.4, 0.16 * a, 'bandpass', pan);
        this.playTone(290 * j, 95, 0.055, 0.14 * a, 'square', 0, false, pan);
        break;
      case 'sniper':
        this.playNoise(0.32, 950, 0.8, 0.45 * a, 'lowpass', pan);
        this.playTone(240 * j, 32, 0.26, 0.38 * a, 'sawtooth', 0, false, pan);
        this.playTone(900 * j, 220, 0.14, 0.12 * a, 'sine', 0, false, pan);
        break;
      case 'pistol':
        this.playNoise(0.08, 1900, 1.2, 0.18 * a, 'bandpass', pan);
        this.playTone(320 * j, 105, 0.07, 0.16 * a, 'triangle', 0, false, pan);
        break;
      case 'explosive':
        this.playNoise(0.28, 420, 0.9, 0.32 * a, 'bandpass', pan);
        this.playTone(160 * j, 75, 0.25, 0.26 * a, 'sawtooth', 0, false, pan);
        break;
      case 'grenade':
        this.playNoise(0.16, 540, 1.1, 0.24 * a, 'lowpass', pan);
        this.playTone(220 * j, 92, 0.14, 0.22 * a, 'triangle', 0, false, pan);
        break;
      case 'seasonal':
        this.playTone(1180 * j, 540, 0.18, 0.18 * a, 'sine', 0, false, pan);
        this.playNoise(0.14, 3600, 1.8, 0.15 * a, 'highpass', pan);
        break;
      case 'special':
        this.playTone(760 * j, 210, 0.16, 0.22 * a, 'sine', 0, false, pan);
        this.playTone(1120 * j, 340, 0.14, 0.14 * a, 'triangle', 0, false, pan);
        this.playNoise(0.1, 3200, 2.5, 0.12 * a, 'bandpass', pan);
        break;
    }
  }

  playExplosion(distAtten = 1, pan = 0): void {
    const a = Math.max(0.08, Math.min(1, distAtten));
    this.playNoise(0.72, 310, 0.45, 0.54 * a, 'lowpass', pan);
    this.playTone(95, 22, 0.58, 0.48 * a, 'sine', 0, false, pan);
    this.playNoise(0.28, 920, 0.9, 0.18 * a, 'bandpass', pan);
  }

  playThunder(distAtten = 0.75, pan = 0): void {
    const a = Math.max(0.12, Math.min(1, distAtten));
    this.playNoise(1.25, 190, 0.5, 0.36 * a, 'lowpass', pan, 'ambient', 0.04);
    this.playTone(68, 28, 0.95, 0.24 * a, 'sawtooth', 0.05, false, pan, 'ambient');
  }

  playFootstep(surface: FootstepSurface, sprinting = false): void {
    const gain = sprinting ? 1.15 : 0.78;
    const j = this.jitter();
    switch (surface) {
      case 'grass':
        this.playNoise(0.055, 840, 1.1, 0.052 * gain, 'bandpass');
        this.playTone(115 * j, 75, 0.04, 0.028 * gain, 'sine');
        break;
      case 'sand':
        this.playNoise(0.075, 1950, 0.75, 0.05 * gain, 'bandpass');
        break;
      case 'snow':
        this.playNoise(0.08, 2850, 1.35, 0.055 * gain, 'highpass');
        this.playTone(180 * j, 120, 0.045, 0.02 * gain, 'triangle');
        break;
      case 'water':
        this.playNoise(0.11, 1250, 0.7, 0.088 * gain, 'bandpass');
        this.playTone(260 * j, 140, 0.06, 0.032 * gain, 'sine');
        break;
      case 'wood':
        this.playTone(165 * j, 96, 0.05, 0.065 * gain, 'triangle');
        this.playNoise(0.04, 720, 1.5, 0.045 * gain, 'bandpass');
        break;
      case 'metal':
        this.playTone(420 * j, 290, 0.065, 0.055 * gain, 'triangle');
        this.playNoise(0.045, 2400, 1.8, 0.05 * gain, 'bandpass');
        break;
      case 'stone':
      default:
        this.playNoise(0.045, 1380, 1.4, 0.058 * gain, 'bandpass');
        this.playTone(195 * j, 110, 0.038, 0.04 * gain, 'square');
        break;
    }
  }

  playReloadStage(stage: 'eject' | 'insert' | 'rack'): void {
    if (stage === 'eject') {
      this.playTone(420, 260, 0.065, 0.095, 'triangle');
      this.playNoise(0.05, 1800, 1.7, 0.075, 'bandpass');
    } else if (stage === 'insert') {
      this.playTone(290, 520, 0.07, 0.11, 'square');
      this.playNoise(0.055, 1400, 1.5, 0.08, 'bandpass');
    } else {
      this.playTone(540, 760, 0.055, 0.12, 'triangle');
      this.playTone(760, 620, 0.055, 0.09, 'sine', 0.045);
      this.playNoise(0.06, 2600, 2.0, 0.09, 'highpass');
    }
  }

  playWeaponSwap(): void {
    this.playNoise(0.055, 1650, 1.6, 0.065, 'bandpass');
    this.playTone(320, 470, 0.05, 0.065, 'triangle');
  }

  playInspect(): void {
    this.playTone(580, 840, 0.07, 0.06, 'sine');
    this.playNoise(0.08, 2200, 1.4, 0.05, 'bandpass');
  }

  playCollapse(count = 1): void {
    const scale = Math.min(1.4, 0.75 + count * 0.14);
    this.playNoise(0.45, 360, 0.6, 0.28 * scale, 'lowpass');
    this.playTone(135, 38, 0.36, 0.22 * scale, 'sawtooth');
    this.playNoise(0.24, 980, 1.1, 0.14 * scale, 'bandpass');
  }

  playEventMusicCue(): void {
    const notes = [392, 494, 587, 784, 988];
    notes.forEach((n, i) => this.playTone(n, n * 1.008, 0.35, 0.12, 'triangle', i * 0.08, true));
  }

  playPickaxeSwing(): void {
    this.playNoise(0.1, 1100, 1.8, 0.11, 'bandpass');
  }

  playHarvest(mat: BuildMaterialType): void {
    const j = this.jitter();
    if (mat === 'wood') {
      this.playTone(190 * j, 110, 0.09, 0.2, 'triangle');
      this.playNoise(0.07, 900, 1.5, 0.14);
    } else if (mat === 'stone') {
      this.playTone(310 * j, 170, 0.08, 0.18, 'square');
      this.playNoise(0.09, 1700, 1.1, 0.16);
    } else {
      this.playTone(640 * j, 420, 0.14, 0.18, 'sine');
      this.playTone(980 * j, 710, 0.1, 0.09, 'triangle');
    }
  }

  playHitmarker(kind: 'body' | 'shield' | 'head' | 'kill'): void {
    if (kind === 'body') {
      this.playTone(880 * this.jitter(), 620, 0.045, 0.14, 'triangle');
    } else if (kind === 'shield') {
      this.playTone(1240, 760, 0.09, 0.16, 'sine');
      this.playNoise(0.09, 4200, 1.6, 0.14, 'highpass');
    } else if (kind === 'head') {
      this.playTone(1480, 1980, 0.09, 0.2, 'sine');
      this.playTone(980, 1480, 0.07, 0.12, 'triangle');
    } else {
      this.playTone(620, 930, 0.08, 0.2, 'triangle');
      this.playTone(930, 1390, 0.14, 0.22, 'sine', 0.06);
    }
  }

  playBuildPlace(mat: BuildMaterialType): void {
    const base = mat === 'wood' ? 240 : mat === 'stone' ? 180 : 410;
    this.playTone(base, base * 1.45, 0.075, 0.16, 'triangle');
    this.playNoise(0.06, base * 4, 1.2, 0.1);
  }

  playBuildEdit(): void {
    this.playTone(520, 780, 0.06, 0.12, 'sine');
  }

  playBuildBreak(): void {
    this.playNoise(0.22, 620, 0.8, 0.24, 'lowpass');
    this.playTone(140, 52, 0.18, 0.2, 'sawtooth');
  }

  playJump(): void {
    this.playTone(190 * this.jitter(), 340, 0.09, 0.1, 'sine');
  }

  playLaunchPad(): void {
    this.playTone(180, 780, 0.34, 0.22, 'sine');
    this.playNoise(0.28, 1200, 0.7, 0.16, 'bandpass');
  }

  playLand(): void {
    this.playNoise(0.09, 280, 0.7, 0.14, 'lowpass');
  }

  playSlide(): void {
    this.playNoise(0.28, 720, 0.9, 0.14, 'bandpass');
  }

  playPickup(): void {
    this.playTone(540, 810, 0.08, 0.13, 'sine');
  }

  playReload(): void {
    this.playTone(340, 480, 0.06, 0.1, 'square');
    this.playTone(520, 660, 0.07, 0.11, 'triangle', 0.12);
  }

  playChestOpen(): void {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, i) => this.playTone(n, n * 1.01, 0.22, 0.14, 'sine', i * 0.055));
  }

  playUpgrade(): void {
    const notes = [440, 554, 659, 880, 1108];
    notes.forEach((n, i) => this.playTone(n, n * 1.02, 0.18, 0.15, 'triangle', i * 0.05));
  }

  playVaultOpen(): void {
    this.playNoise(0.55, 220, 0.6, 0.28, 'lowpass');
    this.playTone(120, 62, 0.5, 0.24, 'sawtooth');
    this.playTone(523, 784, 0.35, 0.15, 'sine', 0.25);
  }

  playDronePing(): void {
    this.playTone(1120, 1680, 0.16, 0.16, 'sine');
    this.playTone(1680, 1120, 0.2, 0.1, 'sine', 0.12);
  }

  playEmote(): void {
    const riff = [392, 523, 659, 587, 784];
    riff.forEach((n, i) => this.playTone(n, n, 0.14, 0.11, 'triangle', i * 0.09));
  }

  playFlagScore(): void {
    const fanfare = [523, 659, 784, 1046];
    fanfare.forEach((n, i) => this.playTone(n, n * 1.01, 0.25, 0.18, 'triangle', i * 0.07));
  }

  playEnginePulse(speedRatio: number): void {
    const f = 62 + Math.min(1, speedRatio) * 95;
    this.playTone(f, f * 1.04, 0.09, 0.045, 'sawtooth');
  }

  playGliderDeploy(): void {
    this.playNoise(0.32, 520, 0.6, 0.18, 'bandpass');
    this.playTone(220, 380, 0.18, 0.1, 'sine');
  }

  playHealComplete(): void {
    this.playTone(440, 660, 0.14, 0.14, 'sine');
    this.playTone(660, 880, 0.18, 0.14, 'sine', 0.08);
  }

  playHurt(): void {
    this.playTone(150, 72, 0.12, 0.2, 'sawtooth');
  }

  playVictory(): void {
    const chord = [523, 659, 784, 1046, 1318];
    chord.forEach((n, i) => this.playTone(n, n, 0.45, 0.16, 'triangle', i * 0.09));
  }

  playDefeat(): void {
    this.playTone(360, 260, 0.24, 0.16, 'sawtooth');
    this.playTone(250, 155, 0.38, 0.16, 'triangle', 0.18);
  }

  playUiClick(): void {
    this.playTone(640, 820, 0.04, 0.07, 'sine', 0, false, 0, 'ui');
  }

  playSniperTelegraph(): void {
    this.playTone(920, 1420, 0.22, 0.09, 'sine');
  }
}
