import { K, mix3, prism } from '../game/colors.js';
import { clamp, damp, lerp, smooth, TAU } from '../core/util.js';
import { Local } from './local.js';
import { Spring } from './motion.js';

const L = new Local(),
  sin = Math.sin,
  cos = Math.cos;

/** 人の描画。話しているあいだはゲームの時が止まるので、画面の時刻で動かす。 */
export function drawNpc(P, e, g) {
  const now = g.now || 0,
    a = (e.ani ||= {
      last: now,
      turn: e.face,
      near: 0,
      say: 0,
      met: 9,
      swing: new Spring(38, 1.9),
      bob: new Spring(190, 11),
      blink: 2,
      x: 0,
    }),
    dt = clamp(now - a.last, 0, 0.05);
  a.last = now;
  const close = Math.abs(g.p.x - e.x) < 6,
    say = g.speaking === e.kind ? 1 : 0;
  if (close && !a.close) {
    a.met = 0;
    a.bob.kick(1.6);
    a.swing.kick(1.2);
  }
  a.close = close;
  a.met += dt;
  const was = a.turn;
  a.turn = damp(a.turn, e.face, 9, dt);
  a.near = damp(a.near, close ? 1 : 0, 5, dt);
  a.say = damp(a.say, say, 8, dt);
  a.voice = damp(a.voice ?? 0, say && g.voice ? 1 : 0, 14, dt);
  a.swing.step(dt, 0, (a.turn - was) * 60 + sin(now * 0.9) * 0.6);
  a.bob.step(dt, 0, a.voice * sin(now * 13) * 5);
  if ((a.blink -= dt) < -0.13) a.blink = 1.8 + Math.random() * 3;
  const T = (a.turn < 0 ? -1 : 1) * Math.max(0.35, Math.abs(a.turn)),
    br = sin(now * 1.8) * 0.03 + a.bob.v * 0.4,
    open = a.blink < 0 ? 0.15 : 1;
  if (e.kind === 'opa') opa(P, e, a, now, T, br, open);
  else lira(P, e, a, now, T, br, open);
}

/** 晶屑拾いのオパ。背負い籠が体に遅れて揺れ、暇なときは欠片を光に透かしている。 */
function opa(P, e, a, t, T, br, open) {
  P.glow(e.x, e.y - 1.5, 3, K.gold, 0.2);
  const lean = 0.05 + a.say * 0.09 + sin(t * 0.8) * 0.02;
  L.set(P, e.x, e.y, { turn: T, rot: lean, sy: 1 + br * 0.5 });
  const sw = a.swing.v * 0.16;
  L.quad(-1.2 - sw, 0.32, -1.38 - sw * 1.4, 2.1, -0.28 - sw, 2.3, -0.1, 0.32, 0.1, K.ink3, 1, 0.15);
  for (let i = 0; i < 3; i++)
    L.cap(-1.22 - sw - i * 0.02, 0.75 + i * 0.5, 0.022, -0.2 - sw * 0.6, 0.85 + i * 0.5, 0.022, K.ink2, 0.3, 0);
  for (let i = 0; i < 6; i++) {
    const j = sin(t * 2.2 + i * 1.7) * 0.02 + a.bob.v * (0.3 + (i % 3) * 0.14);
    L.shard(
      -0.36 - i * 0.18 - sw,
      2,
      -0.3 - i * 0.22 - sw * 1.6,
      2.55 + (i % 2) * 0.3 + j,
      0.13,
      prism(i * 0.21 + t * 0.03),
      1,
      0.4,
    );
  }
  L.quad(-0.62, 0, -0.34, 1.15, 0.32, 1.15, 0.6, 0, 0.12, K.ink, 1.2, 0);
  L.cap(-0.34, 1.1, 0.06, 0.2, 0.62, 0.05, K.ink2, 0.8, 0);
  // 手: 暇なら欠片を透かし、客が来れば振り、話すときは揉み手
  const wave = a.met < 1.5 ? smooth(0, 0.2, a.met) * (1 - smooth(1.2, 1.5, a.met)) : 0,
    look = (1 - a.near) * (0.5 + 0.5 * sin(t * 0.5)),
    rub = sin(t * 7) * 0.05 * Math.max(a.say, a.near * 0.4),
    hx = lerp(lerp(0.5, 0.66, look), 0.62 + sin(t * 13) * 0.13, wave),
    hy = lerp(lerp(0.78 + rub, 1.5, look), 1.85, wave);
  L.limb(0.12, 1, 0.42, 0.74 - rub, 0.3, 0.28, 1, [0.1, 0.085, 0.07], K.ink2, 0.8);
  L.limb(0.22, 1.02, hx, hy, 0.36, 0.36, 1, [0.1, 0.085, 0.07], K.ink, 1);
  if (look > 0.05) L.shard(hx, hy + 0.02, hx + 0.03, hy + 0.36, 0.09, [...prism(t * 0.1), look], 1, 0.6);
  const tilt = look * 0.1 + a.voice * sin(t * 9) * 0.03;
  L.circ(0.08, 1.36 + tilt * 0.4, 0.36, K.ink2, 1.2, 0);
  const ey = 1.38 + tilt;
  L.cap(0.1, ey, 0.05 * open, 0.32, ey, 0.05 * open, K.gold, 0, 0);
  L.cap(-0.38, 1.62 + tilt * 0.3, 0.08, 0.6, 1.6 + tilt, 0.055, K.ink, 1, 0);
  L.cap(-0.16, 1.68 + tilt * 0.3, 0.16, 0.2, 1.7 + tilt * 0.6, 0.13, K.ink, 1, 0);
  L.shard(-0.2, 1.78, -0.42 - sw * 2, 2.12 + a.bob.v * 0.6, 0.07, K.gold, 1, 0.4);
}

