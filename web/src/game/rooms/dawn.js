// 暁の段丘: 旅のはじまりと、すべての道が戻ってくる場所
export default {
  D1: { name: '目覚めの窪', at: [2, 5], size: [2, 1], build(r) {
    r.air(3, 4, 58, 10).right();
    r.rock(3, 10, 9, 4).rock(12, 12, 4, 2);
    r.stele(9.5, 10, ['光は迷宮に落ち、砕けて、色になった。', '色を持たぬ旅人よ。\n砕けたものを拾いなさい。']);
    r.hint(3, 9, '{move} で歩く');
    r.hint(15, 9, '{jump} で跳ぶ — 長く押すほど高く');
    r.rock(21, 12, 4, 2).rock(25, 10, 5, 4).spike(30, 13, 4).rock(34, 11, 3, 3);
    r.rock(39, 4, 7, 5).gate('crack', 42, 9, 1, 5, { id: 'D1a' });
    r.hint(36, 7, '{attack} で晶刃を振る');
    r.foe('crawler', 51, 14).foe('crawler', 57, 14);
    r.rock(3, 4, 5, 2).rock(16, 4, 9, 2).rock(52, 4, 9, 2);
    r.ray(6.5, 5).ray(33, 4);
  } },

  D2: { name: '黎明の回廊', at: [4, 4], size: [3, 2], build(r) {
    r.air(3, 3, 90, 29).left(1).right(1).left(0).right(0).up(1).down(0);
    // 床と段丘
    r.plat(14, 32, 4);
    r.rock(26, 30, 5, 2).rock(31, 31, 4, 1).rock(66, 31, 5, 1).rock(71, 30, 7, 2).rock(78, 31, 5, 1);
    // 左上: 爪晶で登る煙突
    r.rock(3, 14, 13, 3).rock(16, 14, 2, 14).rock(22, 9, 2, 19);
    r.rock(3, 3, 14, 4).rock(17, 3, 7, 2);
    // 中央の橋
    r.plat(29, 27, 7).plat(38, 24, 10).plat(51, 21, 8).plat(40, 17, 8).plat(51, 14, 9).plat(41, 10, 7).plat(50, 7, 6).plat(42, 4, 7);
    // 右上: 疾光で渡る棚
    r.rock(69, 14, 24, 3).rock(74, 17, 19, 3).rock(82, 20, 11, 3);
    r.rock(62, 3, 14, 3).rock(76, 3, 17, 4).rock(28, 3, 9, 2);
    r.shrine(41, 32).add('npc', 33, 31, { kind: 'lira' }).add('npc', 54, 32, { kind: 'opa' });
    r.stele(62, 32, ['虹門は、この真上。', '三つの虹片を手にした者だけが、冠へ至る。']);
    r.add('deposit', 90, 32, { n: 18 });
    r.ray(46, 8, { k: 1.2 }).ray(58, 5).ray(27, 3);
  } },

  D3: { name: '段丘の橋', at: [7, 5], size: [2, 1], build(r) {
    r.air(3, 4, 58, 10).left().right();
    r.rock(9, 12, 5, 2).rock(14, 10, 8, 4).rock(22, 12, 4, 2);
    r.foe('crawler', 17, 10).foe('crawler', 30, 14).foe('drifter', 36, 8);
    r.plat(30, 10, 5).plat(37, 8, 5);
    // 下の抜け道へ続く格子 (雫の抜け道側から開く)
    r.air(46, 14, 4, 4).gate('latch', 46, 14, 4, 1, { id: 'D3a' });
    r.rock(52, 12, 5, 2).foe('hopper', 54, 12);
    r.rock(3, 4, 8, 3).rock(26, 4, 7, 2).rock(45, 4, 16, 2);
    // 天井裏の隠し棚
    r.air(38, 3, 7, 3).air(45, 3, 13, 3).rock(45, 6, 13, 2).gate('crack', 45, 3, 1, 3, { id: 'D3b' }).add('deposit', 53, 6, { n: 26 }).add('deposit', 56, 6, { n: 18 });
    r.ray(19, 5).ray(39, 4);
  } },

  D4: { name: '陽だまりの棚', at: [7, 4], size: [1, 1], build(r) {
    r.air(3, 3, 26, 11).left();
    r.rock(12, 11, 4, 3).plat(18, 8, 5).rock(24, 10, 5, 4);
    r.item('heart', 27, 10, { id: 'heart1' });
    // 蒼翼で届く棚
    r.rock(3, 3, 4, 3).plat(7, 4, 5);
    r.item('charm:gleam', 8.5, 4);
    r.foe('drifter', 20, 5).foe('swarm', 14, 6);
    r.ray(26, 5, { k: 1.4 });
  } },

  D5: { name: '忘れられた井戸', at: [4, 6], size: [1, 2], build(r) {
    r.up().down();
    r.air(3, 2, 15, 4).plat(16, 4, 2); // 橋へ戻るための踏み段
    r.air(3, 6, 4, 9).air(3, 8, 26, 7);
    r.plat(3, 11, 3).plat(5, 8, 2);
    r.air(10, 15, 9, 4).spike(10, 18, 9);
    r.air(23, 15, 6, 10).air(4, 24, 25, 8);
    r.plat(23, 15, 6).plat(23, 19, 3).plat(26, 22, 3).plat(23, 26, 4).plat(25, 29, 4);
    r.foe('crawler', 22, 15).foe('crawler', 9, 32).foe('bat', 12, 24);
    r.plat(14, 32, 4);
    r.stele(6.5, 32, ['井戸は、水ではなく光を汲むためにあった。', '底に残ったのは、滴ばかり。']);
    r.ray(15.5, 3, { k: 0.8 });
  } },

  D6: { name: '虹門の間', at: [5, 3], size: [2, 1], build(r) {
    r.air(3, 3, 58, 11).right().down(0).up(1);
    r.plat(14, 14, 4);
    // 虹門の祠室
    r.rock(41, 3, 14, 6).air(44, 3, 8, 4).rock(44, 7, 8, 2).air(41, 3, 3, 4);
    r.gate('rainbow', 42, 3, 2, 4, { id: 'rainbow' });
    r.plat(34, 7, 7).plat(28, 10, 5);
    r.stele(36, 7, ['赤は、珊瑚の庭に。\n蒼は、滴りの淵に。\n紫は、根の底に。']);
    r.rock(3, 3, 7, 5).rock(20, 3, 6, 2).rock(56, 3, 5, 3);
    r.ray(47, 6, { k: 1.3 }).ray(15, 4);
  } },
};
