// 実際の移動能力だけで、何も持たない状態から最後まで進めることを確かめる (30 秒ほどかかる)
import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLD, SHOP } from '../src/game/world.js';
import { solve, closePool } from './progress.js';

test('能力なしから始めて、すべての部屋と品物に届く', { timeout: 240000 }, async () => {
  const r = await solve();
  closePool();
  const shop = new Set(SHOP.map((s) => s.id));
  assert.deepEqual(
    WORLD.items.filter((i) => !r.got.has(i.id) && !shop.has(i.id)).map((i) => i.id),
    [],
    '届かない品物',
  );
  assert.deepEqual(
    WORLD.list.filter((x) => !r.stages.at(-1).rooms.includes(x.id)).map((x) => x.id),
    [],
    '届かない部屋',
  );
  const first = r.stages[0].rooms;
  assert.ok(first.length >= 6 && first.length < 16, `はじめに歩ける部屋: ${first.length}`);
  assert.ok(!r.stages.slice(0, -1).some((s) => s.rooms.includes('S5')), '最後の部屋へ早く着きすぎる');
});
