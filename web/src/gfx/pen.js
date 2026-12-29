import { program, GLSL_COMMON } from './gl.js';

export const N = 20; // 1 図形あたりの float 数
const VS = /* glsl */ `
layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 k; layout(location=3) in vec4 col; layout(location=4) in vec4 m;
uniform vec4 uView; uniform float uTime;
out vec2 vP; flat out vec4 vA, vB, vK, vCol, vM;
void main() {
  vec2 lo, hi; float r = k.y + .06; int t = int(k.x + .5);
  if (t == 0) { r = max(k.y, k.z) + .06; lo = min(a.xy, a.zw); hi = max(a.xy, a.zw); }
  else if (t == 1 || t == 2) { lo = min(min(a.xy, a.zw), min(b.xy, b.zw)); hi = max(max(a.xy, a.zw), max(b.xy, b.zw)); }
  else if (t == 3) { lo = hi = a.xy; r = a.z + a.w + .06; }
  else if (t == 4) { lo = hi = a.xy; r = k.y; }
  else { lo = hi = a.xy; r = a.z + a.w + .06; }
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vP = mix(lo - r, hi + r, c);
  vA = a; vB = b; vK = k; vCol = col; vM = m;
  gl_Position = vec4((vP - uView.xy) * vec2(uView.z, -uView.w), 0., 1.);
}`;
const FS = /* glsl */ `
in vec2 vP; flat in vec4 vA, vB, vK, vCol, vM;
uniform float uTime, uPx; uniform vec3 uRim, uTint;
out vec4 o;
${GLSL_COMMON}
float quad(vec2 p, vec2 v0, vec2 v1, vec2 v2, vec2 v3) {
  vec2 v[4] = vec2[4](v0, v1, v2, v3);
  float d = dot(p - v0, p - v0), s = 1.;
  for (int i = 0, j = 3; i < 4; j = i, i++) {
    vec2 e = v[j] - v[i], w = p - v[i]; vec2 q = w - e * clamp(dot(w, e) / max(dot(e, e), 1e-6), 0., 1.);
    d = min(d, dot(q, q));
    bvec3 c = bvec3(p.y >= v[i].y, p.y < v[j].y, e.x * w.y > e.y * w.x);
    if (all(c) || all(not(c))) s = -s;
  }
  return s * sqrt(d);
}
void main() {
  int t = int(vK.x + .5); float d, facet = 0., add = 0., a = vCol.a; vec3 c = vCol.rgb;
  if (t == 4) { // 光だまり
    float q = clamp(1. - length(vP - vA.xy) / vK.y, 0., 1.); q = q * q * (.35 + .65 * q);
    o = vec4(c * q * a, 0.); return;
  }
  if (t == 0) { vec2 pa = vP - vA.xy, ba = vA.zw - vA.xy; float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0., 1.); d = length(pa - ba * h) - mix(vK.y, vK.z, h); }
  else if (t == 1 || t == 2) { d = quad(vP, vA.xy, vA.zw, vB.xy, vB.zw) - vK.y; if (t == 2) { vec2 e = vB.xy - vA.xy, w = vP - vA.xy; facet = sign(e.x * w.y - e.y * w.x) * .13; } }
  else if (t == 3) { d = abs(length(vP - vA.xy) - vA.z) - vA.w * .5; add = vK.w; }
  else { // 弧 (斬撃)
    vec2 q = vP - vA.xy; float an = atan(q.y, q.x), mid = (vB.x + vB.y) * .5, hw = (vB.y - vB.x) * .5;
    float da = mod(an - mid + 3.14159265, 6.2831853) - 3.14159265, f = clamp(1. - abs(da) / max(hw, .01), 0., 1.);
    d = abs(length(q) - vA.z) - vA.w * .5 * sqrt(f); if (abs(da) > hw) d = .1; add = vK.w;
  }
  float al = clamp(.5 - d / uPx, 0., 1.) * a;
  if (al <= .003) discard;
  vec2 g = vec2(dFdx(d), dFdy(d)); g /= max(length(g), 1e-5);
  if (vM.y > 0.) { float ph = vP.x * .09 + vP.y * .13 + d * .9 + uTime * .05; vec3 r = prism(ph); c = mix(c, c * .35 + r * (.3 + dot(c, vec3(.4))), vM.y); }
  c *= 1. + facet;
  float rim = smoothstep(-.13, 0., d) * (.22 + .78 * clamp(dot(g, vec2(.35, .93)), 0., 1.));
  c += uRim * rim * vM.x * .55;
  c = mix(c, vec3(1., .96, .92), vM.z);
  o = vec4(c * al, al * (1. - add));
}`;

