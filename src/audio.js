// Procedural Cyberpunk Arcade Web Audio Synthesizer
// Zero external asset dependencies; tuned for ultra-satisfying coin cascades & punchy guns

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.sfxEnabled = true;
    this.bgmEnabled = true;
    this.feverActive = false;
    this.bgmTimer = null;
    this.bgmStep = 0;
    this.coinPitchIndex = 0;
    this.lastCoinSoundAt = 0;
    this.lastShotSoundAt = 0;
    this.lastHitSoundAt = 0;
    this.noiseBuffer = null;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.noiseBuffer = this._createNoiseBuffer(1.0);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    if (this.bgmEnabled && !this.bgmTimer) {
      this.startBGM();
    }
  }

  _createNoiseBuffer(seconds) {
    const sampleRate = this.ctx.sampleRate;
    const len = Math.floor(sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  setSfx(enabled) {
    this.sfxEnabled = enabled;
  }

  setBgm(enabled) {
    this.bgmEnabled = enabled;
    if (enabled) {
      this.init();
      this.startBGM();
    } else {
      this.stopBGM();
    }
  }

  setFever(active) {
    this.feverActive = active;
  }

  startBGM() {
    if (!this.ctx || !this.bgmEnabled || this.bgmTimer) return;
    const bassNotes = [55, 55, 65.41, 55, 73.42, 55, 82.41, 73.42]; // A1 cyberpunk pulse
    const arpNotes  = [220, 261.63, 329.63, 392, 440, 392, 329.63, 261.63];

    const tick = () => {
      if (!this.bgmEnabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const step = this.bgmStep % 8;
      this.bgmStep++;

      // Punchy dark synthwave 8th-note bass
      const freq = bassNotes[step] * (this.feverActive ? 1.122 : 1);
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(this.feverActive ? 900 : 460, now);
      filter.frequency.exponentialRampToValueAtTime(140, now + 0.14);

      gain.gain.setValueAtTime(0.065, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(filter).connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);

      // Soft kick on 0 and 4
      if (step % 4 === 0) {
        const kOsc = this.ctx.createOscillator();
        const kGain = this.ctx.createGain();
        kOsc.type = 'sine';
        kOsc.frequency.setValueAtTime(125, now);
        kOsc.frequency.exponentialRampToValueAtTime(38, now + 0.12);
        kGain.gain.setValueAtTime(0.11, now);
        kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        kOsc.connect(kGain).connect(this.ctx.destination);
        kOsc.start(now);
        kOsc.stop(now + 0.15);
      }

      // Shimmering neon arp during Fever or every 2nd step
      if (this.feverActive || step % 2 === 1) {
        const aOsc = this.ctx.createOscillator();
        const aGain = this.ctx.createGain();
        aOsc.type = 'triangle';
        const af = arpNotes[step] * (this.feverActive ? 2 : 1);
        aOsc.frequency.setValueAtTime(af, now);
        aGain.gain.setValueAtTime(this.feverActive ? 0.032 : 0.015, now);
        aGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.11);
        aOsc.connect(aGain).connect(this.ctx.destination);
        aOsc.start(now);
        aOsc.stop(now + 0.12);
      }

      const intervalMs = this.feverActive ? 145 : 185;
      this.bgmTimer = setTimeout(tick, intervalMs);
    };
    tick();
  }

  stopBGM() {
    if (this.bgmTimer) {
      clearTimeout(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  playShot(tierIndex = 0, isSpread = false) {
    if (!this.sfxEnabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastShotSoundAt < 0.045) return;
    this.lastShotSoundAt = now;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const baseFreq = 520 + tierIndex * 110 + (Math.random() - 0.5) * 60;
    osc.type = tierIndex >= 2 ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.075);

    gain.gain.setValueAtTime(isSpread ? 0.085 : 0.065, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  playHit(isCrit = false) {
    if (!this.sfxEnabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastHitSoundAt < 0.03) return;
    this.lastHitSoundAt = now;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isCrit ? 'square' : 'sine';
    osc.frequency.setValueAtTime(isCrit ? 980 : 340 + Math.random() * 120, now);
    osc.frequency.exponentialRampToValueAtTime(isCrit ? 420 : 120, now + 0.045);

    gain.gain.setValueAtTime(isCrit ? 0.06 : 0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  // Signature rising arcade metallic coin clink!
  playCoinCollect() {
    if (!this.sfxEnabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastCoinSoundAt < 0.028) return;
    if (now - this.lastCoinSoundAt > 0.45) {
      this.coinPitchIndex = 0;
    }
    this.lastCoinSoundAt = now;

    // Bright major pentatonic ascending scale for addictive coin-suction euphoria
    const scale = [1046.5, 1174.7, 1318.5, 1568.0, 1760.0, 2093.0, 2349.3, 2637.0, 3136.0];
    const freq = scale[Math.min(this.coinPitchIndex, scale.length - 1)];
    this.coinPitchIndex = Math.min(this.coinPitchIndex + 1, scale.length - 1);

    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    overtone.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    overtone.frequency.setValueAtTime(freq * 1.5, now);

    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(gain);
    overtone.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    overtone.start(now);
    osc.stop(now + 0.12);
    overtone.stop(now + 0.12);
  }

  playKill(tier = 1) {
    if (!this.sfxEnabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Crisp burst + bass pop
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(180 + tier * 35, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.18);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);

    // Metallic sparkle burst
    const chime = this.ctx.createOscillator();
    const cGain = this.ctx.createGain();
    chime.type = 'triangle';
    chime.frequency.setValueAtTime(880, now);
    chime.frequency.setValueAtTime(1320, now + 0.045);
    cGain.gain.setValueAtTime(0.08, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    chime.connect(cGain).connect(this.ctx.destination);
    chime.start(now);
    chime.stop(now + 0.16);
  }

  playExplosion(big = false) {
    if (!this.sfxEnabled || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Noise blast
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(big ? 1600 : 1000, now);
    filter.frequency.exponentialRampToValueAtTime(90, now + (big ? 0.65 : 0.35));

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(big ? 0.28 : 0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (big ? 0.7 : 0.38));

    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start(now);
    src.stop(now + (big ? 0.72 : 0.4));

    // Sub impact
    const sub = this.ctx.createOscillator();
    const sGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(big ? 120 : 95, now);
    sub.frequency.exponentialRampToValueAtTime(26, now + (big ? 0.55 : 0.28));
    sGain.gain.setValueAtTime(big ? 0.3 : 0.2, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + (big ? 0.58 : 0.3));
    sub.connect(sGain).connect(this.ctx.destination);
    sub.start(now);
    sub.stop(now + (big ? 0.6 : 0.32));
  }

  playLightning() {
    if (!this.sfxEnabled || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2600, now);
    bp.Q.value = 3;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    src.connect(bp).connect(gain).connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.3);

    // Electric zap pitch sweep
    const osc = this.ctx.createOscillator();
    const oGain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1600, now);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.22);
    oGain.gain.setValueAtTime(0.09, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
    osc.connect(oGain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  playJackpot(level = 1) {
    if (!this.sfxEnabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Fanfare arpeggio: C5 E5 G5 C6 E6 G6
    const notes = level >= 3
      ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568, 2093]
      : level === 2
      ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
      : [523.25, 659.25, 783.99, 1046.5];

    notes.forEach((f, i) => {
      const t = now + i * 0.065;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = i === notes.length - 1 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (i === notes.length - 1 ? 0.55 : 0.22));
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + (i === notes.length - 1 ? 0.58 : 0.24));
    });

    if (level >= 2) {
      this.playExplosion(level >= 3);
    }
  }

  playBossSiren() {
    if (!this.sfxEnabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.48;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(420, t);
      osc.frequency.linearRampToValueAtTime(860, t + 0.24);
      osc.frequency.linearRampToValueAtTime(420, t + 0.45);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.46);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.47);
    }
  }

  playFeverStart() {
    if (!this.sfxEnabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(1760, now + 0.45);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.52);
  }

  playUiClick() {
    if (!this.sfxEnabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(720, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.045);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }
}

export const sound = new SoundEngine();
