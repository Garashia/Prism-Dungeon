// 実際の Player の物理をそのまま使った到達可能性ソルバー。
// 接地点・壁しがみつき・光の道の終点を節点とし、多数の操作パターンを試して広げていく。
import { WORLD } from '../src/game/world.js';
import { Game, newSave, NO_INPUT } from '../src/game/game.js';
import { Player } from '../src/game/player.js';

const DT = 1 / 60;
const NULL_FX = new Proxy({}, { get: () => () => {} });

/** 操作パターン: 最初の動きと、途中で挟む第二・第三の動き */
function macros(ab, clinging) {
  const out = [];
  const seconds = [null];
  const ts = [10, 22, 32];
  if (ab.dash) for (const t of [3, 16, 24, 34]) for (const d of [-1, 1]) seconds.push({ t, k: 'dash', d });
  if (ab.wing) for (const t of ts) for (const d of [-1, 0, 1]) seconds.push({ t, k: 'jump', d });
  const thirds = [null];
  if (ab.wing && ab.dash) for (const d of [-1, 1]) for (const t of [18]) thirds.push({ t, k: 'dash', d });
  for (const d of [-1, 0, 1])
    for (const hold of [0, 5, 60])
      for (const s of seconds) {
        if (hold === 0 && clinging) continue;
        if (s && hold === 0 && s.t > 22) continue;
        if (s && hold === 5 && (s.t > 16 || s.d !== d)) continue;
        if (s && s.d === 0 && d === 0 && s.t !== 22) continue;
        for (const th of thirds) {
          if (th && (!s || s.k !== 'jump' || hold !== 60)) continue;
          out.push({ d, hold, s, th });
        }
      }
  if (ab.refract)
    for (const d of [-1, 1])
      for (const [t, hold] of [
        [0, 0],
        [3, 60],
        [14, 60],
      ])
        for (const u of [8, 14, 20, 28, 38, 50, 64])
          out.push({ d, hold, s: { t, k: 'dash', d }, th: { t: u, k: 'hop', d: 0 } });
  for (const d of [-1, 1])
    for (const turn of [6, 12, 20])
      for (const hold of [12, 60]) out.push({ d, hold, s: { t: turn, k: 'turn', d: -d }, th: null });
  if (ab.dash) for (const d of [-1, 1]) out.push({ d, hold: 0, s: { t: 0, k: 'dash', d }, th: null });
  if (!clinging)
    out.push(
      { d: 0, hold: 0, drop: true, s: null, th: null },
      { d: -1, hold: 0, drop: true, s: null, th: null },
      { d: 1, hold: 0, drop: true, s: null, th: null },
    );
  return out;
}

export function makeEnv(roomId, abil, flags = {}) {
  const g = new Game();
  g.save = newSave();
  g.save.abil = { ...abil };
  g.save.flags = { ...flags };
  for (const k of ['coral', 'drip', 'mirror', 'root', 'crown']) g.save.bosses[k] = 1;
  for (const f of ['red', 'blue', 'violet']) if (flags['frag' + f]) g.save.got['item:frag:' + f] = 1;
  g.fx = NULL_FX;
  g.sfx = () => {};
  g.enter(roomId, 1, 1);
  g.foes = [];
  g.arena = null;
  g.boss = null;
  for (const gt of g.gates)
    if (gt.kind === 'arena' || gt.kind === 'boss' || gt.kind === 'crack') {
      gt.open = true;
      gt.apply(g);
    }
  g.blooms = g.ents.filter((e) => e.type === 'bloom');
  g.items = g.ents.filter((e) => ['item', 'shrine', 'lever', 'npc', 'stele', 'deposit'].includes(e.type));
  const bd = g.room.ents.find((e) => e.t === 'boss');
  if (bd) g.items.push({ ...bd, type: 'boss', id: 'boss:' + bd.kind });
  return g;
}

