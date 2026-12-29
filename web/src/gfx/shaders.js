import { GLSL_COMMON } from './gl.js';

const NOISE = /* glsl */ `
uniform sampler2D uNoise;
float nz(vec2 p) { return texture(uNoise, p / 32.).r; }
float fbm(vec2 p) { return nz(p) * .55 + nz(p * 2.1 + 7.3) * .28 + nz(p * 4.3 + 3.1) * .17; }`;

/** 背景: 光を孕んだ霞 */
export const SKY_FS = /* glsl */ `
in vec2 vUv; out vec4 o;
uniform vec4 uView; uniform float uTime; uniform vec3 uFogA, uFogB, uLight, uMid; uniform vec2 uRoom;
${GLSL_COMMON}${NOISE}
void main() {
  vec2 half_ = 1. / uView.zw, p = uView.xy + (vUv * 2. - 1.) * vec2(half_.x, -half_.y);
  float y = clamp(p.y / uRoom.y, 0., 1.), sy = 1. - vUv.y;
  float cloud = fbm(p * .16 + vec2(uTime * .05, -uTime * .02));
  float cloud2 = fbm(p * .07 - vec2(uTime * .03, 0.) + 5.);
  vec3 c = mix(uFogA, uFogB, smoothstep(-.1, 1.05, sy * .72 + y * .3 + (cloud - .5) * .5));
  c = mix(c, uLight, .5 * smoothstep(.38, .8, cloud2) * (1. - sy * .7));
  c = mix(c, prism(cloud * 1.1 + p.x * .012 + p.y * .02 + uTime * .01), .13);
  c *= .92 + .22 * (cloud - .5);
  float vig = length((vUv - vec2(.5, .58)) * vec2(1.1, 1.25)); c *= 1. - .45 * smoothstep(.25, .95, vig);
  o = vec4(c, 1.);
}`;

/** 岩肌: 距離場に沿った瑪瑙の縞と、日の当たる縁 */
export const TERRAIN_FS = /* glsl */ `
in vec2 vUv; out vec4 o;
uniform vec4 uView; uniform float uTime, uPx, uHue, uBloomed; uniform vec2 uRoom, uCam;
uniform sampler2D uSdf; uniform vec3 uTop, uMid, uDeep, uAccent, uLight;
${GLSL_COMMON}${NOISE}
float sd(vec2 p) { return texture(uSdf, p / uRoom).r; }
void main() {
  vec2 half_ = 1. / uView.zw, p = uView.xy + (vUv * 2. - 1.) * vec2(half_.x, -half_.y);
  vec2 t = texture(uSdf, p / uRoom).rg; float d = t.x;
  if (d > 1.7) discard;
  const float E = .17;
  vec2 g = vec2(sd(p + vec2(E, 0.)) - sd(p - vec2(E, 0.)), sd(p + vec2(0., E)) - sd(p - vec2(0., E)));
  vec2 n = g / max(length(g), 1e-4);
  float up = smoothstep(.55, .95, -n.y), down = smoothstep(.3, .9, n.y), side = 1. - up - down;
  float rough = fbm(p * .9), fine = nz(p * 3.2);
  // 床は平らに保ち、天井と壁だけを有機的に膨らませる (当たり判定とのずれを足元に出さない)
  float drip = pow(nz(vec2(p.x * 1.15, 3.)), 3.) * 1.25;
  d -= (down * (rough * .34 + drip) + max(side, 0.) * (rough * .2 + fine * .05) + up * (.03 + fine * .035)) * (1. - smoothstep(.45, 1.35, d)) * (1. - smoothstep(.15, .95, -d));
  float depth = max(-d, 0.);
  float f = fbm(p * .22 + 11.), f2 = fbm(p * .55 + vec2(uTime * .012, 0.));
  float ph = depth * .34 + f * 1.25 + f2 * .35 + p.x * .012 + uHue + uTime * .012 + dot(p - uCam, vec2(.011, .015));
  vec3 rain = prism(ph);
  float band = .5 + .5 * sin(depth * 8.5 + f * 13. + f2 * 4.);
  float thin = smoothstep(.75, 1., .5 + .5 * sin(depth * 17. + f * 22.));
  // 面の向きの影響は縁だけに留め、厚みの中央で陰影が段にならないようにする
  float skin = 1. - smoothstep(.15, .95, depth), upS = up * skin, sideS = side * skin;
  float lit = exp(-depth * mix(1.15, .85, upS));
  vec3 body = mix(uMid, rain, .5 + .18 * uBloomed) * (.24 + .5 * band);
  body += rain * thin * .16;
  vec3 c = mix(uDeep * (.75 + .6 * f), body, clamp(lit * (.62 + .38 * (upS + sideS * .6)), 0., 1.));
  // 深部に沈む大きな虹の脈
  float vein = smoothstep(.62, .9, fbm(p * .13 + 2.7)); c += rain * vein * .07 * smoothstep(.4, 2.5, depth);
  // 日の当たる上面
  float edge = exp(-depth * 5.5), sheen = smoothstep(.62, .0, depth);
  c = mix(c, mix(uTop, rain * .6 + uTop * .5, .28 + .25 * f2) * (.86 + .18 * fine), up * sheen * .94);
  c += (rain * .65 + uLight * .25) * edge * max(side, 0.) * .85;
  c += mix(uAccent, rain, .55) * edge * down * .55;
  c += uTop * smoothstep(.07, 0., depth) * (.18 + .35 * up);
  float a = smoothstep(uPx, -uPx, d);
  float ao = exp(-max(d, 0.) * 2.4) * .34;
  vec3 col = c * a; float al = a + (1. - a) * ao;
  o = vec4(col, al);
}`;

