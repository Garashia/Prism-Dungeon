import * as THREE from 'three';

// Shared GLSL helpers: linear sRGB conversion + jewel-toned thin-film opal palette
const PRISM_GLSL_HELPERS = /* glsl */ `
vec3 srgbToLin(vec3 c) {
  return pow(max(c, vec3(0.0)), vec3(2.2));
}

vec3 prismPalette(float t) {
  // Rich saturated opal spectrum: warm gold -> coral-peach -> rose-magenta -> royal violet -> cyan -> mint
  vec3 a = vec3(0.56, 0.44, 0.62);
  vec3 b = vec3(0.44, 0.42, 0.38);
  vec3 c = vec3(1.00, 1.00, 1.00);
  vec3 d = vec3(0.00, 0.22, 0.48);
  return clamp(a + b * cos(6.2831853 * (c * t + d)), 0.0, 1.0);
}

float waveNoise(vec3 p) {
  float n = sin(p.x * 0.19 + p.z * 0.11) * cos(p.y * 0.23 - p.x * 0.08);
  n += 0.5 * sin(p.x * 0.47 - p.y * 0.37 + p.z * 0.29);
  n += 0.25 * cos(p.x * 0.91 + p.y * 0.83 - p.z * 0.53);
  return n * 0.57;
}
`;

export function createIridescentMaterial(options = {}) {
  const {
    isBackground = false,
    isFlora = false,
    isAccent = false,
  } = options;

  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uFogColor: { value: new THREE.Color().setRGB(0.14, 0.07, 0.26, THREE.SRGBColorSpace) },
      uFogDensity: { value: 0.0044 },
      uSunDir: { value: new THREE.Vector3(0.28, 0.92, 0.26).normalize() },
      uSunColor: { value: new THREE.Color().setRGB(1.0, 0.88, 0.66, THREE.SRGBColorSpace) },
      uAccentGlow: { value: new THREE.Color().setRGB(0.26, 0.92, 0.88, THREE.SRGBColorSpace) },
      uFocusPos: { value: new THREE.Vector3(54, 18, 0) },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aExtra; // [iridescence, emissive, topLight, rimAO]
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying vec3 vColor;
      varying vec2 vUv;
      varying vec4 vExtra;
      varying float vFogDepth;

      void main() {
        vColor = color;
        vUv = uv;
        vExtra = aExtra;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        vec4 mvPos = viewMatrix * worldPos;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uAccentGlow;
      uniform vec3 uFocusPos;

      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying vec3 vColor;
      varying vec2 vUv;
      varying vec4 vExtra;
      varying float vFogDepth;

      ${PRISM_GLSL_HELPERS}

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, 2.3);

        float iridWeight = vExtra.x;
        float emisWeight = vExtra.y;
        float topLight = vExtra.z;
        float ao = vExtra.w;

        // Convert C++ authored sRGB vertex color properly into linear space
        vec3 baseCol = srgbToLin(vColor);

        // Smooth thin-film pearlescent veining along curved rock strata
        float vein = waveNoise(vWorldPos * 0.36 + vec3(0.0, uTime * 0.035, 0.0));
        float filmPhase = (1.0 - ndv) * 1.15 + vein * 0.44 + vWorldPos.x * 0.015 + vWorldPos.y * 0.022 + uTime * 0.02;
        vec3 rainbow = srgbToLin(prismPalette(filmPhase));

        float ndl = clamp(dot(N, uSunDir) * 0.65 + 0.35, 0.0, 1.0);
        float upFace = clamp(N.y * 0.72 + 0.28, 0.0, 1.0);

        // Rich saturated jewel-tone iridescence strongest on sweeping curved walls & undersides
        vec3 iridCol = mix(baseCol, rainbow * (0.65 + 0.55 * baseCol + 0.25), iridWeight * (0.34 + 0.52 * fresnel));

        // Direct sunlit peach-gold specular ribbon cleanly hugging horizontal walkable decks
        float topSheen = pow(upFace, 4.2) * (0.45 + 0.55 * topLight);
        vec3 col = iridCol * (0.28 + 0.78 * ndl) * (0.48 + 0.52 * ao);
        col = mix(col, mix(uSunColor, baseCol, 0.34) * 1.04, topSheen * ${isBackground ? '0.22' : '0.64'});

        // Crisp crystalline highlight rim
        vec3 H = normalize(uSunDir + V);
        float spec = pow(max(dot(N, H), 0.0), ${isAccent ? '32.0' : '22.0'});
        col += mix(uSunColor, rainbow, 0.42) * spec * ${isAccent ? '0.72' : '0.24'};

        // Subtle cyan/magenta underside bounce glow (classic opal subsurface look)
        float underGlow = clamp(-N.y * 0.75 + 0.18, 0.0, 1.0);
        col += mix(uAccentGlow, rainbow, 0.45) * underGlow * (0.14 + 0.28 * fresnel) * ${isBackground ? '0.32' : '0.92'};

        // Controlled emissive lift (only strong on cyan drip basins, shrine rings & flora tips)
        col += baseCol * emisWeight * ${isAccent ? '0.88' : isFlora ? '0.45' : '0.16'};

        // Focused warm skylight pool around hero focal axis
        float distLight = length((vWorldPos.xy - uFocusPos.xy) * vec2(0.68, 1.0));
        col += uSunColor * exp(-distLight * 0.028) * ${isBackground ? '0.08' : '0.16'};

        // World Z-depth atmospheric perspective keeps Z=0 bridges 100% vivid at ANY camera zoom!
        float zBack = max(0.0, -vWorldPos.z - 5.0);
        float fogAmt = 1.0 - exp(-pow(zBack * (uFogDensity * 3.8 + 0.008), 1.25));
        ${isBackground ? 'fogAmt = clamp(fogAmt + 0.18 + max(0.0, -vWorldPos.z - 18.0) * 0.009, 0.0, 0.80);' : 'fogAmt = clamp(fogAmt, 0.0, 0.65);'}

        vec3 skyHaze = mix(uFogColor, mix(uFogColor, uSunColor, 0.20), clamp((vWorldPos.y - 16.0) * 0.016, 0.0, 0.55));
        col = mix(col, skyHaze, fogAmt);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    vertexColors: true,
    side: isBackground ? THREE.DoubleSide : THREE.FrontSide,
  });
}

