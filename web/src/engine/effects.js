import * as THREE from 'three';
import { createGodRayMaterial } from '../shaders/prismShaders.js';

/**
 * Volumetric skylight shafts, falling luminous crystal droplets + splash ripples,
 * drifting bioluminescent motes, animated relics/keys/shrines, and shimmering gate barriers.
 */
export class PrismEffects {
  constructor(meta, scene) {
    this.meta = meta;
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.godRayMats = [];
    this.drops = [];
    this.poiMeshes = new Map();
    this.gateMeshes = new Map();
    this.time = 0;

    this.buildGodRays();
    this.buildDripDroplets();
    this.buildDustMotes();
    this.buildPois();
    this.buildGates();
  }

  buildGodRays() {
    for (const ls of this.meta.lightShafts) {
      const top = new THREE.Vector3(...ls.top);
      const bot = new THREE.Vector3(...ls.bottom);
      const dir = new THREE.Vector3().subVectors(top, bot);
      const len = dir.length();
      if (len < 1) continue;

      const geo = new THREE.CylinderGeometry(ls.rTop, ls.rBot, len, 20, 1, true);
      const mat = createGodRayMaterial(ls.cTop, ls.cBot, ls.intensity);
      this.godRayMats.push(mat);

      const mesh = new THREE.Mesh(geo, mat);
      const mid = new THREE.Vector3().addVectors(top, bot).multiplyScalar(0.5);
      mesh.position.copy(mid);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      this.group.add(mesh);

      // Soft inner core beam for dazzling skylight presence
      const innerGeo = new THREE.CylinderGeometry(ls.rTop * 0.42, ls.rBot * 0.36, len, 14, 1, true);
      const innerMat = createGodRayMaterial(ls.cTop, ls.cBot, ls.intensity * 1.15);
      this.godRayMats.push(innerMat);
      const inner = new THREE.Mesh(innerGeo, innerMat);
      inner.position.copy(mid);
      inner.quaternion.copy(mesh.quaternion);
      this.group.add(inner);
    }
  }