/** 光芒・水・光の道: 頂点色なしの四角形をまとめて描く */
export const QUAD_VS = /* glsl */ `
uniform vec4 uView, uRect; uniform float uSkew; out vec2 vUv, vP;
void main() { vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); vUv = c; vP = uRect.xy + c * uRect.zw; vP.x += (c.x - .5) * uSkew * c.y + uSkew * .35 * c.y;
  gl_Position = vec4((vP - uView.xy) * vec2(uView.z, -uView.w), 0., 1.); }`;
export const RAY_FS = /* glsl */ `
in vec2 vUv, vP; out vec4 o; uniform float uTime, uK, uSeed; uniform vec3 uLight, uAccent;
${GLSL_COMMON}
void main() {
  float x = vUv.x * 2. - 1., e = pow(max(0., 1. - abs(x)), 1.6);
  float s = .55 + .45 * sin(vUv.x * 21. + uSeed + uTime * .21) * cos(vUv.x * 11. - uTime * .15 + uSeed * 2.);
  float f = smoothstep(0., .06, vUv.y) * pow(1. - vUv.y, .8);
  vec3 c = mix(uLight, mix(uAccent, prism(vUv.x * .7 + uTime * .02), .5), vUv.y * .55);
  o = vec4(c * e * s * f * uK * .72, 0.);
}`;
export const WATER_FS = /* glsl */ `
in vec2 vUv, vP; out vec4 o; uniform float uTime; uniform vec3 uAccent, uFogB, uTop; uniform vec4 uRect;
${GLSL_COMMON}${NOISE}
void main() {
  float w = sin(vP.x * 1.7 + uTime * 1.6) * .045 + sin(vP.x * .8 - uTime * 1.1) * .05, y = vP.y - uRect.y - .28 - w;
  if (y < 0.) discard;
  float edge = smoothstep(0., .5, vP.x - uRect.x) * smoothstep(0., .5, uRect.x + uRect.z - vP.x);
  float c1 = smoothstep(.5, .78, fbm(vec2(vP.x * .55 + uTime * .12, vP.y * 2.6 - uTime * .1)));
  vec3 c = mix(uAccent, prism(vP.x * .05 + vP.y * .2 + uTime * .04), .4);
  float line = smoothstep(.09, .0, y);
  vec3 col = mix(c * .5, uFogB * .8, clamp(y * .7, 0., 1.)) + c * c1 * .35 + uTop * line * .75;
  float a = (.42 + .2 * clamp(y, 0., 1.) + line * .4) * edge; o = vec4(col * a, a * .92);
}`;
export const BEAM_FS = /* glsl */ `
in vec2 vUv, vP; out vec4 o; uniform float uTime, uK, uLen; uniform vec4 uSeg;
${GLSL_COMMON}
void main() {
  vec2 a = uSeg.xy, b = uSeg.zw, d = b - a, w = vP - a; float l = length(d); d /= l; float s = dot(w, d), y = dot(w, vec2(-d.y, d.x));
  float cap = smoothstep(-.05, .1, s) * smoothstep(l + .05, l - .1, s); if (cap <= 0.) discard;
  float S = s + uLen, core = exp(-y * y * 90.), body = exp(-y * y * 7.);
  float flow = pow(.5 + .5 * sin(S * 1.9 - uTime * 11.), 6.), fil = exp(-pow(y - sin(S * 1.1 - uTime * 3.) * .17, 2.) * 260.) + exp(-pow(y + sin(S * .9 - uTime * 2.4) * .2, 2.) * 260.);
  vec3 r = prism(S * .045 - uTime * .22 + y * .9);
  vec3 c = r * body * (.42 + .4 * flow) + vec3(1., .97, 1.) * core * (.5 + .5 * flow) + r * fil * .45;
  o = vec4(c * cap * uK, 0.);
}`;

