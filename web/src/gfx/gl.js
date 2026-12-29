/** WebGL2 の薄い道具箱 */
// 携帯の GPU では sampler の既定が lowp になり、距離場の値が潰れることがある
const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;\n';

export function program(gl, name, vs, fs) {
  const p = gl.createProgram();
  for (const [t, s] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ]) {
    const sh = gl.createShader(t);
    gl.shaderSource(sh, HEAD + s);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost())
      throw new Error(
        `${name} の${t === gl.VERTEX_SHADER ? '頂点' : '画素'}シェーダー: ${gl.getShaderInfoLog(sh) || '理由不明'}`,
      );
    gl.attachShader(p, sh);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost())
    throw new Error(`${name} の結合: ${gl.getProgramInfoLog(p) || '理由不明'}`);
  const u = {},
    n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const a = gl.getActiveUniform(p, i),
      k = a.name.replace('[0]', '');
    u[k] = gl.getUniformLocation(p, a.name);
  }
  return { p, u };
}

export function texture(
  gl,
  w,
  h,
  {
    data = null,
    int = gl.RGBA8,
    fmt = gl.RGBA,
    type = gl.UNSIGNED_BYTE,
    wrap = gl.CLAMP_TO_EDGE,
    filter = gl.LINEAR,
  } = {},
) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, int, w, h, 0, fmt, type, data);
  for (const [k, v] of [
    [gl.TEXTURE_WRAP_S, wrap],
    [gl.TEXTURE_WRAP_T, wrap],
    [gl.TEXTURE_MIN_FILTER, filter],
    [gl.TEXTURE_MAG_FILTER, filter],
  ])
    gl.texParameteri(gl.TEXTURE_2D, k, v);
  return t;
}

export class Target {
  constructor(gl, w, h) {
    this.gl = gl;
    this.w = w;
    this.h = h;
    this.tex = texture(gl, w, h);
    this.fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
  }
  bind() {
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.fb);
    this.gl.viewport(0, 0, this.w, this.h);
  }
  free() {
    this.gl.deleteTexture(this.tex);
    this.gl.deleteFramebuffer(this.fb);
  }
}

export const GLSL_COMMON = /* glsl */ `
// 初代から受け継いだ薄膜干渉の配色 (金 → 珊瑚 → 薔薇 → 菫 → 青緑 → 薄荷)
vec3 prism(float t) {
  vec3 c = vec3(.60, .48, .64) + vec3(.40, .40, .34) * cos(6.2831853 * (t + vec3(.0, .22, .48)));
  return clamp(c, 0., 1.);
}
`;

export const FULL_VS = /* glsl */ `
out vec2 vUv;
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = p; gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
