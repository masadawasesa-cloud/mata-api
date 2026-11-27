// audio.js — a small WebAudio synth: turboprop hum that follows the lever,
// wind that follows the airspeed, and one-shot sounds for the shutter, the
// drop, a splash and the day-end chime. No audio files, nothing fetched.

const AudioSys = {
  ctx: null, engineOsc: null, engineSub: null, engineGain: null,
  windGain: null, windFilter: null, master: null,
  noiseBuf: null, hullGain: null,

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);

    // engine: saw + sub sine through a lowpass, gain and pitch from the lever
    this.engineOsc = ctx.createOscillator(); this.engineOsc.type = 'sawtooth';
    this.engineSub = ctx.createOscillator(); this.engineSub.type = 'sine';
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0;
    this.engineOsc.connect(lp); this.engineSub.connect(lp);
    lp.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineOsc.start(); this.engineSub.start();

    // wind: looped noise through a bandpass
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    this.noiseBuf = buf;
    this.windFilter = ctx.createBiquadFilter(); this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 600; this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    noise.connect(this.windFilter); this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    noise.start();

    // hull on water: a second noise loop, low and rough, that only
    // speaks while the floats are running on the surface.
    const hullNoise = ctx.createBufferSource(); hullNoise.buffer = buf; hullNoise.loop = true;
    hullNoise.playbackRate.value = 0.4;
    const hullLp = ctx.createBiquadFilter(); hullLp.type = 'lowpass'; hullLp.frequency.value = 240;
    this.hullGain = ctx.createGain(); this.hullGain.gain.value = 0;
    hullNoise.connect(hullLp); hullLp.connect(this.hullGain);
    this.hullGain.connect(this.master);
    hullNoise.start();
  },

  setWater(running) {
    if (!this.ctx) return;
    this.hullGain.gain.setTargetAtTime(running ? 0.11 : 0, this.ctx.currentTime, 0.18);
  },

  noiseBurst(dur, freq, gain) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.7 + Math.random() * 0.3;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(lp); lp.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + dur + 0.05);
  },

  setEngine(throttle, speedKmh, running) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = 40 + throttle * 95;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engineSub.frequency.setTargetAtTime(rpm * 0.5, t, 0.08);
    this.engineGain.gain.setTargetAtTime(running ? 0.05 + throttle * 0.1 : 0, t, 0.1);
    this.windGain.gain.setTargetAtTime(Math.min(0.16, speedKmh / 900), t, 0.15);
    this.windFilter.frequency.setTargetAtTime(400 + speedKmh * 3.2, t, 0.2);
  },

  blip(freq, dur, gain, type, when) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + (when || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  },
  shutter() { this.blip(1900, 0.05, 0.2, 'square'); this.blip(1200, 0.07, 0.16, 'square', 0.06); },
  drop() {
    // a release clunk, then the whistle of a falling package
    this.blip(300, 0.16, 0.18, 'triangle');
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(1400, t + 0.05);
    o.frequency.exponentialRampToValueAtTime(420, t + 0.85);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.045, t + 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + 0.95);
  },
  splash() { this.noiseBurst(0.55, 900, 0.22); this.blip(150, 0.3, 0.08, 'triangle'); },
  good() { this.blip(660, 0.14, 0.16); this.blip(880, 0.2, 0.16, 'sine', 0.11); },
  bad() { this.blip(196, 0.3, 0.2, 'sawtooth'); },
  alarm() { this.blip(1240, 0.07, 0.07, 'square'); this.blip(932, 0.09, 0.07, 'square', 0.09); },
};
