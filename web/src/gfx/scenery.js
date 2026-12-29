import { RibbonSet } from './ribbon.js';
import { Rng, TAU } from '../core/util.js';
import { K, mix3, prism } from '../game/colors.js';

const solid = (d, x, y) => {
  x = x < 0 ? 0 : x >= d.W ? d.W - 1 : x;
  y = y < 0 ? 0 : y >= d.H ? d.H - 1 : y;
  return d.tiles[y * d.W + x] === 1;
};

/** 枝を再帰的に伸ばす (珊瑚・根) */
function branch(set, r, x, y, a, len, w, depth, o) {
  const n = 5,
    pts = [];
  let px = x,
    py = y,
    an = a;
  const curl = r.range(-0.22, 0.22) + (o.curl || 0);
  for (let i = 0; i <= n; i++) {
    pts.push([px, py, w * (1 - (i / n) * (depth ? 0.45 : 0.9))]);
    an += curl + r.range(-0.08, 0.08);
    px += (Math.cos(an) * len) / n;
    py += (Math.sin(an) * len) / n;
    if (depth && i === 2 && r.chance(0.7))
      branch(
        set,
        r,
        px,
        py,
        an + r.pick([-1, 1]) * r.range(0.45, 0.9),
        len * r.range(0.4, 0.65),
        w * 0.55,
        depth - 1,
        o,
      );
  }
  if (depth) {
    const e = w * 0.55;
    pts.push(
      [px + Math.cos(an) * e * 0.5, py + Math.sin(an) * e * 0.5, e * 0.85],
      [px + Math.cos(an) * e, py + Math.sin(an) * e, e * 0.1],
    );
  }
  if (o.fade0) pts[0][3] = 0;
  set.add(pts, { phase: r.next(), sway: o.sway || 0, shade: o.shade || 1 });
  o = { ...o, fade0: false };
  if (depth) {
    const k = r.int(2, 3);
    for (let i = 0; i < k; i++)
      branch(
        set,
        r,
        px,
        py,
        an + (i - (k - 1) / 2) * r.range(0.5, 0.85),
        len * r.range(0.55, 0.8),
        w * 0.52,
        depth - 1,
        o,
      );
  }
}

/** 画面の端から端まで流れる長い帯 */
function sweep(s, r, x0, x1, y, amp, w, o = {}) {
  const k1 = r.range(0.05, 0.09),
    k2 = r.range(0.12, 0.2),
    p1 = r.range(0, TAU),
    p2 = r.range(0, TAU),
    p3 = r.range(0, TAU),
    pts = [];
  for (let x = x0 - 6; x <= x1 + 6; x += 1.15)
    pts.push([
      x,
      y + Math.sin(x * k1 + p1) * amp + Math.sin(x * k2 + p2) * amp * 0.35,
      w * (0.62 + 0.38 * Math.sin(x * 0.11 + p3)),
    ]);
  s.add(pts, { phase: r.next(), ...o });
}

