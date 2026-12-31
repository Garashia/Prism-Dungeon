// すべて合成音。音源ファイルは持たない。
const N = (m) => 440 * Math.pow(2, (m - 69) / 12);

// 各エリアの和音 (MIDI ノート) と性格。旋律は共通の動機を移調して使う。
const SONGS = {
  title: {
    bpm: 58,
    ch: [
      [38, 57, 61, 64, 66],
      [35, 54, 57, 62, 64],
      [43, 54, 59, 61, 66],
      [45, 52, 59, 62, 64],
    ],
    arp: 0.45,
    mel: 0.75,
    pad: 1,
  },
  dawn: {
    bpm: 66,
    ch: [
      [38, 57, 61, 64, 66],
      [35, 54, 57, 61, 66],
      [43, 54, 59, 61, 66],
      [45, 52, 57, 59, 64],
    ],
    arp: 0.5,
    mel: 0.5,
    pad: 0.9,
  },
  coral: {
    bpm: 80,
    ch: [
      [41, 55, 57, 60, 64],
      [38, 53, 57, 60, 64],
      [46, 53, 57, 62, 65],
      [36, 55, 58, 62, 64],
    ],
    arp: 0.72,
    mel: 0.45,
    pad: 0.7,
  },
  azure: {
    bpm: 60,
    ch: [
      [40, 55, 59, 62, 66],
      [36, 52, 55, 59, 66],
      [45, 52, 57, 60, 62],
      [35, 54, 57, 59, 64],
    ],
    arp: 0.62,
    mel: 0.3,
    pad: 1,
    drip: 1,
  },
  amethyst: {
    bpm: 72,
    ch: [
      [37, 56, 59, 64, 68],
      [45, 56, 59, 61, 64],
      [42, 54, 57, 61, 64],
      [44, 54, 57, 61, 63],
    ],
    arp: 0.8,
    mel: 0.4,
    pad: 0.7,
    waltz: 1,
  },
  obsidian: {
    bpm: 50,
    ch: [
      [34, 53, 56, 60, 61],
      [42, 53, 56, 58, 61],
      [39, 54, 58, 61, 65],
      [41, 51, 54, 57, 60],
    ],
    arp: 0.22,
    mel: 0.22,
    pad: 1.1,
    low: 1,
  },
  crown: {
    bpm: 70,
    ch: [
      [43, 57, 59, 62, 66],
      [40, 55, 59, 62, 69],
      [36, 55, 59, 64, 66],
      [38, 57, 61, 64, 66],
    ],
    arp: 0.6,
    mel: 0.65,
    pad: 1,
  },
  end: {
    bpm: 62,
    ch: [
      [43, 59, 62, 66, 69],
      [42, 57, 62, 64, 69],
      [40, 55, 59, 62, 66],
      [36, 55, 59, 64, 67],
    ],
    arp: 0.6,
    mel: 0.95,
    pad: 1,
  },
};
const BOSS = { coral: [41, 0], drip: [40, 1], mirror: [37, 2], root: [34, 3], crown: [43, 4] };
const THEME = [
  [4, 0, 3],
  [3, 3, 1],
  [2, 4, 4],
  [4, 8, 2],
  [3, 10, 1],
  [1, 11, 5],
]; // [和音内の番号, 開始 16 分, 長さ]

