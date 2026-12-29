// 人間に近い反応の遅れを持たせた戦闘ボット。ボスの強さの見積もりと、技が最後まで回ることの確認に使う。
import { Game, newSave, NO_INPUT, nullUi } from '../src/game/game.js';
import { WORLD } from '../src/game/world.js';
import { MOVE as M } from '../src/game/tuning.js';
import { Rng, overlap, clamp } from '../src/core/util.js';

/** 各ボスに挑む時点で持っているはずの装備 */
export const LOADOUT = {
  coral: { abil: [], hearts: 0, blade: 0, charms: [] },
  drip: { abil: ['dash', 'claw'], hearts: 1, blade: 0, charms: ['long'] },
  mirror: { abil: ['dash', 'claw', 'shot'], hearts: 1, blade: 1, charms: ['long'] },
  root: { abil: ['dash', 'claw', 'shot', 'refract', 'wing'], hearts: 2, blade: 1, charms: ['long', 'swift'] },
  crown: { abil: ['dash', 'claw', 'shot', 'refract', 'wing'], hearts: 3, blade: 2, charms: ['long', 'swift', 'gleam'] },
};
/** 構えを覚えた人が読む「次に体が通る場所」 */
const LUNGE = {
  'coral:chw': [12, 0, 0],
  'mirror:dw': [24, 0, 1.2],
  'mirror:cw': [9, 0, 2],
  'drip:divew': [0, 24, 0],
  'crown:dw': [27, 0, 1.4],
  'crown:slamw': [0, 32, 0],
  'root:bitew': [0, 0, 4.4],
  'mirror:hang': [0, 27, 0],
};
function bodyAt(o, T, A) {
  const L = LUNGE[o.kind + ':' + o.st];
  let vx = o.vx,
    vy = o.vy,
    u = T,
    r = 0;
  if (L) {
    u = Math.max(0, T - Math.max(0, o.k));
    vx = L[0] * o.face;
    vy = L[1];
    if (u > 0) r = L[2];
  } else if (o.grav && !o.ground) vy += 24 * T;
  const ex = clamp(vx * u, A.x0 - o.x0, A.x1 - o.x1),
    ey = Math.min(vy * u, A.floor - o.y1);
  return {
    x0: o.x0 + ex - 0.2 - (o.face < 0 ? r : 0),
    x1: o.x1 + ex + 0.2 + (o.face > 0 ? r : 0),
    y0: o.y0 + ey,
    y1: o.y1 + ey,
  };
}
/** 着地の波がどこまで届くか (落ちてくる技のあいだだけ) */
function landing(o, T, A) {
  if (!['hop', 'dive', 'slam'].includes(o.st)) return 0;
  const h = A.floor - o.y1,
    t = T - (o.vy > 0 ? h / Math.max(o.vy, 12) : 0.35 - o.vy / 48);
  return t > 0 ? Math.min(10 * t, 2.5 * t + 11 * t * t) : 0;
}
const PLANS = [];
for (const jump of [0, 0.12, 0.3]) {
  PLANS.push({ x: 0, jump, go: 0 });
  for (const x of [1, -1]) for (const go of [0.16, 0.8]) PLANS.push({ x, jump, go });
}
for (const x of [1, -1]) PLANS.push({ x, dash: true, go: 0.3 });

