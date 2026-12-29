// 世界全体の進行を解く。能力なしから始め、手に入る物を増やしながら到達範囲を広げる。
import { WORLD } from '../src/game/world.js';
import { newSave } from '../src/game/game.js';
import { explore, entry, makeEnv } from './solver.js';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';

const cache = new Map();
const relevant = (id, flags) => {
  const r = WORLD.rooms[id];
  const k = [];
  for (const e of r.ents) if (e.t === 'gate' && flags[e.id]) k.push(e.id);
  for (const b of r.beams) if (b.id && flags['beam:' + b.id]) k.push(b.id);
  return k.join();
};
const run = (job) => {
  const t0 = Date.now();
  const env = makeEnv(job.to, job.abil, job.flags),
    r = explore(env, [job.s], 4000, job.goal);
  return {
    touched: r.touched.map((t) => ({ t: t.type, id: t.id, kind: t.kind, gate: t.gate })),
    exits: r.exits,
    nodes: r.nodes,
    ms: Date.now() - t0,
  };
};
if (!isMainThread && workerData === 'sweep')
  parentPort.on('message', (m) => parentPort.postMessage({ n: m.n, r: run(m) }));

/** 部屋にある物と出口の総数。すべて届いていれば、能力が増えても調べ直す必要はない。 */
const totals = {};
function total(id) {
  if (totals[id]) return totals[id];
  const g = makeEnv(id, {}),
    R = g.room,
    ex = new Set();
  const see = (x, y, wx, wy, d, c) => {
    if (R.tiles[y * R.W + x] === 1) return;
    const n = g.neighbor(wx, wy);
    if (n) ex.add(`${n}:${d}:${c}`);
  };
  for (let y = 0; y < R.H; y++) {
    see(0, y, R.x0 - 0.5, R.y0 + y + 0.5, 'L', Math.floor((R.y0 + y) / 18));
    see(R.W - 1, y, R.x0 + R.W + 0.5, R.y0 + y + 0.5, 'R', Math.floor((R.y0 + y) / 18));
  }
  for (let x = 0; x < R.W; x++) {
    see(x, 0, R.x0 + x + 0.5, R.y0 - 0.5, 'U', Math.floor((R.x0 + x) / 32));
    see(x, R.H - 1, R.x0 + x + 0.5, R.y0 + R.H + 0.5, 'D', Math.floor((R.x0 + x) / 32));
  }
  return (totals[id] = ex.size + g.items.length);
}
const full = new Map();

let pool = null,
  seq = 0;
const wait = new Map();
function submit(job) {
  if (!pool) {
    pool = Array.from({ length: Math.max(2, Math.min(4, os.cpus().length)) }, () => {
      const w = new Worker(new URL(import.meta.url), { workerData: 'sweep' });
      w.load = 0;
      w.on('message', ({ n, r }) => {
        w.load--;
        wait.get(n)(r);
        wait.delete(n);
      });
      w.on('error', (e) => {
        throw e;
      });
      return w;
    });
  }
  const w = pool.reduce((a, b) => (b.load < a.load ? b : a));
  w.load++;
  const n = seq++;
  return new Promise((ok) => {
    wait.set(n, ok);
    w.postMessage({ ...job, n });
  });
}
export const closePool = () => {
  pool?.forEach((w) => w.terminate());
  pool = null;
};

/** abil/flags を固定して、spawn から届く部屋・物・出口をすべて求める (部屋ごとに並列) */
export async function sweep(abil, flags, from) {
  const start = from || { to: newSave().spawn.room, s: newSave().spawn },
    rooms = new Map(),
    items = new Map(),
    edges = [],
    done = new Map(),
    starts = new Map(),
    pending = new Set();
  const visit = (to, s, f) => {
    const R = WORLD.rooms[to],
      k = `${to}:${s.air ? (s.vy < 0 ? 'U' : 'D') : s.x < 2 ? 'L' : s.x > R.W - 2 ? 'R' : 'S'}:${Math.floor((s.air ? s.x : s.y - 0.1) / (s.air ? 32 : 18))}`;
    if (f) edges.push([f, k]);
    if (done.has(k)) return;
    done.set(k, to);
    starts.set(k, s);
    rooms.set(to, 1);
    const ck = k + '|' + Object.keys(abil).sort() + '|' + relevant(to, flags);
    const pr = (
      full.has(k)
        ? full.get(k)
        : cache.has(ck)
          ? cache.get(ck)
          : cache.set(ck, submit({ to, s, abil, flags, goal: total(to) })).get(ck)
    ).then((r) => {
      pending.delete(pr);
      if (r.touched.length + r.exits.length >= total(to)) full.set(k, Promise.resolve(r));
      for (const t of r.touched) {
        if (!items.has(t.id)) items.set(t.id, { ...t, room: to });
        edges.push([k, t.id]);
      }
      for (const e of r.exits) visit(e.to, entry(e), k);
    });
    pending.add(pr);
  };
  visit(start.to, start.s, null);
  while (pending.size) await Promise.race(pending);
  return { rooms, items, edges, entries: done, starts };
}

