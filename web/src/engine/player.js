import * as THREE from 'three';

export const ABILITY = {
  DASH: 1 << 0,
  WING: 1 << 1,
  CLAW: 1 << 2,
  PHASE: 1 << 3,
  KEY_CORAL: 1 << 4,
  KEY_ASTRAL: 1 << 5,
  KEY_ABYSS: 1 << 6,
};

/**
 * Crisp 2D Metroidvania player controller locked strictly to Z = 0,
 * paired with a sculpted obsidian silhouette traveler and a 10-node Verlet
 * flowing crimson-coral scarf directly inspired by the reference image.
 */
export class PrismPlayer {
  constructor(meta, scene) {
    this.phys = meta.physics;
    this.colliders = meta.colliders; // [roomId, kind, ax, ay, bx, by, gateId]
    this.gates = meta.gates;
    this.rooms = meta.rooms;

    this.x = meta.spawn[0];
    this.y = meta.spawn[1];
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.grounded = false;
    this.wallDir = 0; // -1 left wall, +1 right wall
    this.coyoteTimer = 0;
    this.jumpBuffer = 0;
    this.airJumps = 0;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.dropThroughTimer = 0;
    this.animTime = 0;

    this.inventory = 0;
    this.unlockedGates = new Set();
    this.shards = new Set();
    this.currentRoomId = 0;

    this.input = {
      left: false,
      right: false,
      down: false,
      jumpHeld: false,
      jumpJustPressed: false,
      dashJustPressed: false,
    };

    // Build Traveler Silhouette + Glowing Prism Eye + Verlet Crimson Scarf
    this.group = new THREE.Group();
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x160c1f,
      roughness: 0.72,
      metalness: 0.25,
    });
    const cloakMat = new THREE.MeshStandardMaterial({
      color: 0x26122c,
      roughness: 0.65,
      emissive: new THREE.Color(0x4a1634),
      emissiveIntensity: 0.35,
    });

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.78, 6, 10), cloakMat);
    torso.position.y = 1.02;
    this.group.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), darkMat);
    head.position.y = 1.72;
    this.group.add(head);

    // Glowing cyan/gold eye visor
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfff0c2 });
    this.eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), eyeMat);
    this.eye.position.set(0.2, 1.74, 0.14);
    this.group.add(this.eye);

    // Articulated silhouette legs
    const legGeo = new THREE.CapsuleGeometry(0.11, 0.48, 4, 8);
    this.legL = new THREE.Mesh(legGeo, darkMat);
    this.legR = new THREE.Mesh(legGeo, darkMat);
    this.legL.position.set(-0.1, 0.38, 0.05);
    this.legR.position.set(0.1, 0.38, -0.05);
    this.group.add(this.legL, this.legR);

    // Soft point light aura around traveler so they read clearly in deep obsidian zones
    this.light = new THREE.PointLight(0xffb48a, 6.5, 16, 1.5);
    this.light.position.set(0, 1.4, 2.2);
    this.group.add(this.light);

    scene.add(this.group);

    // 10-node Verlet flowing scarf in world space!
    this.scarfCount = 10;
    this.scarfNodes = [];
    for (let i = 0; i < this.scarfCount; i++) {
      this.scarfNodes.push({
        x: this.x - i * 0.28,
        y: this.y + 1.5,
        px: this.x - i * 0.28,
        py: this.y + 1.5,
        z: 0.18 + Math.sin(i * 0.6) * 0.06,
      });
    }
    const scarfVerts = new Float32Array(this.scarfCount * 2 * 3);
    const scarfIdx = [];
    for (let i = 0; i < this.scarfCount - 1; i++) {
      const a = i * 2;
      scarfIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    this.scarfGeo = new THREE.BufferGeometry();
    this.scarfGeo.setAttribute('position', new THREE.BufferAttribute(scarfVerts, 3));
    this.scarfGeo.setIndex(scarfIdx);
    const scarfMat = new THREE.MeshBasicMaterial({
      color: 0xe64d5c,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.94,
    });
    this.scarfMesh = new THREE.Mesh(this.scarfGeo, scarfMat);
    this.scarfMesh.frustumCulled = false;
    scene.add(this.scarfMesh);

    // Subtle dash afterimage ring pool
    this.ghostRingGeo = new THREE.RingGeometry(0.35, 0.52, 20);
    this.ghostRings = [];
    this.scene = scene;
  }

  teleport(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.grounded = false;
    for (let i = 0; i < this.scarfCount; i++) {
      this.scarfNodes[i].x = x - i * 0.26 * this.facing;
      this.scarfNodes[i].y = y + 1.5;
      this.scarfNodes[i].px = this.scarfNodes[i].x;
      this.scarfNodes[i].py = this.scarfNodes[i].y;
    }
    this.syncVisual(0);
  }

  spawnRing(color = 0x57ece4) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const m = new THREE.Mesh(this.ghostRingGeo, mat);
    m.position.set(this.x, this.y + 0.8, 0.3);
    this.scene.add(m);
    this.ghostRings.push({ mesh: m, life: 0.45 });
  }

  isGateActive(gateId) {
    if (gateId < 0) return false;
    if (this.unlockedGates.has(gateId)) return false;
    const g = this.gates[gateId];
    if (!g) return false;
    if (g.kind === 7) return true; // ShortcutLatch stays locked until opened from back side
    return (this.inventory & g.req) !== g.req;
  }

  update(dt, frozen = false) {
    const clampDt = Math.min(dt, 0.035);
    this.animTime += clampDt;

    if (!frozen) {
      const moveX = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
      if (moveX !== 0) this.facing = moveX;

      if (this.input.down && this.grounded) {
        this.dropThroughTimer = 0.26;
      }
      if (this.dropThroughTimer > 0) this.dropThroughTimer -= clampDt;
      if (this.coyoteTimer > 0) this.coyoteTimer -= clampDt;
      if (this.jumpBuffer > 0) this.jumpBuffer -= clampDt;
      if (this.dashCooldown > 0) this.dashCooldown -= clampDt;

      if (this.input.jumpJustPressed) {
        this.jumpBuffer = 0.13;
        this.input.jumpJustPressed = false;
      }

      // Prism Dash burst!
      if (
        this.input.dashJustPressed &&
        (this.inventory & ABILITY.DASH) !== 0 &&
        this.dashCooldown <= 0
      ) {
        this.dashTimer = this.phys.dashDuration;
        this.dashCooldown = 0.46;
        this.vx = this.facing * this.phys.dashSpeed;
        this.vy = 0;
        this.spawnRing(0xff9472);
      }
      this.input.dashJustPressed = false;

      if (this.dashTimer > 0) {
        this.dashTimer -= clampDt;
        this.vy = 0;
      } else {
        const targetVx = moveX * this.phys.runSpeed;
        const accel = this.grounded ? 72.0 : 48.0;
        const diff = targetVx - this.vx;
        const maxDelta = accel * clampDt;
        this.vx += Math.max(-maxDelta, Math.min(maxDelta, diff));

        // Gravity & gentle wall slide with Crystal Claw
        let g = this.phys.gravity;
        if (this.wallDir !== 0 && !this.grounded && this.vy < 0 && (this.inventory & ABILITY.CLAW) !== 0) {
          g *= 0.28;
          this.vy = Math.max(this.vy, -4.8);
        }
        this.vy -= g * clampDt;
        if (this.vy < -32.0) this.vy = -32.0;

        // Variable jump cut
        if (!this.input.jumpHeld && this.vy > 7.5) {
          this.vy *= 0.86;
        }
      }

      // Jump / Double Jump / Wall Jump
      if (this.jumpBuffer > 0) {
        if (this.coyoteTimer > 0) {
          this.vy = this.phys.jumpSpeed;
          this.grounded = false;
          this.coyoteTimer = 0;
          this.jumpBuffer = 0;
          this.spawnRing(0xf7d89c);
        } else if (this.wallDir !== 0 && (this.inventory & ABILITY.CLAW) !== 0) {
          this.vy = this.phys.jumpSpeed * 0.96;
          this.vx = -this.wallDir * this.phys.runSpeed * 1.15;
          this.facing = -this.wallDir;
          this.jumpBuffer = 0;
          this.spawnRing(0x6cf0b4);
        } else if (this.airJumps > 0 && (this.inventory & ABILITY.WING) !== 0) {
          this.vy = this.phys.doubleJumpSpeed;
          this.airJumps--;
          this.jumpBuffer = 0;
          this.spawnRing(0x57ece4);
        }
      }

      this.moveAndCollide(clampDt);
    }

    this.updateScarf(clampDt);
    this.syncVisual(clampDt);
    this.updateRings(clampDt);
  }

  moveAndCollide(dt) {
    const hw = this.phys.playerWidth * 0.5;
    const h = this.phys.playerHeight;
    const prevY = this.y;

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    this.grounded = false;
    this.wallDir = 0;

    // Query nearby room colliders
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      const kind = c[1];
      const gateId = c[6];
      if (kind === 6 && !this.isGateActive(gateId)) continue;

      const ax = c[2], ay = c[3], bx = c[4], by = c[5];

      // Floor / One-way curved bridge segment
      if (kind === 0 || kind === 1) {
        if (kind === 1 && this.dropThroughTimer > 0) continue;
        const minX = Math.min(ax, bx) - 0.12;
        const maxX = Math.max(ax, bx) + 0.12;
        if (this.x < minX || this.x > maxX) continue;
        const dx = bx - ax;
        const t = Math.abs(dx) > 1e-4 ? Math.max(0, Math.min(1, (this.x - ax) / dx)) : 0.5;
        const surfY = ay + (by - ay) * t;
        if (this.vy <= 0.1 && prevY >= surfY - 0.55 && this.y <= surfY + 0.16) {
          this.y = surfY;
          this.vy = 0;
          this.grounded = true;
          this.coyoteTimer = 0.11;
          this.airJumps = 1;
        }
      } else if (kind === 2 || kind === 3 || (kind === 6 && Math.abs(ax - bx) < 0.2)) {
        // Solid / climbable / gate vertical wall
        const minY = Math.min(ay, by);
        const maxY = Math.max(ay, by);
        if (this.y + h <= minY + 0.2 || this.y >= maxY - 0.2) continue;
        const wx = ax;
        if (Math.abs(this.x - wx) < hw + 0.36) {
          if (this.vx > 0 && this.x < wx) {
            this.x = wx - hw - 0.36;
            this.vx = 0;
            this.wallDir = 1;
          } else if (this.vx < 0 && this.x > wx) {
            this.x = wx + hw + 0.36;
            this.vx = 0;
            this.wallDir = -1;
          } else if (kind === 3 && Math.abs(this.x - wx) < hw + 0.5) {
            this.wallDir = this.x < wx ? 1 : -1;
          }
        }
      } else if (kind === 4 || (kind === 6 && Math.abs(ay - by) < 0.2)) {
        // Ceiling / horizontal gate seal
        const minX = Math.min(ax, bx) - hw * 0.6;
        const maxX = Math.max(ax, bx) + hw * 0.6;
        if (this.x < minX || this.x > maxX) continue;
        const cy = ay;
        if (this.vy > 0 && prevY + h <= cy + 0.45 && this.y + h >= cy) {
          this.y = cy - h;
          this.vy = 0;
        } else if (kind === 6 && this.vy <= 0 && prevY >= cy - 0.55 && this.y <= cy + 0.16) {
          this.y = cy;
          this.vy = 0;
          this.grounded = true;
        }
      }
    }

    // Track current room containing player
    for (const r of this.rooms) {
      if (this.x >= r.x0 && this.x <= r.x1 && this.y + 1.0 >= r.y0 && this.y + 1.0 <= r.y1) {
        this.currentRoomId = r.id;
        break;
      }
    }

    // Safety net if player ever falls out below world
    if (this.y < -135) {
      this.teleport(11, 14);
    }
  }

  updateScarf(dt) {
    const anchorX = this.x - this.facing * 0.12;
    const anchorY = this.y + 1.52;
    this.scarfNodes[0].x = anchorX;
    this.scarfNodes[0].y = anchorY;

    const windX = -this.facing * 3.8 + Math.sin(this.animTime * 4.2) * 2.2;
    const windY = 1.6 + Math.cos(this.animTime * 5.6) * 1.4;
    const segLen = 0.29;

    for (let i = 1; i < this.scarfCount; i++) {
      const n = this.scarfNodes[i];
      const vx = (n.x - n.px) * 0.88;
      const vy = (n.y - n.py) * 0.88;
      n.px = n.x;
      n.py = n.y;
      n.x += vx + windX * dt * dt * 16.0;
      n.y += vy + (windY - 4.0) * dt * dt * 12.0;
    }

    for (let iter = 0; iter < 4; iter++) {
      this.scarfNodes[0].x = anchorX;
      this.scarfNodes[0].y = anchorY;
      for (let i = 0; i < this.scarfCount - 1; i++) {
        const a = this.scarfNodes[i];
        const b = this.scarfNodes[i + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.001;
        const diff = (d - segLen) / d;
        if (i === 0) {
          b.x -= dx * diff;
          b.y -= dy * diff;
        } else {
          a.x += dx * diff * 0.4;
          a.y += dy * diff * 0.4;
          b.x -= dx * diff * 0.6;
          b.y -= dy * diff * 0.6;
        }
      }
    }

    const pos = this.scarfGeo.attributes.position.array;
    for (let i = 0; i < this.scarfCount; i++) {
      const n = this.scarfNodes[i];
      const t = i / (this.scarfCount - 1);
      const halfW = 0.19 * (1.0 - t * 0.65);
      const wave = Math.sin(this.animTime * 9.0 - i * 0.85) * 0.06;
      const idx = i * 6;
      pos[idx] = n.x;
      pos[idx + 1] = n.y + halfW + wave;
      pos[idx + 2] = n.z;
      pos[idx + 3] = n.x;
      pos[idx + 4] = n.y - halfW + wave;
      pos[idx + 5] = n.z - 0.04;
    }
    this.scarfGeo.attributes.position.needsUpdate = true;
  }

  syncVisual() {
    this.group.position.set(this.x, this.y, 0);
    this.group.rotation.y = this.facing > 0 ? 0.15 : Math.PI - 0.15;

    const speedRatio = Math.min(1, Math.abs(this.vx) / this.phys.runSpeed);
    const lean = this.dashTimer > 0 ? 0.48 : speedRatio * 0.18;
    this.group.rotation.z = -this.facing * lean * 0.5;

    const stride = this.grounded ? Math.sin(this.animTime * 15.0) * 0.55 * speedRatio : 0.35;
    this.legL.rotation.z = stride;
    this.legR.rotation.z = -stride;
  }

  updateRings(dt) {
    for (let i = this.ghostRings.length - 1; i >= 0; i--) {
      const r = this.ghostRings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        r.mesh.material.dispose();
        this.ghostRings.splice(i, 1);
      } else {
        const s = 1.0 + (0.45 - r.life) * 5.2;
        r.mesh.scale.set(s, s, 1);
        r.mesh.material.opacity = r.life * 1.9;
      }
    }
  }
}
