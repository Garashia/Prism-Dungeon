import { K, mix3, prism } from '../game/colors.js';
import { clamp, lerp, smooth, TAU } from '../core/util.js';
import { Local, Motion, foot, stepLen } from './local.js';
import { glint, outBack, track } from './motion.js';
import { BOSS_ART, cracks, drawPhantom } from './bosses.js';

/*
 * 敵の描画。考えること (src/game/foes.js) と見た目を分けてある。
 * どの技も「溜め → 一閃 → 余韻」の三拍子で、溜めのあいだは影の形が大きく変わる。
 */
const INK = K.ink,
  INK2 = K.ink2,
  DARK = [0.085, 0.052, 0.125],
  L = new Local(),
  sin = Math.sin,
  cos = Math.cos;

/** 光る瞳。open は開き具合、look は向き。 */
function eye(x, y, r, { open = 1, c = K.foe, hot = 0 } = {}) {
  L.glow(x, y, r * (6 + hot * 5), c, 0.55 + hot * 0.4);
  if (open > 0.9) L.circ(x, y, r, K.foeHot, 0, 0);
  else L.cap(x - r * 0.8, y, r * Math.max(0.2, open), x + r * 0.8, y, r * Math.max(0.2, open), K.foeHot, 0, 0);
}
const lid = (a) => (a.blink < 0 ? 0.15 : 1);

