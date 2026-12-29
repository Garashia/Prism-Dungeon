// オパールの天塔と虹冠の聖域: すべての力を使う最後の登り
export default {
  S1: { name: '天塔の基', at: [6, 1], size: [1, 2], build(r) {
    r.down(0).right(0).air(3, 24, 26, 8);
    r.plat(14, 32, 4);
    r.air(4, 12, 5, 14).spike(4, 18, 1, 'right', 3).air(4, 10, 14, 6).rock(9, 16, 9, 2).spike(12, 15, 4);
    r.air(18, 4, 11, 13).rock(18, 16, 11, 2).plat(20, 11, 3).rock(26, 14, 6, 4);
    r.foe('seer', 20, 27).foe('mirror', 24, 32).foe('swarm', 23, 8).foe('swarm', 21, 7);
    r.stele(9, 32, ['ここより上に、影はない。\n影を持つ者だけが、登ってゆく。']);
    r.ray(16, 5, { k: 0.75 }).ray(24, 4);
  } },

  S2: { name: '光路の塔', at: [7, 1], size: [2, 2], build(r) {
    r.left(0).right(0).right(1).air(3, 3, 58, 29);
    r.rock(3, 14, 7, 6).rock(53, 14, 8, 6);
    r.spike(3, 31, 44).rock(3, 32, 44, 2);
    r.beam([[11.5, 12.6], [20, 22], [30, 12], [30, 5.5], [24, 5.5]]);
    r.plat(20, 6, 4).add('deposit', 21.5, 6, { n: 40 });
    r.beam([[25, 26], [36, 18], [44, 24], [51.5, 12.4]]);
    r.plat(23, 27, 5).plat(30, 23, 3).foe('drifter', 40, 13).foe('seer', 34, 26);
    r.rock(47, 28, 14, 4).foe('mirror', 52, 28).rock(47, 28, 11, 4).air(58, 28, 6, 4);
    r.rock(24, 3, 12, 1).rock(44, 3, 17, 4);
    r.ray(34, 8, { k: 0.7 }).ray(12, 4);
  } },

  S3: { name: '星見の回廊', at: [9, 1], size: [3, 1], build(r) {
    r.left().right().air(3, 3, 90, 11);
    r.rock(12, 12, 6, 2).foe('guard', 24, 14);
    r.gate('arena', 34, 3, 1, 11).gate('arena', 68, 3, 1, 11, { id: 'S3b' });
    r.plat(41, 10, 6).plat(56, 10, 6);
    r.add('arena', 42, 3, { w: 20, h: 11, waves: [[['lancer', 40, 14], ['lancer', 63, 14]], [['guard', 60, 14], ['seer', 46, 6]], [['guard', 40, 14], ['guard', 64, 14]]] });
    r.air(74, 14, 10, 3).spike(74, 16, 10).foe('swarm', 78, 8).foe('swarm', 80, 7).foe('swarm', 79, 6);
    r.rock(3, 3, 12, 3).rock(84, 3, 9, 4);
    r.ray(24, 5).ray(51, 9, { k: 0.7 }).ray(79, 5);
  } },

  S4: { name: '冠の前室', at: [12, 1], size: [1, 1], build(r) {
    r.left().right().air(3, 4, 26, 10);
    r.rock(12, 13, 8, 1).shrine(16, 13).add('npc', 23, 14, { kind: 'lira' });
    r.rock(3, 4, 5, 3).rock(24, 4, 5, 3);
    r.ray(16, 7, { k: 0.8 });
  } },

  S5: { name: '虹冠の王座', at: [13, 1], size: [2, 1], boss: 'crown', build(r) {
    r.left().air(3, 2, 52, 12).rock(3, 2, 8, 8);
    r.gate('boss', 10, 10, 1, 4);
    r.plat(18, 10, 6).plat(42, 10, 6);
    r.beam([[13, 12.6], [21, 5], [45, 5], [53, 12.6]]);
    r.add('boss', 33, 13, { kind: 'crown', arenaRect: { x0: 11, x1: 55, floor: 14, top: 2 }, trigger: [15, 50, 6], drops: [] });
    r.ray(33, 13, { k: 0.55 }).ray(18, 5, { k: 0.4 }).ray(48, 5, { k: 0.4 });
  } },

  S6: { name: '星屑の庫', at: [9, 2], size: [2, 1], secret: true, build(r) {
    r.left().air(3, 3, 58, 11);
    r.gate('arena', 6, 10, 1, 4).rock(3, 3, 5, 7);
    r.plat(14, 10, 5).plat(28, 10, 5).plat(21, 7, 5);
    r.add('arena', 12, 3, { w: 22, h: 11, waves: [[['mirror', 14, 14], ['mirror', 34, 14]], [['seer', 24, 7], ['burrower', 20, 14]], [['guard', 34, 14], ['seer', 16, 7]]] });
    r.gate('arena', 38, 3, 1, 11, { id: 'S6b' });
    r.item('blade', 48, 14, { id: 'blade2' }).item('charm:glass', 54, 14).add('deposit', 58, 14, { n: 50 });
    r.ray(48, 5, { k: 0.8 }).ray(24, 4);
  } },
};
