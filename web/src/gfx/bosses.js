import { K, mix3, prism } from '../game/colors.js';
import { clamp, lerp, smooth, TAU } from '../core/util.js';
import { Local, Motion, foot, stepLen } from './local.js';
import { glint, outBack, track } from './motion.js';
import { Strokes } from './strokes.js';

/* ボスの描画。敵と同じく、考える側 (src/game/bosses.js) から切り離してある。 */
const INK = K.ink,
  INK2 = K.ink2,
  DARK = [0.085, 0.052, 0.125],
  L = new Local(),
  sin = Math.sin,
  cos = Math.cos;

const pick = (o, k, d) => o[k] ?? d;
/** 技を放った直後だけ 1 から 0 へ落ちる値 */
const after = (a, st, len = 0.3) => (a.prev === st && a.stT < len ? 1 - a.stT / len : 0);

/** 鏡騎士とその幻。同じ骨組みを使う。 */
function knight(P, f, a, w) {
  const t = a.clock,
    st = f.st,
    mv = st === 'idle' ? Math.min(1, Math.abs(f.vx) / 2) : 0,
    ph = a.dist / stepLen(0.32),
    up = f.vy < 0,
    hot = st === 'dw' || st === 'cw' || st === 'hang' ? 1 : 0,
    quick = st === 'cs' || st === 'dash' || st === 'dive' || st === 'cw' ? 44 : 14,
    alt = (f.c || 0) % 2, // 連撃は左右から交互に
    lean = a.to(
      'lean',
      pick(
        {
          intro: 0.1,
          cw: -0.22,
          cs: 0.42,
          dw: 0.34,
          dash: 0.75,
          leapw: 0.34,
          leap: -0.18,
          hang: 0.12,
          dive: 0,
          throw: -0.24,
          guard: -0.05,
          rest: 0.26,
        },
        st,
        0.05,
      ),
      quick,
    ),
    hip =
      a.to(
        'hip',
        pick(
          { intro: 0.62, cw: 0.72, cs: 0.64, dw: 0.5, dash: 0.62, leapw: 0.44, guard: 0.7, rest: 0.66, throw: 0.8 },
          st,
          0.84,
        ),
        st === 'leapw' ? 24 : 16,
      ) + (mv ? -cos(ph * TAU * 2) * 0.03 : sin(t * 2.2) * 0.008),
    ang = a.to(
      'ang',
      st === 'cw'
        ? alt
          ? 2.55
          : -1.9
        : st === 'cs'
          ? alt
            ? 1.15
            : -0.85
          : pick(
              {
                intro: -1.57,
                dw: 0.05,
                dash: 0,
                leapw: -0.6,
                leap: 2.1,
                hang: -1.57,
                dive: -1.57,
                throw: 1.35,
                guard: 1.42,
                rest: -1.05,
              },
              st,
              -0.72 + sin(t * 1.6) * 0.04,
            ),
      st === 'cs' ? 42 : 17,
    ),
    rx = a.to(
      'rx',
      pick(
        {
          intro: 0.34,
          cw: -0.12,
          cs: 0.55,
          dw: -0.42,
          dash: 0.6,
          leap: 0.05,
          hang: 0.16,
          dive: 0.12,
          throw: 0.12,
          guard: 0.42,
          rest: 0.42,
        },
        st,
        0.28,
      ),
      quick,
    ),
    ry = a.to(
      'ry',
      pick(
        {
          intro: -0.24,
          cw: alt ? 0.12 : -0.42,
          cs: alt ? -0.02 : -0.2,
          dw: -0.22,
          dash: -0.2,
          leap: 0.24,
          hang: 0.34,
          dive: 0.05,
          throw: 0.4,
          guard: -0.16,
          rest: -0.46,
        },
        st,
        -0.42,
      ),
      quick,
    ),
    air = st === 'leap' || st === 'hang' || st === 'dive',
    hx = sin(lean) * 0.76,
    ny = hip + cos(lean) * 0.76;
  P.glow(f.x, f.y - 1, 2.4, K.violet, 0.25);
  L.set(
    P,
    f.x + a.push.v + (w > 0.4 ? sin(t * 60) * 0.014 : 0),
    f.y,
    a.pose({ pivot: air ? 1 : 0, sy: st === 'dive' ? 1.12 : 1 }),
  );
  // 裾の長い外套。五枚の鏡片が、動きを追って流れる。
  const rush = st === 'dash' ? 0.75 : 0;
  for (let i = 4; i >= 0; i--) {
    const fl = a.lag.v * (1 + i * 0.35) - rush * (0.6 + i * 0.22) + sin(t * (rush ? 22 : 3.2) - i * 0.8) * 0.06,
      lift = st === 'dive' || (air && !up) ? 0.75 : Math.abs(fl) * 0.45;
    L.shard(
      hx * 0.7 - 0.06 - i * 0.04,
      ny - 0.08,
      hx * 0.1 - 0.26 - i * 0.2 + fl,
      0.08 + i * 0.13 + lift,
      0.2,
      mix3(INK, prism(0.7 + i * 0.07), 0.18 + i * 0.03),
      1.3,
      0.35,
    );
  }
  for (const far of [1, 0]) {
    const p = foot(ph + far * 0.5, 0.32, 0.2),
      s = far ? 0 : 1;
    let fx = lerp(far ? -0.34 : 0.26, p[0], mv),
      fy = p[1] * mv;
    if (st === 'cs') fx = s ? 0.62 : -0.6;
    if (st === 'cw') fx = s ? 0.22 : -0.5;
    if (st === 'dw') fx = s ? 0.4 : -0.72;
    if (st === 'dash') ((fx = s ? 0.5 : -0.95), (fy = s ? 0.24 : 0.3));
    if (st === 'intro' || st === 'rest') fx = s ? 0.42 : -0.4;
    if (air) ((fx = s ? 0.16 : -0.24), (fy = st === 'dive' ? (s ? 0.5 : 0.1) : up ? (s ? 0.42 : 0.06) : 0.34));
    fx = a.to('fx' + far, fx, mv ? 60 : 28);
    fy = a.to('fy' + far, fy, mv ? 60 : 28);
    L.limb(far ? -0.06 : 0.06, hip, fx, fy + 0.05, 0.45, 0.45, -1, [0.12, 0.09, 0.055], far ? DARK : INK, 1);
    L.cap(fx, fy + 0.05, 0.055, fx + 0.17, fy + 0.03, 0.03, far ? DARK : INK, 0.9, 0);
  }
  L.quad(-0.17, hip - 0.08, hx - 0.28, ny, hx + 0.27, ny, 0.17, hip - 0.08, 0.08, INK, 1.6, 0.05);
  L.shard(hx - 0.02, ny + 0.02, hx - 0.5 + a.lag.v * 0.2, ny + 0.16, 0.12, mix3(INK2, K.violet, 0.5), 1.3, 0.5);
  const nod = a.to('nod', st === 'intro' ? 0.13 * (1 - w) : st === 'rest' ? 0.1 : 0, 9),
    cx = hx + 0.06 + nod * 0.5,
    cy = ny + 0.25 - nod;
  L.circ(cx, cy, 0.22, INK, 1.6, 0);
  L.shard(cx - 0.03, cy + 0.4, cx + 0.12 + nod, cy - 0.26, 0.17, mix3(prism(t * 0.07 + 0.6), K.bone, 0.55), 1.2, 0.7);
  // 兜の房は髪のように遅れる
  for (let i = 0; i < 3; i++)
    L.shard(
      cx - 0.04,
      cy + 0.12,
      cx - 0.42 - i * 0.12 + a.lag.v * (0.6 + i * 0.3) - rush * 0.5,
      cy + 0.5 - i * 0.22 + sin(t * 3 - i) * 0.05 - rush * 0.3,
      0.075,
      mix3(K.violet, K.bone, 0.3 - i * 0.08),
      1.2,
      0.5,
    );
  L.cap(cx + 0.03, cy + 0.02, 0.025 + hot * 0.012, cx + 0.18, cy + 0.02, 0.025 + hot * 0.012, K.foe, 0, 0);
  L.glow(cx + 0.12, cy, 0.5 + hot * 0.4, K.foe, 0.6);
  const gx = hx + rx,
    gy = ny + ry,
    ux = cos(ang),
    uy = sin(ang);
  L.limb(hx + 0.02, ny - 0.1, gx, gy, 0.33, 0.34, 1, [0.085, 0.07, 0.055], INK, 1);
  L.shard(
    gx - ux * 0.3,
    gy - uy * 0.3,
    gx + ux * 1.6,
    gy + uy * 1.6,
    0.1,
    mix3(K.bone, K.foe, hot ? 0.5 : 0.1),
    1,
    0.6,
  );
  L.cap(
    gx - uy * 0.13,
    gy + ux * 0.13,
    0.026,
    gx + uy * 0.13,
    gy - ux * 0.13,
    0.026,
    mix3(K.violet, K.bone, 0.4),
    0.5,
    0,
  );
  if (hot) {
    L.glow(gx + ux, gy + uy, 1.2, K.foe, 0.7);
    glint(P, ...L.at(gx + ux * 1.6, gy + uy * 1.6), clamp(a.stT / 0.28, 0, 1), 1.1);
  }
  return [gx, gy, ux, uy];
}

