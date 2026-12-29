import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import {
  createIridescentMaterial,
  createDraperyMaterial,
  createForegroundDarkMaterial,
  createRiverMaterial,
} from '../shaders/prismShaders.js';
import { PrismPlayer, ABILITY } from './player.js';
import { PrismEffects } from './effects.js';

export class PrismGame {
  constructor(canvas, world, worldMap, callbacks = {}) {
    this.canvas = canvas;
    this.meta = world.meta;
    this.layers = world.layers;
    this.worldMap = worldMap;
    this.callbacks = callbacks;

    this.mode = 'play'; // 'play' (2D side-scroll) | 'orbit' (free 3D inspect)
    this.atlasOpen = false;
    this.lastRoomId = -1;
    this.time = 0;

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

    // Scene
    this.scene = new THREE.Scene();
    const startBiome = this.meta.biomes[0];
    this.curFogColor = new THREE.Color().setRGB(...startBiome.fogColor, THREE.SRGBColorSpace);
    this.curSunColor = new THREE.Color().setRGB(...startBiome.lightTop, THREE.SRGBColorSpace);
    this.curAccent = new THREE.Color().setRGB(...startBiome.accentGlow, THREE.SRGBColorSpace);
    this.curFogDensity = startBiome.fogDensity;
    this.scene.background = this.curFogColor.clone().multiplyScalar(0.35);

    // Camera
    this.camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.5, 1400);
    // Hero Dawn Terrace iconic opening framing matching the reference image!
    this.camera.position.set(44.5, 16.4, 60.5);
    this.camTarget = new THREE.Vector3(44.5, 17.6, 0);
    this.heroIntroHold = 1.0;

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.maxDistance = 780;
    this.controls.minDistance = 8;
    this.controls.target.copy(this.camTarget);
    this.controls.enabled = false;

    // Subtle fill lights for player silhouette & standard materials
    const hemi = new THREE.HemisphereLight(0xffe7c2, 0x2a1444, 0.95);
    this.scene.add(hemi);
    const dir = new THREE.DirectionalLight(0xfff1cf, 1.15);
    dir.position.set(28, 60, 42);
    this.scene.add(dir);

    // Post-processing (restrained jewel bloom — ONLY intense cores & skylights glow!)
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.20, // restrained strength so arches stay razor crisp!
      0.42, // tight ethereal halo
      1.04  // high HDR threshold prevents chalky white washout!
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // Build C++ exported 3D mesh layers with custom shaders
    this.shaderMats = [];
    this.meshNodes = {};
    this.buildWorldMeshes();

    // Optional 2D collision debug wireframe
    this.colliderDebug = this.buildColliderDebugLines();
    this.colliderDebug.visible = false;
    this.scene.add(this.colliderDebug);

    // Player & Effects
    this.player = new PrismPlayer(this.meta, this.scene);
    this.effects = new PrismEffects(this.meta, this.scene);

    // Subtle glowing sky gradient backdrop dome behind the entire colossal cavern
    this.buildSkyDome();

    this.bindEvents();
    this.handleRoomChange(0, false);

