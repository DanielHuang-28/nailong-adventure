import * as THREE from "three";
import { RibbonTrail } from "./ribbon-trail";

interface ParticleData {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  rotation: THREE.Euler;
  spin: THREE.Vector3;
  color: THREE.Color;
  age: number;
  lifetime: number;
  startScale: number;
  endScale: number;
  gravity: number;
  active: boolean;
}

interface RingInstance {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  age: number;
  lifetime: number;
  startScale: number;
  endScale: number;
  riseSpeed: number;
  active: boolean;
}

interface AmbientMote {
  baseX: number;
  baseY: number;
  z: number;
  phase: number;
  speed: number;
  sway: number;
  scale: number;
  color: THREE.Color;
}

const MAX_PARTICLES = 120;
const AMBIENT_MOTE_COUNT = 38;
const TOTAL_INSTANCES = MAX_PARTICLES + AMBIENT_MOTE_COUNT;
const MAX_RINGS = 16;

export function createSoftGlowTexture(innerHex: string, midHex: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is unavailable");
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, innerHex);
  grad.addColorStop(0.38, midHex);
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class VfxDirector {
  readonly group = new THREE.Group();
  private readonly instancedParticles: THREE.InstancedMesh;
  private readonly particles: ParticleData[] = [];
  private readonly motes: AmbientMote[] = [];
  private readonly rings: RingInstance[] = [];
  private readonly leftRibbon = new RibbonTrail(22, 0.22);
  private readonly rightRibbon = new RibbonTrail(22, 0.22);
  private readonly feverAura = new THREE.Group();
  private readonly feverOuterRing: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  private readonly feverInnerRing: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  private readonly sharedRingGeo = new THREE.RingGeometry(0.45, 0.72, 24);
  private readonly dummy = new THREE.Object3D();
  private readonly tmpColor = new THREE.Color();
  private stepEmitAccum = 0;
  private jetEmitAccum = 0;
  private feverOpacity = 0;
  private nextParticleCursor = 0;

  constructor() {
    this.group.name = "vfx-director";

    // Single InstancedMesh for ALL burst particles + ambient forest motes (1 draw call total!)
    const particleGeo = new THREE.OctahedronGeometry(0.2, 0);
    const particleMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.instancedParticles = new THREE.InstancedMesh(particleGeo, particleMat, TOTAL_INSTANCES);
    this.instancedParticles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.instancedParticles.frustumCulled = false;

    const zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < TOTAL_INSTANCES; i += 1) {
      this.instancedParticles.setMatrixAt(i, zeroMatrix);
      this.instancedParticles.setColorAt(i, this.tmpColor.setHex(0xffe46b));
    }
    this.instancedParticles.instanceMatrix.needsUpdate = true;
    if (this.instancedParticles.instanceColor) this.instancedParticles.instanceColor.needsUpdate = true;
    this.group.add(this.instancedParticles);

    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      this.particles.push({
        position: new THREE.Vector3(),
        velocity: new THREE.Vector3(),
        rotation: new THREE.Euler(),
        spin: new THREE.Vector3(),
        color: new THREE.Color(0xffe46b),
        age: 0,
        lifetime: 0.5,
        startScale: 1,
        endScale: 0.01,
        gravity: -8,
        active: false,
      });
    }

    const motePalette = [0xfff5ad, 0xffd75e, 0xbef8ce, 0x8ef2ff];
    for (let i = 0; i < AMBIENT_MOTE_COUNT; i += 1) {
      this.motes.push({
        baseX: ((i * 37) % 24) - 12,
        baseY: 1.0 + ((i * 19) % 68) * 0.1,
        z: 5 - ((i * 29) % 68),
        phase: i * 0.77,
        speed: 0.35 + (i % 4) * 0.16,
        sway: 0.45 + (i % 3) * 0.25,
        scale: 0.35 + (i % 4) * 0.12,
        color: new THREE.Color(motePalette[i % motePalette.length]),
      });
    }

    for (let i = 0; i < MAX_RINGS; i += 1) {
      const material = new THREE.MeshBasicMaterial({
        color: 0xffe978,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(this.sharedRingGeo, material);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.group.add(mesh);
      this.rings.push({
        mesh,
        material,
        age: 0,
        lifetime: 0.45,
        startScale: 0.4,
        endScale: 2.8,
        riseSpeed: 0.4,
        active: false,
      });
    }

    this.group.add(this.leftRibbon.mesh, this.rightRibbon.mesh);

    this.feverOuterRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.48, 0.085, 8, 32),
      new THREE.MeshBasicMaterial({
        color: 0xffd84d,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.feverOuterRing.rotation.x = Math.PI / 2;

    this.feverInnerRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.08, 0.06, 8, 28),
      new THREE.MeshBasicMaterial({
        color: 0xfff7b8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.feverInnerRing.rotation.x = Math.PI / 2;
    this.feverAura.add(this.feverOuterRing, this.feverInnerRing);
    this.feverAura.visible = false;
    this.group.add(this.feverAura);
  }

  reset(playerX = 0, playerY = 0.2, playerZ = 1.2): void {
    const zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      this.particles[i].active = false;
      this.instancedParticles.setMatrixAt(i, zeroMatrix);
    }
    this.instancedParticles.instanceMatrix.needsUpdate = true;
    for (const r of this.rings) {
      r.active = false;
      r.mesh.visible = false;
    }
    this.leftRibbon.reset(playerX - 0.55, playerY + 0.9, playerZ + 0.2);
    this.rightRibbon.reset(playerX + 0.55, playerY + 0.9, playerZ + 0.2);
    this.feverOpacity = 0;
    this.feverAura.visible = false;
  }

  emitCoinPickup(x: number, y: number, z: number, fever: boolean): void {
    this.spawnRing(x, y, z, fever ? 0xffae33 : 0xffe462, 0.35, 2.0, 0.34, 0.55);
    for (let i = 0; i < 10; i += 1) {
      const angle = (i / 10) * Math.PI * 2 + Math.random() * 0.3;
      const speed = 2.8 + Math.random() * 3.4;
      this.spawnParticle({
        x,
        y,
        z,
        vx: Math.cos(angle) * speed,
        vy: 2.2 + Math.random() * 3.2,
        vz: Math.sin(angle) * speed * 0.7,
        color: i % 3 === 0 ? 0xffffff : fever ? 0xff9f34 : 0xffdc4d,
        lifetime: 0.4 + Math.random() * 0.18,
        startScale: 0.9 + Math.random() * 0.4,
        endScale: 0.04,
        gravity: -7.5,
      });
    }
  }

  emitJumpTakeoff(x: number, y: number, z: number, fever: boolean): void {
    this.spawnRing(x, y + 0.08, z, fever ? 0xffd54a : 0x9cf7ff, 0.55, 2.5, 0.36, 0.2);
    for (let i = 0; i < 9; i += 1) {
      const angle = (i / 9) * Math.PI * 2;
      this.spawnParticle({
        x: x + Math.cos(angle) * 0.45,
        y: y + 0.12,
        z: z + Math.sin(angle) * 0.45,
        vx: Math.cos(angle) * (2.4 + Math.random() * 1.4),
        vy: 1.5 + Math.random() * 2.0,
        vz: 1.8 + Math.sin(angle) * 1.6,
        color: fever ? 0xffe266 : 0xf6f0d0,
        lifetime: 0.36 + Math.random() * 0.15,
        startScale: 0.8,
        endScale: 0.06,
        gravity: -5.5,
      });
    }
  }

  emitSpringLaunch(x: number, y: number, z: number): void {
    this.spawnRing(x, y + 0.2, z, 0xff7be5, 0.65, 4.4, 0.48, 0.6);
    this.spawnRing(x, y + 0.4, z, 0xffe761, 0.45, 3.4, 0.42, 0.9);
    const colors = [0xff6db5, 0xffe45e, 0x73f7ff, 0x95ff8a];
    for (let i = 0; i < 18; i += 1) {
      const angle = (i / 18) * Math.PI * 2;
      this.spawnParticle({
        x: x + Math.cos(angle) * 0.6,
        y: y + 0.3,
        z: z + Math.sin(angle) * 0.6,
        vx: Math.cos(angle) * (3.8 + Math.random() * 2.2),
        vy: 4.5 + Math.random() * 4.5,
        vz: Math.sin(angle) * 2.4 + 2.5,
        color: colors[i % colors.length],
        lifetime: 0.55 + Math.random() * 0.2,
        startScale: 1.15,
        endScale: 0.06,
        gravity: -7.5,
      });
    }
  }

  emitLanding(x: number, y: number, z: number, fever: boolean): void {
    this.spawnRing(x, y + 0.08, z, fever ? 0xffb838 : 0xfff3ba, 0.5, 2.8, 0.35, 0.05);
    for (let i = 0; i < 9; i += 1) {
      const angle = (i / 9) * Math.PI * 2;
      this.spawnParticle({
        x: x + Math.cos(angle) * 0.4,
        y: y + 0.12,
        z: z + Math.sin(angle) * 0.4,
        vx: Math.cos(angle) * (2.6 + Math.random() * 1.6),
        vy: 0.9 + Math.random() * 1.4,
        vz: 1.4 + Math.sin(angle) * 1.4,
        color: fever ? 0xffd552 : 0xede2b8,
        lifetime: 0.32 + Math.random() * 0.14,
        startScale: 0.85,
        endScale: 0.1,
        gravity: -4.2,
      });
    }
  }

  emitLaneShift(x: number, y: number, z: number, direction: -1 | 1, fever: boolean): void {
    for (let i = 0; i < 7; i += 1) {
      this.spawnParticle({
        x: x - direction * 0.35 + (Math.random() - 0.5) * 0.4,
        y: y + 0.45 + Math.random() * 1.2,
        z: z + (Math.random() - 0.5) * 0.4,
        vx: -direction * (3.2 + Math.random() * 2.4),
        vy: 0.4 + Math.random() * 1.2,
        vz: 3.4 + Math.random() * 2.0,
        color: fever ? 0xffd54f : i % 2 === 0 ? 0x8ef5ff : 0xfff4ad,
        lifetime: 0.28 + Math.random() * 0.12,
        startScale: 0.8,
        endScale: 0.04,
        gravity: -1.8,
      });
    }
  }

  emitBoostPad(x: number, y: number, z: number): void {
    this.spawnRing(x, y + 0.25, z, 0x5ef0ff, 0.75, 4.6, 0.46, 0.4);
    this.spawnRing(x, y + 0.45, z, 0xffdf54, 0.55, 3.6, 0.4, 0.65);
    const rainbow = [0xff6b8b, 0xffd84d, 0x62f2a8, 0x5ce7ff, 0xb18cff];
    for (let i = 0; i < 18; i += 1) {
      const angle = (i / 18) * Math.PI * 2;
      this.spawnParticle({
        x: x + Math.cos(angle) * 0.65,
        y: y + 0.5 + Math.random() * 0.8,
        z: z + Math.sin(angle) * 0.55,
        vx: Math.cos(angle) * (3.6 + Math.random() * 2.4),
        vy: 2.4 + Math.random() * 3.8,
        vz: 4.8 + Math.random() * 3.5,
        color: rainbow[i % rainbow.length],
        lifetime: 0.48 + Math.random() * 0.2,
        startScale: 1.1,
        endScale: 0.06,
        gravity: -5.5,
      });
    }
  }

  emitFeverBurst(x: number, y: number, z: number): void {
    this.spawnRing(x, y + 0.3, z, 0xffe45c, 0.65, 5.6, 0.55, 0.9);
    this.spawnRing(x, y + 0.75, z, 0xff8d3b, 0.45, 4.4, 0.5, 1.25);
    for (let i = 0; i < 24; i += 1) {
      const angle = (i / 24) * Math.PI * 2;
      const speed = 4.0 + Math.random() * 4.4;
      this.spawnParticle({
        x,
        y: y + 1.0,
        z,
        vx: Math.cos(angle) * speed,
        vy: 2.2 + Math.random() * 5.2,
        vz: Math.sin(angle) * speed,
        color: i % 3 === 0 ? 0xffffff : i % 2 === 0 ? 0xffe259 : 0xff8f34,
        lifetime: 0.58 + Math.random() * 0.22,
        startScale: 1.3,
        endScale: 0.06,
        gravity: -5.0,
      });
    }
  }

  emitNearMiss(x: number, y: number, z: number): void {
    this.spawnRing(x, y + 0.6, z, 0x72f5ff, 0.4, 2.4, 0.34, 0.5);
    for (let i = 0; i < 10; i += 1) {
      const angle = (i / 10) * Math.PI * 2;
      this.spawnParticle({
        x,
        y: y + 1.1,
        z,
        vx: Math.cos(angle) * (3.2 + Math.random() * 2.0),
        vy: 1.8 + Math.random() * 2.4,
        vz: 2.8 + Math.random() * 2.0,
        color: i % 2 === 0 ? 0x7df5ff : 0xfff07c,
        lifetime: 0.38 + Math.random() * 0.14,
        startScale: 0.9,
        endScale: 0.04,
        gravity: -4.0,
      });
    }
  }

  emitObstacleSmash(x: number, y: number, z: number): void {
    this.spawnRing(x, y + 0.5, z, 0xff9a36, 0.6, 4.2, 0.44, 0.4);
    for (let i = 0; i < 18; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 3.5 + Math.random() * 5.2;
      this.spawnParticle({
        x,
        y: y + 0.9,
        z,
        vx: Math.cos(angle) * speed,
        vy: 3.0 + Math.random() * 4.5,
        vz: (Math.random() - 0.5) * 6,
        color: i % 3 === 0 ? 0xffe666 : i % 2 === 0 ? 0xff7e3e : 0xa37141,
        lifetime: 0.52 + Math.random() * 0.22,
        startScale: 1.2,
        endScale: 0.08,
        gravity: -11.5,
      });
    }
  }

  emitHit(x: number, y: number, z: number): void {
    this.spawnRing(x, y + 0.7, z, 0xff6e63, 0.5, 3.0, 0.4, 0.15);
    for (let i = 0; i < 14; i += 1) {
      const angle = (i / 14) * Math.PI * 2;
      this.spawnParticle({
        x,
        y: y + 1.15,
        z,
        vx: Math.cos(angle) * (3.2 + Math.random() * 2.4),
        vy: 2.2 + Math.random() * 3.0,
        vz: Math.sin(angle) * 2.8,
        color: i % 2 === 0 ? 0xff6859 : 0xffe373,
        lifetime: 0.44 + Math.random() * 0.18,
        startScale: 1.05,
        endScale: 0.06,
        gravity: -9.5,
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
      fever: boolean;
      turbo: boolean;
      targetX: number;
      targetY: number;
      targetZ: number;
    },
  ): void {
    // Update twin 3D dynamic ribbons behind Nailong
    const showRibbons = state.active;
    this.leftRibbon.mesh.visible = showRibbons;
    this.rightRibbon.mesh.visible = showRibbons;
    if (showRibbons) {
      if (state.fever) {
        this.leftRibbon.setStyle(0xfff59a, 0xff6b35, 0.44, 0.92);
        this.rightRibbon.setStyle(0xffe14d, 0xff4988, 0.44, 0.92);
      } else if (state.turbo) {
        this.leftRibbon.setStyle(0xa8faff, 0x2cc8ff, 0.34, 0.85);
        this.rightRibbon.setStyle(0xfff187, 0x35e0ff, 0.34, 0.85);
      } else {
        this.leftRibbon.setStyle(0xfff6c2, 0xffc646, 0.18, 0.48);
        this.rightRibbon.setStyle(0xfff6c2, 0xffc646, 0.18, 0.48);
      }
      const ribbonY = state.playerY + (state.sliding ? 0.5 : 1.05);
      const worldDeltaZ = state.speed * stepSeconds;
      this.leftRibbon.update(state.playerX - 0.62, ribbonY, state.playerZ + 0.15, worldDeltaZ);
      this.rightRibbon.update(state.playerX + 0.62, ribbonY, state.playerZ + 0.15, worldDeltaZ);
    }

    // Continuous footsteps / boost sparks / jetpack puffs
    if (state.active) {
      const emitInterval = state.fever || state.turbo ? 0.04 : state.sliding ? 0.05 : 0.11;
      this.stepEmitAccum += stepSeconds;
      if (this.stepEmitAccum >= emitInterval) {
        this.stepEmitAccum = 0;
        if (state.grounded || state.fever || state.turbo) {
          const isSpark = state.fever || state.turbo;
          this.spawnParticle({
            x: state.playerX + (Math.random() - 0.5) * 0.9,
            y: state.playerY + (state.grounded ? 0.22 : 0.7),
            z: state.playerZ + 0.4,
            vx: (Math.random() - 0.5) * (isSpark ? 2.2 : 1.0),
            vy: state.sliding ? 1.1 + Math.random() * 1.1 : 0.7 + Math.random() * 1.1,
            vz: 4.5 + (isSpark ? 5.0 : 2.2),
            color: state.fever
              ? (Math.random() > 0.35 ? 0xffe054 : 0xff7b36)
              : state.turbo
                ? (Math.random() > 0.4 ? 0x62f2ff : 0xffe462)
                : state.sliding
                  ? 0xa4e66f
                  : 0xf6ebd0,
            lifetime: isSpark ? 0.4 : 0.32,
            startScale: isSpark ? 0.9 : 0.65,
            endScale: 0.04,
            gravity: isSpark ? -1.2 : -3.5,
          });
        }
      }

      this.jetEmitAccum += stepSeconds;
      if (this.jetEmitAccum >= 0.095) {
        this.jetEmitAccum = 0;
        this.spawnParticle({
          x: state.targetX + (Math.random() - 0.5) * 0.45,
          y: state.targetY + 1.05 + (Math.random() - 0.5) * 0.2,
          z: state.targetZ + 0.55,
          vx: (Math.random() - 0.5) * 1.0,
          vy: 0.5 + Math.random() * 0.7,
          vz: 5.0 + Math.random() * 2.0,
          color: Math.random() > 0.4 ? 0x76eaff : 0xdffbff,
          lifetime: 0.34,
          startScale: 0.6,
          endScale: 0.04,
          gravity: -0.6,
        });
      }
    }

    // Update InstancedMesh burst particles
    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      const p = this.particles[i];
      if (!p.active) {
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.instancedParticles.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      p.age += stepSeconds;
      if (p.age >= p.lifetime) {
        p.active = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.instancedParticles.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      const t = p.age / p.lifetime;
      p.velocity.y += p.gravity * stepSeconds;
      p.position.addScaledVector(p.velocity, stepSeconds);
      p.rotation.x += p.spin.x * stepSeconds;
      p.rotation.y += p.spin.y * stepSeconds;
      p.rotation.z += p.spin.z * stepSeconds;
      const scale = Math.max(0.01, THREE.MathUtils.lerp(p.startScale, p.endScale, t));
      this.dummy.position.copy(p.position);
      this.dummy.rotation.copy(p.rotation);
      this.dummy.scale.setScalar(scale);
      this.dummy.updateMatrix();
      this.instancedParticles.setMatrixAt(i, this.dummy.matrix);
      this.instancedParticles.setColorAt(i, p.color);
    }

    // Update InstancedMesh ambient forest sun motes
    const moteSpeed = state.active ? state.speed * 0.55 : 2.2;
    for (let i = 0; i < AMBIENT_MOTE_COUNT; i += 1) {
      const mote = this.motes[i];
      mote.z += moteSpeed * stepSeconds;
      if (mote.z > 9) {
        mote.z -= 70;
        mote.baseX = (Math.random() - 0.5) * 24;
        mote.baseY = 1.0 + Math.random() * 6.8;
      }
      this.dummy.position.set(
        mote.baseX + Math.sin(elapsedSeconds * mote.speed + mote.phase) * mote.sway,
        mote.baseY + Math.cos(elapsedSeconds * (mote.speed * 1.2) + mote.phase) * 0.35,
        mote.z,
      );
      this.dummy.rotation.set(elapsedSeconds * 1.1 + mote.phase, elapsedSeconds * 1.6 + mote.phase, 0);
      this.dummy.scale.setScalar(mote.scale);
      this.dummy.updateMatrix();
      const idx = MAX_PARTICLES + i;
      this.instancedParticles.setMatrixAt(idx, this.dummy.matrix);
      this.instancedParticles.setColorAt(idx, mote.color);
    }
    this.instancedParticles.instanceMatrix.needsUpdate = true;
    if (this.instancedParticles.instanceColor) this.instancedParticles.instanceColor.needsUpdate = true;

    // Fever spinning aura ring around Nailong
    const targetAuraOpacity = state.active && (state.fever || state.turbo) ? (state.fever ? 0.92 : 0.62) : 0;
    this.feverOpacity += (targetAuraOpacity - this.feverOpacity) * Math.min(1, stepSeconds * 10);
    this.feverAura.visible = this.feverOpacity > 0.02;
    if (this.feverAura.visible) {
      this.feverAura.position.set(state.playerX, state.playerY + 0.32, state.playerZ);
      this.feverOuterRing.rotation.z = elapsedSeconds * 4.5;
      this.feverInnerRing.rotation.z = -elapsedSeconds * 6.0;
      const pulse = 1 + Math.sin(elapsedSeconds * 10) * 0.09;
      this.feverOuterRing.scale.setScalar(pulse);
      this.feverOuterRing.material.color.setHex(state.fever ? 0xffd54a : 0x56f0ff);
      this.feverInnerRing.material.color.setHex(state.fever ? 0xfff8bd : 0xc4fbff);
      this.feverOuterRing.material.opacity = this.feverOpacity * 0.85;
      this.feverInnerRing.material.opacity = this.feverOpacity * 0.95;
    }

    // Update shockwave rings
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
      r.material.opacity = (1 - t) * 0.82;
    }
  }

  private spawnParticle(options: {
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
    const slot = this.particles[this.nextParticleCursor];
    this.nextParticleCursor = (this.nextParticleCursor + 1) % MAX_PARTICLES;
    slot.active = true;
    slot.age = 0;
    slot.lifetime = options.lifetime;
    slot.startScale = options.startScale;
    slot.endScale = options.endScale;
    slot.gravity = options.gravity;
    slot.position.set(options.x, options.y, options.z);
    slot.velocity.set(options.vx, options.vy, options.vz);
    slot.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    slot.spin.set((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9);
    slot.color.setHex(options.color);
  }

  private spawnRing(
    x: number,
    y: number,
    z: number,
    color: number,
    startScale: number,
    endScale: number,
    lifetime: number,
    riseSpeed: number,
  ): void {
    const slot = this.rings.find((candidate) => !candidate.active) ?? this.rings[0];
    slot.active = true;
    slot.age = 0;
    slot.lifetime = lifetime;
    slot.startScale = startScale;
    slot.endScale = endScale;
    slot.riseSpeed = riseSpeed;
    slot.material.color.setHex(color);
    slot.material.opacity = 0.85;
    slot.mesh.position.set(x, y, z);
    slot.mesh.scale.setScalar(startScale);
    slot.mesh.visible = true;
  }
}