export const BOSS_ART = {
  // ---- 珊瑚守 ----
  coral(P, f, a, g) {
    const t = a.clock,
      st = f.st,
      ac = g.pal.accent,
      w = a.wind(f),
      go = st === 'ch',
      hopw = st === 'hopw',
      hop = st === 'hop',
      stun = st === 'stun',
      spit = after(a, 'spw', 0.28),
      load = st === 'spw' ? smooth(0, 1, w) : 0,
      paw = st === 'chw' ? sin(clamp(w * 2.2, 0, 2) * Math.PI) : 0,
      calm = st === 'intro' ? smooth(0, 0.6, w) : 1,
      H = a.to(
        'H',
        { hopw: 0.9, hop: 1.42, chw: 1.1, ch: 1.28, stun: 0.8, rest: 1.14, spw: 1.28 }[st] ?? 0.6 + 0.7 * calm,
        hopw ? 18 : hop ? 34 : 9,
      ),
      ph = go ? a.dist / 3.4 : a.dist / 1.8,
      br = sin(t * (st === 'rest' ? 6 : 2.3)) * (st === 'rest' ? 0.05 : 0.025),
      gal = go ? sin(ph * TAU) : 0,
      rot =
        a.to(
          'rot',
          go ? 0.1 : st === 'chw' ? 0.1 : stun ? -0.14 : hop ? clamp(f.vy * 0.016, -0.24, 0.3) : load ? -0.1 : 0,
          10,
        ) +
        gal * 0.06,
      tremble = (hopw || st === 'chw') && w > 0.35 ? sin(t * 62) * 0.025 * w : 0;
    P.glow(f.x, f.y - 1.2, 3.6, st === 'chw' || hopw ? K.foe : ac, 0.25);
    L.set(P, f.x + a.push.v + tremble, f.y, a.pose({ rot, pivot: hop ? 1.2 : 0 }));
    const by = H + br + (go ? Math.abs(gal) * 0.12 : 0);
    // 脚: 普段は踏みしめ、突進では前後の組で地を蹴る
    const legs = [
      [-0.95, 1, 0.5],
      [0.62, 1, 0],
      [-0.72, 0, 0.62],
      [0.92, 0, 0.12],
    ];
    legs.forEach(([lx, far, o], i) => {
      let fx = lx * 1.12,
        fy = 0;
      if (go) {
        const p = foot(ph + o, 0.62, 0.5);
        fx = lx + p[0];
        fy = p[1];
      } else if (Math.abs(f.vx) > 0.4 && f.ground && !stun) {
        const p = foot(ph + o, 0.2, 0.16);
        fx = lx + p[0];
        fy = p[1];
      }
      if (hop) ((fx = lx * (f.vy < 0 ? 0.92 : 1.2) + (f.vy < 0 ? -0.16 : 0)), (fy = f.vy < 0 ? -0.1 : 0.12));
      if (i === 3 && paw) ((fx += paw * -0.36), (fy = Math.max(0, paw) * 0.3));
      if (stun) fx = lx * 1.35;
      fx = a.to('lx' + i, fx, go ? 60 : 24);
      fy = a.to('ly' + i, fy, go ? 60 : 24);
      L.limb(lx, by - 0.1, fx, fy + 0.2, 0.62, 0.6, lx < 0 ? -1 : 1, [0.4, 0.27, 0.2], far ? DARK : INK, 1);
      for (let j = 0; j < 2; j++)
        L.shard(fx + j * 0.12, fy + 0.16, fx + 0.28 + j * 0.1, fy + 0.02, 0.09, K.rose, 1, 0.2);
    });
    // 尾
    let px = -1.4,
      py = by + 0.1;
    for (let i = 1; i <= 4; i++) {
      const nx = -1.4 - i * 0.3,
        ny =
          by + 0.1 + sin(t * 2.2 - i * 0.7) * 0.09 * i + a.lag.v * 0.5 * i * (go ? -0.3 : 0.4) + (hopw ? 0.1 * i : 0);
      L.cap(px, py, 0.34 - i * 0.07, nx, ny, 0.28 - i * 0.07, INK, 1.2, 0.05);
      px = nx;
      py = ny;
    }
    L.shard(px, py, px - 0.4, py + 0.2, 0.14, mix3(ac, K.rose, 0.4), 1.2, 0.4);
    // 背の珊瑚。一枚ずつ遅れて揺れる。
    for (let i = 0; i < 9; i++) {
      const u = i / 8,
        h = 0.7 + sin(u * 3.1) * 0.8 + (i % 2) * 0.25 + load * 0.12,
        sw = sin(t * 1.6 + i) * 0.04 + a.lag.v * (0.9 + (i % 3) * 0.2) + (hop ? f.vy * 0.006 : 0);
      L.shard(
        -1.2 + u * 2.3,
        by + 0.4,
        -1.55 + u * 2.3 + sw,
        by + 0.5 + h * (hopw ? 0.86 : 1),
        0.2,
        mix3(mix3(INK2, ac, 0.45), prism(u * 0.6 + t * 0.03), 0.35 + load * 0.2),
        1.5,
        0.4,
      );
    }
    L.cap(-0.78, by, 0.84, 0.1, by + 0.02, 0.8, INK, 1.6, 0.05);
    L.cap(0.1, by + 0.02, 0.8, 0.8, by + 0.06, 0.88, INK, 1.6, 0.05);
    // 首と頭
    const hy =
        a.to(
          'hy',
          { ch: -0.34, chw: -0.42, stun: -0.55, hopw: -0.12, rest: -0.18, spw: 0.5 }[st] ??
            (st === 'intro' ? lerp(-0.5, 0.35, smooth(0.45, 0.8, w)) : 0.04),
          go ? 24 : 11,
        ) -
        spit * 0.75,
      hxx = a.to('hx', { ch: 1.72, chw: 1.42, spw: 1.12, stun: 1.5 }[st] ?? 1.38, 14) + spit * 0.4,
      ha =
        a.to(
          'ha',
          { ch: -0.75, chw: -0.62, spw: 0.5, stun: -0.35 }[st] ?? (st === 'intro' ? 0.45 * smooth(0.5, 0.8, w) : 0),
          12,
        ) -
        spit * 0.8,
      hh = by + hy + sin(t * 2.3 - 0.8) * 0.03,
      jaw = Math.max(
        load * 0.5,
        spit,
        st === 'intro' ? smooth(0.55, 0.75, w) : 0,
        st === 'rest' || stun ? 0.3 + 0.2 * sin(t * 6) : 0,
      ),
      cq = cos(ha),
      sq = sin(ha),
      R = (x, y) => [hxx + x * cq - y * sq, hh + x * sq + y * cq];
    L.cap(0.8, by + 0.05, 0.6, hxx - 0.1, hh, 0.46, INK, 1.4, 0);
    L.cap(...R(0.05, -0.14), 0.26, ...R(0.55, -0.24 - jaw * 0.3), 0.14, INK, 1.2, 0);
    if (jaw > 0.1) L.glow(...R(0.42, -0.1), 1.1, K.foe, jaw);
    L.cap(...R(-0.02, 0.05), 0.5, ...R(0.42, 0.02), 0.28, INK, 1.5, 0);
    for (let i = 0; i < 3; i++)
      L.shard(...R(0.28 + i * 0.14, -0.16), ...R(0.3 + i * 0.14, -0.36), 0.05, K.bone, 0.6, 0.2);
    for (const s of [0, 1]) {
      let p = R(0.05 - s * 0.32, 0.36),
        an = 0.66 + ha - s * 0.05;
      for (let i = 0; i < 4; i++) {
        const q = [p[0] + cos(an + 0.9) * 0.42, p[1] + sin(an + 0.9) * 0.42];
        L.cap(p[0], p[1], 0.14 - i * 0.027, q[0], q[1], 0.11 - i * 0.027, mix3(ac, K.bone, 0.25 + i * 0.15), 1.4, 0.35);
        if (i)
          L.shard(
            p[0],
            p[1],
            p[0] + cos(an + 2) * 0.45,
            p[1] + sin(an + 2) * 0.45,
            0.07,
            mix3(ac, K.bone, 0.4),
            1,
            0.35,
          );
        p = q;
        an -= 0.26;
      }
    }
    const open = stun ? 0.25 : a.blink < 0 ? 0.15 : 1,
      e0 = R(0.3, 0.12),
      e1 = R(0.06, 0.2);
    L.glow(...e0, 0.9 + (st === 'chw' ? w * 0.8 : 0), K.foe, 0.7);
    for (const [e, r] of [
      [e0, 0.11],
      [e1, 0.075],
    ])
      L.cap(e[0] - r * 0.5, e[1], r * open, e[0] + r * 0.5, e[1], r * open, K.foeHot, 0, 0);
    if (st === 'chw' || hopw) glint(P, ...L.at(...e0), clamp(a.stT / 0.3, 0, 1), 1.5);
    if (stun)
      for (let i = 0; i < 4; i++) {
        const b = t * 4 + (i * TAU) / 4;
        L.shard(
          hxx + cos(b) * 0.8 - 0.1,
          hh + 1 + sin(b) * 0.2,
          hxx + cos(b) * 0.8 + 0.1,
          hh + 1 + sin(b) * 0.2,
          0.09,
          K.gold,
          0,
          0.3,
        );
      }
    if (go)
      for (let i = 0; i < 4; i++)
        L.shard(
          -1.8 - i * 0.3,
          0.4 + i * 0.5,
          -3.4 - sin(t * 40 + i) * 0.4,
          0.4 + i * 0.5,
          0.05,
          [...K.foe, 0.5],
          0,
          0,
        );
  },

  // ---- 滴主 ----
  drip(P, f, a) {
    const t = a.clock,
      st = f.st,
      w = a.wind(f),
      dive = st === 'dive',
      sit = st === 'sit',
      sp = Math.hypot(f.vx, f.vy),
      beat = (t * 0.62) % 1,
      pump =
        sit || dive
          ? 0
          : track(
              [
                [0, 0, 0.5],
                [0.25, 1],
                [0.4, 0.9, 1.4],
                [1, 0],
              ],
              beat,
            ),
      cast = st === 'ringw' ? smooth(0.2, 1, w) : 0,
      wd = st === 'divew' ? smooth(0, 1, w) : 0,
      s =
        a.to('s', dive ? 0.74 : sit ? 1.3 : wd ? 0.8 : 1, dive ? 30 : 10) *
        (1 + f.sq * 0.22 + cast * 0.14 - pump * 0.07),
      h =
        a.to('h', dive ? 1.4 : sit ? 0.62 : wd ? 1.16 : 1, dive ? 30 : 10) *
        (1 - f.sq * 0.22 + cast * 0.08 + pump * 0.08),
      vx = a.to('vx', f.vx, 5),
      vy = a.to('vy', dive ? f.vy : f.vy, 7),
      y = f.y - f.h / 2 - 0.3 - pump * 0.1 + (sit ? 0.45 : 0);
    P.glow(f.x, y, 4, K.aqua, 0.4);
    L.set(P, f.x + a.push.v, y, { turn: 1, rot: clamp(vx * 0.045, -0.35, 0.35) + a.lean.v * f.face });
    // 触腕: 潜る前は束ね、落ちたあとは床へ広がる
    for (let i = 0; i < 10; i++) {
      const u = (i - 4.5) / 4.5;
      let px = u * 0.95 * s,
        py = -0.35;
      const seg = sit ? 0.12 : dive ? 0.26 : 0.34 - pump * 0.05,
        out = sit ? 0.34 : wd ? -0.12 : 0.05 - pump * 0.05 + cast * 0.16;
      for (let j = 0; j < 6; j++) {
        const nx = px + sin(t * 2.3 + i * 0.9 - j * 0.7) * (sit ? 0.05 : 0.11) - vx * 0.02 * j + u * out,
          ny = Math.max(py - seg + Math.max(0, vy) * 0.02 * j * (dive ? 1.4 : 0.6) + cast * 0.05 * j, sit ? -0.98 : -9);
        L.cap(
          px,
          py,
          0.12 - j * 0.016,
          nx,
          ny,
          0.1 - j * 0.016,
          mix3(INK2, mix3(K.aqua, prism(i / 10 + t * 0.05), 0.4), 0.3 + j * 0.12),
          1,
          0.3,
        );
        px = nx;
        py = ny;
      }
      L.glow(px, py, 0.35, K.cyan, 0.5);
    }
    // 傘
    const skin = [0.12, 0.13, 0.3, 0.96];
    L.cap(-0.55 * s, 0, 0.85 * h, 0.55 * s, 0, 0.85 * h, skin, 1.8, 0.25);
    for (let i = 0; i < 5; i++) {
      const u = (i - 2) / 2;
      L.cap(u * 0.98 * s, -0.4 * h, 0.17, u * 1.04 * s, -0.58 * h - pump * 0.08, 0.12, skin, 0.5, 0.3);
    }
    for (let i = 0; i < 9; i++) {
      const u = (i - 4) / 4,
        lag = -vx * 0.03 + sin(t * 2 - i * 0.6) * 0.03;
      L.shard(
        u * 0.95 * s,
        0.45 * h,
        u * (1.35 + cast * 0.3) * s + lag,
        (1.42 - Math.abs(u) * 0.6 + (i % 2) * 0.14 + cast * 0.2) * h + vy * 0.012,
        0.15,
        mix3(K.aqua, prism(i / 9 + t * 0.04), 0.5),
        1.4,
        0.4,
      );
    }
    // 体の中をのぼる泡
    for (let i = 0; i < 5; i++) {
      const u = (t * 0.35 + i * 0.21) % 1;
      L.circ(
        sin(i * 2.4) * 0.6 * s,
        (-0.5 + u * 1.1) * h,
        0.05 + 0.03 * sin(i),
        [...K.cyan, 0.5 * sin(u * Math.PI)],
        1,
        0.4,
      );
    }
    const hot = cast || wd || (st === 'bolts' ? 0.6 : 0),
      open = sit ? 0.35 : a.blink < 0 ? 0.12 : 0.85 + hot * 0.5;
    L.glow(0, -0.05, 1.3 + hot * 1.2, K.foe, 0.6 + hot * 0.4);
    L.shard(-0.44, -0.05, 0.44, -0.05, 0.22 * open, K.foeHot, 0, 0);
    L.circ(a.lk[0] * 0.2, -0.05 - a.lk[1] * 0.06, 0.12 * Math.min(1, open + 0.2), K.foe, 0, 0);
    if (wd || cast) glint(P, ...L.at(0, -0.05), clamp(a.stT / 0.35, 0, 1), 1.7);
    if (cast)
      for (let i = 0; i < 9; i++) {
        const b = t * 1.6 + (i * TAU) / 9;
        L.circ(cos(b) * (2.4 - cast * 0.7), sin(b) * (2 - cast * 0.6), 0.03 + cast * 0.1, K.foeHot, 0, 0);
      }
    if (dive)
      for (let i = -2; i <= 2; i++) L.shard(i * 0.45, 1, i * 0.5, 3.4 - Math.abs(i) * 0.5, 0.06, [...K.foe, 0.5], 0, 0);
  },

  // ---- 鏡騎士 ----
  mirror(P, f, a) {
    const w = ['dw', 'cw', 'hang', 'leapw', 'intro'].includes(f.st) ? a.wind(f) : 0;
    knight(P, f, a, w);
    if (f.st === 'guard') {
      const o = outBack(clamp(a.stT / 0.16, 0, 1)),
        b = f.face > 0 ? 0 : Math.PI,
        y = f.y - 1;
      P.arc(f.x, y, 1.3 * o, b - 1.1, b + 1.1, 0.12, [...K.cyan, 0.85], 0.7);
      P.arc(f.x, y, 1.48 * o, b - 0.7, b + 0.7, 0.03, [...K.cyan, 0.6], 0.7);
      P.glow(f.x + f.face, y, 1.5, K.cyan, 0.4);
    }
  },

  // ---- 深根の顎 ----
  root(P, f, a) {
    const F = f.A.floor,
      t = a.clock,
      st = f.st,
      d = f.face,
      u = f.up,
      n = f.neck,
      w = a.wind(f),
      roar = st === 'howl' ? smooth(0, 0.3, w) * (1 - smooth(0.9, 1, w)) : 0,
      spit = after(a, 'spit', 0.25);
    if (st === 'dig' || st === 'chase' || st === 'floor') P.glow(f.x, F, 2.4, K.foe, 0.2 + sin(t * 6) * 0.08);
    if (st === 'emerge')
      for (let i = 0; i < 7; i++) {
        const o = (i - 3) * 0.36;
        P.shard(
          f.x + o,
          F + 0.2,
          f.x + o * 1.5,
          F - (0.3 + w * 0.9 + sin(t * 50 + i * 2) * 0.12) * (1 - Math.abs(i - 3) * 0.2),
          0.16,
          mix3(INK2, K.foe, 0.3 + w * 0.5),
          1,
          0.3,
        );
      }
    if (u < 0.03) return;
    const sway = sin(t * 1.5) * 0.12,
      hx = f.x + d * (0.35 + n * 3.9 - roar * 0.35 + spit * 0.5) + sway + a.push.v * 1.6,
      hy =
        F -
        (2.1 - Math.max(0, n) * 1.15 + roar * 0.55 + (st === 'bitew' ? w * 0.35 : 0)) * u +
        sin(t * 2.2) * 0.06 +
        spit * 0.3;
    P.glow(hx, hy, 3, K.foe, 0.3);
    for (let i = 0; i < 8; i++) {
      const s = (i - 3.5) * 0.4,
        o = sin(t * 1.8 + i) * 0.2 + sin(t * 24 + i) * 0.05 * roar;
      let px = f.x + s * 1.6,
        py = F + 0.3;
      for (let j = 1; j <= 3; j++) {
        const nx = f.x + s * (1.6 + j * 0.28) + o * (j / 3) ** 2,
          ny = F + 0.3 - (0.34 + (i % 3) * 0.13) * j * u;
        P.cap(px, py, 0.26 - j * 0.05, nx, ny, 0.21 - j * 0.055, i % 2 ? DARK : INK2, 1.1, 0.15);
        px = nx;
        py = ny;
      }
    }
    let px = f.x,
      py = F + 0.5;
    const seg = [];
    for (let i = 1; i <= 8; i++) {
      const k = i / 8,
        nx = lerp(f.x, hx - d * 0.3, k * k) + sin(t * 2.4 - i * 0.7) * 0.09 * (1 - Math.max(0, n)) + a.push.v * k * 0.8,
        ny = lerp(F + 0.5, hy, sin(k * 1.57)) - sin(t * 3 - i * 0.8) * 0.03;
      P.cap(px, py, 0.87 - i * 0.042, nx, ny, 0.87 - (i + 1) * 0.042, INK, 1.4, 0.06);
      seg.push([nx, ny]);
      px = nx;
      py = ny;
    }
    seg.forEach(([x, y], i) => {
      if (i % 2) return;
      const fl = sin(t * 3 - i) * 0.12 + roar * 0.25;
      for (const s of [-1, 1])
        P.shard(x, y, x + s * (0.98 + roar * 0.1), y - 0.35 - fl, 0.16, mix3(INK2, K.violet, 0.4), 1.2, 0.4);
    });
    // 顎: 噛みつきは伸びきる寸前まで開き、届いた瞬間に閉じる
    const want =
        st === 'bite'
          ? n < 0.72
            ? 1.25
            : 0.04
          : st === 'bitew'
            ? 0.5 + w * 0.7
            : st === 'spit'
              ? 0.25 + w * 0.6
              : roar
                ? 1.15 + sin(t * 40) * 0.08
                : 0.16 + 0.07 * sin(t * 2.4),
      o = a.to('jaw', want, st === 'bite' ? 46 : 13) * 0.55 + spit * 0.4;
    if (st === 'bite' && n > 0.72 && !a.snap) {
      a.snap = true;
      a.sq.kick(3);
    }
    if (st !== 'bite') a.snap = false;
    const tilt = -roar * 0.5 * d + a.lean.v * 0.6 + (st === 'bitew' ? -0.2 * w * d : 0);
    for (const s of [-1, 1]) {
      const b = (d > 0 ? s * o : Math.PI - s * o) + tilt,
        ex = hx + cos(b) * 1.35,
        ey = hy + sin(b) * 1.2 + s * 0.12;
      P.cap(hx - d * 0.1, hy + s * 0.18, 0.5, ex, ey, 0.16, INK, 1.5, 0.05);
      for (let i = 1; i < 6; i++) {
        const q = i / 6,
          tx = lerp(hx, ex, q),
          ty = lerp(hy + s * 0.1, ey, q);
        P.shard(tx, ty, tx + d * 0.05, ty - s * (0.42 - q * 0.12), 0.09, mix3(K.bone, K.foe, 0.2), 0.8, 0.2);
      }
    }
    const heat = clamp(o * 1.3, 0, 1);
    P.glow(hx + d * 0.3, hy, 1.2 + heat * 0.5, K.foe, 0.3 + heat * 0.5);
    const open = a.blink < 0 ? 0.2 : 1;
    for (let i = 0; i < 3; i++) {
      const r = 0.1 - i * 0.02,
        x = hx - d * (0.05 + i * 0.27),
        y = hy - 0.42 - i * 0.04;
      P.cap(x - r * 0.4, y, r * open, x + r * 0.4, y, r * open, K.foeHot, 0, 0);
    }
    for (let i = 0; i < 6; i++)
      P.shard(
        hx - d * i * 0.2,
        hy - 0.4,
        hx - d * (0.4 + i * 0.3) - a.push.v,
        hy - 1.2 + i * 0.12 - roar * 0.25 + sin(t * 2.4 - i * 0.6) * 0.05,
        0.13,
        mix3(K.violet, prism(i * 0.15 + t * 0.04), 0.5),
        1.3,
        0.5,
      );
    if (st === 'bitew') glint(P, hx + d * 0.1, hy - 0.42, clamp(a.stT / 0.35, 0, 1), 1.6);
    if (roar)
      for (let i = 0; i < 2; i++)
        P.ring(
          hx + d * 0.6,
          hy,
          0.6 + ((t * 1.6 + i * 0.5) % 1) * 2.6,
          0.05,
          [...K.foe, 0.5 * (1 - ((t * 1.6 + i * 0.5) % 1))],
          0.6,
        );
  },

  // ---- 虹冠の王 ----
  crown(P, f, a) {
    const t = a.clock,
      st = f.st,
      ph = f.phase,
      w = a.wind(f),
      vis = f.a,
      dash = st === 'dash',
      dw = st === 'dw',
      sw = st === 'slamw',
      sl = st === 'slam',
      tired = st === 'tired',
      cast = ['volley', 'pillars', 'rain', 'burst', 'cross', 'roots'].includes(st) ? 1 : 0,
      hot = dw || sw ? 1 : 0,
      quick = dash || sl ? 42 : 13,
      lean = a.to('lean', dash ? 0.72 : dw ? 0.3 : tired ? 0.42 : sw ? -0.12 : cast ? -0.12 : 0.03, quick),
      drop = a.to('drop', tired ? 0.62 : dw ? 0.42 : sw ? -0.1 : 0, 12) + sin(t * (tired ? 5 : 1.8)) * 0.03,
      ang = a.to(
        'ang',
        dash || dw ? 0.03 : sw ? -1.5 : sl ? -1.55 : tired ? -1.25 : cast ? 1.57 : -0.95 + sin(t * 1.5) * 0.07,
        quick + 6,
      ),
      rx = a.to('rx', dash ? 0.72 : dw ? -0.4 : sw ? 0.16 : sl ? 0.12 : tired ? 0.52 : cast ? 0.34 : 0.5, quick + 4),
      ry = a.to('ry', dash ? -0.2 : dw ? -0.3 : sw ? 0.62 : sl ? -0.3 : tired ? -0.42 : cast ? 0.42 : -0.5, quick + 4),
      ny = 1.72 - drop,
      hx = sin(lean) * 0.85;
    P.glow(f.x, f.y - 1.3, 4, f.hue, 0.35);
    // 消える間際は、縦の光に細く畳まれる
    L.set(
      P,
      f.x + a.push.v + (hot && w > 0.4 ? sin(t * 60) * 0.02 : 0),
      f.y,
      a.pose({ sx: 0.15 + 0.85 * vis ** 0.7, sy: 1 + (1 - vis) * 0.55 + (sl ? 0.14 : 0), pivot: 1.2 }),
    );
    const rush = dash ? 1 : 0;
    for (let i = 0; i < 9; i++) {
      const u = (i - 4) / 4,
        fl = sin(t * (rush ? 20 : 2.4) + i * 0.8) * 0.1 + a.lag.v * (1.2 - u * 0.5) - rush * (1.15 - u * 0.4),
        lift = Math.abs(fl) * 0.3 + (sl ? 1.1 : f.vy > 6 ? 0.6 : 0) + Math.abs(u) * 0.12;
      L.shard(
        hx + u * 0.2,
        ny - 0.02,
        u * (0.78 + (tired ? 0.35 : 0)) + fl,
        -0.12 + lift + (tired ? 0.12 : 0),
        0.27,
        mix3(INK, prism(i / 9 + t * 0.03), 0.16),
        1.5,
        0.3,
      );
    }
    // 空いた手: 術のときは掲げ、膝をつくときは床へ
    const lx = a.to('lx', cast ? -0.62 : tired ? -0.45 : dash ? -0.6 : -0.4, 12),
      ly = a.to('ly', cast ? 0.5 + sin(t * 4) * 0.05 : tired ? -0.95 : -0.55, 12);
    L.limb(hx - 0.1, ny - 0.12, hx + lx, ny + ly, 0.42, 0.42, -1, [0.09, 0.07, 0.05], DARK, 1);
    if (cast) {
      const k = Math.min(1, a.stT / 0.25);
      L.glow(hx + lx, ny + ly + 0.2, 1.3 * k, f.hue, 0.9);
      for (let i = 0; i < 5; i++) {
        const b = t * 4 + (i * TAU) / 5;
        L.shard(
          hx + lx + cos(b) * 0.2,
          ny + ly + 0.25 + sin(b) * 0.2,
          hx + lx + cos(b) * (0.42 + 0.08 * k),
          ny + ly + 0.25 + sin(b) * (0.42 + 0.08 * k),
          0.05,
          prism(i / 5 + t * 0.2),
          0,
          0.5,
        );
      }
    }
    L.quad(-0.18, ny - 0.75, hx - 0.33, ny + 0.02, hx + 0.33, ny + 0.02, 0.18, ny - 0.75, 0.1, INK, 1.6, 0.05);
    const br = sin(t * (tired ? 5 : 1.8)) * (tired ? 0.05 : 0.02);
    for (const s of [-1, 1])
      for (let i = 0; i < 2; i++)
        L.shard(
          hx + s * 0.13,
          ny - 0.02 - i * 0.12,
          hx + s * (0.86 - i * 0.2) + a.lag.v * 0.2,
          ny + 0.24 - i * 0.24 + br,
          0.15,
          mix3(f.hue, K.bone, 0.3 - i * 0.2),
          1.4,
          0.5,
        );
    const nod = a.to('nod', tired ? 0.18 : 0, 8),
      cx = hx + 0.04 + nod * 0.6,
      cy = ny + 0.34 - nod + br;
    L.circ(cx, cy, 0.26, INK, 1.6, 0);
    const eo = tired ? 0.35 : a.blink < 0 ? 0.15 : 1;
    L.cap(cx + 0.09, cy, 0.045 * eo, cx + 0.11, cy, 0.045 * eo, K.foeHot, 0, 0);
    L.cap(cx + 0.2, cy, 0.035 * eo, cx + 0.22, cy, 0.035 * eo, K.foeHot, 0, 0);
    // 冠: 追いつめるほど欠け、残った欠片が浮いて巡る
    for (let i = 0; i < 7; i++) {
      const u = (i - 3) / 3,
        broken = (i % 3 === 1 && ph > 1) || (i % 2 === 0 && ph > 2),
        c = prism(i / 7 + t * 0.08);
      if (broken) {
        const b = t * 0.9 + i * 0.9,
          x = cx + cos(b) * 0.95,
          y = cy + 0.55 + sin(b) * 0.24;
        L.shard(x, y - 0.14, x + sin(t * 2 + i) * 0.08, y + 0.18, 0.07, [...c, 0.85], 1, 0.5);
      } else
        L.shard(
          cx + u * 0.27,
          cy + 0.2,
          cx + u * 0.6 + a.lag.v * 0.15,
          cy + 0.98 - Math.abs(u) * 0.35,
          0.12,
          c,
          1.3,
          0.5,
        );
    }
    L.glow(cx, cy + 0.5, 1.3, K.gold, 0.5);
    const gx = hx + rx,
      gy = ny + ry,
      ux = cos(ang),
      uy = sin(ang);
    L.limb(hx + 0.08, ny - 0.1, gx, gy, 0.42, 0.42, 1, [0.09, 0.075, 0.055], INK, 1);
    L.shard(gx - ux * 0.4, gy - uy * 0.4, gx + ux * 2.2, gy + uy * 2.2, 0.15, mix3(f.hue, K.bone, 0.45), 1, 0.5);
    L.cap(gx - uy * 0.2, gy + ux * 0.2, 0.04, gx + uy * 0.2, gy - ux * 0.2, 0.04, K.gold, 0.6, 0);
    if (hot) {
      L.glow(gx + ux * 1.3, gy + uy * 1.3, 1.5, K.foe, 0.8);
      glint(P, ...L.at(gx + ux * 2.2, gy + uy * 2.2), clamp(a.stT / 0.3, 0, 1), 1.4);
    }
  },
};

