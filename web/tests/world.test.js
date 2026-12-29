import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLD, SHOP } from '../src/game/world.js';
import { T } from '../src/game/level.js';
import { FOES } from '../src/game/foes.js';
import { BOSSES } from '../src/game/bosses.js';
import { ABIL_INFO, CHARMS, FRAGMENTS } from '../src/game/tuning.js';

const at = (r, x, y) => (x < 0 || y < 0 || x >= r.W || y >= r.H ? undefined : r.tiles[y * r.W + x]);
const open = (r, x, y) => at(r, x, y) !== T.SOLID;
const roomAt = (wx, wy) => WORLD.rooms[WORLD.cell[`${Math.floor(wx / 32)},${Math.floor(wy / 18)}`]];

test('部屋の出入り口は、隣の部屋の出入り口とぴったり合う', () => {
  for (const r of WORLD.list) {
    const check = (x, y, dx, dy) => {
      const n = roomAt(r.x0 + x + dx, r.y0 + y + dy),
        o = open(r, x, y);
      if (!n) {
        assert.ok(!o, `${r.id} (${x},${y}) が世界の外へ開いている`);
        return;
      }
      assert.equal(
        open(n, r.x0 + x + dx - n.x0, r.y0 + y + dy - n.y0),
        o,
        `${r.id} (${x},${y}) と ${n.id} の境目が食い違う`,
      );
    };
    for (let y = 0; y < r.H; y++) {
      check(0, y, -1, 0);
      check(r.W - 1, y, 1, 0);
    }
    for (let x = 0; x < r.W; x++) {
      check(x, 0, 0, -1);
      check(x, r.H - 1, 0, 1);
    }
  }
});

test('置いた物は岩に埋まらず、立ち物は床の上にある', () => {
  const stand = ['item', 'shrine', 'stele', 'npc', 'deposit', 'lamp'];
  for (const r of WORLD.list)
    for (const e of r.ents) {
      if (!['foe', 'boss', 'bloom', 'bubble', 'lever', ...stand].includes(e.t)) continue;
      const x = Math.floor(e.x),
        y = e.y;
      const hang = e.kind === 'bat'; // 蝙蝠だけは天井の下面を指定する
      assert.ok(
        open(r, x, hang ? Math.floor(y) : Math.ceil(y - 1)),
        `${r.id} ${e.t}:${e.kind || ''} (${e.x},${e.y}) が岩の中`,
      );
      if (stand.includes(e.t) && !e.air)
        assert.notEqual(
          at(r, x, Math.floor(y)),
          T.AIR,
          `${r.id} ${e.t}:${e.kind || ''} (${e.x},${e.y}) の足もとに床がない`,
        );
    }
});

test('敵・ボス・品物の種類がすべて実装されている', () => {
  const kinds = (k) => {
    const [a, b] = k.split(':');
    return (
      a in ABIL_INFO ||
      ['heart', 'vessel', 'blade', 'slot'].includes(a) ||
      (a === 'charm' && b in CHARMS) ||
      (a === 'frag' && b in FRAGMENTS)
    );
  };
  for (const r of WORLD.list)
    for (const e of r.ents) {
      if (e.t === 'foe') assert.ok(FOES[e.kind], `${r.id} ${e.kind}`);
      if (e.t === 'arena') for (const w of e.waves) for (const [k] of w) assert.ok(FOES[k], `${r.id} ${k}`);
      if (e.t === 'boss') assert.ok(BOSSES[e.kind], e.kind);
      if (e.t === 'item') assert.ok(kinds(e.kind), `${r.id} ${e.kind}`);
    }
  for (const s of SHOP) assert.ok(kinds(s.kind));
  const ids = WORLD.items.map((i) => i.id);
  assert.equal(new Set(ids).size, ids.length, '品物の ID が重複');
  for (const k of [
    ...Object.keys(ABIL_INFO),
    ...Object.keys(CHARMS).map((c) => 'charm:' + c),
    ...Object.keys(FRAGMENTS).map((c) => 'frag:' + c),
  ])
    assert.ok(
      WORLD.items.some((i) => i.kind === k),
      `${k} がどこにも置かれていない`,
    );
});

test('レバーの相手が存在し、光の道は岩を貫かない', () => {
  const gates = new Set(WORLD.list.flatMap((r) => r.ents.filter((e) => e.t === 'gate').map((e) => e.id))),
    beams = new Set(WORLD.list.flatMap((r) => r.beams.map((b) => b.id)));
  for (const r of WORLD.list) {
    for (const e of r.ents)
      if (e.t === 'lever') {
        const id = e.gate.slice(5);
        assert.ok(gates.has(e.gate) || beams.has(id) || beams.has(e.beam), `${r.id} ${e.gate}`);
      }
    for (const b of r.beams)
      for (let i = 0; i + 1 < b.pts.length; i++) {
        const [ax, ay] = b.pts[i],
          [bx, by] = b.pts[i + 1],
          n = Math.ceil(Math.hypot(bx - ax, by - ay) * 4);
        for (let k = 0; k <= n; k++) {
          const x = ax + ((bx - ax) * k) / n,
            y = ay + ((by - ay) * k) / n;
          if (x < 0 || y < 0 || x >= r.W || y >= r.H) continue;
          assert.notEqual(
            at(r, Math.floor(x), Math.floor(y)),
            T.SOLID,
            `${r.id} の光の道が (${x.toFixed(1)},${y.toFixed(1)}) で岩に当たる`,
          );
        }
      }
  }
});