const ART = {
  // ---- 晶虫: 六本の脚が三本ずつ交互に地をつかむ ----
  crawler(P, f, a) {
    const t = a.clock,
      D = stepLen(0.17),
      ph = a.dist / D,
      air = f.ground ? 0 : 1,
      scared = a.hurt < 0.2 ? 1 : 0,
      bob = sin(ph * TAU * 2) * 0.018;
    L.set(P, f.x + a.push.v, f.y, a.pose());
    for (const far of [1, 0])
      for (let i = 0; i < 3; i++) {
        const q = foot(ph + (i % 2) * 0.5 + far * 0.5, 0.17, 0.13),
          bx = (i - 1) * 0.3 + (far ? 0.07 : 0),
          fx = bx * 1.35 + q[0] + (air || scared ? sin(t * 40 + i * 2) * 0.09 : 0),
          fy = q[1] + (air ? -0.05 : 0) + (scared ? 0.08 : 0);
        L.limb(bx, 0.36 + bob, fx, fy + 0.03, 0.25, 0.26, i < 1 ? 1 : -1, [0.06, 0.05, 0.03], far ? DARK : INK, 0.6);
      }
    // 背の晶。体の波より少し遅れて揺れる。
    for (let i = 0; i < 4; i++) {
      const w = sin(ph * TAU * 2 - i * 0.9) * 0.05,
        lag = a.lag.v * (0.6 + i * 0.1);
      L.shard(
        -0.38 + i * 0.25,
        0.42 + bob,
        -0.52 + i * 0.26 + lag,
        1.0 + (i % 2) * 0.17 + w,
        0.14,
        mix3(INK2, K.rose, 0.45),
        1.3,
        0.45,
      );
    }
    let px = -0.42,
      py = 0.36 + bob + sin(ph * TAU * 2) * 0.03;
    for (let i = 1; i <= 3; i++) {
      const x = -0.42 + i * 0.27,
        y = 0.37 + bob + sin(ph * TAU * 2 - i * 0.9) * 0.03;
      L.cap(px, py, 0.2 + i * 0.022, x, y, 0.22 + i * 0.022, INK, 1.2, 0.05);
      px = x;
      py = y;
    }
    // 顎と触角
    const bite = 0.5 + 0.5 * sin(t * 6);
    for (const s of [-1, 1])
      L.cap(0.56, 0.32 + s * 0.05, 0.035, 0.74, 0.29 + s * (0.04 + bite * 0.06), 0.015, INK2, 0.6, 0);
    L.cap(0.5, 0.52, 0.025, 0.74 + a.lag.v * 0.4, 0.76 + sin(t * 5) * 0.05, 0.012, INK2, 0.8, 0);
    L.cap(0.42, 0.54, 0.025, 0.58 + a.lag.v * 0.4, 0.84 + sin(t * 5 + 1) * 0.05, 0.012, INK2, 0.8, 0);
    eye(0.5, 0.4 + bob, 0.08, { open: lid(a) });
  },

  // ---- 蛍核: 花弁をすぼめて水を掻くように進む ----
  drifter(P, f, a) {
    const t = a.clock,
      sp = Math.hypot(f.vx, f.vy),
      see = a.to('see', sp > 2.2 ? 1 : 0, 5),
      beat = (t * (0.75 + see * 0.8)) % 1,
      pump = track(
        [
          [0, 0, 0.5],
          [0.22, 1],
          [0.36, 0.9, 1.4],
          [1, 0],
        ],
        beat,
      ),
      y = f.y - 0.42 - pump * 0.06,
      vx = a.to('vx', f.vx, 5),
      vy = a.to('vy', f.vy, 5);
    L.set(P, f.x + a.push.v, y, { ...a.pose(), rot: clamp(vx * f.face * 0.05, -0.3, 0.3) + a.lean.v, turn: f.face });
    P.glow(f.x, y, 1.6 + pump * 0.4, K.foe, 0.34 + see * 0.15);
    for (let i = 0; i < 4; i++) {
      // 触手は動きのあとを引く
      let px = (i - 1.5) * 0.13,
        py = -0.22;
      for (let j = 1; j <= 3; j++) {
        const nx = (i - 1.5) * (0.13 + j * 0.02) - vx * f.face * 0.035 * j + sin(t * 4 - j * 0.9 + i) * 0.05 * j,
          ny = -0.22 - j * 0.2 * (1 - pump * 0.16) + Math.min(0, -vy * 0.02 * j) + Math.max(0, vy) * 0.03 * j;
        L.cap(px, py, 0.05 - j * 0.01, nx, ny, 0.04 - j * 0.01, INK2, 0.6, 0);
        px = nx;
        py = ny;
      }
    }
    for (let i = 0; i < 6; i++) {
      const b = Math.PI / 2 + (i - 2.5) * (0.62 - pump * 0.2) + sin(t * 0.8) * 0.08,
        l = 0.68 + pump * 0.12 + see * 0.06;
      L.shard(cos(b) * 0.2, sin(b) * 0.2, cos(b) * l, sin(b) * l, 0.15, mix3(INK2, K.rose, 0.35), 1.2, 0.5);
    }
    L.circ(0, 0, 0.33, INK, 1.4, 0);
    eye(a.lk[0] * f.face * 0.13, -a.lk[1] * 0.12, 0.1 + see * 0.03, { open: lid(a) });
  },

  // ---- 群晶: 進む向きへ体を倒し、二枚の翅が残像になる ----
  swarm(P, f, a) {
    const t = a.clock,
      v = Math.hypot(f.vx, f.vy),
      y = f.y - 0.25 + sin(t * 9) * 0.02,
      ang = a.to('ang', clamp(f.vy / Math.max(2, Math.abs(f.vx) + 1), -0.9, 0.9), 9);
    L.set(P, f.x + a.push.v, y, { ...a.pose(), rot: ang + v * 0.02, turn: f.face });
    P.glow(f.x, y, 0.9, K.foe, 0.4);
    for (let i = 0; i < 2; i++)
      for (const m of [0, 1]) {
        const w = sin(t * 62 + m * 1.7 + i * 0.6);
        L.shard(0.02, 0.05, -0.3 - i * 0.08, 0.22 + w * 0.22 - i * 0.1, 0.11, [...K.rose, 0.55 - m * 0.25], 0.4, 0.7);
      }
    L.shard(-0.1, 0, -0.42, -0.03 + sin(t * 14) * 0.05, 0.07, INK2, 0.8, 0.3);
    L.cap(-0.18, 0, 0.09, 0.14, 0, 0.13, INK, 1.2, 0);
    L.circ(0.19, 0.02, 0.055, K.foeHot, 0, 0);
  },

  // ---- 跳棘: 沈み、震え、ばねのように跳ぶ ----
  hopper(P, f, a) {
    const t = a.clock,
      cr = f.st === 'crouch',
      air = f.st === 'air',
      w = cr ? a.wind(f) : 0,
      up = clamp(f.vy / 14, -1, 1),
      h = a.to('h', cr ? 0.3 - w * 0.05 : air ? 0.62 : 0.52, cr ? 20 : air ? 40 : 11),
      shake = cr ? sin(t * 70) * 0.03 * w : 0,
      flat = a.to('flat', cr ? 1 : 0, cr ? 14 : 30),
      br = cr || air ? 0 : sin(t * 3.2) * 0.02;
    L.set(
      P,
      f.x + a.push.v + shake,
      f.y,
      a.pose({ rot: air ? clamp(f.vx * f.face * 0.03, -0.25, 0.25) * -up : 0, pivot: air ? 0.5 : 0 }),
    );
    const by = h + br + (air ? 0.06 : 0);
    for (const far of [1, 0])
      for (const s of [-1, 1]) {
        const fx = air ? s * lerp(0.42, 0.5, smooth(-0.5, 0.6, up)) - 0.1 : s * (0.52 + w * 0.1) + (far ? 0.1 : 0),
          fy = air ? lerp(-0.32, 0.12, smooth(-0.8, 0.4, up)) : 0.03;
        L.limb(s * 0.26 + (far ? 0.06 : 0), by, fx, fy, 0.42, 0.42, s, [0.09, 0.07, 0.035], far ? DARK : INK, 1);
      }
    for (let i = 0; i < 7; i++) {
      const b = Math.PI / 2 + (i - 3) * (0.36 + flat * 0.12),
        l = 0.78 - flat * 0.22 + (air ? 0.1 : 0) + sin(t * 3.2 - i) * 0.015;
      L.shard(
        cos(b) * 0.2,
        by + sin(b) * 0.2,
        cos(b) * l + a.lag.v * 0.3,
        by + sin(b) * l,
        0.12,
        mix3(INK2, K.rose, 0.4 + w * 0.4),
        1.3,
        0.4,
      );
    }
    L.circ(0, by, 0.38, INK, 1.3, 0);
    L.cap(0.18, by - 0.17, 0.03, 0.33, by - 0.12, 0.02, INK2, 0.6, 0);
    eye(0.2, by + 0.03, 0.08 + w * 0.05, { open: cr ? 0.55 + w * 0.5 : lid(a), hot: w });
    if (cr) glint(P, ...L.at(0.2, by + 0.03), clamp(a.stT / 0.22, 0, 1), 0.75);
  },

  // ---- 砲花: 蕾が膨らみ、首を引いてから吐く ----
  spitter(P, f, a, g) {
    const t = a.clock,
      d = f.dir,
      base = d < 0 ? f.y : f.y - f.h,
      aim = f.st === 'aim' ? a.wind(f) : 0,
      fired = f.st === 'idle' && a.prev === 'aim' ? clamp(1 - a.stT / 0.5, 0, 1) : 0;
    if (a.changed && f.st === 'idle') a.sq.kick(-6);
    const open = a.to(
        'open',
        f.st === 'aim' ? 0.05 : fired > 0.3 ? 1.25 : 0.55 + sin(t * 1.3) * 0.05,
        fired > 0.3 ? 40 : 9,
      ),
      lx = a.lk[0] * (0.16 - aim * 0.3) + sin(t * 1.7) * 0.05,
      H = 0.72 - aim * 0.1 + fired * 0.14 + a.sq.v * 0.4;
    // d>0 は天井から下がる向き。上下を返して同じ形を使う。
    L.set(P, f.x + a.push.v * 0.6, base, { turn: 1, sy: -d });
    L.cap(0, 0, 0.18, lx * 0.3 - a.push.v, H * 0.5, 0.13, INK, 1, 0);
    L.cap(lx * 0.3 - a.push.v, H * 0.5, 0.13, lx, H, 0.12, INK, 1, 0);
    for (const s of [-1, 1])
      L.shard(
        s * 0.08,
        0.05,
        s * (0.5 + a.sq.v * 0.1),
        0.2 + sin(t * 2 + s) * 0.03,
        0.12,
        mix3(INK2, g.pal.accent, 0.3),
        1,
        0.3,
      );
    const back = Math.atan2(1, a.lk[0] * 0.6);
    for (let i = 0; i < 7; i++) {
      const o = (i - 3) * (0.12 + open * 0.34),
        b = back + o,
        l = 0.72 - Math.abs(i - 3) * 0.02 + aim * 0.05;
      L.shard(
        lx,
        H - 0.06,
        lx + cos(b) * l,
        H + sin(b) * l * 0.88,
        0.17,
        mix3(mix3(INK2, g.pal.accent, 0.3), K.rose, 0.3 + aim * 0.35),
        1.3,
        0.4,
      );
    }
    L.circ(lx, H, 0.2 + aim * 0.05, INK, 1, 0);
    L.glow(lx, H + 0.14, 0.7 + aim * 1.1, K.foe, 0.3 + aim * 0.6);
    L.circ(lx + a.lk[0] * 0.05, H + 0.13, 0.085 + aim * 0.11 + fired * 0.04, K.foeHot, 0, 0);
    if (f.st === 'aim') glint(P, ...L.at(lx, H + 0.13), clamp(a.stT / 0.25, 0, 1), 0.8);
  },

  // ---- 槍騎: 引き絞ってから、体ごと槍になる ----
  lancer(P, f, a) {
    const t = a.clock,
      st = f.st,
      aim = st === 'aim' ? a.wind(f) : 0,
      go = st === 'charge',
      rest = st === 'rest',
      dazed = rest && f.k0 > 1 ? 1 : 0,
      stride = go ? 0.5 : 0.24,
      ph = a.dist / stepLen(stride),
      c4 = cos(ph * TAU * 2),
      lean = a.to(
        'lean',
        go ? 0.42 : aim ? -0.2 * smooth(0, 0.5, aim) : rest ? (dazed ? -0.32 : 0.24) : 0.06,
        go ? 40 : 12,
      ),
      hip = a.to('hip', go ? 0.62 : aim ? 0.52 : rest ? 0.56 : 0.68, 14) - c4 * 0.03 * (go || st === 'walk' ? 1 : 0),
      back = a.to('back', go ? 0.25 : aim ? -0.55 : rest ? 0.05 : 0, go ? 60 : 12),
      la =
        a.to('la', go ? 0 : aim ? 0.02 : rest ? (dazed ? 0.9 : -0.5) : 0.42, go ? 50 : 10) +
        (rest ? sin(t * 6) * 0.03 : 0),
      hx = sin(lean) * 0.7,
      ny = hip + cos(lean) * 0.72;
    L.set(P, f.x + a.push.v + (aim > 0.5 ? sin(t * 60) * 0.015 : 0), f.y, a.pose());
    const leg = (q, off, col) => {
      const p = st === 'walk' || go ? foot(ph + q, stride, go ? 0.34 : 0.15) : [q ? -0.36 - aim * 0.12 : 0.3, 0];
      L.limb(off, hip, p[0] + off, p[1] + 0.05, 0.38, 0.38, -1, [0.12, 0.09, 0.06], col, 1);
      L.cap(p[0] + off, p[1] + 0.05, 0.06, p[0] + off + 0.14, p[1] + 0.03, 0.04, col, 0.8, 0);
    };
    leg(0.5, -0.05, DARK);
    leg(0, 0.06, INK);
    // 垂れ布
    const lag = a.lag.v + (go ? -0.35 : 0);
    L.tri(
      hx * 0.8 - 0.2,
      ny - 0.15,
      hx * 0.3 - 0.1,
      hip - 0.1,
      hx - 0.75 + lag,
      hip - 0.12 + sin(t * (go ? 26 : 5)) * 0.06,
      0.03,
      mix3(INK2, K.rose, 0.25),
      1,
      0.2,
    );
    L.quad(-0.24, hip - 0.12, hx - 0.28, ny, hx + 0.28, ny, 0.26, hip - 0.12, 0.09, INK, 1.4, 0.05);
    L.shard(hx - 0.2, ny - 0.06, hx - 0.62 + a.lag.v * 0.3, ny + 0.45, 0.2, mix3(INK2, K.rose, 0.35), 1.3, 0.4);
    const nod = a.to('nod', rest ? 0.12 : aim ? -0.04 : 0, 10) + sin(t * 2.4) * 0.01;
    L.circ(hx + 0.09, ny + 0.17 - nod, 0.23, INK, 1.3, 0);
    L.shard(
      hx + 0.02,
      ny + 0.25 - nod,
      hx - 0.26 + a.lag.v * 0.5,
      ny + 0.74 - nod,
      0.1,
      mix3(INK2, K.rose, 0.4),
      1.2,
      0.4,
    );
    eye(hx + 0.21, ny + 0.17 - nod, 0.06 + aim * 0.05, { open: rest ? 0.3 : lid(a), hot: aim });
    // 槍と、それを握る腕
    const gx = hx * 0.75 + 0.16 + back,
      gy = hip + 0.36,
      ux = cos(la),
      uy = sin(la),
      hot = aim || (go ? 1 : 0);
    L.cap(gx - ux * 0.75, gy - uy * 0.75, 0.045, gx + ux * 0.85, gy + uy * 0.85, 0.045, INK2, 1, 0);
    L.shard(gx + ux * 0.62, gy + uy * 0.62, gx + ux * 1.7, gy + uy * 1.7, 0.13, mix3(K.rose, K.foeHot, hot), 1, 0.3);
    L.limb(hx * 0.9 + 0.02, ny - 0.12, gx, gy, 0.3, 0.32, 1, [0.09, 0.075, 0.06], INK, 1);
    if (hot) L.glow(gx + ux * 1.4, gy + uy * 1.4, 1.1, K.foe, hot * 0.6);
    if (aim) glint(P, ...L.at(gx + ux * 1.7, gy + uy * 1.7), clamp(a.stT / 0.3, 0, 1), 1);
    if (go)
      for (let i = 0; i < 3; i++)
        L.shard(
          -0.6 - i * 0.35,
          0.5 + i * 0.4,
          -1.8 - i * 0.3 - sin(t * 50 + i) * 0.2,
          0.5 + i * 0.4,
          0.035,
          [...K.foe, 0.6],
          0,
          0,
        );
    if (dazed)
      for (let i = 0; i < 3; i++) {
        const b = t * 6 + (i * TAU) / 3;
        L.circ(hx + 0.05 + cos(b) * 0.4, ny + 0.55 + sin(b) * 0.1, 0.035, K.bone, 0, 0);
      }
  },

  // ---- 鏡盾: 盾の陰から覗き、開いた瞬間だけ無防備になる ----
  mirror(P, f, a) {
    const t = a.clock,
      st = f.st,
      w = st === 'wind' ? a.wind(f) : 0,
      ph = a.dist / stepLen(0.2),
      mv = Math.min(1, Math.abs(f.vx) / 1.1) * (st === 'walk' ? 1 : 0),
      open = a.to('open', st === 'slash' || st === 'rest' ? 1 : w ? 0.42 : 0, st === 'slash' ? 45 : 12),
      seek = clamp(f.turn / 0.42, 0, 1),
      lean = a.to('lean', st === 'slash' ? 0.34 : w ? -0.18 : st === 'rest' ? 0.2 : 0.04, st === 'slash' ? 45 : 12),
      ang = a.to('ang', w ? 2.35 : st === 'slash' ? -0.55 : st === 'rest' ? -0.8 : 1.95, st === 'slash' ? 42 : 14),
      hip = 0.62 - cos(ph * TAU * 2) * 0.025 * mv - (st === 'rest' ? 0.08 : 0) - w * 0.05,
      hx = sin(lean) * 0.66,
      ny = hip + cos(lean) * 0.66;
    L.set(P, f.x + a.push.v, f.y, a.pose());
    for (const far of [1, 0]) {
      const p = foot(ph + far * 0.5, 0.2, 0.13),
        sx = lerp(far ? -0.3 : 0.24, p[0], mv) - (far ? w * 0.1 : 0) + (st === 'slash' && !far ? 0.2 : 0);
      L.limb(far ? -0.05 : 0.05, hip, sx, p[1] * mv + 0.05, 0.34, 0.35, -1, [0.12, 0.1, 0.07], far ? DARK : INK, 1);
    }
    // 剣は盾の裏に隠してあり、溜めで大きく振りかぶる
    const gx = hx - 0.12 + (st === 'slash' ? 0.42 : 0),
      gy = ny - 0.22 + w * 0.2,
      ux = cos(ang),
      uy = sin(ang);
    L.shard(gx, gy, gx + ux * 1.3, gy + uy * 1.3, 0.11, mix3(K.rose, K.foeHot, Math.max(w, open)), 1, 0.3);
    L.quad(-0.34, 0.26, hx - 0.2, ny, hx + 0.2, ny, 0.34, 0.26, 0.1, INK, 1.3, 0);
    L.limb(hx, ny - 0.1, gx, gy, 0.24, 0.26, 1, [0.08, 0.07, 0.055], INK, 1);
    L.circ(hx + 0.05 - seek * 0.1, ny + 0.16, 0.23, INK, 1.3, 0);
    L.shard(hx - 0.05, ny + 0.3, hx - 0.3 + a.lag.v * 0.4, ny + 0.6, 0.09, mix3(INK2, K.violet, 0.4), 1.2, 0.4);
    eye(hx + 0.17 - seek * 0.32, ny + 0.16, 0.055 + w * 0.04, { open: st === 'rest' ? 0.3 : lid(a), hot: w });
    const sx = 0.62 - open * 0.78 + sin(t * 2) * 0.012 - seek * 0.12 + a.lag.v * 0.2,
      tilt = open * -0.25 + seek * 0.14 + (a.hurt < 0.2 ? 0.1 : 0),
      c = prism(t * 0.08 + 0.55);
    L.shard(sx - tilt, 0.04, sx + tilt, 1.75, 0.3 * (1 - open * 0.25), mix3(c, K.bone, 0.45), 1.5, 0.85);
    // 鏡の面をすべる光
    const gl = (t * 0.5) % 1;
    if (open < 0.3) {
      L.glow(sx, 0.9, 1.2, K.violet, 0.3);
      L.cap(sx - 0.1, 0.35 + gl, 0.018, sx + 0.12, 0.5 + gl, 0.018, [1, 1, 1, 0.75 * sin(gl * Math.PI)], 0, 0);
    }
    if (w) glint(P, ...L.at(gx + ux * 1.3, gy + uy * 1.3), clamp(a.stT / 0.26, 0, 1), 0.95);
  },

  // ---- 雫蝠: 翼で体を包んで眠り、ひらいて落ちる ----
  bat(P, f, a) {
    const t = a.clock,
      st = f.st,
      y = f.y - 0.3,
      hang = st === 'hang',
      wake = st === 'wake' ? a.wind(f) : 1,
      dive = st === 'dive',
      first = hang || (st === 'wake' && a.prev === 'hang'),
      un = a.to('un', hang ? 0 : 1, 14),
      beat = t * (dive ? 0 : 3.1),
      b = beat % 1,
      flap = dive
        ? -0.15
        : track(
            [
              [0, -0.85, 0.6],
              [0.35, 0.95, 1.5],
              [1, -0.85],
            ],
            b,
          ),
      rot = a.to(
        'rot',
        dive
          ? clamp(Math.atan2(f.vy, Math.abs(f.vx)), -1.2, 1.35)
          : first && hang
            ? 0
            : clamp(f.vx * f.face * 0.06, -0.3, 0.3),
        dive ? 30 : 9,
      ),
      sway = hang ? sin(t * 1.4) * 0.06 : 0;
    L.set(P, f.x + a.push.v, y - (dive ? 0 : flap * 0.05), {
      ...a.pose({ sy: dive ? 0.92 : 1, sx: dive ? 1.15 : 1 }),
      rot: rot + a.lean.v * 0.5,
      turn: f.face,
    });
    const span = 0.95 * un,
      open = hang ? 0 : st === 'wake' ? outBack(wake) : 1;
    if (un < 0.35) {
      for (const s of [-1, 1]) L.shard(s * 0.12 + sway, 0.38, s * 0.1 + sway * 2.4, -0.48, 0.16, INK, 1.3, 0.1);
      const o = sin(t * 0.9) > 0.86 ? 1 : 0.2;
      L.cap(sway * 1.8 - 0.05, -0.2, 0.02 + 0.03 * o, sway * 1.8 + 0.05, -0.2, 0.02 + 0.03 * o, K.foeHot, 0, 0);
      return;
    }
    for (const s of [-1, 1]) {
      // 肩 → 手首 → 翼端。打ち下ろすあいだ、翼端は遅れてしなる。
      const wx = s * (0.45 + 0.1 * Math.abs(flap)) * open * (dive ? 0.7 : 1) - (dive ? 0.16 : 0),
        wy = 0.16 - flap * -0.34 * open + (dive ? 0.16 : 0),
        tipA = dive
          ? 0.1
          : track(
              [
                [0, -0.95, 0.6],
                [0.35, 0.8, 1.5],
                [1, -0.95],
              ],
              (b + 0.88) % 1,
            ),
        tx = s * span * (dive ? 0.42 : 1) * open - (dive ? 0.62 : 0),
        ty = 0.06 + tipA * 0.5 * open;
      L.quad(s * 0.08, 0.1, wx, wy, tx, ty, wx * 0.8, wy - 0.4, 0.02, s < 0 ? DARK : INK, 1.3, 0.15);
      L.tri(s * 0.08, 0.1, wx * 0.8, wy - 0.4, s * 0.06, -0.2, 0.02, INK, 1, 0.1);
      L.cap(s * 0.08, 0.1, 0.03, wx, wy, 0.022, INK2, 0.8, 0);
      L.cap(wx, wy, 0.022, tx, ty, 0.01, INK2, 0.8, 0);
    }
    L.circ(0, 0, 0.22, INK, 1.2, 0);
    for (const s of [-1, 1]) L.shard(s * 0.1, 0.1, s * 0.18 - (dive ? 0.12 : 0), 0.45, 0.07, INK, 1, 0);
    eye(0.09, 0.02, 0.06, { open: lid(a), hot: st === 'wake' ? 0.8 : 0 });
    if (st === 'wake') glint(P, ...L.at(0.09, 0.02), clamp(a.stT / 0.25, 0, 1), 0.7);
    if (dive)
      for (const s of [-1, 1])
        L.shard(-0.3, s * 0.13, -1.5 - sin(t * 40 + s) * 0.2, s * 0.2, 0.03, [...K.foe, 0.55], 0, 0);
  },

  // ---- 観晶: 冠の晶が瞳のまわりに集まり、三つの光を結ぶ ----
  seer(P, f, a) {
    const t = a.clock,
      k = f.hidden ? a.to('k', 0, 22) : a.to('k', 1, 15),
      c = f.st === 'cast' ? a.wind(f) : 0,
      rel = f.st === 'wait' ? clamp(1 - a.stT / 0.3, 0, 1) : 0;
    if (k < 0.03) return;
    if (a.changed && f.st === 'wait') a.sq.kick(4);
    const y = f.y - 0.6,
      sway = a.to('sway', (f.x - (a.ox ?? f.x)) * 6, 6) + sin(t * 1.4) * 0.1;
    a.ox = f.x;
    P.glow(f.x, y, 2 * k, K.violet, 0.3 * k + c * 0.4);
    L.set(P, f.x + a.push.v, y, {
      ...a.pose(),
      turn: 1,
      rot: a.lean.v * f.face,
      sx: k ** 1.6 * (1 + a.sq.v * -0.4),
      sy: 1 + (1 - k) * 0.9 + a.sq.v * 0.5,
    });
    // 三枚の薄衣
    for (let i = -1; i <= 1; i++) {
      let px = i * 0.2,
        py = -0.05;
      for (let j = 1; j <= 3; j++) {
        const nx = i * (0.2 + j * 0.04) - sway * 0.12 * j + sin(t * 2.4 - j * 0.8 + i * 1.3) * 0.05 * j,
          ny = -0.05 - j * (0.36 - Math.abs(i) * 0.07) + c * 0.05 * j;
        L.cap(px, py, 0.24 - j * 0.055, nx, ny, 0.19 - j * 0.055, i ? DARK : INK, 1.2, 0.1);
        px = nx;
        py = ny;
      }
    }
    L.circ(0, 0.1, 0.42, INK, 1.4, 0);
    for (let i = 0; i < 6; i++) {
      const o = i - 2.5,
        b = Math.PI / 2 + o * (0.44 + c * 0.24) + sin(t * 1.2) * 0.05,
        r0 = 0.34 + c * 0.2 + rel * 0.25,
        l = 0.52 + (i % 2) * 0.08 + c * 0.1;
      L.shard(
        cos(b) * r0,
        0.1 + sin(b) * r0,
        cos(b) * (r0 + l),
        0.1 + sin(b) * (r0 + l),
        0.1,
        mix3(INK2, K.violet, 0.5 + c * 0.3),
        1.2,
        0.5,
      );
    }
    const o = f.st === 'cast' ? 0.35 + c * 0.75 : f.st === 'idle' ? 0.6 * lid(a) : 0.3;
    L.shard(-0.32, 0.1, 0.32, 0.1, 0.2 * o, K.foeHot, 0, 0);
    L.circ(a.lk[0] * 0.14, 0.1 - a.lk[1] * 0.05, 0.085 + c * 0.03, K.foe, 0, 0);
    // 放つ前の三つの光
    if (c)
      for (let i = -1; i <= 1; i++) {
        const b = Math.atan2(-a.lk[1], a.lk[0]) + i * 0.7,
          r = 1.25 - c * 0.45;
        L.glow(cos(b) * r, 0.1 + sin(b) * r, 0.7 * c, K.foe, 0.8 * c);
        L.circ(cos(b) * r, 0.1 + sin(b) * r, 0.03 + c * 0.1, K.foeHot, 0, 0);
      }
  },

  // ---- 根蟲: 盛り上がる土が居場所を教える ----
  burrower(P, f, a) {
    const t = a.clock,
      warn = f.st === 'warn' ? a.wind(f) : 0,
      dig = f.st === 'dig',
      leave = f.st === 'out' ? smooth(0.2, 0, f.k) : 0,
      u =
        f.st === 'out'
          ? (a.stT < 0.3 ? outBack(clamp(a.stT / 0.2, 0, 1), 2.2) : 1) * (1 - leave * 0.75)
          : a.to('u', 0, 9);
    a.v.u = f.st === 'out' ? u : (a.v.u ?? 0);
    const { x, y } = f;
    P.glow(x, y, dig ? 0.9 : 1.7, K.foe, dig ? 0.22 : 0.5 + warn * 0.4);
    if (dig || warn)
      for (let i = 0; i < 5; i++) {
        const o = (i - 2) * 0.24,
          h =
            (0.12 + 0.07 * sin(t * 13 + i * 2)) * (1 - Math.abs(i - 2) * 0.22) +
            warn * (0.32 + 0.1 * sin(t * 55 + i * 3)),
          v = Math.min(1, Math.abs(f.vx) / 2 + warn);
        P.shard(
          x + o,
          y + 0.1,
          x + o * (1.2 + warn * 0.6),
          y - h * v,
          0.1,
          mix3(INK2, K.foe, 0.3 + warn * 0.5),
          0.8,
          0.3,
        );
      }
    if (u < 0.03) return;
    L.set(P, x + a.push.v * 0.7, y, { turn: 1 });
    let px = 0,
      py = -0.3;
    const bend = a.lk[0] * 0.24 * smooth(0.15, 0.5, a.stT);
    for (let i = 1; i <= 5; i++) {
      const nx = sin(t * 5 - i * 0.8) * 0.075 * i + bend * (i / 5) ** 2 * 1.6 + a.push.v * i * 0.25,
        ny = -0.3 + i * 0.39 * u;
      L.cap(px, py, 0.42 - i * 0.03, nx, ny, 0.4 - i * 0.03, INK, 1.2, 0.1);
      const fl = sin(t * 8 - i * 1.1) * 0.08;
      for (const s of [-1, 1])
        L.shard(nx + s * 0.25, ny - 0.05, nx + s * 0.64, ny + 0.12 + fl, 0.09, mix3(INK2, K.foe, 0.4), 1, 0.3);
      px = nx;
      py = ny;
    }
    const jaw = clamp(0.5 + 0.5 * sin(t * 9), 0, 1) * (1 - leave);
    for (let i = 0; i < 6; i++) {
      const b = Math.PI / 2 + (i - 2.5) * (0.22 + jaw * 0.3) - bend * 0.8;
      L.shard(
        px,
        py + 0.1,
        px + cos(b) * 0.64 * u,
        py + 0.1 + sin(b) * 0.64 * u,
        0.11,
        mix3(K.rose, K.bone, 0.3),
        1,
        0.2,
      );
    }
    L.glow(px, py + 0.2, 0.9, K.foe, 0.6 * u);
    L.circ(px, py + 0.14, (0.1 + jaw * 0.05) * Math.min(1, u), K.foeHot, 0, 0);
  },

  // ---- 冠兵: 外套と大剣。技ごとに構えの影が違う ----
  guard(P, f, a) {
    const t = a.clock,
      st = f.st,
      wd = st === 'wind' || st === 'dwind' || st === 'jwind' ? a.wind(f) : 0,
      hot = wd ? 1 : 0,
      sl = st === 'slash',
      da = st === 'dash',
      air = st === 'air',
      rest = st === 'rest',
      ph = a.dist / stepLen(0.28),
      mv = st === 'walk' ? Math.min(1, Math.abs(f.vx) / 1.5) : 0,
      fast = sl || da ? 46 : 13,
      lean = a.to(
        'lean',
        { wind: -0.24, slash: 0.4, dwind: 0.12, dash: 0.62, jwind: 0.3, air: f.vy < 0 ? -0.2 : 0.3, rest: 0.26 }[st] ??
          0.05,
        fast,
      ),
      hip =
        a.to(
          'hip',
          { wind: 0.74, slash: 0.68, dwind: 0.56, dash: 0.6, jwind: 0.44, air: 0.86, rest: 0.66 }[st] ?? 0.82,
          st === 'jwind' ? 22 : 15,
        ) -
        cos(ph * TAU * 2) * 0.03 * mv,
      ang = a.to(
        'ang',
        { wind: 2.5, slash: -0.7, dwind: 0.06, dash: 0, jwind: 1.2, air: f.vy < 0 ? 1.9 : -1.1, rest: -0.95 }[st] ??
          0.72,
        sl ? 40 : 13,
      ),
      reach = a.to(
        'reach',
        { wind: -0.14, slash: 0.5, dwind: -0.42, dash: 0.55, jwind: 0.05, air: 0.2, rest: 0.4 }[st] ?? 0.24,
        fast,
      ),
      hx = sin(lean) * 0.8,
      ny = hip + cos(lean) * 0.78;
    L.set(P, f.x + a.push.v + (wd > 0.4 ? sin(t * 60) * 0.014 : 0), f.y, a.pose({ pivot: air ? 0.9 : 0 }));
    for (const far of [1, 0]) {
      const p = foot(ph + far * 0.5, 0.28, 0.18);
      let fx = lerp(far ? -0.36 : 0.3, p[0], mv),
        fy = p[1] * mv;
      if (sl || da) fx = far ? -0.62 : 0.5;
      if (da) fy = far ? 0.2 : 0.06;
      if (st === 'dwind') fx = far ? -0.55 : 0.36;
      if (air) ((fx = far ? -0.28 : 0.2), (fy = f.vy < 0 ? (far ? 0.12 : 0.42) : 0.1));
      fx = a.to('fx' + far, fx, mv ? 60 : 26);
      fy = a.to('fy' + far, fy, mv ? 60 : 26);
      L.limb(far ? -0.07 : 0.07, hip, fx, fy + 0.06, 0.45, 0.45, -1, [0.14, 0.11, 0.08], far ? DARK : INK, 1);
      L.cap(fx, fy + 0.06, 0.08, fx + 0.16, fy + 0.04, 0.05, far ? DARK : INK, 0.8, 0);
    }
    // 外套: 肩から三枚。速いほど後ろへ流れる。
    for (let i = 0; i < 3; i++) {
      const flow = a.lag.v * (1 + i * 0.35) + (da ? -0.7 : 0) + sin(t * (da ? 24 : 3.5) - i) * 0.05,
        ex = hx * 0.2 - 0.34 - i * 0.13 + flow,
        ey = 0.24 + i * 0.12 + (air ? 0.25 : 0) + Math.abs(flow) * 0.22;
      L.quad(
        hx - 0.3 + i * 0.1,
        ny - 0.05,
        hx + 0.02,
        ny - 0.1,
        ex + 0.34,
        ey,
        ex,
        ey + 0.04,
        0.02,
        i ? mix3(INK2, K.gold, 0.08 * i) : DARK,
        0.8,
        0.1,
      );
    }
    L.quad(-0.28, hip - 0.18, hx - 0.3, ny, hx + 0.3, ny, 0.3, hip - 0.18, 0.1, INK, 1.5, 0.05);
    const br = sin(t * (rest ? 7 : 2.2)) * (rest ? 0.03 : 0.012);
    for (const s of [-1, 1])
      L.shard(
        hx + s * 0.2,
        ny - 0.08 + br,
        hx + s * 0.62 + a.lag.v * 0.15,
        ny + 0.24 + br + (hot ? 0.06 : 0),
        0.16,
        mix3(INK2, K.gold, 0.4),
        1.3,
        0.4,
      );
    const nod = a.to('nod', rest ? 0.12 : 0, 9),
      cx = hx + 0.06 + nod * 0.5,
      cy = ny + 0.27 - nod + br;
    L.circ(cx, cy, 0.24, INK, 1.4, 0);
    for (let i = -1; i <= 1; i++)
      L.shard(
        cx - 0.05 + i * 0.13,
        cy + 0.14,
        cx - 0.05 + i * 0.24 + a.lag.v * 0.12,
        cy + 0.62 - Math.abs(i) * 0.12,
        0.08,
        mix3(K.gold, K.bone, 0.3),
        1,
        0.4,
      );
    eye(cx + 0.12, cy, 0.06 + hot * 0.05, { open: rest ? 0.3 : lid(a), hot: wd });
    const gx = hx * 0.85 + reach,
      gy = ny - 0.36 + (st === 'wind' ? 0.3 : 0) * wd,
      ux = cos(ang),
      uy = sin(ang);
    L.shard(
      gx - ux * 0.32,
      gy - uy * 0.32,
      gx + ux * 1.72,
      gy + uy * 1.72,
      0.135,
      mix3(K.gold, K.foeHot, 0.3 + hot * 0.6),
      1,
      0.35,
    );
    L.cap(
      gx + ux * 0.14 - uy * 0.16,
      gy + uy * 0.14 + ux * 0.16,
      0.035,
      gx + ux * 0.14 + uy * 0.16,
      gy + uy * 0.14 - ux * 0.16,
      0.035,
      K.gold,
      0.6,
      0,
    );
    L.limb(hx + 0.04, ny - 0.12, gx, gy, 0.32, 0.34, 1, [0.1, 0.085, 0.065], INK, 1);
    if (hot) {
      L.glow(gx + ux, gy + uy, 1.3, K.foe, 0.6);
      glint(P, ...L.at(gx + ux * 1.72, gy + uy * 1.72), clamp(a.stT / 0.28, 0, 1), 1.1);
    }
  },
};