export async function solve(log = () => {}) {
  const abil = {},
    flags = {},
    got = new Set(),
    order = [],
    stages = [];
  for (let i = 0; i < 20; i++) {
    const t = Date.now(),
      r = await sweep(abil, flags);
    const news = [];
    const take = (kind, id, room) => {
      if (got.has(id)) return;
      got.add(id);
      const [k, v] = kind.split(':');
      if (['dash', 'claw', 'shot', 'refract', 'wing'].includes(k)) news.push(['abil', k, room]);
      else if (k === 'frag') news.push(['frag', v, room]);
      order.push({ kind, room, stage: i });
    };
    for (const [id, e] of r.items) {
      if (e.t === 'item') take(e.kind, id, e.room);
      if (e.t === 'lever' && !flags[e.gate]) {
        news.push(['flag', e.gate, e.room]);
      }
    }
    for (const [id, e] of r.items)
      if (e.t === 'boss')
        for (const k of WORLD.rooms[e.room].ents.find((q) => q.t === 'boss').drops) take(k, 'item:' + k, e.room);
    stages.push({
      i,
      abil: { ...abil },
      flags: { ...flags },
      rooms: [...r.rooms.keys()],
      items: [...r.items.keys()],
      res: r,
    });
    log(
      `段階${i} [${Object.keys(abil)}] 部屋${r.rooms.size}: ${[...r.rooms.keys()].join(' ')}  新規: ${news.map((n) => n[1] + '@' + n[2]).join(', ')}  ${Date.now() - t}ms`,
    );
    if (!news.length) break;
    for (const [k, v] of news)
      if (k === 'abil') abil[v] = 1;
      else if (k === 'frag') {
        flags['frag' + v] = 1;
      } else flags[v] = 1;
    if (flags.fragred && flags.fragblue && flags.fragviolet) flags['gate:rainbow'] = 1;
  }
  return { got, order, stages, abil, flags };
}

const ALL = { dash: 1, claw: 1, shot: 1, refract: 1, wing: 1 };
const SHOPPED = ['item:charm:calm', 'item:charm:thorn', 'item:vessel4', 'item:heart5'];
if (isMainThread && process.argv[1].endsWith('progress.js')) {
  if (process.argv[2] === 'all') {
    // 全能力・全仕掛け解放で、届かない物が残っていないか
    const flags = {};
    for (const r of WORLD.list) for (const e of r.ents) if (e.t === 'gate') flags[e.id] = 1;
    const t = Date.now(),
      r = await sweep(ALL, flags),
      slow = await Promise.all([...cache].map(async ([k, p]) => [k.split('|')[0], (await p).ms]));
    slow.sort((a, b) => b[1] - a[1]);
    const have = new Set(r.items.keys());
    console.log('全解放', Date.now() - t, 'ms  重い:', slow.slice(0, 6).join(' '));
    console.log(
      '届かない部屋:',
      WORLD.list
        .filter((x) => !r.rooms.has(x.id))
        .map((x) => x.id)
        .join(' ') || 'なし',
    );
    for (const room of WORLD.list) {
      const g = makeEnv(room.id, ALL);
      const miss = g.items.filter((i) => !have.has(i.id));
      if (miss.length && r.rooms.has(room.id))
        console.log(' ', room.id, '届かない物:', miss.map((i) => `${i.type}:${i.kind || ''}(${i.x},${i.y})`).join(' '));
    }
    for (const k of r.entries.keys()) {
      const res = await (full.get(k) || cache.get([...cache.keys()].find((c) => c.startsWith(k + '|'))));
      if (res.touched.length + res.exits.length < total(k.split(':')[0]))
        console.log('  不完全', k, `${res.touched.length}+${res.exits.length}/${total(k.split(':')[0])}`);
    }
  } else {
    const r = await solve(console.log),
      miss = WORLD.items.filter((i) => !r.got.has(i.id) && !SHOPPED.includes(i.id));
    console.log('未取得:', miss.map((m) => `${m.id}@${m.room}`).join(', ') || 'なし');
    console.log(
      '未到達:',
      WORLD.list
        .filter((x) => !r.stages.at(-1).rooms.includes(x.id))
        .map((x) => x.id)
        .join(' ') || 'なし',
    );
  }
  closePool();
}
