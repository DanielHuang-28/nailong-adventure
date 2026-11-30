import * as THREE from "three";
import { RibbonTrail } from "./ribbon-trail";

interface PuffData {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  color: THREE.Color;
  age: number;
  lifetime: number;
  startScale: number;
  endScale: number;
  gravity: number;
  active: boolean;
}

interface AmbientSunMote {
  baseX: number;
  baseY: number;
  z: number;
  phase: number;
  speed: number;
  sway: number;
  scale: number;
  color: THREE.Color;
}

interface RingData {
  mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  age: number;
  lifetime: number;
  startScale: number;
  endScale: number;
  riseSpeed: number;
  active: boolean;
}

const MAX_PUFFS = 120;
const MOTE_COUNT = 36;
const TOTAL_INSTANCES = MAX_PUFFS + MOTE_COUNT;
const MAX_RINGS = 12;

export class CleanVfx {
  readonly group = new THREE.Group();
  private readonly instanced: THREE.InstancedMesh;
  private readonly puffs: PuffData[] = [];
  private readonly motes: AmbientSunMote[] = [];
  private readonly rings: RingData[] = [];
  private readonly leftRibbon = new RibbonTrail(22, 0.22);
  private readonly rightRibbon = new RibbonTrail(22, 0.22);
  private readonly auraGroup = new THREE.Group();
  private readonly outerAuraRing: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  private readonly innerAuraRing: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  private readonly dummy = new THREE.Object3D();
  private auraOpacity = 0;
  private stepAccum = 0;
  private jetAccum = 0;
  private cursor = 0;