/** 遠景・中景・近景。部屋の広さと視差に合わせて、その部屋だけの景色を組む。 */
export function backdrop(def, par, li) {
  const r = new Rng(def.id + li),
    s = new RibbonSet(),
    W = def.W,
    H = def.H,
    b = def.biome;
  // 視差レイヤー座標: カメラ中心 × par の位置に描かれる
  const x0 = W * 0.5 * par - W * 0.5 * par - 20,
    x1 = W * par + 20,
    y0 = -10,
    y1 = H * par + 12,
    sc = [2.1, 1.35, 1][li],
    dens = (x1 - x0) / [15, 11, 13][li];
  const rows = Math.max(1, Math.round((y1 - y0) / 17));
  const sw = { dawn: 2, crown: 1, coral: 1, azure: 1, amethyst: 2, obsidian: 1 }[b];
  for (let j = 0; j < rows * sw; j++)
    sweep(
      s,
      r,
      x0,
      x1,
      y0 + ((j + r.range(0.2, 0.9)) / (rows * sw)) * (y1 - y0),
      r.range(1.5, 4),
      r.range(0.35, 1.05) * sc,
      { shade: r.range(0.75, 1.05) },
    );
  for (let j = 0; j < rows; j++) {
    const by = y0 + ((j + 0.5) / rows) * (y1 - y0);
    for (let i = 0; i < dens; i++) {
      const x = x0 + ((i + r.range(0.1, 0.9)) / dens) * (x1 - x0),
        y = by + r.range(-7, 7),
        ph = r.next();
      if (b === 'dawn' || b === 'crown') {
        const w = r.range(13, 27) * (li ? 1 : 1.25),
          h = r.range(5, 11),
          Y = y + r.range(3, 7);
        s.arc(x - w / 2, Y, x + w / 2, Y + r.range(-2, 2), h, r.range(0.5, 1.2) * sc, {
          phase: ph,
          taper: 1,
          fade: 3,
          shade: r.range(0.85, 1.1),
        });
        if (r.chance(0.7))
          s.arc(x - w * 0.34, Y - 0.5, x + w * 0.34, Y - 0.5, h * 0.62, r.range(0.22, 0.45) * sc, {
            phase: ph + 0.3,
            taper: 1,
            fade: 4,
          });
        if (r.chance(0.45)) {
          const bw = r.range(1.6, 3.2),
            Q = Y - h + 3 * sc;
          s.add(
            [
              [x - bw, Q - 1, 0.04],
              [x - bw * 0.75, Q - 0.2, 0.3 * sc],
              [x - bw * 0.35, Q + 0.35, 0.55 * sc],
              [x, Q + 0.5, 0.65 * sc],
              [x + bw * 0.35, Q + 0.35, 0.55 * sc],
              [x + bw * 0.75, Q - 0.2, 0.3 * sc],
              [x + bw, Q - 1, 0.04],
            ],
            { phase: ph + 0.5, shade: 1.15 },
          );
          for (let q = 0; q < 4; q++)
            s.add(
              [
                [x + (q - 1.5) * bw * 0.4, Q + 0.6, 0.06 * sc],
                [x + (q - 1.5) * bw * 0.4, Q + 1.4 + r.range(0.5, 2.5), 0.015],
              ],
              { phase: ph + 0.6, shade: 1.2 },
            );
        }
        if (b === 'crown')
          s.add(
            [
              [x, y1 + 5, 1.5 * sc],
              [x + r.range(-1, 1), y, 1 * sc],
              [x + r.range(-1, 1), y - 14, 0.5 * sc],
              [x, y - 24, 0.05],
            ],
            { phase: ph },
          );
      } else if (b === 'coral') {
        branch(s, r, x, y + 9, -Math.PI / 2 + r.range(-0.3, 0.3), r.range(6, 10), r.range(0.7, 1.3) * sc, 3, {
          shade: r.range(0.8, 1.05),
          fade0: true,
        });
        if (r.chance(0.4))
          s.arc(x - 9, y + 4, x + 9, y + 2, r.range(4, 8), r.range(0.5, 1) * sc, { phase: ph, taper: 1, fade: 3 });
      } else if (b === 'azure') {
        const h = r.range(6, 16),
          w = r.range(0.7, 1.9) * sc;
        s.add(
          [
            [x, y - h, w * 1.5, 0],
            [x + r.range(-0.2, 0.2), y - h * 0.78, w * 1.15, 0.9],
            [x + r.range(-0.4, 0.4), y - h * 0.5, w * 0.8],
            [x + r.range(-0.4, 0.4), y - h * 0.2, w * 0.45],
            [x, y, 0.04],
          ],
          { phase: ph },
        );
        if (r.chance(0.7))
          s.add(
            [
              [x + 4, y + 15, w * 1.7, 0],
              [x + 4, y + 12, w * 1.35, 0.9],
              [x + 4 + r.range(-0.4, 0.4), y + 8, w * 0.8],
              [x + 4, y + 3, 0.05],
            ],
            { phase: ph + 0.4 },
          );
        if (r.chance(0.5))
          s.arc(x - 10, y + 2, x + 10, y + 4, r.range(2, 5), r.range(0.3, 0.8) * sc, {
            phase: ph + 0.2,
            wave: 0.5,
            taper: 1,
            fade: 3,
          });
      } else if (b === 'amethyst') {
        // 螺旋と鏡柱
        const R = r.range(3, 7),
          pts = [];
        for (let k = 0; k <= 46; k++) {
          const t = k / 46,
            a = ph * TAU + t * TAU * 1.6;
          pts.push([
            x + Math.cos(a) * R * (1 - t * 0.72),
            y + Math.sin(a) * R * (1 - t * 0.72),
            (0.65 - t * 0.5) * sc * Math.min(1, t * 7 + 0.05),
            Math.min(1, t * 9),
          ]);
        }
        s.add(pts, { phase: ph });
        const h = r.range(9, 20),
          w = r.range(0.5, 1.2) * sc;
        s.add(
          [
            [x + 6, y + h * 0.5, 0.05],
            [x + 6.2, y + h * 0.3, w],
            [x + 6.4, y - h * 0.3, w * 0.9],
            [x + 6.6, y - h * 0.5, 0.05],
          ],
          { phase: ph + 0.5, shade: 1.05 },
        );
      } else {
        branch(s, r, x, y - 10, Math.PI / 2 + r.range(-0.4, 0.4), r.range(8, 13), r.range(0.8, 1.7) * sc, 2, {
          curl: r.range(-0.15, 0.15),
          shade: r.range(0.6, 0.9),
          fade0: true,
        });
        if (r.chance(0.5))
          s.arc(x - 9, y + 8, x + 8, y + 8, r.range(3, 9), r.range(0.4, 1) * sc, {
            phase: ph,
            shade: 0.7,
            wave: 0.7,
            taper: 1,
            fade: 3,
          });
      }
    }
  }
  return s;
}