export function fight(
  kind,
  { seed = 1, easy = false, delay = 0.2, skill = 1, limit = 240, log = null, foe = null, load = null } = {},
) {
  const rng = new Rng('fight' + kind + seed),
    old = Math.random;
  Math.random = () => rng.next();
  try {
    const room = WORLD.list.find((r) => r.boss === kind),
      def = room.ents.find((e) => e.t === 'boss'),
      L = load || LOADOUT[kind],
      ui = nullUi();
    let ended = false;
    ui.ending;
    const g = new Game({
        ui: new Proxy(ui, {
          get: (t, k) =>
            k === 'ending'
              ? () => {
                  ended = true;
                }
              : t[k],
        }),
      }),
      s = newSave(easy);
    for (const a of L.abil) s.abil[a] = 1;
    Object.assign(s, { hearts: L.hearts, blade: L.blade, slots: 3, charms: [...L.charms], equipped: [...L.charms] });
    g.start(s);
    const A = def.arenaRect,
      tx = clamp(
        (def.trigger[0] + def.trigger[1]) / 2 + (def.x > (A.x0 + A.x1) / 2 ? -9 : 9),
        def.trigger[0] + 1,
        def.trigger[1] - 1,
      );
    g.enter(room.id, tx, A.floor);
    g.fade = 0;
    g.fadeTo = 0;
    let target = null;
    if (foe) {
      s.bosses[kind] = 1;
      g.boss = null;
      target = g.spawnFoe(
        foe,
        tx + 9,
        ['drifter', 'swarm', 'seer'].includes(foe) ? A.floor - 3.5 : foe === 'bat' ? A.top + 1 : A.floor,
      );
    } // 雑魚との一対一
    const p = g.p,
      dt = 1 / 60,
      seen = new Set(),
      by = {},
      snaps = [];
    let t = 0,
      hits = 0,
      last = p.hp,
      plan = PLANS[0],
      next = 0,
      pt = 0,
      healed = 0,
      max = p.hp;
    while (t < limit) {
      t += dt;
      const b = foe ? (target.gone ? null : target) : g.boss?.e;
      if (foe && !b) return { win: true, t, hits, by, seen: [...seen], healed };
      if (b) seen.add(b.st);
      // 脅威の写しを取り、delay 秒前の像から今を予測する
      snaps.push({
        t,
        sh: g.shots
          .filter((q) => !q.mine && q.x !== undefined && q.vx !== undefined)
          .map((q) => ({
            x: q.x,
            y: q.y,
            vx: q.vx,
            vy: q.vy,
            g: q.g || 0,
            r: q.r || 0.3,
            d: Math.max(0, q.delay || 0),
            aim: q.aim && q.delay > 0,
            v: q.v,
            w: q.kind === 'wave',
            tall: q.tall || 1.3,
            vm: q.vmax || 0,
          })),
        zo: g.zones.map((z) => ({ x0: z.x0, x1: z.x1, y0: z.y0, y1: z.y1, a: z.warn - z.t, b: z.warn + z.on - z.t })),
        bo:
          b && b.contact
            ? { ...b.box(), vx: b.vx, vy: b.vy, k: b.k, st: b.st, face: b.face, grav: b.grav, ground: b.ground, kind }
            : null,
        st: b?.st,
      });
      while (snaps[1] && snaps[1].t <= t - delay) snaps.shift();
      const S = snaps[0],
        lag = t - S.t;
      const inp = { ...NO_INPUT };
      const bx = b ? b.x : p.x,
        dx = bx - p.x,
        dist = Math.abs(dx),
        open = b && !b.hidden && b.st !== 'intro' && !b.dying;
      if (t >= next) {
        next = t + 0.09 + rng.next() * 0.05;
        let best = null,
          bs = 1e9;
        for (const P of PLANS) {
          if (P.dash && (!g.has('dash') || p.dashCd > 0 || (!p.ground && !p.airDash))) continue;
          let x = p.x,
            y = p.y,
            vx = p.vx,
            vy = p.vy,
            gr = p.ground,
            cost = P.dash ? 3 : P.jump ? 1 : 0,
            dl = P.dash ? M.dashT : 0,
            hit = 0,
            a = 0;
          if (P.jump && gr) {
            vy = -M.jumpV;
            gr = false;
          }
          for (let k = 0; k < 24; k++) {
            const h = 1 / 30;
            a += h;
            if (dl > 0) {
              dl -= h;
              vx = P.x * M.dashV;
              vy = 0;
            } else {
              vx = a < P.go ? P.x * M.run : 0;
              if (!gr) {
                vy = Math.min(M.fallMax, vy + M.gravity * h);
                if (P.jump && a > P.jump && vy < -M.jumpCutV) vy = -M.jumpCutV;
              }
            }
            x = clamp(x + vx * h, A.x0 + 0.4, A.x1 - 0.4);
            y += vy * h;
            if (y >= A.floor) {
              y = A.floor;
              vy = 0;
              gr = true;
            }
            const B = { x0: x - 0.42, x1: x + 0.42, y0: y - 1.5, y1: y },
              T = a + lag;
            for (const q of S.sh) {
              let u = T - q.d;
              if (u < 0) continue;
              let vx2 = q.vx,
                vy2 = q.vy;
              if (q.aim) {
                const an = Math.atan2(p.y - 0.8 - q.y, p.x - q.x);
                vx2 = Math.cos(an) * q.v;
                vy2 = Math.sin(an) * q.v;
              }
              if (q.vm) vx2 = Math.sign(vx2) * Math.min(q.vm, Math.abs(vx2) + 11 * u);
              const X = q.x + vx2 * u,
                Y = q.y + vy2 * u + 0.5 * q.g * u * u;
              if (
                q.w
                  ? overlap(B, { x0: X - 0.5, x1: X + 0.5, y0: Y - q.tall, y1: Y })
                  : overlap(B, { x0: X - q.r - 0.1, x1: X + q.r + 0.1, y0: Y - q.r - 0.1, y1: Y + q.r + 0.1 })
              )
                hit += 1 - a * 0.6;
            }
            for (const z of S.zo) if (T > z.a - 0.05 && T < z.b + 0.05 && overlap(B, z)) hit += 1 - a * 0.6;
            if (S.bo) {
              const w = landing(S.bo, T, A);
              if (
                w > 0 &&
                y > A.floor - 1.3 &&
                Math.abs(Math.abs(x - (S.bo.x0 + S.bo.x1) / 2) - (S.bo.x1 - S.bo.x0) / 2 - w) < 0.9
              )
                hit += 1 - a * 0.6;
              if (overlap(B, bodyAt(S.bo, T, A))) hit += 1.2 - a * 0.6;
            }
          }
          const want = open ? 2.1 + (b.hw || 0.5) * 0.7 : 6,
            d = Math.abs(Math.abs(bx - x) - want);
          cost += hit * 40 * skill + d * 1.1 + (x < A.x0 + 2 || x > A.x1 - 2 ? 2 : 0) + rng.next() * 1.5;
          if (cost < bs) {
            bs = cost;
            best = P;
          }
        }
        plan = best;
        pt = 0;
        if (plan.jump && p.ground) inp.jumpP = true;
        if (plan.dash) inp.dashP = true;
      }
      pt += dt;
      inp.x = plan.x;
      inp.jump = !!plan.jump && pt <= plan.jump + 0.05;
      const reach = 2.0 * (g.charm('long') ? 1.3 : 1) + (b?.hw || 0) * 0.8;
      if (open && p.atkCd <= 0) {
        const cy = b.cy - (p.y - 0.75);
        if (dist < reach && Math.abs(cy) < 1.5 + b.h * 0.3) {
          inp.atkP = true;
          if (dx * p.face < 0) inp.x = Math.sign(dx);
        } else if (dist < 1.4 + b.hw * 0.5 && cy < 0 && cy > -4) {
          inp.atkP = true;
          inp.y = -1;
        } else if (dist < 1.2 + b.hw * 0.5 && cy > 0 && !p.ground) {
          inp.atkP = true;
          inp.y = 1;
        }
      }
      // 癒光: 静かな間合いで
      const calm = !S.sh.length && !S.zo.length && dist > 6;
      if (p.hp <= 3 && p.light >= 33 && p.ground && calm && !p.healing && p.lightT < 0) {
        inp.lightP = true;
      }
      if (p.lightT >= 0 || p.healing || inp.lightP) {
        inp.light = p.hp < g.maxHp() && !(S.bo && dist < 3);
        inp.x = 0;
        inp.jumpP = inp.dashP = inp.atkP = false;
      }
      const dying = b?.dying;
      g.update(dt, inp);
      if (dying && !g.boss) {
        return { win: true, t, hits, hp: p.hp, max, seen: [...seen], by, healed, ended };
      }
      if (p.hp < last) {
        hits += last - p.hp;
        by[b.st] = (by[b.st] || 0) + 1;
      } else if (p.hp > last) healed += p.hp - last;
      last = p.hp;
      if (log && Math.random() < 0.02) log(t.toFixed(1), b?.st, b?.hp, p.hp);
      if (p.dead || g.mode === 'dead')
        return { win: false, t, hits, hp: 0, max, left: b ? b.hp / b.maxHp : 1, seen: [...seen], by, healed };
      if (!Number.isFinite(p.x + p.y + (b?.x || 0) + (b?.y || 0))) throw new Error('NaN');
    }
    return {
      win: false,
      timeout: true,
      t,
      hits,
      left: g.boss?.e ? g.boss.e.hp / g.boss.e.maxHp : 1,
      seen: [...seen],
      healed,
    };
  } finally {
    Math.random = old;
  }
}

