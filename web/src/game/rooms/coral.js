// 珊瑚の吹抜: 縦に大きく開いた庭。跳ね珊瑚と、最初の番人。
export default {
  C1: { name: '珊瑚の入口', at: [9, 5], size: [2, 1], build(r) {
    r.air(3, 3, 58, 11).left().right();
    r.rock(8, 12, 6, 2).foe('spitter', 11, 12);
    r.rock(18, 11, 7, 3).foe('crawler', 21, 11);
    r.air(27, 14, 9, 2).add('bloom', 31.5, 16);
    r.hint(24, 14, '珊瑚の花は、踏むと大きく跳ねる');
    r.plat(38, 9, 5).plat(27, 8, 9).plat(52, 9, 4);
    r.rock(36, 3, 14, 3).air(43, 4, 7, 3).rock(43, 7, 7, 2).item('charm:swift', 47.5, 7);
    r.foe('hopper', 45, 14).rock(50, 12, 6, 2).foe('spitter', 54, 12);
    r.rock(3, 3, 9, 3).rock(56, 3, 5, 4);
    r.ray(22, 5).ray(34, 3);
  } },

  C2: { name: '珊瑚の吹抜', at: [11, 3], size: [2, 3], build(r) {
    r.air(3, 3, 58, 47).left(2).left(0).right(1).right(2).down(1);
    r.shrine(9, 50);
    // 大樹 (中央の岩柱)
    r.rock(27, 9, 9, 13).rock(29, 22, 5, 7).rock(25, 36, 13, 5).rock(28, 41, 7, 3);
    r.rock(3, 3, 6, 5).rock(20, 3, 26, 2).rock(52, 3, 9, 6);
    // 左の登り
    r.plat(14, 47, 6).plat(5, 44, 7).plat(14, 41, 7);
    r.rock(3, 37, 9, 3).plat(15, 34, 7).foe('spitter', 6, 37).foe('crawler', 31, 36);
    // 右の登り
    r.rock(50, 32, 14, 4).plat(40, 34, 6).foe('hopper', 55, 32).add('bloom', 46.5, 50).foe('drifter', 44, 28);
    r.plat(41, 28, 7).plat(51, 25, 6).plat(41, 21, 7).plat(52, 18, 6).plat(39, 15, 9).plat(38, 11, 8);
    r.foe('drifter', 48, 18).foe('crawler', 31, 9).foe('drifter', 20, 24);
    // 左上の出口
    r.rock(0, 14, 16, 4).plat(19, 11, 6).foe('spitter', 10, 14);
    r.plat(5, 25, 7).add('deposit', 7.5, 25, { n: 22 }).plat(16, 29, 5);
    // 根の昇降路への格子 / 右奥の棘
    r.gate('latch', 46, 50, 4, 1, { id: 'C2a' });
    r.air(51, 50, 9, 3).spike(51, 52, 9);
    r.ray(20, 7, { k: 1.2 }).ray(46, 6);
  } },

  C3: { name: '薔薇の窪', at: [13, 4], size: [1, 1], build(r) {
    r.air(3, 3, 26, 11).left();
    r.gate('arena', 3, 10, 1, 4);
    r.plat(8, 9, 5).plat(19, 9, 5).rock(27, 12, 2, 2);
    r.add('arena', 7, 3, { w: 18, h: 11, waves: [[['crawler', 12, 14], ['crawler', 22, 14]], [['hopper', 10, 14], ['drifter', 21, 7]], [['hopper', 21, 14], ['swarm', 12, 6], ['swarm', 20, 6]]] });
    r.item('charm:long', 28, 12);
    r.ray(16, 6);
  } },

  C4: { name: '棘の庭', at: [9, 3], size: [2, 1], build(r) {
    r.air(3, 3, 58, 11).left().right();
    r.shrine(8, 14);
    r.air(14, 14, 11, 3).spike(14, 16, 11).plat(17, 12, 5);
    r.rock(25, 11, 6, 3).foe('spitter', 28, 11);
    r.air(31, 14, 12, 3).spike(31, 16, 12).plat(34, 10, 4).add('bloom', 40.5, 14.0).rock(39, 14, 4, 3);
    r.rock(43, 9, 5, 5).foe('crawler', 45, 9).rock(48, 12, 5, 2).foe('drifter', 20, 7);
    r.rock(3, 3, 12, 4).rock(26, 3, 6, 3).rock(50, 3, 11, 3);
    r.plat(35, 5, 5).add('deposit', 37.5, 5, { n: 24 });
    r.ray(20, 5).ray(45, 5);
  } },

  C5: { name: '珊瑚守の間', at: [7, 3], size: [2, 1], boss: 'coral', build(r) {
    r.air(23, 2, 38, 12).right().left();
    r.gate('boss', 60, 10, 1, 4).gate('boss', 23, 10, 1, 4, { id: 'C5b' });
    r.add('boss', 33, 14, { kind: 'coral', arenaRect: { x0: 24, x1: 60, floor: 14, top: 2 }, trigger: [24, 54, 6], drops: ['dash', 'frag:red'] });
    // 倒した後の抜け道: 疾光で棘を越え、虹門の間へ
    r.air(3, 7, 20, 7).air(9, 14, 9, 3).spike(9, 16, 9);
    r.hint(17, 7, '跳んで、{dash} で疾光');
    r.gate('latch', 3, 10, 1, 4, { id: 'C5a' }).lever('C5a', 6.5, 14);
    r.ray(42, 9, { k: 1.2 });
  } },

  C6: { name: '紅の縦穴', at: [13, 5], size: [1, 1], secret: true, build(r) {
    r.air(3, 3, 26, 11).left();
    r.rock(8, 6, 6, 8).plat(4, 10, 3);
    r.air(14, 14, 11, 2).spike(14, 15, 11);
    r.rock(25, 8, 4, 6).item('vessel', 27, 8, { id: 'vessel1' });
    r.foe('swarm', 18, 6).foe('swarm', 20, 8);
    r.rock(3, 3, 3, 2).rock(16, 3, 5, 2);
    r.ray(27, 3);
  } },
};