/** 手前を横切る暗い岩のアーチ */
export function foreground(def, par) {
  const r = new Rng(def.id + 'fg'),
    s = new RibbonSet(),
    W = def.W * par,
    H = def.H * par,
    n = Math.ceil(W / 34);
  for (let i = 0; i <= n; i++) {
    const x = (i / n) * W + r.range(-7, 7);
    if (r.chance(0.75))
      s.arc(x - r.range(6, 11), H + 5, x + r.range(6, 11), H + 5, r.range(4.5, 6.5), r.range(0.7, 1.3), {
        phase: r.next(),
      });
    if (r.chance(0.6))
      s.arc(x - r.range(5, 10), -5, x + r.range(5, 10), -5, -r.range(3.5, 5), r.range(0.6, 1.2), { phase: r.next() });
  }
  return s;
}

/** 床・天井・壁の縁を彩る小さな造形と、橋・棘 */
export function decorate(def, pal, pen) {
  const r = new Rng(def.id + 'deco'),
    back = new RibbonSet(),
    front = new RibbonSet(),
    W = def.W,
    H = def.H,
    b = def.biome;
  const hazard = (x, y) =>
    def.spikes.some((s) => x >= s.x - 0.5 && x < s.x + s.w + 0.5 && y >= s.y - 1 && y <= s.y + s.h + 1);
  const busy = (x, y) =>
    def.ents.some(
      (e) =>
        ['shrine', 'npc', 'stele', 'item', 'lever', 'bloom'].includes(e.t) &&
        Math.abs(e.x - x) < 1.6 &&
        Math.abs(e.y - y) < 2,
    ) || def.ents.some((e) => e.t === 'gate' && x > e.x - 0.7 && x < e.x + e.w + 0.7 && y >= e.y && y <= e.y + e.h);
  pen.begin();
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (solid(def, x, y) || def.tiles[y * W + x] !== 0) continue;
      const fx = x + r.next(),
        fl = solid(def, x, y + 1),
        ce = solid(def, x, y - 1),
        q = r.next();
      if (fl && !hazard(fx, y) && !busy(fx, y + 1)) {
        const set = r.chance(0.25) ? front : back,
          Y = y + 1.06;
        if (b === 'dawn' || b === 'coral') {
          if (q < (b === 'coral' ? 0.42 : 0.24))
            branch(
              set,
              r,
              fx,
              Y,
              -Math.PI / 2 + r.range(-0.35, 0.35),
              r.range(0.4, b === 'coral' ? 1.15 : 0.85),
              r.range(0.035, 0.07),
              2,
              { sway: 0.05, shade: 1.15 },
            );
          else if (q < 0.5)
            for (let i = 0; i < 3; i++) {
              const h = r.range(0.2, 0.5);
              set.add(
                [
                  [fx + i * 0.12, Y, 0.04],
                  [fx + i * 0.14 + 0.03, Y - h * 0.6, 0.03],
                  [fx + i * 0.2, Y - h, 0.008],
                ],
                { phase: 0.45 + r.next() * 0.2, sway: 0.09 },
              );
            }
        } else if (b === 'azure') {
          if (q < 0.16) {
            const h = r.range(0.3, 0.8);
            set.add(
              [
                [fx, Y, 0.045],
                [fx + 0.05, Y - h, 0.03],
              ],
              { phase: 0.5 },
            );
            pen.glow(fx + 0.05, Y - h - 0.05, 0.6, pal.accent, 0.35);
            pen.quad(
              fx - 0.22,
              Y - h + 0.04,
              fx - 0.09,
              Y - h - 0.16,
              fx + 0.19,
              Y - h - 0.16,
              fx + 0.32,
              Y - h + 0.04,
              0.03,
              mix3(pal.accent, K.bone, 0.25),
              1,
              0.3,
            );
          } else if (q < 0.42) {
            const h = r.range(0.25, 0.9);
            set.add(
              [
                [fx, Y, 0.17],
                [fx, Y - h * 0.5, 0.09],
                [fx, Y - h, 0.012],
              ],
              { phase: r.next() },
            );
          }
        } else if (b === 'amethyst') {
          if (q < 0.34) {
            const n = r.int(2, 4);
            for (let i = 0; i < n; i++) {
              const a = -Math.PI / 2 + (i - (n - 1) / 2) * 0.4 + r.range(-0.1, 0.1),
                h = r.range(0.35, 1.05);
              pen.shard(
                fx,
                Y,
                fx + Math.cos(a) * h,
                Y + Math.sin(a) * h,
                0.1,
                mix3(pal.mid, prism(r.next()), 0.45),
                1.2,
                0.45,
              );
            }
          }
        } else if (b === 'obsidian') {
          if (q < 0.3) {
            const a = -Math.PI / 2 + r.range(-0.7, 0.7),
              h = r.range(0.4, 1.1),
              pts = [];
            let px = fx,
              py = Y,
              an = a;
            for (let i = 0; i < 8; i++) {
              pts.push([px, py, 0.06 * (1 - i / 8.5)]);
              px += Math.cos(an) * h * 0.18;
              py += Math.sin(an) * h * 0.18;
              an += r.range(0.1, 0.5) * (q < 0.15 ? 1 : -1);
            }
            set.add(pts, { phase: r.next(), shade: 0.7, sway: 0.04 });
            if (r.chance(0.3)) pen.glow(px, py, 0.45, pal.accent, 0.5);
          }
        } else if (q < 0.3) {
          const h = r.range(0.3, 0.9),
            a = -Math.PI / 2 + r.range(-0.3, 0.3);
          pen.shard(fx, Y, fx + Math.cos(a) * h, Y + Math.sin(a) * h, 0.08, mix3(K.gold, K.bone, r.next()), 1.2, 0.35);
        }
      }
      if (ce && q > 0.5 && !busy(fx, y + 1)) {
        const Y = y - 0.12,
          l = r.range(0.4, b === 'azure' ? 2.2 : 1.5);
        if (b === 'coral' || b === 'dawn' || b === 'crown') {
          if (q > 0.72) {
            const n = r.int(2, 4);
            for (let i = 0; i < n; i++) {
              const h = l * r.range(0.5, 1),
                X = fx + i * 0.17;
              back.add(
                [
                  [X, Y, 0.05],
                  [X + 0.02, Y + h * 0.5, 0.04],
                  [X, Y + h, 0.012],
                ],
                { phase: 0.4 + i * 0.09, sway: 0.13, alpha: 0.85 },
              );
              pen.glow(X, Y + h, 0.22, pal.accent, 0.4);
            }
          }
        } else if (b === 'azure')
          back.add(
            [
              [fx, Y - 0.1, 0.24],
              [fx + 0.02, Y + l * 0.45, 0.11],
              [fx, Y + l, 0.012],
            ],
            { phase: r.next() },
          );
        else if (b === 'amethyst') {
          if (q > 0.7)
            pen.shard(
              fx,
              Y,
              fx + r.range(-0.12, 0.12),
              Y + l * 0.8,
              0.12,
              mix3(pal.mid, prism(r.next()), 0.4),
              1.1,
              0.45,
            );
        } else
          back.add(
            [
              [fx, Y, 0.1],
              [fx + r.range(-0.2, 0.2), Y + l * 0.5, 0.06],
              [fx + r.range(-0.4, 0.4), Y + l, 0.01],
            ],
            { phase: r.next(), shade: 0.6, sway: 0.08 },
          );
      }
    }
  // 一方通行の橋: 平らな天板 + 下に垂れるアーチと雫
  for (const e of def.ents)
    if (e.t === 'bridge') {
      const { x, y, w } = e,
        ph = r.next(),
        pts = [],
        n = Math.max(6, w * 2);
      back.arc(x + 0.25, y + 0.28, x + w - 0.25, y + 0.28, -Math.min(1.25, 0.3 + w * 0.13), 0.13, {
        phase: ph + 0.3,
        taper: 1,
      });
      if (w > 4)
        for (let i = 1; i < 4; i++) {
          const X = x + (w * i) / 4,
            dy = 0.3 + 4 * (i / 4) * (1 - i / 4) * Math.min(1.25, 0.3 + w * 0.13);
          back.add(
            [
              [X, y + 0.2, 0.07],
              [X, y + dy, 0.05],
            ],
            { phase: ph },
          );
        }
      for (let i = 0; i < w * 0.8; i++) {
        const X = x + r.range(0.4, w - 0.4),
          h = r.range(0.3, 0.95);
        back.add(
          [
            [X, y + 0.3, 0.035],
            [X + 0.02, y + 0.3 + h * 0.6, 0.03],
            [X, y + 0.3 + h, 0.008],
          ],
          { phase: ph + i * 0.07, sway: 0.09, alpha: 0.8 },
        );
      }
      for (let i = 0; i <= n; i++) {
        const t = i / n,
          k = Math.pow(4 * t * (1 - t), 0.35);
        pts.push([x - 0.06 + (w + 0.12) * t, y + 0.03 + 0.19 * k, 0.035 + 0.19 * k]);
      }
      front.bridge ||= [];
      back.add(pts, { phase: ph, shade: 1.2 });
      const bw = Math.min(0.9, w * 0.13);
      if (w > 5) {
        const X = x + w * 0.5;
        pen.glow(X, y + 1.35, 1.1, pal.accent, 0.3);
        back.add(
          [
            [X - bw, y + 1.05, 0.03],
            [X - bw * 0.6, y + 1.25, 0.17],
            [X, y + 1.33, 0.25],
            [X + bw * 0.6, y + 1.25, 0.17],
            [X + bw, y + 1.05, 0.03],
          ],
          { phase: 0.45, shade: 1.25 },
        );
      }
    }
  const glow = pen.bake();
  // 棘: 危険の色で統一
  pen.begin();
  for (const s of def.spikes) {
    const vert = s.dir === 'left' || s.dir === 'right',
      len = vert ? s.h : s.w,
      n = Math.round(len * 2.6);
    for (let i = 0; i < n; i++) {
      const t = ((i + 0.5) / n) * len,
        h = r.range(0.72, 1.12),
        j = r.range(-0.13, 0.13);
      let ax, ay, bx, by;
      if (s.dir === 'up') {
        ax = bx = s.x + t;
        ay = s.y + s.h + 0.12;
        by = s.y + s.h - h;
        bx += j;
      } else if (s.dir === 'down') {
        ax = bx = s.x + t;
        ay = s.y - 0.12;
        by = s.y + h;
        bx += j;
      } else if (s.dir === 'left') {
        ay = by = s.y + t;
        ax = s.x + s.w + 0.12;
        bx = s.x + s.w - h;
        by += j;
      } else {
        ay = by = s.y + t;
        ax = s.x - 0.12;
        bx = s.x + h;
        by += j;
      }
      pen.shard(ax, ay, bx, by, 0.2, mix3(pal.deep, K.foe, 0.42), 1.1, 0.25);
      const m = 0.55;
      pen.shard(ax + (bx - ax) * m, ay + (by - ay) * m, bx, by, 0.075, K.foeHot, 0.6, 0);
    }
    if (vert) for (let i = 0; i < s.h; i++) pen.glow(s.x + 0.5, s.y + i + 0.5, 1, K.foe, 0.2);
    else for (let i = 0; i < s.w; i += 2) pen.glow(s.x + i + 1, s.y + 0.6, 1.5, K.foe, 0.22);
  }
  return { back, front, glow, spikes: pen.bake() };
}