    this.lastStamp = performance.now();
    this.rafId = requestAnimationFrame((t) => this.loop(t));
  }

  buildWorldMeshes() {
    const matTerrain = createIridescentMaterial();
    const matDrapery = createDraperyMaterial();
    const matFlora = createIridescentMaterial({ isFlora: true });
    const matFg = createForegroundDarkMaterial();
    const matBg = createIridescentMaterial({ isBackground: true });
    const matRiver = createRiverMaterial();
    const matAccent = createIridescentMaterial({ isAccent: true });

    const layerMats = [matTerrain, matDrapery, matFlora, matFg, matBg, matRiver, matAccent];
    this.shaderMats = [matTerrain, matDrapery, matFlora, matBg, matRiver, matAccent];
    this.fgMat = matFg;

    for (const layer of this.layers) {
      const mat = layerMats[layer.id] || matTerrain;
      const mesh = new THREE.Mesh(layer.geometry, mat);
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.meshNodes[layer.id] = mesh;
    }
  }

  buildSkyDome() {
    const geo = new THREE.SphereGeometry(950, 24, 16);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTop: { value: new THREE.Color(0x3a205c) },
        uMid: { value: new THREE.Color(0x23113d) },
        uBot: { value: new THREE.Color(0x0f071f) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uBot;
        varying vec3 vPos;
        void main() {
          float h = normalize(vPos).y * 0.5 + 0.5;
          vec3 col = mix(uBot, uMid, smoothstep(0.0, 0.52, h));
          col = mix(col, uTop, smoothstep(0.48, 1.0, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.skyMat = mat;
    this.scene.add(new THREE.Mesh(geo, mat));
  }

  buildColliderDebugLines() {
    const pts = [];
    const cols = [];
    for (const c of this.meta.colliders) {
      const kind = c[1];
      pts.push(c[2], c[3], 0.5, c[4], c[5], 0.5);
      let r = 0.9, g = 0.9, b = 0.4;
      if (kind === 1) { r = 0.35; g = 0.95; b = 0.9; }
      else if (kind === 2) { r = 0.95; g = 0.4; b = 0.6; }
      else if (kind === 3) { r = 0.4; g = 0.95; b = 0.65; }
      else if (kind === 6) { r = 1.0; g = 0.55; b = 0.25; }
      cols.push(r, g, b, r, g, b);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    return new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true }));
  }

  bindEvents() {
    window.addEventListener('resize', () => this.onResize());

    window.addEventListener('keydown', (e) => {
      if (e.repeat && ['Space', 'KeyV', 'KeyM', 'Tab', 'Escape'].includes(e.code)) return;

      if (e.code === 'KeyM' || e.code === 'Tab') {
        e.preventDefault();
        this.callbacks.onToggleAtlas?.();
        return;
      }
      if (e.code === 'Escape' && this.atlasOpen) {
        this.callbacks.onCloseAtlas?.();
        return;
      }
      if (e.code === 'KeyV') {
        this.toggleCameraMode();
        return;
      }
      if (this.mode === 'orbit' || this.atlasOpen) return;

      switch (e.code) {
        case 'KeyA':
        case 'ArrowLeft':
          this.player.input.left = true;
          this.heroIntroHold = 0;
          break;
        case 'KeyD':
        case 'ArrowRight':
          this.player.input.right = true;
          this.heroIntroHold = 0;
          break;
        case 'KeyS':
        case 'ArrowDown':
          this.player.input.down = true;
          break;
        case 'Space':
        case 'KeyW':
        case 'ArrowUp':
          e.preventDefault();
          this.player.input.jumpHeld = true;
          this.player.input.jumpJustPressed = true;
          this.heroIntroHold = 0;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
        case 'KeyK':
        case 'KeyX':
          this.player.input.dashJustPressed = true;
          this.heroIntroHold = 0;
          break;
      }
    });

    window.addEventListener('keyup', (e) => {
      switch (e.code) {
        case 'KeyA':
        case 'ArrowLeft':
          this.player.input.left = false;
          break;
        case 'KeyD':
        case 'ArrowRight':
          this.player.input.right = false;
          break;
        case 'KeyS':
        case 'ArrowDown':
          this.player.input.down = false;
          break;
        case 'Space':
        case 'KeyW':
        case 'ArrowUp':
          this.player.input.jumpHeld = false;
          break;
      }
    });
  }

  onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
  }

  setLayerVisible(layerId, visible) {
    if (layerId === 3) this.fgUserVisible = visible;
    if (this.meshNodes[layerId]) {
      this.meshNodes[layerId].visible = visible;
    }
  }

  setFxVisible(visible) {
    this.effects.group.visible = visible;
  }

  setCollidersVisible(visible) {
    this.colliderDebug.visible = visible;
  }

  toggleCameraMode(forceMode = null) {
    const next = forceMode || (this.mode === 'play' ? 'orbit' : 'play');
    this.mode = next;
    this.controls.enabled = next === 'orbit';
    if (next === 'orbit') {
      this.controls.target.set(this.player.x, this.player.y + 4, 0);
      this.camera.position.set(this.player.x + 18, this.player.y + 22, 68);
      this.controls.update();
    }
    this.callbacks.onModeChange?.(next);
  }

  viewEntireWorld3D() {
    this.mode = 'orbit';
    this.controls.enabled = true;
    // Frame all 40 rooms spanning x:-178..438, y:-108..182 in glorious 3D with margin!
    this.controls.target.set(126, 26, -12);
    this.camera.position.set(162, 54, 488);
    this.controls.update();
    this.callbacks.onModeChange?.('orbit');
  }

  teleportToRoom(room) {
    const tx = (room.x0 + room.x1) * 0.5;
    const ty = room.y0 + (room.y1 - room.y0) * 0.42;
    this.player.teleport(room.id === 0 ? this.meta.spawn[0] : tx, room.id === 0 ? this.meta.spawn[1] : ty);
    this.heroIntroHold = room.id === 0 ? 1.0 : 0.0;
    this.mode = 'play';
    this.controls.enabled = false;
    this.handleRoomChange(room.id, true);
    this.callbacks.onModeChange?.('play');
  }

  unlockAllAbilities() {
    this.player.inventory =
      ABILITY.DASH |
      ABILITY.WING |
      ABILITY.CLAW |
      ABILITY.PHASE |
      ABILITY.KEY_CORAL |
      ABILITY.KEY_ASTRAL |
      ABILITY.KEY_ABYSS;
    for (const g of this.meta.gates) {
      this.player.unlockedGates.add(g.id);
    }
    this.callbacks.onInventoryChange?.(this.player.inventory, this.player.shards.size);
    this.callbacks.onItemToast?.(
      'ALL RELICS UNLOCKED',
      '全能力・三鍵晶を解放しました',
      '二段跳び・ダッシュ・壁蹴り・全封門透過が有効です'
    );
  }

  checkPoisAndShortcuts() {
    // 1. Unlock ShortcutLatch portals when reaching their destination room (matches C++ solver!)
    for (const g of this.meta.gates) {
      if (g.kind === 7 && !this.player.unlockedGates.has(g.id) && this.player.currentRoomId === g.roomB) {
        this.player.unlockedGates.add(g.id);
        this.callbacks.onItemToast?.(
          'SHORTCUT OPENED',
          'ショートカット開通',
          g.label || '封じられた回廊の掛け金が外れました'
        );
      }
    }

    // 2. Collect relics, prism keys, and secret health shards on proximity
    for (const poi of this.meta.pois) {
      if (this.player.shards.has(poi.id)) continue;
      if (poi.kind < 3 || poi.kind > 10) continue;
      const dist = Math.hypot(poi.x - this.player.x, poi.y - (this.player.y + 1.0));
      if (dist < 3.4) {
        this.player.shards.add(poi.id);
        this.player.spawnRing(0xffe8a6);
        if (poi.grant) {
          this.player.inventory |= poi.grant;
        }
        this.callbacks.onInventoryChange?.(this.player.inventory, this.player.shards.size);
        this.callbacks.onItemToast?.(
          poi.kind <= 6 ? 'RELIC ACQUIRED' : poi.kind <= 9 ? 'PRISM KEY' : 'RESONANCE SHARD',
          poi.titleJa,
          poi.titleEn
        );
      }
    }
  }

  handleRoomChange(roomId, showToast = true) {
    if (roomId === this.lastRoomId) return;
    this.lastRoomId = roomId;
    const room = this.meta.rooms[roomId];
    if (!room) return;
    const biome = this.meta.biomes[room.biome];
    this.worldMap.markDiscovered(roomId);
    this.callbacks.onRoomChange?.(room, biome, this.worldMap.discoveredCount(), showToast);
  }

  updateAtmosphere(dt) {
    const room = this.meta.rooms[this.player.currentRoomId] || this.meta.rooms[0];
    const b = this.meta.biomes[room.biome];
    const lerpRate = Math.min(1, dt * 1.4);

    const tgtFog = new THREE.Color().setRGB(...b.fogColor, THREE.SRGBColorSpace);
    const tgtSun = new THREE.Color().setRGB(...b.lightTop, THREE.SRGBColorSpace);
    const tgtAcc = new THREE.Color().setRGB(...b.accentGlow, THREE.SRGBColorSpace);
    this.curFogColor.lerp(tgtFog, lerpRate);
    this.curSunColor.lerp(tgtSun, lerpRate);
    this.curAccent.lerp(tgtAcc, lerpRate);
    this.curFogDensity += (b.fogDensity - this.curFogDensity) * lerpRate;

    this.scene.background.copy(this.curFogColor).multiplyScalar(0.32);
    if (this.skyMat) {
      this.skyMat.uniforms.uTop.value.copy(this.curFogColor).lerp(this.curSunColor, 0.14);
      this.skyMat.uniforms.uMid.value.copy(this.curFogColor).multiplyScalar(0.55);
      this.skyMat.uniforms.uBot.value.copy(this.curFogColor).multiplyScalar(0.18);
    }

    const activeDensity = this.mode === 'orbit' ? this.curFogDensity * 0.22 : this.curFogDensity;
    for (const mat of this.shaderMats) {
      if (mat.uniforms.uTime) mat.uniforms.uTime.value = this.time;
      if (mat.uniforms.uFogColor) mat.uniforms.uFogColor.value.copy(this.curFogColor);
      if (mat.uniforms.uFogDensity) mat.uniforms.uFogDensity.value = activeDensity;
      if (mat.uniforms.uSunColor) mat.uniforms.uSunColor.value.copy(this.curSunColor);
      if (mat.uniforms.uAccentGlow) mat.uniforms.uAccentGlow.value.copy(this.curAccent);
      if (mat.uniforms.uFocusPos) {
        mat.uniforms.uFocusPos.value.set(
          this.heroIntroHold > 0 ? 56 : this.player.x,
          this.heroIntroHold > 0 ? 18 : this.player.y + 4,
          0
        );
      }
    }
    if (this.fgMat) {
      this.fgMat.uniforms.uRimColor.value.copy(this.curAccent).lerp(new THREE.Color().setRGB(0.88, 0.34, 0.62, THREE.SRGBColorSpace), 0.68);
    }

    // Soften additive god-rays in distant 3D overview so rooms remain distinct & crisp
    const rayScale = this.mode === 'orbit' ? 0.32 : 1.0;
    for (const rm of this.effects.godRayMats) {
      if (rm.uniforms.uGlobalScale) rm.uniforms.uGlobalScale.value = rayScale;
    }
    if (this.meshNodes[3]) {
      const wantFg = this.mode !== 'orbit' && (this.fgUserVisible !== false);
      this.meshNodes[3].visible = wantFg;
    }
  }

  updateCamera(dt) {
    if (this.mode === 'orbit') {
      this.controls.update();
      return;
    }

    // Iconic Dawn Terrace composition when starting so the first screen mirrors the reference image!
    let targetX, targetY, camZ, camYOff;
    if (this.heroIntroHold > 0 && this.player.currentRoomId === 0) {
      targetX = 44.5;
      targetY = 17.6;
      camZ = 60.5;
      camYOff = -1.2;
    } else {
      const lookAhead = this.player.facing * 4.5;
      targetX = this.player.x + lookAhead;
      targetY = this.player.y + 4.0;
      camZ = 32.0;
      camYOff = 0.8;
    }

    const s = Math.min(1, dt * 4.5);
    this.camTarget.x += (targetX - this.camTarget.x) * s;
    this.camTarget.y += (targetY - this.camTarget.y) * s;
    this.camTarget.z = 0;

    this.camera.position.x += (this.camTarget.x - this.camera.position.x) * s;
    this.camera.position.y += (this.camTarget.y + camYOff - this.camera.position.y) * s;
    this.camera.position.z += (camZ - this.camera.position.z) * s;
    this.camera.lookAt(this.camTarget);
  }

  loop(now) {
    const dt = Math.min((now - this.lastStamp) * 0.001, 0.05);
    this.lastStamp = now;
    this.time += dt;

    this.player.update(dt, this.mode === 'orbit' || this.atlasOpen);
    this.checkPoisAndShortcuts();
    if (this.player.currentRoomId !== this.lastRoomId) {
      this.handleRoomChange(this.player.currentRoomId, true);
    }

    this.effects.update(dt, this.player);
    this.updateAtmosphere(dt);
    this.updateCamera(dt);

    if (this.atlasOpen) {
      this.worldMap.drawAtlas(this.player);
    } else {
      this.worldMap.drawMinimap(this.player);
    }

    this.composer.render();
    this.rafId = requestAnimationFrame((t) => this.loop(t));
  }
}
