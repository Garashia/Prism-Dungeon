export const K = {
  ink: [0.055, 0.035, 0.09],
  ink2: [0.12, 0.075, 0.17],
  ink3: [0.2, 0.13, 0.27],
  bone: [1, 0.94, 0.84],
  gold: [1, 0.82, 0.48],
  rose: [0.98, 0.45, 0.6],
  scarf: [0.93, 0.24, 0.32],
  cyan: [0.4, 0.96, 0.92],
  aqua: [0.35, 0.72, 1],
  violet: [0.7, 0.44, 1],
  mint: [0.6, 1, 0.8],
  foe: [1, 0.32, 0.46], // 敵の核・攻撃の色。危険は常にこの色で統一する
  foeHot: [1, 0.72, 0.68],
  white: [1, 1, 1],
};
export const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const FRAG_COL = { red: [1, 0.42, 0.42], blue: [0.36, 0.78, 1], violet: [0.76, 0.42, 1] };
export const ABIL_COL = {
  dash: [1, 0.5, 0.42],
  claw: [0.45, 1, 0.68],
  shot: [1, 0.86, 0.45],
  refract: [0.76, 0.46, 1],
  wing: [0.42, 0.8, 1],
};

/** 虹の配色 (シェーダー側の prismPalette と同じ式) */
export function prism(t) {
  const f = (a, b, d) => Math.min(1, Math.max(0, a + b * Math.cos(6.2831853 * (t + d))));
  return [f(0.66, 0.36, 0), f(0.56, 0.36, 0.3), f(0.72, 0.3, 0.55)];
}
