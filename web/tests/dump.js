// 部屋を文字で眺める: node tests/dump.js D2
import { WORLD } from '../src/game/world.js';
for (const id of process.argv.slice(2)) {
  const r = WORLD.rooms[id],
    g = [];
  for (let y = 0; y < r.H; y++) g.push([...r.tiles.slice(y * r.W, (y + 1) * r.W)].map((t) => ' #='[t] || '?'));
  const put = (x, y, c) => {
    x = Math.floor(x);
    y = Math.floor(y);
    if (g[y]?.[x] !== undefined) g[y][x] = c;
  };
  for (const s of r.spikes) for (let i = 0; i < s.w; i++) for (let j = 0; j < s.h; j++) put(s.x + i, s.y + j, '^');
  for (const b of r.beams)
    for (let i = 0; i + 1 < b.pts.length; i++) {
      const [a, c] = [b.pts[i], b.pts[i + 1]];
      for (let k = 0; k <= 60; k++) {
        const x = a[0] + ((c[0] - a[0]) * k) / 60,
          y = a[1] + ((c[1] - a[1]) * k) / 60;
        put(x, y, r.tiles[Math.floor(y) * r.W + Math.floor(x)] === 1 ? 'X' : '~');
      }
    }
  for (const e of r.ents) {
    if (e.t === 'gate') {
      for (let i = 0; i < e.w; i++) for (let j = 0; j < e.h; j++) put(e.x + i, e.y + j, 'G');
    } else if (e.t === 'crumble') {
      for (let i = 0; i < e.w; i++) put(e.x + i, e.y, '-');
    } else if (e.t !== 'bridge' && e.t !== 'hint' && e.t !== 'arena')
      put(
        e.x,
        e.t === 'stal' ? e.y : e.y - 1,
        {
          foe: 'e',
          item: '*',
          shrine: 'S',
          npc: 'N',
          stele: 'i',
          lever: 'L',
          bloom: 'o',
          bubble: 'O',
          deposit: '$',
          lamp: 'l',
          stal: 'v',
          boss: 'B',
        }[e.t] || '?',
      );
  }
  console.log(`${id} ${r.name} ${r.W}x${r.H}`);
  g.forEach((l, i) => console.log(String(i).padStart(2), l.join('')));
}