export function createDraperyMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uFogColor: { value: new THREE.Color().setRGB(0.14, 0.07, 0.26, THREE.SRGBColorSpace) },
      uFogDensity: { value: 0.0044 },
      uSunColor: { value: new THREE.Color().setRGB(1.0, 0.88, 0.66, THREE.SRGBColorSpace) },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aExtra;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying vec3 vColor;
      varying vec2 vUv;
      varying float vFogDepth;

      void main() {
        vColor = color;
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        wp.x += sin(uTime * 0.7 + wp.y * 0.14 + wp.x * 0.08) * 0.07 * vUv.y;
        vWorldPos = wp.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        vec4 mvPos = viewMatrix * wp;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uSunColor;

      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying vec3 vColor;
      varying vec2 vUv;
      varying float vFogDepth;

      ${PRISM_GLSL_HELPERS}

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndv = abs(dot(N, V));
        float fresnel = pow(1.0 - ndv, 1.9);

        float flute = 0.45 + 0.55 * sin(vUv.x * 20.0 + sin(vUv.y * 3.0) * 1.1);
        float shimmer = 0.88 + 0.12 * sin(uTime * 1.4 + vWorldPos.x * 0.32 - vUv.y * 4.5);
        vec3 baseCol = srgbToLin(vColor);
        vec3 rainbow = srgbToLin(prismPalette(vUv.x * 0.36 + vUv.y * 0.55 + (1.0 - ndv) * 0.65 + uTime * 0.03));

        vec3 col = mix(baseCol, rainbow, 0.55 + 0.25 * fresnel);
        col *= (0.48 + 0.62 * flute) * shimmer;
        // Delicate luminous icicle tips
        col += mix(rainbow, uSunColor, 0.35) * pow(vUv.y, 1.8) * 0.55;

        float fogAmt = clamp(1.0 - exp(-pow(max(0.0, vFogDepth - 16.0) * uFogDensity, 1.3)), 0.0, 0.72);
        col = mix(col, uFogColor, fogAmt);

        float alpha = clamp((0.26 + 0.48 * flute) * (1.0 - 0.55 * pow(vUv.y, 2.0)) + 0.22 * fresnel, 0.12, 0.82);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function createForegroundDarkMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uRimColor: { value: new THREE.Color().setRGB(0.82, 0.28, 0.56, THREE.SRGBColorSpace) },
      uCoreColor: { value: new THREE.Color().setRGB(0.04, 0.02, 0.07, THREE.SRGBColorSpace) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying vec3 vColor;
      void main() {
        vColor = color;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uRimColor;
      uniform vec3 uCoreColor;
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying vec3 vColor;

      ${PRISM_GLSL_HELPERS}

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float rim = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 3.2);
        float warmEdge = clamp(N.x * 0.45 + N.y * 0.45 + 0.25, 0.0, 1.0);
        vec3 col = mix(uCoreColor, srgbToLin(vColor) * 0.45, 0.35);
        col += uRimColor * rim * (0.24 + 0.52 * warmEdge);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    vertexColors: true,
  });
}

