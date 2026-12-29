// 黒曜の根底: 光の届かない場所。二度目の跳躍を得る。
export default {
  O1: { name: '黒根の降り口', at: [2, 8], size: [1, 2], build(r) {
    r.right(0).right(1);
    r.air(3, 4, 26, 10).air(3, 14, 6, 18).air(3, 22, 26, 10);
    r.add('crumble', 3, 18, { w: 3 }).spike(8, 15, 1, 'left', 4).plat(6, 22, 3).plat(3, 26, 3);
    r.rock(9, 22, 14, 3).foe('burrower', 16, 32).foe('drifter', 14, 9).foe('spitter', 15, 14);
    r.rock(20, 4, 9, 4).rock(8, 4, 4, 3);
    // 帰り道の光
    r.beam([[26, 30.6], [26, 27], [6, 27.5], [6, 12.6], [16, 10]]);
    r.stele(12, 14, ['根は、上へは伸びない。\n光のあった場所を、覚えているから。']);
    r.ray(12, 3, { k: 0.6 });
  } },

  O2: { name: '光なき回廊', at: [3, 9], size: [3, 1], dark: 0.93, build(r) {
    r.air(3, 4, 90, 10).left().right();
    r.shrine(7, 14).add('lamp', 12, 14, { lit: 1 });
    r.hint(10, 8, '晶灯は、斬ると灯る');
    r.rock(16, 11, 5, 3).foe('burrower', 26, 14).add('lamp', 24, 14);
    r.air(31, 14, 5, 3).spike(31, 16, 5).foe('swarm', 40, 9).foe('swarm', 41, 8);
    r.rock(36, 12, 7, 2).add('lamp', 39, 12).air(43, 14, 7, 3).spike(43, 16, 7).plat(45, 10, 3);
    r.foe('lancer', 56, 14).add('lamp', 54, 14).rock(62, 11, 6, 3).foe('spitter', 65, 11);
    r.foe('burrower', 75, 14).add('lamp', 72, 14).rock(81, 12, 4, 2).add('lamp', 87, 14);
    r.rock(3, 4, 12, 3).rock(26, 4, 8, 3).rock(50, 4, 8, 2).rock(70, 4, 9, 4);
    r.air(57, 3, 9, 4).rock(58, 7, 8, 1).item('charm:prism', 64, 7).plat(52, 9, 3);
  } },

  O3: { name: '脈打つ洞', at: [6, 9], size: [2, 2], build(r) {
    r.left(0).right(0).right(1).air(3, 4, 58, 28);
    r.rock(3, 14, 12, 5).rock(3, 19, 7, 13);
    r.rock(52, 14, 9, 6).rock(56, 20, 5, 8);
    r.add('crumble', 19, 16, { w: 4 }).plat(26, 19, 6).rock(20, 24, 12, 8).add('crumble', 35, 21, { w: 4 });
    r.foe('burrower', 40, 32).foe('drifter', 34, 14).foe('spitter', 26, 24).foe('swarm', 46, 22).foe('swarm', 48, 21).foe('burrower', 18, 32);
    r.rock(12, 30, 4, 2).plat(15, 27, 4).plat(10, 23, 4).rock(48, 29, 4, 3);
    // 蒼翼で届く: 右上の出口と、中央の浮き棚
    r.plat(41, 17, 5).plat(33, 9, 5).item('heart', 35.5, 9, { id: 'heart4' });
    r.rock(16, 4, 10, 4).rock(44, 4, 17, 3);
    r.ray(30, 5, { k: 0.5 });
  } },

  O4: { name: '蒼翼の祭壇', at: [8, 10], size: [1, 1], build(r) {
    r.left().air(3, 3, 10, 11).air(12, 3, 17, 13);
    r.rock(12, 16, 17, 2).rock(3, 14, 6, 4);
    // 降りると二段跳びなしでは戻れない窪み
    r.air(9, 14, 20, 3).item('wing', 22, 17);
    r.stele(15, 17, ['翼は、落ちるためにある。\n落ちてなお、もう一度空を掻くために。']);
    r.hint(17, 12, '空中で、もう一度 {jump}');
    r.ray(22, 6, { k: 1.1 });
  } },

  O5: { name: '棘の昇路', at: [8, 9], size: [2, 1], build(r) {
    r.left().right().air(3, 3, 58, 11);
    r.air(8, 14, 40, 3).spike(8, 16, 40);
    r.add('crumble', 18, 12, { w: 3 }).rock(27, 10, 3, 7).spike(27, 9, 3).add('crumble', 34, 9, { w: 3 }).plat(43, 11, 3);
    r.foe('drifter', 24, 6).foe('drifter', 38, 6);
    r.beam([[44.5, 9.7], [38, 4.6], [15, 4.6]]);
    r.plat(11, 6, 4).item('vessel', 12, 6, { id: 'vessel3' });
    r.shrine(55, 14).rock(3, 3, 6, 4).rock(50, 3, 11, 4);
    r.ray(55, 4, { k: 0.7 });
  } },

  O6: { name: '深根の顎', at: [10, 9], size: [2, 1], boss: 'root', build(r) {
    r.left().right().air(3, 2, 58, 12).rock(3, 2, 8, 8).rock(53, 2, 8, 8);
    r.gate('boss', 10, 10, 1, 4).gate('boss', 53, 10, 1, 4, { id: 'O6b' });
    r.plat(17, 10, 5).plat(42, 10, 5);
    r.beam([[13, 12.6], [22, 6], [42, 6], [51, 12.6]]);
    r.add('boss', 32, 14, { kind: 'root', arenaRect: { x0: 11, x1: 53, floor: 14, top: 2 }, trigger: [14, 50, 6], drops: ['frag:violet'] });
    r.ray(32, 7, { k: 0.6 });
  } },

  O7: { name: '光の昇降路', at: [12, 6], size: [1, 4], build(r) {
    r.left(3).up(0).air(3, 58, 26, 10);
    r.air(9, 3, 14, 58);
    r.rock(9, 48, 5, 2).rock(18, 40, 5, 2).rock(9, 30, 5, 2).rock(18, 20, 5, 2);
    r.beam([[16, 66.8], [16, 52], [12, 44], [20, 34], [12, 25], [16, 16], [16, 5.5]]);
    r.plat(18, 7, 5).plat(9, 7, 5).lever('C2a', 20.5, 7);
    r.hint(3, 26, 'この光は、上まで続いている');
    r.stele(25, 68, ['沈んだものは、いつか浮かぶ。']);
    r.ray(16, 5, { k: 1.3 });
  } },
};
