// 衝突グリッドから、岩肌を描くための符号付き距離場を作る。
export const RES = 6; // 1 タイルあたりの標本数
const INF = 1e12;

function edt1d(f, d, v, z, n) {
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  for (let q = 1, k = 0; q < n; q++) {
    let s;
    do {
      const r = v[k];
      s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2;
    } while (s <= z[k] && --k > -1);
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  for (let q = 0, k = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const r = v[k];
    d[q] = f[r] + (q - r) * (q - r);
  }
}
function edt(g, w, h) {
  const m = Math.max(w, h),
    f = new Float64Array(m),
    d = new Float64Array(m),
    v = new Int32Array(m),
    z = new Float64Array(m + 1);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = g[y * w + x];
    edt1d(f, d, v, z, h);
    for (let y = 0; y < h; y++) g[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = g[y * w + x];
    edt1d(f, d, v, z, w);
    for (let x = 0; x < w; x++) g[y * w + x] = d[x];
  }
}
function blur(a, w, h, r) {
  const t = new Float32Array(a.length),
    n = r * 2 + 1;
  for (let y = 0; y < h; y++) {
    let s = 0;
    const o = y * w;
    for (let i = -r; i <= r; i++) s += a[o + Math.min(w - 1, Math.max(0, i))];
    for (let x = 0; x < w; x++) {
      t[o + x] = s / n;
      s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let i = -r; i <= r; i++) s += t[Math.min(h - 1, Math.max(0, i)) * w + x];
    for (let y = 0; y < h; y++) {
      a[y * w + x] = s / n;
      s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x];
    }
  }
}

/** 正 = 空気、負 = 岩。単位はタイル。第 2 成分は広くぼかした開放度 (壁際の陰りに使う)。 */
export function buildSdf(def) {
  const W = def.W * RES,
    H = def.H * RES,
    out = new Float64Array(W * H),
    inn = new Float64Array(W * H),
    occ = new Float32Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const s = def.tiles[((y / RES) | 0) * def.W + ((x / RES) | 0)] === 1,
        i = y * W + x;
      out[i] = s ? 0 : INF;
      inn[i] = s ? INF : 0;
      occ[i] = s ? 0 : 1;
    }
  edt(out, W, H);
  edt(inn, W, H);
  const d = new Float32Array(W * H);
  for (let i = 0; i < d.length; i++)
    d[i] =
      (Math.sqrt(Math.min(out[i], 1e6)) - Math.sqrt(Math.min(inn[i], 1e6))) / RES + (out[i] > 0 ? -0.5 : 0.5) / RES;
  blur(d, W, H, 2);
  blur(occ, W, H, RES * 2);
  blur(occ, W, H, RES);
  const data = new Float32Array(W * H * 2);
  for (let i = 0; i < d.length; i++) {
    data[i * 2] = d[i];
    data[i * 2 + 1] = occ[i];
  }
  return { data, W, H };
}
