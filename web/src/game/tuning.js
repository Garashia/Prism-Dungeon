// 単位はタイル (1 タイル = 1.0)、時間は秒、y は下向きが正。
export const CELL_W = 32;
export const CELL_H = 18;
export const MAX_STEP = 1 / 120;

export const MOVE = {
  hw: 0.34,
  h: 1.5,
  run: 7.8,
  accGround: 95,
  accAir: 62,
  gravity: 54,
  fallMax: 19.5,
  jumpV: 21.4, // 頂点 およそ 4.3 タイル
  jumpCutV: 7.0,
  apexV: 2.4,
  apexGravity: 0.55,
  wingV: 18.4, // およそ 3.2 タイル
  coyote: 0.1,
  jumpBuffer: 0.13,
  dashV: 24,
  dashT: 0.175, // およそ 4.2 タイル
  dashCd: 0.36,
  slideV: 4.2,
  wallJumpVx: 8.6,
  wallJumpVy: 19.6,
  wallLock: 0.14,
  pogoV: 17.6,
  rideV: 27,
  bloomV: 29.5, // およそ 8 タイル
};

export const COMBAT = {
  atkActive: 0.11,
  atkCd: 0.31,
  reach: 2.25,
  width: 1.75,
  dmg: [5, 7, 9],
  lightPerHit: 12,
  healCost: 33,
  healTime: 0.72,
  healHold: 0.22,
  shotCost: 20,
  shotDmg: 13,
  invuln: 1.25,
};

export const ABIL = { DASH: 'dash', CLAW: 'claw', SHOT: 'shot', REFRACT: 'refract', WING: 'wing' };

export const ABIL_INFO = {
  dash: {
    name: '疾光',
    en: 'PRISM DASH',
    key: 'dash',
    text: '光の速さで短く駆ける。空中でも一度だけ使える。',
    how: '{dash} で疾光',
  },
  claw: {
    name: '爪晶',
    en: 'CRYSTAL CLAW',
    key: 'jump',
    text: '壁に爪を立て、蹴って登る。',
    how: '壁に向かって押しつけ、{jump} で壁蹴り',
  },
  shot: {
    name: '晶弾',
    en: 'PRISM LANCE',
    key: 'light',
    text: '溜めた光を槍にして放つ。敵を貫き、遠くの共鳴晶を鳴らす。',
    how: '{light} を短く押して晶弾(長押しは癒光)',
  },
  refract: {
    name: '屈折',
    en: 'REFRACTION',
    key: 'dash',
    text: '光に溶ける。紫の帳を抜け、光の道に飛び込めばその先まで運ばれる。',
    how: '光の道や紫の帳に向かって {dash}',
  },
  wing: { name: '蒼翼', en: 'OPAL WING', key: 'jump', text: '空中でもう一度、羽ばたく。', how: '空中で {jump}' },
};

export const CHARMS = {
  long: { name: '長刃の印', text: '晶刃がより遠くまで届く。' },
  swift: { name: '疾風の印', text: '走る速さが上がり、疾光の間隔が縮む。' },
  gleam: { name: '残光の印', text: '敵を斬ったときに集まる光が増える。' },
  calm: { name: '静癒の印', text: '癒光がずっと早く終わる。' },
  thorn: { name: '棘鏡の印', text: '傷を負うと、砕けた光が周囲の敵を刺す。' },
  star: { name: '星踏の印', text: '下斬りの跳ね返りが高くなり、威力も増す。' },
  glass: { name: '硝子の印', text: '斬撃の威力が大きく上がる。ただし受ける傷も増える。' },
  prism: { name: '虹心の印', text: '晶弾が三つに分光する。' },
};

export const FRAGMENTS = {
  red: { name: '紅の虹片', from: '珊瑚守' },
  blue: { name: '蒼の虹片', from: '滴主' },
  violet: { name: '紫の虹片', from: '深根の顎' },
};
