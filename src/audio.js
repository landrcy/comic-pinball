import { SFX_BASE64 } from './sfx-data.js';

/**
 * Real Recorded WAV Audio Player (100% real CC0 recorded samples from Kenney packs — ZERO JS synthesis!).
 * Decodes embedded 16-bit PCM WAV files into native AudioBuffers on first user gesture for
 * zero-latency polyphonic playback across iOS Safari, Android Chrome, and Desktop browsers.
 */
class RealSfxEngine {
  constructor() {
    this.ctx = null;
    this.buffers = new Map();
    this.decoding = false;
    this.muted = false;
    this.lastPlayed = new Map();
    this.baseVolumes = {
      flipper_up: 0.42,
      flipper_hit: 0.65,
      bumper: 0.72,
      bumper_alt: 0.58,
      slingshot: 0.68,
      drop_target: 0.68,
      rollover: 0.42,
      plunger_release: 0.72,
      ramp_enter: 0.70,
      bubble_pop: 0.24,
      multiball: 0.85,
      drain: 0.65,
      nudge: 0.72,
      ball_clack: 0.48,
    };
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.decoding && this.buffers.size === 0) {
      this.decoding = true;
      this._decodeAll();
    }
  }

  async _decodeAll() {
    if (!this.ctx) return;
    const entries = Object.entries(SFX_BASE64);
    await Promise.all(
      entries.map(async ([name, b64]) => {
        try {
          const bin = atob(b64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const audioBuf = await this.ctx.decodeAudioData(bytes.buffer.slice(0));
          this.buffers.set(name, audioBuf);
        } catch {
          // Ignore individual decode failures in headless browsers
        }
      })
    );
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
  }

  play(name, intensity = 1.0) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const buf = this.buffers.get(name);
    if (!buf) return;

    // Prevent harsh stacking when identical hits occur within 28ms
    const nowMs = performance.now();
    const minGap = name === 'bubble_pop' ? 95 : 28;
    if (nowMs - (this.lastPlayed.get(name) || 0) < minGap) return;
    this.lastPlayed.set(name, nowMs);

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    // Slight natural pitch variation (0.95..1.06) so repeated hits sound alive
    src.playbackRate.value = 0.95 + Math.random() * 0.11;

    const gain = this.ctx.createGain();
    const baseVol = this.baseVolumes[name] ?? 0.55;
    gain.gain.value = Math.min(1.0, baseVol * Math.max(0.35, Math.min(1.25, intensity)));

    src.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(0);
  }
}

export const SFX = new RealSfxEngine();