/** 図形をためる帳面。描き方 (WebGL2 / Canvas) には関わらない。 */
export class Strokes {
  constructor(cap = 4096) {
    this.max = cap;
    this.d = new Float32Array(cap * N);
    this.n = 0;
    this.flash = 0;
  }
  put(t, ax, ay, bx, by, cx, cy, dx, dy, r0, r1, ex, col, rim, irid) {
    if (this.n >= this.max) return;
    const d = this.d;
    let i = this.n++ * N;
    d[i++] = ax;
    d[i++] = ay;
    d[i++] = bx;
    d[i++] = by;
    d[i++] = cx;
    d[i++] = cy;
    d[i++] = dx;
    d[i++] = dy;
    d[i++] = t;
    d[i++] = r0;
    d[i++] = r1;
    d[i++] = ex;
    d[i++] = col[0];
    d[i++] = col[1];
    d[i++] = col[2];
    d[i++] = col[3] ?? 1;
    d[i++] = rim;
    d[i++] = irid;
    d[i++] = this.flash;
    d[i] = 0;
  }
  /** 太さの変わる丸棒 */
  cap(x0, y0, r0, x1, y1, r1, c, rim = 1, irid = 0) {
    this.put(0, x0, y0, x1, y1, 0, 0, 0, 0, r0, r1, 0, c, rim, irid);
  }
  circ(x, y, r, c, rim = 1, irid = 0) {
    this.put(0, x, y, x, y, 0, 0, 0, 0, r, r, 0, c, rim, irid);
  }
  quad(ax, ay, bx, by, cx, cy, dx, dy, r, c, rim = 1, irid = 0) {
    this.put(1, ax, ay, bx, by, cx, cy, dx, dy, r, 0, 0, c, rim, irid);
  }
  tri(ax, ay, bx, by, cx, cy, r, c, rim = 1, irid = 0) {
    this.put(1, ax, ay, bx, by, cx, cy, (ax + cx) / 2, (ay + cy) / 2, r, 0, 0, c, rim, irid);
  }
  /** 細長い結晶。(x0,y0) が根元、(x1,y1) が先端。 */
  shard(x0, y0, x1, y1, w, c, rim = 1, irid = 0) {
    const dx = x1 - x0,
      dy = y1 - y0,
      l = Math.hypot(dx, dy) || 1,
      mx = x0 + dx * 0.38,
      my = y0 + dy * 0.38,
      nx = (-dy / l) * w,
      ny = (dx / l) * w;
    this.put(2, x0, y0, mx + nx, my + ny, x1, y1, mx - nx, my - ny, 0.005, 0, 0, c, rim, irid);
  }
  ring(x, y, r, th, c, add = 0) {
    this.put(3, x, y, r, th, 0, 0, 0, 0, 0, 0, add, c, 0, 0);
  }
  glow(x, y, r, c, a = 1) {
    this.put(4, x, y, 0, 0, 0, 0, 0, 0, r, 0, 0, [c[0], c[1], c[2], a], 0, 0);
  }
  arc(x, y, r, a0, a1, th, c, add = 0) {
    this.put(5, x, y, r, th, a0, a1, 0, 0, 0, 0, add, c, 0, 0);
  }

  begin() {
    this.n = 0;
    this.flash = 0;
  }
}

/** ためた図形を一度に描く筆。敵も粒子も斬撃もすべてこの 1 回の描画命令で出す。 */
export class Pen extends Strokes {
  constructor(gl, cap) {
    super(cap);
    this.gl = gl;
    this.prog = program(gl, 'pen', VS, FS);
    [this.vao, this.buf] = this.makeVao();
    gl.bufferData(gl.ARRAY_BUFFER, this.d.byteLength, gl.DYNAMIC_DRAW);
    gl.bindVertexArray(null);
  }
  makeVao() {
    const gl = this.gl,
      vao = gl.createVertexArray(),
      buf = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    for (let i = 0; i < 5; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, N * 4, i * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    return [vao, buf];
  }
  use(view, px, time, rim) {
    const gl = this.gl,
      u = this.prog.u;
    gl.useProgram(this.prog.p);
    gl.uniform4fv(u.uView, view);
    gl.uniform1f(u.uPx, px);
    gl.uniform1f(u.uTime, time);
    gl.uniform3fv(u.uRim, rim);
  }
  end(view, px, time, rim) {
    if (!this.n) return;
    const gl = this.gl;
    this.use(view, px, time, rim);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.d, 0, this.n * N);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.n);
  }
  /** いまためた図形を固定の描画物として切り出す (部屋の装飾用) */
  bake() {
    const gl = this.gl,
      [vao, buf] = this.makeVao();
    gl.bufferData(gl.ARRAY_BUFFER, this.d.subarray(0, this.n * N), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    const o = { vao, buf, n: this.n };
    this.n = 0;
    return o;
  }
  drawBaked(o, view, px, time, rim) {
    if (!o || !o.n) return;
    const gl = this.gl;
    this.use(view, px, time, rim);
    gl.bindVertexArray(o.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, o.n);
  }
  freeBaked(o) {
    if (o) {
      this.gl.deleteVertexArray(o.vao);
      this.gl.deleteBuffer(o.buf);
    }
  }
}
