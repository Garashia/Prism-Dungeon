// 到達範囲を地図に重ねる: node tests/reach.js C2 dash,claw L:2   (入口は L/R:セル行, U/D:セル列, S:x,y)
import { WORLD } from '../src/game/world.js';
import { explore, makeEnv, entry } from './solver.js';
const [id, ab = '', from = 'L:0', fl = ''] = process.argv.slice(2);
const r = WORLD.rooms[id],
  abil = Object.fromEntries(
    ab
      .split(',')
      .filter((a) => a && a !== '-')
      .map((a) => [a, 1]),
  ),
  flags = Object.fromEntries(
    fl
      .split(',')
      .filter(Boolean)
      .map((a) => ['gate:' + a, 1]),
  );
const [d, v] = from.split(':'),
  n = Number(v);
const s =
  d === 'L'
    ? { x: 0.55, y: n * 18 + 14 }
    : d === 'R'
      ? { x: r.W - 0.55, y: n * 18 + 14 }
      : d === 'S'
        ? { x: +v.split(',')[0], y: +v.split(',')[1] }
        : entry({ to: id, dir: d, wx: r.x0 + n * 32 + 16, wy: 0 });
const t = Date.now(),
  res = explore(makeEnv(id, abil, flags), [s]);
const g = [];
for (let y = 0; y < r.H; y++) g.push([...r.tiles.slice(y * r.W, (y + 1) * r.W)].map((q) => ' #='[q] || '?'));
for (const e of r.spikes)
  for (let i = 0; i < e.w; i++) for (let j = 0; j < e.h; j++) if (g[e.y + j]) g[e.y + j][e.x + i] = '^';
for (const e of r.ents)
  if (e.t === 'crumble') for (let i = 0; i < e.w; i++) g[e.y][e.x + i] = '-';
  else if (e.t === 'bloom') g[e.y - 1][Math.floor(e.x)] = 'o';
  else if (e.t === 'gate')
    for (let i = 0; i < e.w; i++) for (let j = 0; j < e.h; j++) if (g[e.y + j]) g[e.y + j][e.x + i] = 'G';
for (const b of r.beams)
  for (let i = 0; i + 1 < b.pts.length; i++)
    for (let k = 0; k <= 60; k++) {
      const [a, c] = [b.pts[i], b.pts[i + 1]],
        x = Math.floor(a[0] + ((c[0] - a[0]) * k) / 60),
        y = Math.floor(a[1] + ((c[1] - a[1]) * k) / 60);
      if (g[y][x] === ' ') g[y][x] = '~';
      else if (g[y][x] === '#') g[y][x] = 'X';
    }
for (const k of res.seen) {
  const w = k >= 4e6,
    q = w ? k - 4e6 : k,
    x = ((q % 1000) + 1000) % 1000,
    y = Math.round((q - x) / 1000 / (w ? 0.7 : 1)) - 1;
  if (g[y]?.[x] === ' ') g[y][x] = w ? ':' : '.';
}
g.forEach((l, i) => console.log(String(i).padStart(2), l.join('')));
console.log(
  `節点${res.nodes} ${Date.now() - t}ms 出口: ${res.exits.map((e) => e.to + e.dir)}  触: ${res.touched.map((e) => e.type + ':' + (e.kind || e.id))}`,
);
