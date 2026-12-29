import { program, GLSL_COMMON } from './gl.js';

const N = 11;
const VS = /* glsl */ `
layout(location=0) in vec4 a; // x, y, v(-1..1), 太さ
layout(location=1) in vec4 b; // 法線xy, 位相, 明るさ
layout(location=2) in vec3 c; // 揺れ, 奥行き(暗さ), 不透明度
uniform vec4 uView; uniform float uTime;
out vec2 vP; out float vV, vPh, vSh, vAl, vHw; out vec2 vN;
void main() {
  vec2 p = a.xy; p.x += sin(uTime * 1.25 + p.x * .35 + p.y * .2) * c.x;
  vP = p; vV = a.z; vHw = a.w; vN = b.xy; vPh = b.z; vSh = b.w; vAl = c.z;
  gl_Position = vec4((p - uView.xy) * vec2(uView.z, -uView.w), 0., 1.);
}`;
const FS = /* glsl */ `
in vec2 vP; in float vV, vPh, vSh, vAl, vHw; in vec2 vN;
uniform float uTime, uFog, uIrid, uSoft, uDim, uAlpha; uniform vec3 uTop, uMid, uFogA, uFogB, uDeep; uniform vec4 uView; uniform vec2 uCam;
out vec4 o;
${GLSL_COMMON}
void main() {
  float v = clamp(vV, -1., 1.), nz = sqrt(max(0., 1. - v * v));
  vec3 n = vec3(vN * v, nz);
  // 筒の丸みに沿って薄膜の色が回り込む。カメラが動くと色も流れる。
  float wave = sin(vP.x * .19) * cos(vP.y * .23 - vP.x * .08) + .5 * sin(vP.x * .47 - vP.y * .37);
  float ph = (1. - nz) * 1.05 + wave * .26 + vPh + uTime * .018 + (vP.x - uCam.x) * .012 + (vP.y - uCam.y) * .016;
  vec3 r = prism(ph);
  float ndl = clamp(dot(n, normalize(vec3(.3, -.85, .42))) * .62 + .38, 0., 1.), up = clamp(-n.y, 0., 1.);
  vec3 c = mix(uMid, r, uIrid * (.62 + .38 * pow(1. - nz, 1.5))) * (.26 + .8 * ndl) * vSh;
  c = mix(c, uTop, pow(up, 2.6) * .72 * vSh);
  c += r * pow(max(-v * sign(vN.y), 0.), 5.) * .16; // 下縁の照り返し
  c = mix(c, uDeep, uDim);
  float sy = (vP.y - uView.y) * uView.w * .5 + .5;
  c = mix(c, mix(uFogA, uFogB, smoothstep(.1, 1.05, sy)), uFog);
  float e = max(fwidth(vV) * 1.3, uSoft);
  float al = (1. - smoothstep(1. - e, 1., abs(vV))) * vAl * uAlpha;
  o = vec4(c * al, al);
}`;

/** 帯をつなげて虹色の筒・弧・枝を描く。初代の「湾曲した橋と珊瑚」の質感を担う。 */
export class RibbonSet {
  constructor() {
    this.v = [];
    this.idx = [];
    this.strips = []; // Canvas 版が使う、三角形に割る前の形
  }
  /** pts: [[x,y,半幅], ...] */
  add(pts, { phase = 0, shade = 1, sway = 0, alpha = 1 } = {}) {
    if (pts.length < 2) return;
    this.strips.push({ pts, phase, shade, alpha });
    const base = this.v.length / N;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[Math.max(0, i - 1)],
        q = pts[Math.min(pts.length - 1, i + 1)],
        dx = q[0] - p[0],
        dy = q[1] - p[1],
        l = Math.hypot(dx, dy) || 1,
        nx = -dy / l,
        ny = dx / l,
        [x, y, w, al = 1] = pts[i],
        t = i / (pts.length - 1);
      for (const s of [-1, 1])
        this.v.push(x + nx * w * s, y + ny * w * s, s, w, nx, ny, phase, shade, sway * t * t, 0, alpha * al);
      if (i) {
        const k = base + i * 2;
        this.idx.push(k - 2, k - 1, k, k - 1, k + 1, k);
      }
    }
  }
  /** 二次曲線の弧 */
  arc(x0, y0, x1, y1, lift, w, o = {}) {
    const n = o.n || Math.max(8, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 1.1)),
      pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        b = 4 * t * (1 - t),
        wv = o.wave ? Math.sin(t * 9.4 + (o.phase || 0) * 20) * o.wave * b : 0;
      pts.push([
        x0 + (x1 - x0) * t,
        y0 + (y1 - y0) * t - lift * b + wv,
        w * (o.taper ? 0.12 + 0.88 * Math.pow(b, 0.6) : 1),
        o.fade ? Math.min(1, b * o.fade) : 1,
      ]);
    }
    this.add(pts, o);
  }
}

export class Ribbons {
  constructor(gl) {
    this.gl = gl;
    this.prog = program(gl, 'ribbon', VS, FS);
  }
  bake(set) {
    const gl = this.gl,
      vao = gl.createVertexArray(),
      vb = gl.createBuffer(),
      ib = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(set.v), gl.STATIC_DRAW);
    for (const [i, n, off] of [
      [0, 4, 0],
      [1, 4, 16],
      [2, 3, 32],
    ]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, N * 4, off);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(set.idx), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, vb, ib, n: set.idx.length };
  }
  free(o) {
    if (!o) return;
    const gl = this.gl;
    gl.deleteVertexArray(o.vao);
    gl.deleteBuffer(o.vb);
    gl.deleteBuffer(o.ib);
  }
  draw(o, view, cam, time, pal, { fog = 0, irid = 1, soft = 0, dim = 0, alpha = 1 } = {}) {
    if (!o || !o.n) return;
    const gl = this.gl,
      u = this.prog.u;
    gl.useProgram(this.prog.p);
    gl.uniform4fv(u.uView, view);
    gl.uniform2fv(u.uCam, cam);
    gl.uniform1f(u.uTime, time);
    gl.uniform1f(u.uFog, fog);
    gl.uniform1f(u.uIrid, irid);
    gl.uniform1f(u.uSoft, soft);
    gl.uniform1f(u.uDim, dim);
    gl.uniform1f(u.uAlpha, alpha);
    gl.uniform3fv(u.uTop, pal.top);
    gl.uniform3fv(u.uMid, pal.mid);
    gl.uniform3fv(u.uDeep, pal.deep);
    gl.uniform3fv(u.uFogA, pal.fogA);
    gl.uniform3fv(u.uFogB, pal.fogB);
    gl.bindVertexArray(o.vao);
    gl.drawElements(gl.TRIANGLES, o.n, gl.UNSIGNED_INT, 0);
  }
}