const CLONE = (a, b) => Object.assign(a, b);

/** 部屋の中を start (x,y) の組から探索する。戻り値: 触れた物・抜けられる出口・節点数 */
export function explore(g, starts, limit = 4000, goal = Infinity, graph = null) {
  let cur = null;
  const link = (a, b) => {
    if (!graph.has(b)) graph.set(b, new Set());
    graph.get(b).add(a);
  }; // 行き先 → 来た節点
  const abil = g.save.abil,
    R = g.room,
    seen = new Set(),
    queue = [],
    touched = new Set(),
    exits = new Map();
  const key = (p, k) => (k === 'w' ? 4e6 : 0) + Math.round(p.y * (k === 'w' ? 0.7 : 1)) * 1000 + Math.round(p.x);
  const push = (p, kind) => {
    const k = key(p, kind);
    if (graph) link(cur, k);
    if (seen.has(k)) return;
    seen.add(k);
    const q = new Player();
    CLONE(q, p);
    q.inv = 0;
    q.hurtT = 0;
    q.dropT = 0;
    q.dashT = 0;
    q.launchT = 0;
    q.wjLock = 0;
    q.vx = 0;
    q.vy = 0;
    queue.push([q, kind]);
  };
  const out = (p) => {
    const c = p.y - 0.75;
    let wx = R.x0 + p.x,
      wy = R.y0 + c,
      dir;
    if (p.x < 0) {
      dir = 'L';
      wx = R.x0 - 0.5;
    } else if (p.x > R.W) {
      dir = 'R';
      wx = R.x0 + R.W + 0.5;
    } else if (c < 0) {
      dir = 'U';
      wy = R.y0 - 0.5;
    } else if (c > R.H) {
      dir = 'D';
      wy = R.y0 + R.H + 0.5;
    } else return false;
    const n = g.neighbor(wx, wy);
    if (n) {
      const id = `${n}:${dir}:${Math.floor(dir === 'L' || dir === 'R' ? wy / 18 : wx / 32)}`;
      if (!exits.has(id)) exits.set(id, { to: n, dir, wx: R.x0 + p.x, wy: R.y0 + p.y });
    }
    return true;
  };
  const touch = (p) => {
    for (const e of g.items)
      if (
        !touched.has(e) &&
        (e.type === 'boss'
          ? p.ground && p.x > e.trigger[0] && p.x < e.trigger[1] && p.y >= e.trigger[2]
          : e.type === 'lever'
            ? (Math.abs(p.x - e.x) < 2.6 &&
                Math.abs(p.y - e.y) < 2.6 &&
                g.grid.lineFree(p.x, p.y - 0.75, e.x, e.y - 0.8) &&
                (!e.bell || abil.shot)) ||
              (e.bell &&
                abil.shot &&
                Math.abs(p.y - 0.85 - (e.y - 0.8)) < 1 &&
                g.grid.lineFree(p.x, p.y - 0.85, e.x, p.y - 0.85))
            : Math.abs(p.x - e.x) < 1 && p.y > e.y - 2 && p.y - 1.5 < e.y)
      )
        touched.add(e);
  };
  for (const s of starts) {
    const p = new Player();
    p.place(s.x, s.y);
    if (s.vy) p.vy = s.vy;
    p.rise = s.rise || 0;
    p.face = s.face || 1;
    queue.push([p, s.air ? 'air' : 'g']);
  }
  const p = new Player();
  let n = 0;
  while (queue.length && n < limit && touched.size + exits.size < goal) {
    const [base, kind] = queue.shift();
    n++;
    if (graph) {
      cur = kind === 'air' ? 'start' : key(base, kind);
      seen.add(cur);
    }
    for (const m of kind === 'air'
      ? [
          { d: -1, hold: 0 },
          { d: 0, hold: 0 },
          { d: 1, hold: 0 },
          ...(abil.dash
            ? [
                { d: 1, hold: 0, s: { t: 8, k: 'dash', d: 1 } },
                { d: -1, hold: 0, s: { t: 8, k: 'dash', d: -1 } },
              ]
            : []),
        ]
      : macros(abil, kind === 'w')) {
      CLONE(p, base);
      p.coyote = p.ground ? 0.1 : 0;
      p.jbuf = p.dbuf = 0;
      p.dashCd = 0;
      let rise = kind === 'air' ? base.rise || 0 : 0,
        si = -1,
        dir = m.d,
        tt = 0;
      const inp = { ...NO_INPUT };
      let lastG = p.ground,
        moved = false;
      for (let f = 0; f < 150; f++) {
        inp.x = dir;
        inp.y = 0;
        inp.jumpP = f === 0 && m.hold > 0;
        inp.jump = f < m.hold;
        inp.dashP = false;
        inp.dropP = false;
        if (m.drop && f < 2) {
          inp.y = 1;
          inp.dropP = f === 0;
        }
        if (m.s && f === m.s.t) {
          if (m.s.k === 'turn') dir = inp.x = m.s.d;
          else {
            dir = inp.x = m.s.d;
            if (m.s.k === 'dash') {
              inp.dashP = true;
              if (m.s.d) p.face = m.s.d;
            } else {
              inp.jumpP = true;
              inp.jump = true;
            }
            si = f;
          }
        }
        if (m.s && m.s.k === 'jump' && f > m.s.t && f < m.s.t + 30) inp.jump = true;
        if (m.th && si >= 0 && f === si + m.th.t) {
          if (m.th.k === 'hop') {
            if (p.ride < 0) break;
            inp.jumpP = inp.jump = true;
          } else {
            dir = inp.x = m.th.d;
            inp.dashP = true;
            p.face = m.th.d;
          }
        }
        if (m.th?.k === 'hop' && f > si + m.th.t) inp.jump = true;
        if (rise > 0) {
          rise -= DT;
          if (p.vy > -14) p.vy = Math.min(p.vy, -10);
        }
        for (let h = 0; h < 2; h++) {
          p.step(DT / 2, h ? { ...inp, jumpP: false, dashP: false, dropP: false } : inp, g);
          if (g.blooms.length) {
            g.p = p;
            for (const b of g.blooms) b.update(0, g);
          }
        }
        touch(p);
        tt++;
        if (p.ride < 0 && g.hazardAt(p.hurtbox())) break;
        if (out(p)) {
          if (graph) link(cur, 'exit');
          break;
        }
        if (Math.abs(p.x - base.x) + Math.abs(p.y - base.y) > 0.4) moved = true;
        if (p.ground && moved && p.dashT <= 0 && f > 2) {
          push(p, 'g');
          if (!lastG || f > 40) break;
        }
        if (abil.claw && p.wall && !p.ground && p.vy > 0 && f > 6 && p.ride < 0) {
          push(p, 'w');
          if (inp.x === p.wall && !(m.s && f < m.s.t)) break;
        }
        lastG = p.ground;
      }
    }
  }
  return { touched: [...touched], exits: [...exits.values()], nodes: seen.size, seen };
}

/** 隣の部屋へ入ったときの開始状態 (Game.stepTransition と同じ規則) */
export function entry(e) {
  const n = WORLD.rooms[e.to];
  let x = e.wx - n.x0,
    y = e.wy - n.y0;
  if (e.dir === 'R') x = 0.55;
  if (e.dir === 'L') x = n.W - 0.55;
  if (e.dir === 'D') y = 1.7;
  if (e.dir === 'U') y = n.H - 0.05;
  const s = { x, y, face: e.dir === 'L' ? -1 : 1 };
  if (e.dir === 'D') Object.assign(s, { air: true, vy: 5 });
  if (e.dir === 'U') Object.assign(s, { air: true, vy: -23, rise: 0.42 });
  return s;
}