/** 敵を 1 体描く。形は一度手元の帳面に取り、ひるみの白さや最期の破片にも同じ形を使う。 */
export function drawFoe(P, f, g, dt) {
  const art = (f.boss ? BOSS_ART : ART)[f.kind];
  const a = (f.ani ||= new Motion(f));
  a.update(f, g, dt);
  a.s.begin();
  art(a.s, f, a, g);
  // ひるんだ瞬間は時が止まり、相手だけが細かく震える
  if (g.stop > 0 && a.hurt < 0.05) a.jolt = (a.jolt > 0 ? -1 : 1) * 0.06;
  else a.jolt = 0;
  if (a.jolt) shift(a.s, a.jolt);
  if (f.dying > 0) {
    shift(a.s, sin(a.clock * 85) * 0.05 * (2.4 - f.dying));
    P.add(a.s);
    cracks(P, f, a);
    return;
  }
  // 大きな相手は、白く塗りつぶさずに明るむ程度にとどめる
  P.add(
    a.s,
    null,
    f.kind === 'crown' ? f.a : 1,
    a.hurt < 0.035 ? (f.boss ? 0.6 : 1) : clamp(f.flash, 0, 1) * (f.boss ? 0.35 : 0.7),
  );
}
/** 弾や幻を描く */
export function drawShot(P, s, g, dt) {
  if (s.phantom) drawPhantom(P, s, g, dt);
  else s.draw(P, g);
}
export function shift(s, v) {
  for (let i = 0; i < s.n; i++) {
    const o = i * 20,
      t = s.d[o + 8];
    s.d[o] += v;
    if (t < 3) s.d[o + 2] += v;
    if (t > 0 && t < 3) {
      s.d[o + 4] += v;
      s.d[o + 6] += v;
    }
  }
}