  constructor() {
    // Single InstancedMesh for ALL burst particles + floating sunlit air motes (1 draw call!)
    const geo = new THREE.OctahedronGeometry(0.19, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.instanced = new THREE.InstancedMesh(geo, mat, TOTAL_INSTANCES);
    this.instanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.instanced.frustumCulled = false;

    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = new THREE.Color(0xffffff);
    for (let i = 0; i < TOTAL_INSTANCES; i += 1) {
      this.instanced.setMatrixAt(i, zero);
      this.instanced.setColorAt(i, white);
    }
    for (let i = 0; i < MAX_PUFFS; i += 1) {
      this.puffs.push({
        position: new THREE.Vector3(),
        velocity: new THREE.Vector3(),
        color: new THREE.Color(0xffffff),
        age: 0,
        lifetime: 0.35,
        startScale: 1,
        endScale: 0.05,
        gravity: -4,
        active: false,
      });
    }

    const motePalette = [0xfff6b5, 0xffd95e, 0xa8f7ff, 0xffe484];
    for (let i = 0; i < MOTE_COUNT; i += 1) {
      this.motes.push({
        baseX: ((i * 37) % 22) - 11,
        baseY: 1.1 + ((i * 19) % 68) * 0.11,
        z: 6 - ((i * 29) % 72),
        phase: i * 0.77,
        speed: 0.38 + (i % 4) * 0.15,
        sway: 0.48 + (i % 3) * 0.24,
        scale: 0.32 + (i % 4) * 0.11,
        color: new THREE.Color(motePalette[i % motePalette.length]),
      });
    }

    this.instanced.instanceMatrix.needsUpdate = true;
    if (this.instanced.instanceColor) this.instanced.instanceColor.needsUpdate = true;
    this.group.add(this.instanced);

    const ringGeo = new THREE.RingGeometry(0.45, 0.74, 26);
    for (let i = 0; i < MAX_RINGS; i += 1) {
      const rmat = new THREE.MeshBasicMaterial({
        color: 0xffe45c,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(ringGeo, rmat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.group.add(mesh);
      this.rings.push({ mesh, age: 0, lifetime: 0.4, startScale: 0.4, endScale: 2.8, riseSpeed: 0.35, active: false });
    }

    // Reference-video double spinning Halo Aura Rings under Nailong during Sky-Flight & Fever!
    this.outerAuraRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.46, 0.085, 8, 32),
      new THREE.MeshBasicMaterial({
        color: 0xffd84d,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.outerAuraRing.rotation.x = Math.PI / 2;

    this.innerAuraRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.06, 0.062, 8, 28),
      new THREE.MeshBasicMaterial({
        color: 0xfff8c2,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.innerAuraRing.rotation.x = Math.PI / 2;
    this.auraGroup.add(this.outerAuraRing, this.innerAuraRing);
    this.auraGroup.visible = false;
    this.group.add(this.auraGroup);

    this.group.add(this.leftRibbon.mesh, this.rightRibbon.mesh);
  }

  reset(playerX = 0, playerY = 0, playerZ = 1.6): void {
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX_PUFFS; i += 1) {
      this.puffs[i].active = false;
      this.instanced.setMatrixAt(i, zero);
    }
    this.instanced.instanceMatrix.needsUpdate = true;
    for (const r of this.rings) {
      r.active = false;
      r.mesh.visible = false;
    }
    this.auraOpacity = 0;
    this.auraGroup.visible = false;
    this.leftRibbon.reset(playerX - 0.56, playerY + 0.9, playerZ + 0.18);
    this.rightRibbon.reset(playerX + 0.56, playerY + 0.9, playerZ + 0.18);
  }

  emitCoinPop(x: number, y: number, z: number, fever = false): void {
    this.spawnRing(x, y, z, fever ? 0xffa82e : 0xffe45c, 0.35, 2.0, 0.34, 0.45);
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * Math.PI * 2;
      const spd = 2.6 + Math.random() * 2.4;
      this.spawn({
        x,
        y,
        z,
        vx: Math.cos(a) * spd,
        vy: 1.9 + Math.random() * 2.5,
        vz: Math.sin(a) * spd * 0.65,
        color: i % 3 === 0 ? 0xffffff : fever ? 0xff9a30 : 0xffe24a,
        lifetime: 0.36 + Math.random() * 0.12,
        startScale: 0.85,
        endScale: 0.04,
        gravity: -6.5,
      });
    }
  }

  emitSkyLaunch(x: number, y: number, z: number): void {
    this.spawnRing(x, y + 0.2, z, 0xff7ae2, 0.68, 4.6, 0.52, 0.7);
    this.spawnRing(x, y + 0.45, z, 0xffe65c, 0.48, 3.6, 0.44, 1.05);
    const palette = [0xff6cb8, 0xffe45e, 0x6ef7ff, 0xffffff];
    for (let i = 0; i < 20; i += 1) {
      const a = (i / 20) * Math.PI * 2;
      this.spawn({
        x: x + Math.cos(a) * 0.6,
        y: y + 0.3,
        z: z + Math.sin(a) * 0.6,
        vx: Math.cos(a) * (3.6 + Math.random() * 2.2),
        vy: 4.5 + Math.random() * 4.2,
        vz: Math.sin(a) * 2.4 + 2.2,
        color: palette[i % palette.length],
        lifetime: 0.54 + Math.random() * 0.18,
        startScale: 1.15,
        endScale: 0.05,
        gravity: -7.0,
      });
    }
  }

  emitBoostBurst(x: number, y: number, z: number): void {
    this.spawnRing(x, y + 0.22, z, 0x52f2ff, 0.72, 4.5, 0.46, 0.4);
    this.spawnRing(x, y + 0.42, z, 0xffe45c, 0.5, 3.4, 0.4, 0.65);
    const palette = [0x52f2ff, 0xffe45c, 0xff7aa8, 0x6effb0, 0xffffff];
    for (let i = 0; i < 18; i += 1) {
      const a = (i / 18) * Math.PI * 2;
      this.spawn({
        x: x + Math.cos(a) * 0.55,
        y: y + 0.4,
        z: z + Math.sin(a) * 0.45,
        vx: Math.cos(a) * (3.4 + Math.random() * 2.2),
        vy: 2.4 + Math.random() * 3.4,
        vz: 4.6 + Math.random() * 2.8,
        color: palette[i % palette.length],
        lifetime: 0.46,
        startScale: 1.08,
        endScale: 0.05,
        gravity: -5.2,
      });
    }
  }

  emitFeverBurst(x: number, y: number, z: number): void {
    this.spawnRing(x, y + 0.3, z, 0xffe45c, 0.68, 5.6, 0.55, 0.9);
    this.spawnRing(x, y + 0.75, z, 0xff8533, 0.46, 4.4, 0.5, 1.25);
    for (let i = 0; i < 22; i += 1) {
      const a = (i / 22) * Math.PI * 2;
      const spd = 4.0 + Math.random() * 4.0;
      this.spawn({
        x,
        y: y + 1.0,
        z,
        vx: Math.cos(a) * spd,
        vy: 2.4 + Math.random() * 4.8,
        vz: Math.sin(a) * spd,
        color: i % 3 === 0 ? 0xffffff : i % 2 === 0 ? 0xffe259 : 0xff8830,
        lifetime: 0.56,
        startScale: 1.25,
        endScale: 0.05,
        gravity: -5.0,
      });
    }
  }

  emitObstacleSmash(x: number, y: number, z: number): void {
    this.spawnRing(x, y + 0.5, z, 0xff9a36, 0.6, 4.2, 0.44, 0.4);
    for (let i = 0; i < 16; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = 3.5 + Math.random() * 4.8;
      this.spawn({
        x,
        y: y + 0.85,
        z,
        vx: Math.cos(a) * spd,
        vy: 2.8 + Math.random() * 4.2,
        vz: (Math.random() - 0.5) * 5.5,
        color: i % 3 === 0 ? 0xffe666 : i % 2 === 0 ? 0xff7438 : 0xffffff,
        lifetime: 0.48,
        startScale: 1.15,
        endScale: 0.06,
        gravity: -10.5,
      });
    }
  }

  emitJumpPuff(x: number, y: number, z: number, fever = false): void {
    this.spawnRing(x, y + 0.08, z, fever ? 0xffd54a : 0xa4f6ff, 0.48, 2.3, 0.32, 0.18);
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      this.spawn({
        x: x + Math.cos(a) * 0.38,
        y: y + 0.12,
        z: z + Math.sin(a) * 0.38,
        vx: Math.cos(a) * 2.1,
        vy: 1.1 + Math.random() * 1.2,
        vz: 1.6 + Math.sin(a) * 1.2,
        color: fever ? 0xffe266 : 0xf6f0d6,
        lifetime: 0.3,
        startScale: 0.82,
        endScale: 0.08,
        gravity: -3.6,
      });
    }
  }

  emitHitBurst(x: number, y: number, z: number): void {
    this.spawnRing(x, y + 0.7, z, 0xff5c4d, 0.5, 2.9, 0.38, 0.15);
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      this.spawn({
        x,
        y: y + 1.0,
        z,
        vx: Math.cos(a) * 3.2,
        vy: 1.8 + Math.random() * 2.2,
        vz: Math.sin(a) * 2.5,
        color: i % 2 === 0 ? 0xff6b57 : 0xffe159,
        lifetime: 0.38,
        startScale: 0.95,
        endScale: 0.05,
        gravity: -8,
      });
    }
  }

  update(
    stepSeconds: number,
    elapsedSeconds: number,
    state: {
      active: boolean;
      speed: number;
      playerX: number;
      playerY: number;
      playerZ: number;
      grounded: boolean;
      sliding: boolean;
      boost: boolean;
      fever: boolean;
      skyFlying: boolean;
      dongX: number;
      dongY: number;
      dongZ: number;
    },
  ): void {
    // 1. Dynamic Twin 3D Ribbons (widen & blaze gold/coral during Fever & Sky-Flight!)
    this.leftRibbon.mesh.visible = state.active;
    this.rightRibbon.mesh.visible = state.active;
    if (state.active) {
      if (state.fever) {
        this.leftRibbon.setStyle(0xffe066, 0xff6b35, 0.28, 0.72);
        this.rightRibbon.setStyle(0xffd24d, 0xff4988, 0.28, 0.72);
      } else if (state.skyFlying) {
        this.leftRibbon.setStyle(0xffe885, 0x4ef2ff, 0.26, 0.68);
        this.rightRibbon.setStyle(0xffd84d, 0xff72c6, 0.26, 0.68);
      } else if (state.boost) {
        this.leftRibbon.setStyle(0x9cf9ff, 0x22beff, 0.24, 0.68);
        this.rightRibbon.setStyle(0xfff176, 0x3ef2ff, 0.24, 0.68);
      } else {
        this.leftRibbon.setStyle(0xfff5be, 0xffbd38, 0.15, 0.44);
        this.rightRibbon.setStyle(0xfff5be, 0xffbd38, 0.15, 0.44);
      }
      const ribbonY = state.playerY + (state.sliding ? 0.5 : 0.96);
      const worldDeltaZ = state.speed * stepSeconds;
      this.leftRibbon.update(state.playerX - 0.58, ribbonY, state.playerZ + 0.16, worldDeltaZ);
      this.rightRibbon.update(state.playerX + 0.58, ribbonY, state.playerZ + 0.16, worldDeltaZ);
    }

    // 2. Spinning Double Halo Aura Rings under Nailong (matches reference video 00:04-00:19!)
    const wantAura = state.active && (state.fever || state.skyFlying || state.boost);
    const targetAura = wantAura ? (state.fever ? 0.94 : state.skyFlying ? 0.85 : 0.68) : 0;
    this.auraOpacity += (targetAura - this.auraOpacity) * Math.min(1, stepSeconds * 10);
    this.auraGroup.visible = this.auraOpacity > 0.02;
    if (this.auraGroup.visible) {
      this.auraGroup.position.set(state.playerX, state.playerY + 0.26, state.playerZ);
      this.outerAuraRing.rotation.z = elapsedSeconds * 4.6;
      this.innerAuraRing.rotation.z = -elapsedSeconds * 6.2;
      const pulse = 1 + Math.sin(elapsedSeconds * 10) * 0.08;
      this.outerAuraRing.scale.setScalar(pulse);
      this.outerAuraRing.material.color.setHex(
        state.fever ? 0xffd54a : state.skyFlying ? 0xffe46b : 0x56f0ff,
      );
      this.innerAuraRing.material.color.setHex(
        state.fever ? 0xfff8bd : state.skyFlying ? 0xff9ee2 : 0xc4fbff,
      );
      this.outerAuraRing.material.opacity = this.auraOpacity * 0.85;
      this.innerAuraRing.material.opacity = this.auraOpacity * 0.95;
    }

    // 3. Continuous Footsteps / Sky-Flight Star Trail / Dongdongyao Twin Jetpack Sparks
    if (state.active) {
      const powered = state.fever || state.boost || state.skyFlying;
      this.stepAccum += stepSeconds;
      const interval = powered ? 0.038 : 0.085;
      if (this.stepAccum >= interval && (state.grounded || powered)) {
        this.stepAccum = 0;
        this.spawn({
          x: state.playerX + (Math.random() - 0.5) * (powered ? 0.85 : 0.52),
          y: state.playerY + (state.grounded ? 0.18 : 0.55),
          z: state.playerZ + 0.42,
          vx: (Math.random() - 0.5) * (powered ? 2.0 : 0.6),
          vy: 0.65 + Math.random() * 0.9,
          vz: 4.5 + (powered ? 4.2 : 1.5),
          color: state.fever
            ? (Math.random() > 0.35 ? 0xffe054 : 0xff7b36)
            : state.skyFlying
              ? (Math.random() > 0.4 ? 0xffe869 : 0xff82d8)
              : state.boost
                ? (Math.random() > 0.45 ? 0x52f2ff : 0xffe45c)
                : 0xf2e8d5,
          lifetime: powered ? 0.38 : 0.28,
          startScale: powered ? 0.92 : 0.7,
          endScale: 0.06,
          gravity: powered ? -1.0 : -2.2,
        });
      }

      this.jetAccum += stepSeconds;
      if (this.jetAccum >= 0.055) {
        this.jetAccum = 0;
        for (const nozzleSide of [-0.22, 0.22]) {
          this.spawn({
            x: state.dongX + nozzleSide,
            y: state.dongY + 0.92,
            z: state.dongZ + 0.42,
            vx: (Math.random() - 0.5) * 0.65,
            vy: 0.2 + Math.random() * 0.55,
            vz: 5.5 + Math.random() * 2.2,
            color: Math.random() > 0.35 ? 0x3ef2ff : 0xd4fcff,
            lifetime: 0.28,
            startScale: 0.62,
            endScale: 0.04,
            gravity: -0.4,
          });
        }
      }
    }

    // 4. Update Burst Particles in InstancedMesh [0 .. MAX_PUFFS-1]
    for (let i = 0; i < MAX_PUFFS; i += 1) {
      const p = this.puffs[i];
      if (!p.active) {
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.instanced.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      p.age += stepSeconds;
      if (p.age >= p.lifetime) {
        p.active = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.instanced.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      const t = p.age / p.lifetime;
      p.velocity.y += p.gravity * stepSeconds;
      p.position.addScaledVector(p.velocity, stepSeconds);
      const s = Math.max(0.01, THREE.MathUtils.lerp(p.startScale, p.endScale, t));
      this.dummy.position.copy(p.position);
      this.dummy.rotation.set(p.age * 5, p.age * 7, 0);
      this.dummy.scale.setScalar(s);
      this.dummy.updateMatrix();
      this.instanced.setMatrixAt(i, this.dummy.matrix);
      this.instanced.setColorAt(i, p.color);
    }

    // 5. Update Floating Sunlit Air Motes in InstancedMesh [MAX_PUFFS .. TOTAL_INSTANCES-1]
    const moteSpeed = state.active ? state.speed * 0.52 : 2.2;
    for (let i = 0; i < MOTE_COUNT; i += 1) {
      const mote = this.motes[i];
      mote.z += moteSpeed * stepSeconds;
      if (mote.z > 9) {
        mote.z -= 72;
        mote.baseX = (Math.random() - 0.5) * 22;
        mote.baseY = 1.1 + Math.random() * 7.2;
      }
      this.dummy.position.set(
        mote.baseX + Math.sin(elapsedSeconds * mote.speed + mote.phase) * mote.sway,
        mote.baseY + Math.cos(elapsedSeconds * (mote.speed * 1.2) + mote.phase) * 0.34,
        mote.z,
      );
      this.dummy.rotation.set(elapsedSeconds * 1.1 + mote.phase, elapsedSeconds * 1.6 + mote.phase, 0);
      this.dummy.scale.setScalar(mote.scale);
      this.dummy.updateMatrix();
      const idx = MAX_PUFFS + i;
      this.instanced.setMatrixAt(idx, this.dummy.matrix);
      this.instanced.setColorAt(idx, mote.color);
    }

    this.instanced.instanceMatrix.needsUpdate = true;
    if (this.instanced.instanceColor) this.instanced.instanceColor.needsUpdate = true;

    // 6. Update Additive Shockwave Rings
    for (const r of this.rings) {
      if (!r.active) continue;
      r.age += stepSeconds;
      if (r.age >= r.lifetime) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const t = r.age / r.lifetime;
      const eased = 1 - (1 - t) * (1 - t);
      r.mesh.position.y += r.riseSpeed * stepSeconds;
      r.mesh.scale.setScalar(THREE.MathUtils.lerp(r.startScale, r.endScale, eased));
      r.mesh.material.opacity = (1 - t) * 0.85;
    }
  }

  private spawn(opts: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    color: number;
    lifetime: number;
    startScale: number;
    endScale: number;
    gravity: number;
  }): void {
    const p = this.puffs[this.cursor];
    this.cursor = (this.cursor + 1) % MAX_PUFFS;
    p.active = true;
    p.age = 0;
    p.lifetime = opts.lifetime;
    p.startScale = opts.startScale;
    p.endScale = opts.endScale;
    p.gravity = opts.gravity;
    p.position.set(opts.x, opts.y, opts.z);
    p.velocity.set(opts.vx, opts.vy, opts.vz);
    p.color.setHex(opts.color);
  }

  private spawnRing(
    x: number,
    y: number,
    z: number,
    color: number,
    startScale: number,
    endScale: number,
    lifetime: number,
    riseSpeed = 0.35,
  ): void {
    const slot = this.rings.find((c) => !c.active) ?? this.rings[0];
    slot.active = true;
    slot.age = 0;
    slot.lifetime = lifetime;
    slot.startScale = startScale;
    slot.endScale = endScale;
    slot.riseSpeed = riseSpeed;
    slot.mesh.material.color.setHex(color);
    slot.mesh.material.opacity = 0.85;
    slot.mesh.position.set(x, y, z);
    slot.mesh.scale.setScalar(startScale);
    slot.mesh.visible = true;
  }
}
