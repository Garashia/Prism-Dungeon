import { Rng } from '../core/util.js';

export const NOISE = 256;

/** 継ぎ目のない値ノイズ。GPU 版と Canvas 版で同じ模様を使う。 */
export function noiseData() {
  const n = NOISE,
    r = new Rng(7),
    g = Array.from({ length: 32 * 32 }, () => r.next()),
    d = new Uint8Array(n * n),
    f = (t) => t * t * (3 - 2 * t),
    q = (x, y) => g[(y % 32) * 32 + (x % 32)];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = (x / 8) | 0,
        j = (y / 8) | 0,
        a = f(x / 8 - i),
        b = f(y / 8 - j);
      d[y * n + x] =
        255 * ((q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b);
    }
  return d;
}
