// 紫鏡の螺旋廊: 光の道と、鏡騎士。
export default {
  A1: { name: '紫鏡の門', at: [3, 3], size: [1, 2], build(r) {
    r.right(1).left(0).up(0);
    r.air(12, 26, 17, 6).air(12, 9, 7, 23);
    r.spike(12, 20, 1, 'right', 3).spike(18, 24, 1, 'left', 2);
    r.air(3, 5, 25, 9).air(14, 3, 4, 2).plat(12, 14, 7);
    r.air(19, 14, 9, 6).rock(19, 20, 9, 2).add('deposit', 25, 20, { n: 24 }).plat(20, 17, 3);
    r.plat(20, 8, 6).plat(14, 5, 4);
    r.foe('swarm', 15, 18).foe('swarm', 16, 17).foe('drifter', 24, 9);
    r.ray(15.5, 4).ray(24, 4, { k: 0.8 });
  } },

  A2: { name: '反射の間', at: [1, 3], size: [2, 1], build(r) {
    r.air(3, 3, 58, 11).left().right();
    r.shrine(56, 14);
    r.rock(40, 11, 8, 3).foe('mirror', 44, 11).foe('mirror', 24, 14).foe('swarm', 33, 7);
    r.hint(34, 16, '鏡の盾は正面の刃を弾く。背後か、頭上から');
    r.rock(28, 10, 5, 4).plat(34, 8, 5).rock(12, 12, 6, 2).foe('seer', 15, 9);
    r.rock(3, 3, 10, 4).rock(22, 3, 9, 1).rock(44, 3, 17, 3);
    // 屈折を得てから乗れる光の道。隠し棚へ。
    r.beam([[52, 12.8], [38, 5], [20, 5]]);
    r.plat(14, 7, 5).add('deposit', 15.5, 7, { n: 40 });
    r.ray(38, 5).ray(18, 4);
  } },

  A3: { name: '螺旋廊', at: [0, 1], size: [1, 3], build(r) {
    r.right(2).right(0).air(3, 44, 26, 6);
    // 左の壁登り → 右へ渡る → 左へ、と螺旋に登る
    r.air(3, 30, 5, 14).air(3, 28, 20, 5).rock(8, 33, 15, 2);
    r.spike(8, 32, 5).add('crumble', 9, 30, { w: 3 }).add('crumble', 15, 30, { w: 4 }).spike(13, 32, 8);
    r.air(23, 28, 6, 7).rock(23, 33, 6, 2);
    r.air(24, 14, 5, 15).spike(24, 24, 1, 'right', 3);
    r.air(8, 14, 21, 7).rock(8, 21, 16, 2).air(3, 4, 26, 10);
    r.foe('mirror', 14, 21).foe('seer', 12, 9).foe('swarm', 26, 20).foe('swarm', 26, 22).foe('mirror', 14, 50);
    r.plat(9, 17, 4).plat(15, 14, 5).rock(20, 14, 12, 3).air(24, 17, 5, 4).air(24, 14, 4, 3).plat(24, 14, 4);
    // 左上の隠し棚
    r.rock(3, 11, 5, 3).gate('crack', 7, 6, 1, 5, { id: 'A3a' }).rock(3, 4, 6, 2).item('charm:star', 4.8, 11);
    r.ray(26, 3).ray(6, 3).ray(16, 5);
  } },

  A4: { name: '鏡騎士の舞台', at: [1, 1], size: [2, 1], boss: 'mirror', build(r) {
    r.left().right().air(3, 2, 58, 12).rock(3, 2, 11, 8).rock(50, 2, 11, 8);
    r.shrine(8, 14);
    r.gate('boss', 13, 10, 1, 4).gate('boss', 50, 10, 1, 4, { id: 'A4b' });
    r.add('boss', 40, 14, { kind: 'mirror', arenaRect: { x0: 14, x1: 50, floor: 14, top: 2 }, trigger: [16, 48, 6], drops: ['refract'] });
    r.ray(32, 10, { k: 1.2 });
  } },

  A5: { name: '光渡り', at: [3, 1], size: [2, 2], build(r) {
    r.left(0).left(1).down(0);
    r.air(3, 3, 58, 14).rock(3, 14, 7, 4);
    r.hint(2, 9, '光の道に向かって {dash} — 光に溶ける。{jump} で抜け出す');
    // 一つ目の光の道: 棘の海を渡る
    r.air(10, 14, 38, 4).spike(10, 17, 38);
    r.beam([[11.5, 12.6], [22, 7], [36, 7], [49.5, 12.4]]);
    r.rock(48, 14, 13, 3).foe('drifter', 40, 11);
    r.item('slot', 23.5, 5, { id: 'slot1' }).plat(22, 5, 3);
    // 二つ目: 下へ折れて戻る
    r.air(56, 14, 5, 18).air(12, 24, 49, 8).air(3, 26, 12, 6);
    r.rock(50, 24, 6, 3).plat(56, 14, 5).plat(56, 19, 5).plat(56, 24, 5).plat(56, 28, 5);
    r.beam([[57.5, 30.6], [46, 25.5], [34, 30.5], [24, 26], [20, 26]]);
    r.air(27, 32, 22, 3).spike(27, 34, 22);
    r.gate('veil', 20, 24, 2, 8).foe('seer', 40, 29);
    r.plat(14, 32, 4);
    r.foe('mirror', 52, 32);
    r.ray(30, 8, { k: 0.9 }).ray(58, 3).ray(8, 3);
  } },

  A6: { name: '万華の小部屋', at: [1, 2], size: [2, 1], secret: true, build(r) {
    r.right().air(3, 3, 58, 11);
    r.rock(50, 3, 11, 5);
    r.air(14, 14, 32, 3).spike(14, 16, 32);
    r.rock(28, 3, 4, 8).rock(28, 11, 4, 2);
    r.beam([[47.5, 12.7], [40, 5], [34, 12.5], [30, 14.2], [26, 12.5], [20, 5], [12.5, 12.7]]);
    r.rock(3, 11, 6, 3).item('heart', 5.5, 11, { id: 'heart3' }).foe('seer', 11, 9);
    r.stele(10, 14, ['鏡は、旅人の数だけ旅人を映した。\nそのひとりが、剣を取った。']);
    r.ray(40, 3).ray(20, 3).ray(6, 3);
  } },
};