export class Audio {
  constructor() {
    this.ctx = null;
    this.vol = { music: 0.7, sfx: 0.8 };
    this.song = null;
    this.last = {};
  }
  get live() {
    return !!this.ctx && (this.offline || this.ctx.state === 'running');
  }
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return;
    this.setup(new AC({ latencyHint: 'interactive' }));
  }
  setup(c) {
    this.ctx = c;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.ratio.value = 8;
    comp.attack.value = 0.002;
    comp.release.value = 0.16;
    comp.connect(c.destination);
    this.master = c.createGain();
    this.master.gain.value = 0.85;
    this.master.connect(comp);
    this.mus = c.createGain();
    this.fx = c.createGain();
    this.mus.connect(this.master);
    this.fx.connect(this.master);
    const len = c.sampleRate * 3.2,
      ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        lp += (Math.random() * 2 - 1 - lp) * (0.75 - t * 0.6);
        d[i] = lp * Math.pow(1 - t, 2.6);
      }
    }
    this.rev = c.createConvolver();
    this.rev.buffer = ir;
    const rg = c.createGain();
    rg.gain.value = 0.55;
    this.rev.connect(rg);
    rg.connect(this.master);
    this.revM = c.createGain();
    this.revM.connect(this.rev);
    const nb = c.createBuffer(1, c.sampleRate, c.sampleRate),
      nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.nb = nb;
    this.apply();
    if (this.want) {
      const w = this.want;
      this.want = null;
      this.music(w);
    }
  }
  apply() {
    if (!this.ctx) return;
    this.mus.gain.value = this.vol.music * 1.35;
    this.revM.gain.value = this.vol.music * 1.35;
    this.fx.gain.value = this.vol.sfx * 1.7;
  }

  tone(
    f,
    dur,
    { f1 = f, type = 'sine', v = 0.2, a = 0.004, t = 0, rev = 0.15, bus = this.fx, curve = 1, det = 0 } = {},
  ) {
    const c = this.ctx,
      T = c.currentTime + t,
      o = c.createOscillator(),
      g = c.createGain();
    o.type = type;
    o.detune.value = det;
    o.frequency.setValueAtTime(f, T);
    if (f1 !== f) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), T + dur * curve);
    g.gain.setValueAtTime(0, T);
    g.gain.linearRampToValueAtTime(v, T + a);
    g.gain.exponentialRampToValueAtTime(v * 0.03, T + dur);
    g.gain.linearRampToValueAtTime(0, T + dur + 0.04);
    o.connect(g);
    g.connect(bus);
    if (rev) {
      const r = c.createGain();
      r.gain.value = rev * (bus === this.fx ? this.vol.sfx * 1.7 : 1);
      g.connect(r);
      r.connect(bus === this.fx ? this.rev : this.revM);
    }
    o.start(T);
    o.stop(T + dur + 0.05);
  }
  noise(dur, { f = 1000, f1 = f, q = 1, type = 'bandpass', v = 0.2, a = 0.003, t = 0, rev = 0.1, bus = this.fx } = {}) {
    const c = this.ctx,
      T = c.currentTime + t,
      s = c.createBufferSource(),
      b = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = this.nb;
    s.loop = true;
    b.type = type;
    b.Q.value = q;
    b.frequency.setValueAtTime(f, T);
    b.frequency.exponentialRampToValueAtTime(Math.max(30, f1), T + dur);
    g.gain.setValueAtTime(0, T);
    g.gain.linearRampToValueAtTime(v, T + a);
    g.gain.exponentialRampToValueAtTime(v * 0.03, T + dur);
    g.gain.linearRampToValueAtTime(0, T + dur + 0.04);
    s.connect(b);
    b.connect(g);
    g.connect(bus);
    if (rev) {
      const r = c.createGain();
      r.gain.value = rev * this.vol.sfx * 1.7;
      g.connect(r);
      r.connect(this.rev);
    }
    s.start(T, Math.random() * 0.5);
    s.stop(T + dur + 0.05);
  }
  bell(m, v = 0.12, t = 0, dur = 1.6, bus = this.fx) {
    const f = N(m);
    this.tone(f, dur, { v, t, rev: 0.7, bus });
    this.tone(f * 2.01, dur * 0.55, { v: v * 0.42, t, rev: 0.5, bus });
    this.tone(f * 5.4, dur * 0.12, { v: v * 0.22, t, rev: 0.3, bus });
  }

  play(n, v = 1) {
    if (n === 'musicStop') return this.music(null);
    if (n === 'musicBoss') return this.music('boss:' + v);
    if (n === 'musicRoom') return this.onRoomMusic?.();
    if (!this.live) return;
    const now = this.ctx.currentTime;
    if (this.last[n] && now - this.last[n] < 0.035) return;
    this.last[n] = now;
    const R = 0.94 + Math.random() * 0.12,
      T = (...a) => this.tone(...a),
      Z = (...a) => this.noise(...a),
      B = (...a) => this.bell(...a);
    switch (n) {
      case 'jump':
        T(260 * R, 0.13, { f1: 470, v: 0.07, type: 'triangle' });
        Z(0.09, { f: 900, f1: 2200, v: 0.05 });
        break;
      case 'wing':
        T(420 * R, 0.24, { f1: 900, v: 0.08 });
        Z(0.24, { f: 1500, f1: 5200, v: 0.09, q: 0.8 });
        B(86, 0.03);
        break;
      case 'land':
        Z(0.12, { f: 240, f1: 90, v: 0.5 * Math.min(1, v), type: 'lowpass' });
        break;
      case 'step':
        Z(0.05, { f: 1100 * R, f1: 500, v: 0.06, q: 1.6, rev: 0.2 });
        break;
      case 'slash':
        Z(0.14, { f: 2400 * R, f1: 6800, v: 0.24, q: 1.2 });
        T(1250 * R, 0.09, { f1: 2500, v: 0.025, type: 'triangle' });
        break;
      case 'slashFoe':
        Z(0.18, { f: 1100 * R, f1: 3300, v: 0.34, q: 1 });
        break;
      case 'dash':
        Z(0.22, { f: 700, f1: 5200, v: 0.19, q: 0.9 });
        T(210, 0.2, { f1: 820, v: 0.07, type: 'triangle' });
        break;
      case 'hit':
        T(190 * R, 0.12, { f1: 70, v: 0.27, type: 'triangle' });
        Z(0.08, { f: 2600, f1: 900, v: 0.2, q: 0.7 });
        B(78 + Math.random() * 7, 0.04, 0, 0.5);
        break;
      case 'hitBoss':
        T(130 * R, 0.17, { f1: 48, v: 0.34, type: 'triangle' });
        Z(0.1, { f: 1900, f1: 600, v: 0.25, q: 0.6 });
        B(73 + Math.random() * 5, 0.045, 0, 0.6);
        break;
      case 'kill':
        Z(0.35, { f: 3200, f1: 500, v: 0.2, q: 0.6, rev: 0.4 });
        [0, 4, 7, 11].forEach((d, i) => B(74 + d, 0.05, i * 0.035, 0.7));
        break;
      case 'pogo':
        B(81 + Math.random() * 3, 0.07, 0, 0.5);
        T(420, 0.11, { f1: 800, v: 0.07, type: 'triangle' });
        break;
      case 'clink':
        T(2300 * R, 0.16, { f1: 1900, v: 0.08, type: 'square', rev: 0.4 });
        T(3450 * R, 0.1, { v: 0.05, rev: 0.4 });
        Z(0.05, { f: 5200, v: 0.13 });
        break;
      case 'crack':
        Z(0.13, { f: 1300 * R, f1: 380, v: 0.26, q: 0.8 });
        T(520 * R, 0.07, { f1: 190, v: 0.09, type: 'square' });
        break;
      case 'shatter':
        Z(0.35, { f: 4200, f1: 700, v: 0.2, q: 0.5, rev: 0.4 });
        for (let i = 0; i < 4; i++) B(88 + Math.random() * 9, 0.025, Math.random() * 0.15, 0.3);
        break;
      case 'crumble':
        Z(0.3, { f: 420, f1: 170, v: 0.2, q: 0.9 });
        break;
      case 'gateOpen':
        Z(0.6, { f: 260, f1: 900, v: 0.17, q: 0.7 });
        [62, 69, 74].forEach((m, i) => B(m, 0.07, i * 0.09));
        break;
      case 'gateShut':
        T(105, 0.35, { f1: 42, v: 0.36, type: 'triangle' });
        Z(0.22, { f: 700, f1: 150, v: 0.25 });
        break;
      case 'secret':
        [69, 73, 76, 81, 85].forEach((m, i) => B(m, 0.09, i * 0.085, 1.7));
        break;
      case 'fanfare':
        [57, 64, 69, 73, 76, 81, 88].forEach((m, i) => B(m, 0.11, i * 0.11, 2.6));
        break;
      case 'bell':
        B(76, 0.17, 0, 2.6);
        B(83, 0.08, 0.05, 2);
        break;
      case 'read':
        B(72, 0.05, 0, 1);
        break;
      case 'bloom':
        T(180, 0.3, { f1: 720, v: 0.16 });
        B(79, 0.06, 0.02);
        B(86, 0.05, 0.07);
        break;
      case 'bubble':
        T(620 * R, 0.13, { f1: 1500, v: 0.13 });
        B(84, 0.05);
        break;
      case 'lamp':
        B(69, 0.1);
        Z(0.35, { f: 900, f1: 2600, v: 0.05 });
        break;
      case 'shard':
        B(86 + Math.floor(Math.random() * 5) * 2, 0.042, 0, 0.42);
        break;
      case 'swordFly':
        Z(0.2, { f: 3200, f1: 1100, v: 0.26, q: 2.2 });
        break;
      case 'plip':
        T(900 * R, 0.08, { f1: 380, v: 0.055 });
        break;
      case 'spit':
        T(320 * R, 0.17, { f1: 130, v: 0.13, type: 'triangle' });
        Z(0.12, { f: 900, f1: 400, v: 0.09 });
        break;
      case 'tick':
        T(1150, 0.09, { f1: 1500, v: 0.13, type: 'triangle', rev: 0.4 });
        break;
      case 'charge':
        Z(0.38, { f: 300, f1: 1900, v: 0.24, q: 0.8 });
        T(85, 0.32, { f1: 170, v: 0.17, type: 'sawtooth' });
        break;
      case 'bat':
        T(2100 * R, 0.1, { f1: 3100, v: 0.03, type: 'square' });
        break;
      case 'cast':
        T(520, 0.32, { f1: 1050, v: 0.07, type: 'triangle', rev: 0.5 });
        B(80, 0.05);
        break;
      case 'blink':
        Z(0.22, { f: 5000, f1: 900, v: 0.2, q: 1.8, rev: 0.4 });
        B(88, 0.03, 0, 0.4);
        break;
      case 'root':
        Z(0.3, { f: 420, f1: 130, v: 0.75, type: 'lowpass' });
        T(110, 0.2, { f1: 55, v: 0.16, type: 'triangle' });
        break;
      case 'pillar':
        T(840, 0.3, { f1: 210, v: 0.11, type: 'sawtooth', rev: 0.3 });
        Z(0.24, { f: 3200, f1: 700, v: 0.17 });
        break;
      case 'roar':
        T(98, 0.95, { f1: 46, v: 0.27, type: 'sawtooth', a: 0.06, rev: 0.5 });
        T(147, 0.8, { f1: 61, v: 0.13, type: 'square', a: 0.08, rev: 0.4 });
        Z(0.9, { f: 520, f1: 170, v: 0.17, a: 0.08, rev: 0.4 });
        break;
      case 'slam':
        T(92, 0.42, { f1: 30, v: 0.5, type: 'sine' });
        Z(0.28, { f: 900, f1: 100, v: 0.34, type: 'lowpass' });
        break;
      case 'phase':
      case 'bossBreak':
        Z(1.1, { f: 6000, f1: 300, v: 0.28, q: 0.4, rev: 0.6 });
        [57, 63, 69, 75].forEach((m, i) => B(m, 0.1, i * 0.05, 2));
        break;
      case 'bossDown':
        T(66, 1.5, { f1: 26, v: 0.5 });
        Z(1.6, { f: 4200, f1: 180, v: 0.3, q: 0.4, rev: 0.7 });
        [62, 69, 74, 78, 81, 86].forEach((m, i) => B(m, 0.1, 0.35 + i * 0.12, 3));
        break;
      case 'ride':
        T(300, 0.42, { f1: 1500, v: 0.13, rev: 0.5 });
        [81, 85, 88].forEach((m, i) => B(m, 0.055, i * 0.04));
        break;
      case 'refract':
        B(85 + Math.random() * 6, 0.09, 0, 1);
        break;
      case 'rideEnd':
        T(1100, 0.24, { f1: 420, v: 0.09, rev: 0.5 });
        break;
      case 'focus':
        T(210, 0.75, { f1: 640, v: 0.07, a: 0.25, rev: 0.5 });
        break;
      case 'heal':
        [74, 78, 81, 86].forEach((m, i) => B(m, 0.075, i * 0.045, 1.2));
        break;
      case 'deny':
        T(210, 0.11, { f1: 165, v: 0.06, type: 'square' });
        break;
      case 'shot':
        T(1350, 0.24, { f1: 260, v: 0.13, type: 'triangle', rev: 0.4 });
        Z(0.16, { f: 4800, f1: 1300, v: 0.13 });
        break;
      case 'hurt':
        T(310, 0.32, { f1: 68, v: 0.29, type: 'sawtooth' });
        Z(0.24, { f: 2100, f1: 300, v: 0.32, q: 0.5 });
        break;
      case 'death':
        T(230, 1.6, { f1: 38, v: 0.24, type: 'triangle', rev: 0.7 });
        Z(1.2, { f: 3000, f1: 150, v: 0.2, q: 0.5, rev: 0.6 });
        [74, 69, 66, 62].forEach((m, i) => B(m, 0.07, 0.2 + i * 0.22, 2));
        break;
      case 'rest':
        [62, 69, 74, 78].forEach((m, i) => B(m, 0.07, i * 0.13, 2.2));
        break;
      case 'item':
        [74, 78, 81, 85].forEach((m, i) => B(m, 0.09, i * 0.09, 1.8));
        break;
      case 'ability':
        [50, 57, 62, 66, 69, 73, 76, 81].forEach((m, i) => B(m, 0.1, i * 0.12, 3));
        break;
      case 'arena':
        T(73, 0.9, { f1: 55, v: 0.3, type: 'sawtooth', a: 0.05, rev: 0.4 });
        break;
      // 画面の音: 決定は上がり、戻るは下がり、移動はごく小さく
      case 'ui':
        T(1180 * R, 0.05, { f1: 1320, v: 0.016 });
        B(86, 0.01, 0, 0.18);
        break;
      case 'ok':
        B(74, 0.045, 0, 0.5);
        B(81, 0.04, 0.055, 0.7);
        break;
      case 'back':
        B(76, 0.032, 0, 0.35);
        B(69, 0.036, 0.055, 0.5);
        break;
      case 'open':
        Z(0.24, { f: 700, f1: 3400, v: 0.035, q: 0.8 });
        B(69, 0.034, 0, 0.7);
        B(76, 0.028, 0.07, 0.8);
        break;
      case 'tab':
        Z(0.09, { f: 2600, f1: 1500, v: 0.03, q: 1.2 });
        B(78, 0.022, 0.01, 0.3);
        break;
      case 'tick':
        T(900 * v, 0.045, { f1: 980 * v, v: 0.03, type: 'triangle' });
        break;
      case 'page':
        Z(0.07, { f: 1800, f1: 3200, v: 0.022, q: 1 });
        break;
      case 'voice':
        T(430 * v * (0.92 + Math.random() * 0.2), 0.055, { f1: 390 * v, v: 0.024, type: 'triangle', rev: 0.25 });
        break;
      case 'equip':
        T(190, 0.09, { f1: 120, v: 0.14, type: 'triangle' });
        B(81, 0.05, 0.02, 0.9);
        B(88, 0.03, 0.06, 0.9);
        break;
      case 'unequip':
        B(81, 0.035, 0, 0.4);
        T(160, 0.08, { f1: 110, v: 0.09, type: 'triangle' });
        break;
      case 'buy':
        [86, 90, 93].forEach((m, i) => B(m, 0.045, i * 0.05, 0.5));
        break;
      case 'learn':
        B(81, 0.04, 0, 0.6);
        B(86, 0.045, 0.08, 0.9);
        break;
    }
  }

  // ---- 音楽: 拍ごとに先読みして鳴らす ----
  music(name) {
    if (!this.ctx) {
      this.want = name;
      return;
    }
    if (this.song?.name === name || (!name && !this.song)) return;
    const c = this.ctx;
    if (this.song) {
      const g = this.song.g;
      g.gain.cancelScheduledValues(c.currentTime);
      g.gain.setTargetAtTime(0, c.currentTime, name?.startsWith('boss') ? 0.15 : 0.6);
      this.song = null;
    }
    if (!name) return;
    const g = c.createGain();
    g.gain.value = 0;
    g.gain.setTargetAtTime(1, c.currentTime, name.startsWith('boss') ? 0.05 : 0.9);
    g.connect(this.mus);
    const boss = name.startsWith('boss') ? BOSS[name.slice(5)] : null;
    this.song = { name, g, step: 0, next: c.currentTime + 0.12, boss, S: SONGS[name] || SONGS.dawn, seed: 1 };
  }
  rnd() {
    const s = this.song;
    s.seed = (s.seed * 16807) % 2147483647;
    return s.seed / 2147483647;
  }
  tick() {
    const s = this.song,
      c = this.ctx;
    if (!s || !this.live) return;
    const spb = 60 / (s.boss ? 138 : s.S.bpm) / 4;
    if (s.next < c.currentTime - 0.5) s.next = c.currentTime + 0.05;
    while (s.next < c.currentTime + 0.22) {
      const t = s.next - c.currentTime;
      s.boss ? this.bossStep(s, t, spb) : this.songStep(s, t, spb);
      s.step++;
      s.next += spb;
    }
  }
  pad(m, t, dur, v, bus) {
    const c = this.ctx,
      T = c.currentTime + t,
      f = c.createBiquadFilter(),
      g = c.createGain();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(380, T);
    f.frequency.linearRampToValueAtTime(1250, T + dur * 0.5);
    f.frequency.linearRampToValueAtTime(420, T + dur);
    g.gain.setValueAtTime(0, T);
    g.gain.linearRampToValueAtTime(v, T + dur * 0.32);
    g.gain.linearRampToValueAtTime(0, T + dur * 1.12);
    f.connect(g);
    g.connect(bus);
    const r = c.createGain();
    r.gain.value = 0.6;
    g.connect(r);
    r.connect(this.revM);
    for (const d of [-7, 6]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = N(m);
      o.detune.value = d;
      o.connect(f);
      o.start(T);
      o.stop(T + dur * 1.15);
    }
  }
  songStep(s, t, spb) {
    const S = s.S,
      bar = S.waltz ? 12 : 16,
      k = s.step % bar,
      b = Math.floor(s.step / bar),
      ch = S.ch[Math.floor(b / 2) % 4],
      o = { bus: s.g };
    if (k === 0 && b % 2 === 0) {
      const d = spb * bar * 2;
      ch.slice(1).forEach((m) => this.pad(m, t, d, 0.026 * S.pad, s.g));
      this.tone(N(ch[0]), d * 0.98, { v: 0.15 * S.pad, a: 0.5, t, type: 'triangle', rev: 0.2, ...o });
      this.tone(N(ch[0] - 12), d * 0.98, { v: S.low ? 0.17 : 0.07, a: 0.7, t, rev: 0.1, ...o });
    }
    const strong = k % 4 === 0 ? 1 : k % 2 === 0 ? 0.75 : 0.3;
    if (this.rnd() < S.arp * strong * 0.85) {
      const m = ch[1 + Math.floor(this.rnd() * 4)] + (this.rnd() < 0.35 ? 24 : 12);
      this.bell(m, 0.034 + 0.02 * this.rnd(), t, 1.5, s.g);
    }
    const ph = Math.floor(b / 2) % 8;
    if ((ph % 2 === 1 ? 1 : S.mel > 0.6 ? 1 : 0) && S.mel > 0.25)
      for (const [i, at, len] of THEME)
        if (at === (s.step % (bar * 2)) % 16 && b % 2 === 0) {
          const m = ch[Math.min(4, i)] + 12;
          this.tone(N(m), spb * len * 1.6 + 0.4, { v: 0.062 * S.mel, a: 0.05, t, type: 'triangle', rev: 0.8, ...o });
          this.tone(N(m) * 1.004, spb * len * 1.6 + 0.4, { v: 0.03 * S.mel, a: 0.09, t, rev: 0.6, ...o });
        }
    if (S.drip && this.rnd() < 0.05) this.tone(1300 + this.rnd() * 900, 0.1, { f1: 700, v: 0.035, t, rev: 0.9, ...o });
  }
  bossStep(s, t, spb) {
    const [root, sty] = s.boss,
      k = s.step % 16,
      b = Math.floor(s.step / 16),
      o = { bus: s.g },
      prog = [0, 0, -4, -2, 0, 3, -4, -5][b % 8],
      r = root + prog;
    const bass = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0];
    if (bass[k]) {
      this.tone(N(r), spb * 1.7, { v: 0.2, type: 'sawtooth', t, rev: 0.05, ...o });
      this.tone(N(r - 12), spb * 2, { v: 0.2, t, rev: 0, ...o });
    }
    if (k % 8 === 0) this.tone(125, 0.22, { f1: 38, v: 0.44, t, rev: 0.05, ...o });
    if (k % 8 === 4) this.noise(0.13, { f: 1700, f1: 700, v: 0.13, t, q: 0.6, rev: 0.12, bus: s.g });
    if (k % 2 === 0) this.noise(0.035, { f: 7600, v: k % 4 ? 0.05 : 0.024, t, q: 1.4, rev: 0, bus: s.g });
    const m = [0, 7, 12, 15, 14, 12, 7, 3],
      i = (s.step * (sty === 2 ? 3 : sty === 1 ? 5 : 1)) % 8;
    if (b % 8 >= 2 ? k % 2 === 0 : k % 4 === 0)
      this.tone(N(r + 24 + m[Math.floor(i / 1) % 8]), 0.2, { v: 0.052, type: 'triangle', t, rev: 0.4, ...o });
    if (k === 0) [12, 15, 19, sty === 4 ? 26 : 22].forEach((d) => this.pad(r + d, t, spb * 16, 0.026, s.g));
    if (b % 8 >= 4 && [0, 6, 10].includes(k)) this.bell(r + 36 + [0, 3, 2][[0, 6, 10].indexOf(k)], 0.055, t, 1, s.g);
  }
}