  buildDripDroplets() {
    const dropGeo = new THREE.SphereGeometry(0.24, 8, 8);
    dropGeo.scale(0.65, 1.85, 0.65);
    const ringGeo = new THREE.RingGeometry(0.18, 0.36, 16);
    ringGeo.rotateX(-Math.PI / 2);

    for (const dp of this.meta.dripPoints) {
      const col = new THREE.Color(dp.color[0], dp.color[1], dp.color[2]);
      const count = 2;
      for (let k = 0; k < count; k++) {
        const mat = new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
        });
        const m = new THREE.Mesh(dropGeo, mat);
        m.scale.setScalar(dp.scale);
        this.group.add(m);

        const splashMat = new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const splash = new THREE.Mesh(ringGeo, splashMat);
        splash.position.set(dp.origin[0], dp.fallY + 0.08, dp.origin[2]);
        this.group.add(splash);

        this.drops.push({
          mesh: m,
          splash,
          originX: dp.origin[0],
          originY: dp.origin[1],
          originZ: dp.origin[2],
          fallY: dp.fallY,
          rate: dp.rate,
          phase: Math.random() * 4.0 + k * 1.4,
        });
      }
    }
  }

  buildDustMotes() {
    const count = 900;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const palette = [
      new THREE.Color(1.0, 0.94, 0.78),
      new THREE.Color(0.45, 0.96, 0.92),
      new THREE.Color(0.95, 0.62, 0.85),
      new THREE.Color(0.68, 0.98, 0.82),
    ];

    for (let i = 0; i < count; i++) {
      const r = this.meta.rooms[i % this.meta.rooms.length];
      positions[i * 3] = r.x0 + Math.random() * (r.x1 - r.x0);
      positions[i * 3 + 1] = r.y0 + Math.random() * (r.y1 - r.y0);
      positions[i * 3 + 2] = -18 + Math.random() * 28;
      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.72,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.motes = new THREE.Points(geo, mat);
    this.group.add(this.motes);
  }

  buildPois() {
    const gemGeo = new THREE.OctahedronGeometry(0.95, 0);
    const haloGeo = new THREE.TorusGeometry(1.45, 0.08, 8, 28);
    const shrineGeo = new THREE.ConeGeometry(0.85, 2.8, 6);

    const kindColors = {
      1: 0xffe8a6, // SaveShrine
      2: 0x72f2ff, // TravelMirror
      3: 0xff8d68, // RelicDash
      4: 0x57ece4, // RelicWing
      5: 0x6cf0b4, // RelicClaw
      6: 0xeb7ab5, // RelicPhase
      7: 0xff7b66, // KeyCoral
      8: 0xffe885, // KeyAstral
      9: 0x45e8e0, // KeyAbyss
      10: 0xffc6e0, // HealthShard
      12: 0xff5e78, // SubBossCoral
      13: 0x9b62ff, // SubBossAbyss
      14: 0xfff0aa, // FinalBoss
    };

    for (const poi of this.meta.pois) {
      if (poi.kind === 0 || poi.kind === 11) continue;
      const color = kindColors[poi.kind] || 0xf7d89c;
      const node = new THREE.Group();
      node.position.set(poi.x, poi.y, 0.1);

      const isBoss = poi.kind === 12 || poi.kind === 13 || poi.kind === 14;
      const isShrine = poi.kind === 1 || poi.kind === 2;

      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.94,
      });

      const core = new THREE.Mesh(isShrine ? shrineGeo : gemGeo, mat);
      core.scale.setScalar(isBoss ? 2.4 : isShrine ? 1.0 : 1.05);
      node.add(core);

      const haloMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.scale.setScalar(isBoss ? 2.8 : 1.0);
      node.add(halo);

      if (poi.kind === 14) {
        const outerHalo = new THREE.Mesh(haloGeo, haloMat.clone());
        outerHalo.scale.setScalar(4.4);
        outerHalo.rotation.x = Math.PI / 3;
        node.add(outerHalo);
      }

      const pt = new THREE.PointLight(color, isBoss ? 14 : 6.5, isBoss ? 32 : 16, 1.5);
      pt.position.set(0, 0, 2.0);
      node.add(pt);

      this.group.add(node);
      this.poiMeshes.set(poi.id, { node, core, halo, poi });
    }
  }

  buildGates() {
    const gateColors = {
      1: 0xff9472, // DashBarrier
      4: 0xeb7ab5, // PrismSeal
      5: 0xf7d89c, // TriKeyGate
      7: 0x6cf0b4, // ShortcutLatch
    };

    for (const g of this.meta.gates) {
      const col = gateColors[g.kind] || 0x57ece4;
      const geo = new THREE.BoxGeometry(g.vertical ? 1.15 : g.w, g.vertical ? g.h : 1.15, 5.8);
      const mat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(g.x, g.y, 0);
      this.group.add(mesh);
      this.gateMeshes.set(g.id, { mesh, gate: g });
    }
  }

  update(dt, player) {
    this.time += dt;

    for (const mat of this.godRayMats) {
      mat.uniforms.uTime.value = this.time;
    }

    // Animate falling crystal tear drops & splash ripples
    for (const d of this.drops) {
      const height = Math.max(2.0, d.originY - d.fallY);
      const cycle = ((this.time * d.rate * 0.55) + d.phase) % 1.0;
      const fallT = cycle * cycle;
      if (cycle < 0.85) {
        const y = d.originY - fallT * (height / 0.7225);
        d.mesh.visible = y >= d.fallY;
        d.mesh.position.set(d.originX, Math.max(d.fallY, y), d.originZ);
        d.splash.material.opacity = 0;
      } else {
        d.mesh.visible = false;
        const st = (cycle - 0.85) / 0.15;
        d.splash.scale.setScalar(0.5 + st * 3.8);
        d.splash.material.opacity = (1.0 - st) * 0.65;
      }
    }

    // Gentle upward drift for bioluminescent motes
    const mPos = this.motes.geometry.attributes.position.array;
    for (let i = 0; i < mPos.length; i += 3) {
      mPos[i + 1] += Math.sin(this.time * 0.5 + i) * 0.008 + 0.01;
      if (i % 9 === 0 && mPos[i + 1] > 175) mPos[i + 1] = -95;
    }
    this.motes.geometry.attributes.position.needsUpdate = true;

    // Rotate POIs & hide collected relics/keys/shards
    for (const [id, entry] of this.poiMeshes.entries()) {
      const collected = player.shards.has(id);
      entry.node.visible = !collected;
      if (!collected) {
        entry.core.rotation.y = this.time * 1.4;
        entry.core.position.y = Math.sin(this.time * 2.2 + id) * 0.35;
        entry.halo.rotation.z = this.time * 0.75;
        entry.halo.rotation.x = Math.sin(this.time * 0.6 + id) * 0.45;
      }
    }

    // Shimmer active locked gate barriers and hide unlocked ones
    for (const [gid, entry] of this.gateMeshes.entries()) {
      const active = player.isGateActive(gid);
      entry.mesh.visible = active;
      if (active) {
        entry.mesh.material.opacity = 0.24 + 0.14 * Math.sin(this.time * 3.4 + gid);
      }
    }
  }
}