/** 倒れるボス: 体のひびから光が漏れ、だんだん強くなる */
export function cracks(P, f, a) {
  const u = clamp(1 - f.dying / 1.9, 0, 1),
    x = f.x,
    y = f.y - f.h / 2;
  P.glow(x, y, 1.5 + u * 4.5, [1, 0.96, 1], 0.35 + u * 0.65);
  for (let i = 0; i < 12; i++) {
    const on = smooth(i / 14, i / 14 + 0.25, u);
    if (!on) continue;
    const b = i * 2.399 + a.clock * 0.12,
      l = (0.8 + (i % 4) * 0.5) * on * (1 + u) + sin(a.clock * 30 + i) * 0.1;
    P.shard(
      x + cos(b) * 0.1,
      y + sin(b) * 0.1,
      x + cos(b) * l * 1.6,
      y + sin(b) * l * 1.6,
      0.1 + u * 0.08,
      mix3([1, 1, 1], prism(i / 12), 0.3),
      0,
      0.4,
    );
  }
}

/** 鏡騎士の幻。実体と同じ動きを、透けた一色で描く。 */
const ghost = new Strokes(220);
export function drawPhantom(P, s, g, dt) {
  const wait = s.t < s.wait,
    a = (s.ani ||= new Motion(s));
  s.st = wait ? 'dw' : 'dash';
  s.k0 = s.wait;
  s.k = s.wait - s.t;
  s.vx = wait ? 0 : s.face * s.v;
  s.vy = 0;
  s.h = 1.9;
  s.weight = 1;
  s.flash = 0;
  s.ground = true;
  if (wait) a.v.lean ??= 0.34;
  a.update(s, g, dt);
  ghost.begin();
  knight(ghost, s, a, wait ? a.wind(s) : 0);
  const v = wait ? clamp(s.t / s.wait, 0, 1) * 0.7 : 0.85;
  P.glow(s.x, s.y - 1, 2.6, K.violet, 0.5 * v);
  P.add(ghost, null, v);
  P.add(ghost, [0.52, 0.38, 0.85], v * 0.42);
}
