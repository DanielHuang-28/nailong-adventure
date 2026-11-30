import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { RunnerMotionState } from "../gameplay/runner-controller";
import { NAILONG_GLB_BASE64 } from "../assets/nailong-glb-data";
import { DONGDONGYAO_GLB_BASE64 } from "../assets/dongdongyao-glb-data";

export type CharacterMotion = RunnerMotionState | "idle" | "celebrate" | "look_back" | "portal_escape";

export interface CharacterAssetDefinition {
  id: "nailong" | "dongdongyao";
  targetHeightMeters: number;
  base64: string;
}

const CLIP_ALIASES: Record<CharacterMotion, string[]> = {
  idle: ["idle"],
  running: ["run", "running"],
  jumping: ["jump", "jump_loop", "jump_start", "run"],
  sliding: ["slide", "sliding", "run"],
  hit: ["jump", "hit", "idle"],
  celebrate: ["celebrate", "idle"],
  look_back: ["look_back", "lookback", "run"],
  portal_escape: ["celebrate", "run"],
};

function decodeBase64ToBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export class CharacterActor {
  readonly root = new THREE.Group();
  private readonly motionRoot = new THREE.Group();
  private readonly materials: THREE.MeshStandardMaterial[] = [];
  private mixer: THREE.AnimationMixer | null = null;
  private activeAction: THREE.AnimationAction | null = null;
  private clips: THREE.AnimationClip[] = [];
  private motion: CharacterMotion = "idle";
  private loaded = false;
  private bankAngle = 0;
  private squashImpulse = 0;
  private spinAngle = 0;
  private spinVelocity = 0;
  private targetFacingY = 0;
  private currentFacingY = 0;
  private hitFlashRemaining = 0;
  private boostActive = false;

  constructor(private readonly definition: CharacterAssetDefinition) {
    this.root.name = `${definition.id}-actor`;
    this.motionRoot.name = `${definition.id}-motion`;
    this.root.add(this.motionRoot);
  }

  async load(): Promise<void> {
    const loader = new GLTFLoader();
    const gltf = await loader.parseAsync(decodeBase64ToBuffer(this.definition.base64), "");

    const visual = gltf.scene;
    visual.name = `${this.definition.id}-visual`;

    visual.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const mats = Array.isArray(object.material) ? object.material : [object.material];
      for (const m of mats) {
        if (m instanceof THREE.MeshStandardMaterial) {
          if (this.definition.id === "nailong") {
            m.roughness = 0.46;
            m.metalness = 0.04;
            m.emissive.setHex(0x331c00);
            m.emissiveIntensity = 0.12;
          } else if (this.definition.id === "dongdongyao") {
            if (m.name === "dong_brown") m.color.setHex(0xa84e18);
            else if (m.name === "dong_cream") m.color.setHex(0xf5dec0);
            else if (m.name === "tech_blue") {
              m.color.setHex(0x2b5494);
              m.metalness = 0.52;
              m.roughness = 0.26;
            } else if (m.name === "tech_dark") {
              m.color.setHex(0x465264);
              m.metalness = 0.72;
              m.roughness = 0.22;
            } else if (m.name === "tech_cyan") {
              m.color.setHex(0x3ef2ff);
              m.emissive.setHex(0x24ecff);
              m.emissiveIntensity = 1.35;
            }
          }
          this.materials.push(m);
        }
      }
      object.castShadow = true;
      object.receiveShadow = false;
      object.frustumCulled = true;
    });

    const sourceBounds = new THREE.Box3().setFromObject(visual);
    const sourceSize = sourceBounds.getSize(new THREE.Vector3());
    if (sourceSize.y <= 0) throw new Error(`${this.definition.id} has invalid bounds`);
    visual.scale.setScalar(this.definition.targetHeightMeters / sourceSize.y);

    const normalizedBounds = new THREE.Box3().setFromObject(visual);
    const center = normalizedBounds.getCenter(new THREE.Vector3());
    visual.position.set(-center.x, -normalizedBounds.min.y, -center.z);

    const orientGroup = new THREE.Group();
    orientGroup.rotation.y = this.definition.id === "nailong" ? Math.PI : 0;
    orientGroup.add(visual);
    this.motionRoot.add(orientGroup);

    this.clips = gltf.animations;
    if (this.clips.length > 0) {
      this.mixer = new THREE.AnimationMixer(visual);
    }
    this.loaded = true;
    this.play("idle", true);
  }

  play(motion: CharacterMotion, immediate = false): void {
    if (this.motion === motion && !immediate) return;
    this.motion = motion;
    if (!this.mixer) return;

    const aliases = CLIP_ALIASES[motion];
    const clip = this.clips.find((candidate) => aliases.includes(candidate.name.toLowerCase()));
    if (!clip) return;

    const nextAction = this.mixer.clipAction(clip);
    const speedScale = motion === "running" || motion === "look_back"
      ? (this.boostActive ? 1.65 : 1.38)
      : 1.0;
    nextAction.reset().setEffectiveTimeScale(speedScale).setEffectiveWeight(1).play();
    if (this.activeAction && this.activeAction !== nextAction) {
      this.activeAction.crossFadeTo(nextAction, immediate ? 0 : 0.14, true);
    }
    this.activeAction = nextAction;
  }

  setFacingY(radians: number, immediate = false): void {
    this.targetFacingY = radians;
    if (immediate) this.currentFacingY = radians;
  }

  setBoost(active: boolean): void {
    this.boostActive = active;
  }

  triggerLaneBank(direction: -1 | 1): void {
    this.bankAngle = -direction * 0.24;
    this.squashImpulse = 0.08;
  }

  triggerJump(): void {
    this.squashImpulse = 0.18;
  }

  triggerSpinFlip(turns = 1): void {
    this.spinAngle = Math.PI * 2 * turns;
    this.spinVelocity = Math.PI * 2 * turns * 1.6;
    this.squashImpulse = 0.22;
  }

  triggerLand(): void {
    this.squashImpulse = -0.18;
    this.spinAngle = 0;
  }

  triggerHit(): void {
    this.hitFlashRemaining = 0.75;
    this.squashImpulse = -0.2;
  }

  update(deltaSeconds: number, elapsedSeconds: number): void {
    this.mixer?.update(deltaSeconds);
    if (!this.loaded) return;

    this.bankAngle *= Math.exp(-10 * deltaSeconds);
    this.squashImpulse *= Math.exp(-12 * deltaSeconds);
    this.currentFacingY += (this.targetFacingY - this.currentFacingY) * Math.min(1, deltaSeconds * 9);

    if (this.spinAngle > 0.01) {
      const stepSpin = Math.min(this.spinAngle, this.spinVelocity * deltaSeconds);
      this.spinAngle -= stepSpin;
    } else {
      this.spinAngle = 0;
    }

    if (this.hitFlashRemaining > 0) {
      this.hitFlashRemaining = Math.max(0, this.hitFlashRemaining - deltaSeconds);
    }

    if (this.definition.id === "nailong") {
      for (const m of this.materials) {
        if (this.hitFlashRemaining > 0) {
          m.emissive.setHex(0xff4a3d);
          m.emissiveIntensity = Math.sin(elapsedSeconds * 26) > 0 ? 0.45 : 0.1;
        } else if (this.boostActive) {
          m.emissive.setHex(0xff9f1a);
          m.emissiveIntensity = 0.24 + Math.sin(elapsedSeconds * 12) * 0.06;
        } else {
          m.emissive.setHex(0x331c00);
          m.emissiveIntensity = 0.12;
        }
      }
    }

    this.motionRoot.rotation.y = this.currentFacingY + this.spinAngle;
    this.motionRoot.rotation.z += (this.bankAngle - this.motionRoot.rotation.z) * Math.min(1, deltaSeconds * 14);

    const baseScaleY = this.motion === "sliding" ? 0.76 : 1;
    const targetScaleY = THREE.MathUtils.clamp(baseScaleY + this.squashImpulse, 0.68, 1.2);
    const targetScaleXZ = THREE.MathUtils.clamp(1 / Math.sqrt(targetScaleY), 0.88, 1.16);
    const blend = Math.min(1, deltaSeconds * 16);
    this.motionRoot.scale.y += (targetScaleY - this.motionRoot.scale.y) * blend;
    this.motionRoot.scale.x += (targetScaleXZ - this.motionRoot.scale.x) * blend;
    this.motionRoot.scale.z += (targetScaleXZ - this.motionRoot.scale.z) * blend;
  }

  dispose(): void {
    this.root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material) => material.dispose());
    });
  }
}

export const NAILONG_HUNYUAN_ASSET: CharacterAssetDefinition = {
  id: "nailong",
  targetHeightMeters: 2.35,
  base64: NAILONG_GLB_BASE64,
};

export const DONGDONGYAO_RIGGED_ASSET: CharacterAssetDefinition = {
  id: "dongdongyao",
  targetHeightMeters: 1.92,
  base64: DONGDONGYAO_GLB_BASE64,
};
