// 蒼雫の鍾乳洞: 水と滴。壁を登る爪を手に入れる。
export default {
  Z1: { name: '蒼雫の湖畔', at: [3, 8], size: [3, 1], build(r) {
    r.air(3, 3, 90, 11).left().right().up(1);
    r.gate('veil', 8, 3, 2, 11).rock(3, 3, 8, 6);
    r.water(14, 13, 18, 2).air(14, 14, 18, 1).water(64, 13, 14, 2).air(64, 14, 14, 1);
    r.shrine(55, 14);
    r.plat(44, 11, 4).plat(50, 8, 4).plat(43, 5, 5);
    r.foe('bat', 24, 3).foe('bat', 70, 3).foe('drifter', 34, 8).foe('hopper', 22, 15).foe('crawler', 82, 14);
    r.rock(34, 12, 6, 2).rock(84, 3, 9, 4);
    // 雫泡を下斬りで渡る隠し棚
    r.add('bubble', 26, 10.5).add('bubble', 21.5, 8.3);
    r.rock(13, 3, 5, 1).plat(14, 7, 4).item('vessel', 15.5, 7, { id: 'vessel2' });
    r.stele(38, 12, ['紫の帳は、壁ではない。\n光だけが、そこを通る。']);
    r.ray(46, 4).ray(72, 5, { k: 0.7 });
  } },

  Z2: { name: '鍾乳の森', at: [6, 7], size: [2, 2], build(r) {
    r.air(3, 3, 58, 29).left(1).right(0).right(1);
    r.water(12, 31, 16, 2).air(12, 32, 16, 1);
    r.rock(8, 3, 12, 5).rock(24, 3, 6, 9).rock(42, 3, 7, 6);
    r.add('stal', 14.5, 8).add('stal', 18, 8).add('stal', 45, 9);
    r.plat(30, 29, 6).rock(38, 26, 10, 6).foe('lancer', 43, 26);
    r.plat(30, 23, 6).rock(14, 20, 14, 3).add('stal', 26, 12).foe('hopper', 20, 20);
    r.plat(9, 25, 4).plat(6, 17, 6).plat(15, 14, 7).plat(31, 16, 7).rock(41, 14, 20, 4).foe('spitter', 50, 14).foe('bat', 36, 3).foe('bat', 54, 3);
    r.rock(3, 25, 4, 2).add('deposit', 5, 25, { n: 20 });
    r.foe('crawler', 54, 32).ray(34, 5).ray(8, 3);
  } },

  Z3: { name: '水鏡の回廊', at: [8, 7], size: [2, 1], build(r) {
    r.air(3, 3, 58, 11).left().right();
    r.water(10, 13, 16, 2).air(10, 14, 16, 1).plat(14, 11, 6);
    r.foe('bat', 17, 3).foe('lancer', 34, 14).foe('drifter', 44, 7);
    r.rock(28, 12, 3, 2).rock(38, 11, 6, 3).rock(44, 9, 5, 5).plat(51, 11, 4);
    r.add('stal', 52, 5).add('stal', 55, 5).rock(49, 3, 12, 2).rock(3, 3, 8, 4);
    // 割れる天井の奥: 共鳴晶は晶弾でしか届かない
    r.rock(22, 3, 14, 4).air(24, 4, 10, 3).rock(24, 7, 10, 1).air(24, 7, 2, 1).gate('latch', 28, 4, 1, 3, { id: 'Z3a' }).item('blade', 32, 7, { id: 'blade1' });
    r.lever('Z3a', 60, 7, { air: true, bell: true }).rock(58, 3, 3, 1).plat(18, 7.0, 4);
    r.ray(13, 4).ray(46, 3);
  } },

  Z4: { name: '爪の祠', at: [10, 6], size: [1, 2], build(r) {
    r.left(1).left(0).air(3, 24, 26, 8);
    r.item('claw', 25, 32);
    r.rock(20, 30, 3, 2);
    // 登り: 二枚の壁のあいだ
    r.air(11, 4, 5, 21).air(3, 6, 13, 8).rock(3, 14, 8, 3);
    r.hint(10, 7, '壁に押しつけて {jump} — 壁を蹴って登る');
    r.rock(16, 24, 3, 5).rock(3, 24, 6, 2);
    r.stele(6, 32, ['落ちる滴は、いつか石を穿つ。\n登る者は、いつか石に爪を立てる。']);
    r.foe('drifter', 7, 9).ray(13, 4, { k: 0.8 });
  } },

  Z5: { name: '雫の抜け道', at: [7, 6], size: [3, 1], build(r) {
    r.air(3, 4, 90, 10).right().up(1);
    r.foe('crawler', 84, 14).foe('bat', 76, 4).foe('hopper', 68, 14).foe('lancer', 58, 14);
    r.water(72, 13, 10, 2).air(72, 14, 10, 1).rock(62, 12, 4, 2);
    // 段丘の橋へ登る煙突
    r.rock(43, 3, 3, 8).rock(50, 3, 3, 8).air(46, 0, 4, 11);
    r.lever('D3a', 47, 14);
    // 西の奥: 棘と壁登り
    r.rock(30, 7, 4, 7).air(21, 14, 9, 3).spike(21, 16, 9).rock(17, 9, 4, 5).rock(20, 4, 14, 1);
    r.rock(3, 4, 5, 3).add('lamp', 14, 14, { lit: 1 }).item('heart', 7, 14, { id: 'heart2' }).foe('drifter', 25, 8);
    r.ray(47.5, 3).ray(8, 4);
  } },

  Z7: { name: '滴りの段', at: [8, 8], size: [1, 1], build(r) {
    r.air(3, 2, 26, 12).left().right();
    r.rock(13, 6, 5, 8).rock(8, 2, 2, 7);
    r.shrine(24, 14).foe('bat', 21, 2);
    r.stele(20, 14, ['滴主は、雨の合間に息をつく。']);
    r.ray(24, 4);
  } },

  Z8: { name: '滴主の淵', at: [9, 8], size: [2, 1], boss: 'drip', build(r) {
    r.left().air(3, 2, 50, 12).rock(3, 2, 7, 8).rock(47, 2, 6, 12);
    r.gate('boss', 9, 10, 1, 4);
    r.plat(15, 10, 6).plat(36, 10, 6);
    r.add('boss', 28, 7, { kind: 'drip', arenaRect: { x0: 10, x1: 47, floor: 14, top: 2 }, trigger: [12, 44, 6], drops: ['shot', 'frag:blue'] });
    r.water(10, 13.6, 37, 1);
    r.ray(28, 8, { k: 0.9 });
  } },
};