export const BRIGHT_FS = /* glsl */ `
in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uTexel;
void main() { vec3 c = vec3(0.); for (int i = 0; i < 4; i++) { vec2 q = vec2(i & 1, i >> 1) * 2. - 1.; vec3 s = texture(uTex, vUv + q * uTexel).rgb; float l = max(s.r, max(s.g, s.b)); c += s * smoothstep(.7, 1., l); } o = vec4(c * .25, 1.); }`;
export const BLUR_FS = /* glsl */ `
in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uDir;
void main() { vec3 c = texture(uTex, vUv).rgb * .227; c += (texture(uTex, vUv + uDir * 1.385).rgb + texture(uTex, vUv - uDir * 1.385).rgb) * .316; c += (texture(uTex, vUv + uDir * 3.23).rgb + texture(uTex, vUv - uDir * 3.23).rgb) * .0703; o = vec4(c, 1.); }`;

/** 仕上げ: 滲み・屈折の波・闇・退色・粒状 */
export const POST_FS = /* glsl */ `
in vec2 vUv; out vec4 o;
uniform sampler2D uTex, uB1, uB2; uniform vec4 uView; uniform float uTime, uFade, uFlash, uDark, uSat, uHurt, uAspect, uFocus;
uniform vec4 uShock[4]; uniform vec4 uLights[16]; uniform int uNL; uniform vec3 uFadeC;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 uv = vUv, half_ = 1. / uView.zw, w = uView.xy + (vUv * 2. - 1.) * vec2(half_.x, -half_.y); float ca = uHurt * .006;
  for (int i = 0; i < 4; i++) { vec4 s = uShock[i]; if (s.w <= 0.) continue; vec2 q = w - s.xy; float r = length(q), R = s.z * 13., k = exp(-pow((r - R) * 1.5, 2.)) * (1. - s.z / .6) * s.w; uv += normalize(q + 1e-4) * vec2(-1., 1.) * k * .017 * vec2(1. / uAspect, 1.); ca += k * .0045; }
  vec2 e = (uv - .5) * ca * 2.;
  vec3 c = vec3(texture(uTex, uv + e).r, texture(uTex, uv).g, texture(uTex, uv - e).b);
  vec3 b = texture(uB1, uv).rgb * .5 + texture(uB2, uv).rgb * .62;
  if (uDark > 0.) { float l = 0.; vec3 lc = vec3(0.); for (int i = 0; i < uNL; i++) { vec4 q = uLights[i]; float r = length(w - q.xy) / q.z; l += q.w * pow(clamp(1. - r, 0., 1.), 1.35); } l = clamp(l, 0., 1.05); float lum = dot(c, vec3(.33)); c = mix(c, c * mix(vec3(.05, .03, .1), vec3(1.04, 1., .95), l), uDark); b *= mix(1., .35 + .65 * l, uDark); }
  c = 1. - (1. - c) * (1. - b * .85);
  float g = dot(c, vec3(.3, .55, .15)); c = mix(vec3(g), c, uSat);
  vec2 v = (vUv - .5) * vec2(1.05, 1.); c *= 1. - .5 * smoothstep(.32, .92, length(v) * (1. + uFocus * .5));
  c = mix(c, vec3(1., .97, .93), uFlash);
  c += (h(vUv * 917. + fract(uTime)) - .5) * .018;
  o = vec4(mix(c, uFadeC, uFade), 1.);
}`;