export function createRiverMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uFogColor: { value: new THREE.Color().setRGB(0.14, 0.07, 0.26, THREE.SRGBColorSpace) },
      uFogDensity: { value: 0.0044 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vColor;
      varying vec2 vUv;
      varying float vFogDepth;
      void main() {
        vColor = color;
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec3 vColor;
      varying vec2 vUv;
      varying float vFogDepth;

      ${PRISM_GLSL_HELPERS}

      void main() {
        float flow = vUv.x * 3.5 - uTime * 0.85;
        float ripple = 0.5 + 0.5 * sin(flow * 4.2 + sin(vUv.y * 12.0) * 1.4);
        float center = 1.0 - abs(vUv.y - 0.5) * 2.0;
        vec3 baseCol = srgbToLin(vColor);
        vec3 col = mix(baseCol, srgbToLin(prismPalette(vUv.x * 0.45 + uTime * 0.08)), 0.38 + 0.28 * ripple);
        col += vec3(0.42, 0.96, 0.94) * pow(center, 2.2) * (0.30 + 0.42 * ripple);
        float fogAmt = clamp(1.0 - exp(-pow(max(0.0, vFogDepth - 14.0) * uFogDensity, 1.25)), 0.0, 0.72);
        col = mix(col, uFogColor, fogAmt);
        gl_FragColor = vec4(col, 0.88);
      }
    `,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function createGodRayMaterial(colorTop, colorBottom, intensity = 1.0) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uGlobalScale: { value: 1.0 },
      uColorTop: { value: new THREE.Color().setRGB(colorTop[0], colorTop[1], colorTop[2], THREE.SRGBColorSpace) },
      uColorBot: { value: new THREE.Color().setRGB(colorBottom[0], colorBottom[1], colorBottom[2], THREE.SRGBColorSpace) },
      uIntensity: { value: intensity },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uGlobalScale;
      uniform vec3 uColorTop;
      uniform vec3 uColorBot;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        float edge = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 2.1);
        float streaks = 0.58 + 0.42 * sin(vUv.x * 25.13 + uTime * 0.22) * cos(vUv.x * 12.56 - uTime * 0.16);
        float verticalFade = smoothstep(0.0, 0.26, vUv.y) * smoothstep(1.0, 0.14, 1.0 - vUv.y);
        float topBright = smoothstep(0.0, 1.0, vUv.y);
        vec3 col = mix(uColorBot, uColorTop, topBright);
        float alpha = edge * streaks * verticalFade * (0.09 + 0.16 * topBright) * uIntensity * uGlobalScale;
        gl_FragColor = vec4(col * 1.15, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}
