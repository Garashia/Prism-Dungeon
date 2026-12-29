import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, newSave, NO_INPUT } from '../src/game/game.js';
import { WORLD } from '../src/game/world.js';
import { fight, LOADOUT } from './bot.js';

const at = (room, x, y, abil = []) => {
  const g = new Game(),
    s = newSave();
  for (const a of abil) s.abil[a] = 1;
  g.start(s);
  g.enter(room, x, y);
  g.fade = 0;
  g.fadeTo = 0;
  g.foes = [];
  g.arena = null;
  g.boss = null;
  return g;
};
const settle = (g) => {
  for (let i = 0; i < 30; i++) g.update(1 / 60, NO_INPUT);
};
/** 床が平らで天井の高い、王座の間で測る */
const jump = (fps, hold) => {
  const g = at('S5', 30, 14);
  settle(g);
  const y0 = g.p.y;
  let top = y0;
  for (let i = 0; i < fps * 1.2; i++) {
    g.update(1 / fps, { ...NO_INPUT, jump: i / fps < hold, jumpP: i === 0 });
    top = Math.min(top, g.p.y);
  }
  return y0 - top;
};

test('跳躍の高さは画面の更新回数に左右されない', () => {
  const ref = jump(60, 1);
  assert.ok(ref > 4 && ref < 4.7, `高さ ${ref}`);
  for (const f of [30, 75, 120, 144, 240])
    assert.ok(Math.abs(jump(f, 1) - ref) < 0.12, `${f}fps: ${jump(f, 1)} / ${ref}`);
  assert.ok(jump(60, 0.05) < ref * 0.6, '短く押すと低く跳ぶ');
});

test('疾光は能力を得てから、空中では一度だけ', () => {
  const run = (abil, air) => {
    const g = at('S5', 25, 14, abil);
    settle(g);
    if (air) for (let i = 0; i < 12; i++) g.update(1 / 60, { ...NO_INPUT, jump: true, jumpP: i === 0 });
    const x0 = g.p.x;
    for (let k = 0; k < 2; k++)
      for (let i = 0; i < 24; i++) g.update(1 / 60, { ...NO_INPUT, jump: air, dashP: i === 0 });
    return g.p.x - x0;
  };
  assert.ok(run([], false) < 0.5);
  const one = run(['dash'], true),
    two = run(['dash'], false);
  assert.ok(one > 3.5, `${one}`);
  assert.ok(two > one * 1.4, `地上 ${two} 空中 ${one}`);
});

test('倒れると最後の祠へ戻り、棘では足場へ戻る', () => {
  const g = at('D1', 28, 10);
  settle(g);
  const room = g.room.id;
  g.p.x = 32;
  g.p.y = 13.5;
  g.p.vy = 5;
  for (let i = 0; i < 40; i++) g.update(1 / 60, NO_INPUT);
  assert.equal(g.room.id, room);
  assert.equal(g.p.hp, g.maxHp() - 1, '棘で 1 だけ減る');
  assert.ok(g.p.y <= 10.01 && !g.p.dead, '足場へ戻る');
  g.p.inv = 0;
  g.p.hurt(99, 0, g);
  assert.ok(g.p.dead);
  for (let i = 0; i < 60 * 4; i++) g.update(1 / 60, NO_INPUT);
  assert.equal(g.mode, 'play');
  assert.equal(g.p.hp, g.maxHp());
  assert.equal(g.save.deaths, 1);
});

test('どの部屋も、入ってしばらく遊んで壊れない', () => {
  const all = ['dash', 'claw', 'shot', 'refract', 'wing'];
  let s = 7;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const d of WORLD.list) {
    const g = new Game(),
      sv = newSave();
    for (const a of all) sv.abil[a] = 1;
    g.start(sv);
    const sp = d.ents.find((e) => ['shrine', 'item', 'stele', 'foe'].includes(e.t)) || { x: d.W / 2, y: d.H / 2 };
    g.enter(d.id, sp.x, sp.y);
    g.p.hp = 1e6;
    let x = 1;
    for (let i = 0; i < 60 * 8; i++) {
      if (r() < 0.02) x = -x;
      g.update(1 / 60, {
        ...NO_INPUT,
        x,
        y: r() < 0.2 ? 1 : 0,
        jump: r() < 0.8,
        jumpP: r() < 0.05,
        atkP: r() < 0.1,
        dashP: r() < 0.03,
        light: r() < 0.5,
        lightP: r() < 0.02,
      });
      assert.ok(Number.isFinite(g.p.x + g.p.y + g.p.vx + g.p.vy), `${d.id} で座標が壊れた`);
    }
  }
});

const MOVES = {
  coral: ['hop', 'ch', 'stun', 'spw'],
  drip: ['rain', 'dive', 'ringw', 'bolts'],
  mirror: ['dash', 'cs', 'dive', 'guard', 'throw'],
  root: ['bite', 'spit', 'howl', 'chase'],
  crown: ['volley', 'dash', 'slam', 'rain', 'roots', 'pillars'],
};
for (const k of Object.keys(LOADOUT))
  test(`ボス ${k}: 技がひと通り出て、勝つことも負けることもある`, () => {
    const n = 8,
      rs = Array.from({ length: n }, (_, i) => fight(k, { seed: 100 + i, delay: 0.2 })),
      seen = new Set(rs.flatMap((r) => r.seen)),
      wins = rs.filter((r) => r.win).length;
    for (const m of MOVES[k]) assert.ok(seen.has(m), `${k} の ${m} が一度も出ない`);
    assert.ok(wins >= 1, `${n} 回とも勝てない`);
    assert.ok(!rs.some((r) => r.timeout), '決着がつかない');
    assert.ok(rs.reduce((a, r) => a + r.hits, 0) / n >= 1.5, '一度も危なくならない');
  });