if (process.argv[1]?.endsWith('bot.js') && process.argv[2] === 'foes') {
  for (const f of [
    'crawler',
    'drifter',
    'swarm',
    'hopper',
    'spitter',
    'lancer',
    'mirror',
    'bat',
    'seer',
    'burrower',
    'guard',
  ]) {
    const r = Array.from({ length: 12 }, (_, i) =>
        fight('coral', {
          seed: i,
          foe: f,
          delay: 0.24,
          skill: 0.7,
          limit: 60,
          load: { abil: ['dash'], hearts: 0, blade: 0, charms: [] },
        }),
      ),
      a = (k) => (r.reduce((q, z) => q + k(z), 0) / r.length).toFixed(1);
    console.log(
      f.padEnd(9),
      `勝 ${r.filter((q) => q.win).length}/12`,
      `時間 ${a((q) => q.t)}s`,
      `被弾 ${a((q) => q.hits)}`,
      [...new Set(r.flatMap((q) => q.seen))].join(','),
    );
  }
} else if (process.argv[1]?.endsWith('bot.js')) {
  const n = +(process.argv[3] || 20),
    kinds = process.argv[2] && process.argv[2] !== 'all' ? process.argv[2].split(',') : Object.keys(LOADOUT);
  for (const k of kinds)
    for (const o of [
      { delay: 0.12 },
      { delay: 0.2 },
      { delay: 0.28, skill: 0.4 },
      { delay: 0.28, skill: 0.4, easy: true },
    ]) {
      const r = Array.from({ length: n }, (_, i) => fight(k, { seed: i, ...o })),
        w = r.filter((q) => q.win),
        av = (f, l = r) => (l.reduce((a, q) => a + f(q), 0) / (l.length || 1)).toFixed(1);
      const st = new Set(r.flatMap((q) => q.seen));
      console.log(
        k.padEnd(7),
        JSON.stringify(o).padEnd(44),
        `勝率 ${w.length}/${n}`,
        `時間 ${av((q) => q.t, w)}s`,
        `被弾 ${av((q) => q.hits)}`,
        `回復 ${av((q) => q.healed)}`,
        `残り(敗) ${av(
          (q) => (q.left || 0) * 100,
          r.filter((q) => !q.win),
        )}%`,
        `時間切れ ${r.filter((q) => q.timeout).length}`,
        o.delay === 0.2
          ? JSON.stringify(
              r.reduce((a, q) => {
                for (const k in q.by) a[k] = (a[k] || 0) + q.by[k];
                return a;
              }, {}),
            )
          : '',
      );
    }
}