/** 灯守のリラ。杖の灯がゆっくり振れ、ひとりのときは灯を、旅人が来ればこちらを見る。 */
function lira(P, e, a, t, T, br, open) {
  const lean = a.say * 0.06 + sin(t * 0.7) * 0.015;
  L.set(P, e.x, e.y, { turn: T, rot: lean });
  const sw = a.swing.v * 0.2 + sin(t * 1.1) * 0.05,
    lx = 0.78 + sin(sw) * 0.5,
    ly = 2.06 + br - cos(sw) * 0.5,
    G = L.at(lx, ly);
  P.glow(G[0], G[1], 2.2 + sin(t * 3.1) * 0.12, K.cyan, 0.45 + 0.05 * sin(t * 7.3));
  // 裾は三枚、風に少しずつずれて揺れる
  for (let i = -1; i <= 1; i++) {
    const w = sin(t * 1.5 + i * 1.2) * 0.04 - a.swing.v * 0.08;
    L.quad(
      -0.12 + i * 0.05,
      0.9 + br,
      0.12 + i * 0.05,
      0.9 + br,
      0.17 + i * 0.27 + w,
      0.0 + Math.abs(i) * 0.03,
      -0.17 + i * 0.27 + w,
      0.0 + Math.abs(i) * 0.03,
      0.05,
      i ? K.ink2 : mix3(K.ink2, K.ink, 0.3),
      0.9,
      0.1,
    );
  }
  L.quad(-0.24, 0.72 + br, -0.17, 1.55 + br, 0.17, 1.55 + br, 0.24, 0.72 + br, 0.08, K.ink2, 1.2, 0.1);
  // 空いた手: 話すときに胸の前でひらく
  const s = a.say,
    hx = lerp(-0.2, 0.34 + sin(t * 2.3) * 0.05, s),
    hy = lerp(0.95, 1.22 + sin(t * 3.1) * 0.04 + a.voice * 0.05, s) + br;
  L.limb(-0.06, 1.42 + br, hx, hy, 0.3, 0.28, s > 0.4 ? 1 : -1, [0.07, 0.06, 0.045], K.ink, 0.9);
  // 杖と灯
  L.cap(0.5, 0.02, 0.035, 0.62, 1.95 + br, 0.03, K.ink3, 0.9, 0);
  L.cap(0.62, 1.95 + br, 0.03, 0.78, 2.06 + br, 0.025, K.ink3, 0.9, 0);
  L.limb(0.1, 1.42 + br, 0.58, 1.4 + br, 0.3, 0.28, 1, [0.07, 0.06, 0.045], K.ink, 1);
  L.cap(0.78, 2.06 + br, 0.012, lx, ly + 0.2, 0.012, K.bone, 0, 0);
  L.shard(lx, ly - 0.26, lx, ly + 0.24, 0.15, K.cyan, 1, 0.4);
  const nod = a.voice * sin(t * 8) * 0.018 - (1 - a.near) * 0.03,
    cy = 1.76 + br + nod;
  L.circ(0, cy, 0.25, K.ink, 1.2, 0);
  for (let i = 0; i < 2; i++)
    L.shard(
      -0.04,
      cy + 0.1,
      -0.36 - i * 0.12 - a.swing.v * 0.3,
      cy + 0.62 - i * 0.24 + sin(t * 1.6 - i) * 0.03,
      0.11 - i * 0.02,
      K.ink2,
      1,
      0,
    );
  const up = (1 - a.near) * 0.05;
  L.cap(0.11 + up, cy - 0.01 + up - 0.04 * open, 0.032, 0.11 + up, cy - 0.01 + up + 0.04 * open, 0.032, K.cyan, 0, 0);
  // 灯に寄る小さな光
  for (let i = 0; i < 3; i++) {
    const b = t * (0.6 + i * 0.17) + (i * TAU) / 3;
    P.glow(G[0] + cos(b) * (0.5 + i * 0.14), G[1] + sin(b * 1.3) * 0.34, 0.12, prism(i / 3 + t * 0.05), 0.9);
  }
}
