import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RunnerController, type RunnerSnapshot } from "../gameplay/runner-controller";
import { ComboFeverTracker } from "../gameplay/combo-fever";
import {
  CharacterActor,
  DONGDONGYAO_RIGGED_ASSET,
  NAILONG_HUNYUAN_ASSET,
} from "../characters/character-actor";
import type { RunnerAction } from "../input/runner-action";
import { SwipeInput } from "../input/swipe-input";
import { AudioDirector } from "../audio/audio-director";
import {
  SubwayTownKit,
  TRAIN_BODY_LENGTH,
  TRAIN_RAMP_LENGTH,
  TRAIN_ROOF_HEIGHT,
} from "../worlds/subway-town-kit";
import { SUBWAY_STAGES, type Lane, type StageDefinition } from "../levels/subway-course";
import { CleanVfx } from "../vfx/clean-vfx";
import nailongAvatarUrl from "../assets/nailong-avatar.png";
import dongdongyaoAvatarUrl from "../assets/dongdongyao-avatar.png";

type Phase = "splash" | "lobby" | "running" | "result";
type CameraAngle = "classic" | "angled";

interface BarrierInstance {
  object: THREE.Group;
  lane: Lane;
  atMeters: number;
  kind: "low" | "high";
  consumed: boolean;
}

interface TrainInstance {
  object: THREE.Group;
  lane: Lane;
  baseCenterMeters: number;
  liveCenterMeters: number;
  withRamp: boolean;
  movingSpeed: number;
  hitConsumed: boolean;
}

interface GatePadInstance {
  object: THREE.Group;
  arrow: THREE.Object3D | null;
  lane: Lane;
  atMeters: number;
  consumed: boolean;
}

interface CoinData {
  lane: Lane;
  atMeters: number;
  baseY: number;
  magnetX: number;
  magnetY: number;
  magnetZ: number;
  magnetized: boolean;
  consumed: boolean;
}

interface HudNodes {
  score: HTMLElement | null;
  multiplier: HTMLElement | null;
  coins: HTMLElement | null;
  progressFill: HTMLElement | null;
  progressText: HTMLElement | null;
  chaseDist: HTMLElement | null;
  chaseFill: HTMLElement | null;
  boostOverlay: HTMLElement | null;
  boostBadge: HTMLElement | null;
  feverBarWrap: HTMLElement | null;
  feverFill: HTMLElement | null;
  feverLabel: HTMLElement | null;
  feverVal: HTMLElement | null;
  callout: HTMLElement | null;
  calloutText: HTMLElement | null;
  hearts: HTMLElement[];
  camLabel: HTMLElement | null;
}

// Pure Crisp Vector SVG Icons (Zero Emojis / Zero Unicode Dingbats)
const SVG_STAR = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.4l2.92 5.92 6.53.95-4.72 4.6 1.11 6.5L12 17.3l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.4z"/></svg>`;
const SVG_SHELL_COIN = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="currentColor" opacity="0.22"/><path d="M12 4.4c-4.3 0-7.6 3.1-7.6 7.1 0 2.5 1.4 4.6 3.5 5.8l.6 1.9h7l.6-1.9c2.1-1.2 3.5-3.3 3.5-5.8 0-4-3.3-7.1-7.6-7.1zm0 2.1v10.2M8.7 7.2l2 9.4M15.3 7.2l-2 9.4M6.3 9.7l3.5 7M17.7 9.7l-3.5 7"/></svg>`;
const SVG_SPARK_POSE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11.5 2.5l2.2 6.1 6.1 2.2-6.1 2.2-2.2 6.1-2.2-6.1-6.1-2.2 6.1-2.2 2.2-6.1zM18.8 3.2l.8 2.1 2.1.8-2.1.8-.8 2.1-.8-2.1-2.1-.8 2.1-.8.8-2.1z"/></svg>`;
const SVG_CAMERA = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.8" y="6.5" width="12.6" height="11" rx="2.6"/><path d="M15.4 10.3l5.6-2.9v9.2l-5.6-2.9v-3.4z"/></svg>`;
const SVG_GAMEPAD = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="6" width="19" height="12" rx="6"/><path d="M8.5 9.5v5M6 12h5"/><circle cx="15.4" cy="10.6" r="1.25"/><circle cx="17.8" cy="13" r="1.25"/></svg>`;
const SVG_HOME = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10.8L12 4l8 6.8v8.2a1.5 1.5 0 0 1-1.5 1.5h-4.2v-5.3H9.7v5.3H5.5A1.5 1.5 0 0 1 4 19v-8.2z"/></svg>`;
const SVG_HEART = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.4s-7.4-4.5-9.2-8.9C1.5 8.1 3.7 4.5 7.4 4.5c2 0 3.6 1.1 4.6 2.5 1-1.4 2.6-2.5 4.6-2.5 3.7 0 5.9 3.6 4.6 7-1.8 4.4-9.2 8.9-9.2 8.9z"/></svg>`;
const SVG_SPEAKER = `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M7 13h5l6-5v16l-6-5H7v-6Z"/><path d="M22 12c2 2 2 6 0 8M25 9c4 4 4 10 0 14"/><path class="mute-line" d="m8 7 17 18"/></svg>`;
const SVG_BOLT = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.6 2.5L5.6 13.2h5.5L9.8 21.5l8.6-11.2h-5.6l.8-7.8z"/></svg>`;
const SVG_FLAME = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.6 2.4c.5 3.2-1.8 5.2-1.8 7.5 0 1.4 1 2.4 2.3 2.4 1.6 0 2.5-1.3 2.5-3 2.3 1.7 3.6 4.1 3.6 6.7 0 3.6-2.9 6.2-7.2 6.2-4.2 0-7.2-2.7-7.2-6.5 0-4.1 3.2-7.7 7.8-13.3z"/></svg>`;
const SVG_ARROW_LEFT = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>`;
const SVG_ARROW_RIGHT = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>`;
const SVG_ARROW_UP = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 15l7-7 7 7"/></svg>`;
const SVG_ARROW_DOWN = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7 7-7"/></svg>`;

const PLAYER_Z = 1.6;
const LANE_WIDTH = 2.65;
const BUILDING_ROWS = 10;
const SUNBEAM_COUNT = 4;
const MAX_HITS = 3;
const MAX_COINS_INSTANCED = 280;
const SAVE_KEY = "nailong_subway_save_v2";

// Sky & Golden-Hour Radiance Color Targets (zero-allocation reusable colors)
const DAY_SKY_TOP = new THREE.Color(0x2878c8);
const FEVER_SKY_TOP = new THREE.Color(0xeb7823);
const DAY_SKY_HORIZON = new THREE.Color(0xdbeeff);
const FEVER_SKY_HORIZON = new THREE.Color(0xffdc82);
const DAY_SUN_COL = new THREE.Color(0xfff0b5);
const FEVER_SUN_COL = new THREE.Color(0xffe999);
const DAY_FOG_COL = new THREE.Color(0xc6e6fa);
const FEVER_FOG_COL = new THREE.Color(0xffdc96);

function createShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D unavailable");
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
  grad.addColorStop(0, "rgba(15, 22, 34, 0.52)");
  grad.addColorStop(0.6, "rgba(15, 22, 34, 0.2)");
  grad.addColorStop(1, "rgba(15, 22, 34, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

export class GameRuntime {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(56, 1, 0.1, 340);
  private readonly runner = new RunnerController({
    laneWidth: LANE_WIDTH,
    laneResponse: 20,
    gravity: -35,
    jumpVelocity: 13.5,
    slideSeconds: 0.68,
    hitStunSeconds: 0.36,
    invulnerabilitySeconds: 1.15,
  });
  private readonly comboFever = new ComboFeverTracker();
  private readonly player = new CharacterActor(NAILONG_HUNYUAN_ASSET);
  private readonly dong = new CharacterActor(DONGDONGYAO_RIGGED_ASSET);
  private readonly swipeInput: SwipeInput;
  private readonly kit = new SubwayTownKit();
  private readonly audio = new AudioDirector();
  private readonly vfx = new CleanVfx();

  private readonly townProps: THREE.Group[] = [];
  private readonly overpassArches: THREE.Group[] = [];
  private readonly sunbeams: THREE.Mesh[] = [];
  private readonly courseRoot = new THREE.Group();
  private readonly instancedCoins: THREE.InstancedMesh;
  private readonly instancedCoinGlows: THREE.InstancedMesh;
  private readonly coinDummy = new THREE.Object3D();
  private readonly glowDummy = new THREE.Object3D();

  private envMapTexture: THREE.Texture | null = null;
  private skyDome!: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private groundTexture!: THREE.CanvasTexture;
  private groundTileLength = 8;
  private finishArch!: THREE.Group;
  private playerShadow!: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private dongShadow!: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;

  private barriers: BarrierInstance[] = [];
  private trains: TrainInstance[] = [];
  private boostPads: GatePadInstance[] = [];
  private skyPads: GatePadInstance[] = [];
  private coinsList: CoinData[] = [];
  private hud: HudNodes | null = null;

  private phase: Phase = "splash";
  private selectedStage: 1 | 2 | 3 | 4 = 1;
  private cameraAngle: CameraAngle = "classic";
  private frameHandle = 0;
  private lastFrameMs: number | null = null;
  private elapsedSeconds = 0;
  private distanceMeters = 0;
  private runCoins = 0;
  private hits = 0;
  private currentRunSpeed = 20;
  private radianceBlend = 0;
  private calloutTimer = 0;
  private cameraShake = 0;
  private wasGrounded = true;
  private bestScore = 0;
  private totalCoins = 0;

  // Dongdongyao 3D chase state
  private dongLeadMeters = 20;
  private dongLane: Lane = 0;
  private dongX = 0;
  private dongY = 0;
  private dongZ = -16;
  private dongGroundY = 0;
  private dongLaneCooldown = 0;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly status: HTMLDivElement,
  ) {
    this.loadSave();
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    // Crisp single-sun 1024x1024 PCFShadowMap (<0.25ms on GPU!) for authentic diagonal sun shadows!
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    // Precomputed studio/sky environment reflection map (0 runtime draw calls!)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envMapTexture = pmrem.fromScene(roomEnv, 0.04).texture;
    this.scene.environment = this.envMapTexture;
    this.scene.environmentIntensity = 0.85;
    pmrem.dispose();
    roomEnv.dispose();

    this.scene.background = new THREE.Color(0x5da9e9);
    this.scene.fog = new THREE.Fog(0xc6e6fa, 58, 126);
    this.swipeInput = new SwipeInput(window, (action) => this.performAction(action));

    // Multi-material InstancedMesh for ALL Shell-Coins + 1-draw-call InstancedMesh for Coin Light Halos!
    this.instancedCoins = new THREE.InstancedMesh(
      this.kit.coinMergedGeo,
      [this.kit.coinEdgeMat, this.kit.coinGoldMat, this.kit.coinGoldMat],
      MAX_COINS_INSTANCED,
    );
    this.instancedCoins.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.instancedCoins.frustumCulled = false;

    this.instancedCoinGlows = new THREE.InstancedMesh(
      this.kit.coinGlowGeo,
      this.kit.coinGlowMat,
      MAX_COINS_INSTANCED,
    );
    this.instancedCoinGlows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.instancedCoinGlows.frustumCulled = false;

    this.buildStaticWorld();
    this.rebuildStageObjects(SUBWAY_STAGES[this.selectedStage]);
  }

  start(): void {
    this.showSplashThenLobby();
    window.addEventListener("resize", this.resize);
    window.addEventListener("keydown", this.onKeyDown, { passive: false });
    this.status.addEventListener("click", this.onStatusClick);
    this.swipeInput.connect();
    this.resize();
    this.lastFrameMs = null;
    this.frameHandle = requestAnimationFrame(this.render);
  }

  dispose(): void {
    cancelAnimationFrame(this.frameHandle);
    window.removeEventListener("resize", this.resize);
    window.removeEventListener("keydown", this.onKeyDown);
    this.status.removeEventListener("click", this.onStatusClick);
    this.swipeInput.disconnect();
    this.audio.dispose();
    this.player.dispose();
    this.dong.dispose();
    this.envMapTexture?.dispose();
    this.renderer.dispose();
  }

  private loadSave(): void {
    try {
      const raw = window.localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { bestScore?: number; totalCoins?: number };
      this.bestScore = Number(parsed.bestScore ?? 0);
      this.totalCoins = Number(parsed.totalCoins ?? 0);
    } catch {
      // Ignore storage blocks on strict file:// browsers
    }
  }

  private persistSave(): void {
    try {
      window.localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({ bestScore: this.bestScore, totalCoins: this.totalCoins }),
      );
    } catch {
      // Ignore storage blocks on strict file:// browsers
    }
  }

  private buildStaticWorld(): void {
    this.hemiLight = new THREE.HemisphereLight(0xeaf6ff, 0x6e6252, 1.48);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1cf, 2.25);
    this.sunLight.position.set(-18, 28, 16);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.bias = -0.0006;
    this.sunLight.shadow.camera.left = -14;
    this.sunLight.shadow.camera.right = 14;
    this.sunLight.shadow.camera.top = 26;
    this.sunLight.shadow.camera.bottom = -12;
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 76;
    this.sunLight.target.position.set(0, 0, -14);
    this.scene.add(this.sunLight, this.sunLight.target);

    const rim = new THREE.DirectionalLight(0xd9f0ff, 0.6);
    rim.position.set(14, 12, 16);
    this.scene.add(rim);

    this.skyDome = this.kit.createSkyDome();
    this.scene.add(this.skyDome);

    const corridor = this.kit.createStaticRailwayCorridor(
      LANE_WIDTH,
      Math.min(4, this.renderer.capabilities.getMaxAnisotropy()),
    );
    this.groundTexture = corridor.groundTexture;
    this.groundTileLength = corridor.tileRepeatLength;
    this.scene.add(corridor.group);

    for (let row = 0; row < BUILDING_ROWS; row += 1) {
      for (const side of [-1, 1] as const) {
        const bldg = this.kit.createTownBlock(row * 7 + (side < 0 ? 1 : 4), side);
        bldg.position.set(side * (LANE_WIDTH * 1.5 + 5.2), 0, 12 - row * 12.0);
        this.scene.add(bldg);
        this.townProps.push(bldg);
      }
    }

    // Feathered Volumetric Tyndall Sunbeam Shafts slanting down across the sunlit avenue!
    const beamOffsetsX = [-4.8, 3.6, -3.4, 4.4];
    for (let b = 0; b < SUNBEAM_COUNT; b += 1) {
      const beam = this.kit.createSunbeamShaft();
      beam.position.set(beamOffsetsX[b % beamOffsetsX.length], 10.2, 2 - b * 26);
      this.scene.add(beam);
      this.sunbeams.push(beam);
    }

    for (let a = 0; a < 2; a += 1) {
      const arch = this.kit.createOverpassArch(LANE_WIDTH);
      arch.position.z = -52 - a * 64;
      this.scene.add(arch);
      this.overpassArches.push(arch);
    }

    this.courseRoot.add(this.instancedCoinGlows, this.instancedCoins);
    this.scene.add(this.courseRoot);

    const shadowTex = createShadowTexture();

    this.player.root.position.set(-1.32, 0, 4.35);
    this.scene.add(this.player.root);

    this.playerShadow = new THREE.Mesh(
      new THREE.CircleGeometry(1.05, 20),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      }),
    );
    this.playerShadow.rotation.x = -Math.PI / 2;
    this.playerShadow.position.set(-1.32, 0.05, 4.35);
    this.scene.add(this.playerShadow);

    this.dong.root.position.set(1.55, 0, -1.5);
    this.scene.add(this.dong.root);

    this.dongShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.86, 20),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      }),
    );
    this.dongShadow.rotation.x = -Math.PI / 2;
    this.dongShadow.position.set(1.55, 0.05, -1.5);
    this.scene.add(this.dongShadow);

    void this.player.load().catch((err: unknown) => {
      console.error("Failed to load Nailong model:", err);
    });
    void this.dong.load().catch((err: unknown) => {
      console.error("Failed to load Dongdongyao model:", err);
    });

    this.scene.add(this.vfx.group);
  }

  private rebuildStageObjects(stageDef: StageDefinition): void {
    for (let i = this.courseRoot.children.length - 1; i >= 0; i -= 1) {
      const child = this.courseRoot.children[i];
      if (child !== this.instancedCoins && child !== this.instancedCoinGlows) {
        this.courseRoot.remove(child);
      }
    }
    this.barriers = [];
    this.trains = [];
    this.boostPads = [];
    this.skyPads = [];
    this.coinsList = [];

    for (const b of stageDef.barriers) {
      const obj = b.kind === "low" ? this.kit.createLowBarrier() : this.kit.createHighBarrier();
      obj.position.set(b.lane * LANE_WIDTH, 0, PLAYER_Z - b.atMeters);
      obj.visible = false;
      this.courseRoot.add(obj);
      this.barriers.push({ object: obj, lane: b.lane, atMeters: b.atMeters, kind: b.kind, consumed: false });
    }

    for (const padSpec of stageDef.boostPads) {
      const obj = this.kit.createBoostPad();
      obj.position.set(padSpec.lane * LANE_WIDTH, 0, PLAYER_Z - padSpec.atMeters);
      obj.visible = false;
      this.courseRoot.add(obj);
      this.boostPads.push({ object: obj, arrow: null, lane: padSpec.lane, atMeters: padSpec.atMeters, consumed: false });
    }

    for (const skySpec of stageDef.skyPads) {
      const obj = this.kit.createSkyLaunchPad();
      obj.position.set(skySpec.lane * LANE_WIDTH, 0, PLAYER_Z - skySpec.atMeters);
      obj.visible = false;
      this.courseRoot.add(obj);
      this.skyPads.push({
        object: obj,
        arrow: obj.getObjectByName("sky-arrow") ?? null,
        lane: skySpec.lane,
        atMeters: skySpec.atMeters,
        consumed: false,
      });
    }

    for (const t of stageDef.trains) {
      const obj = this.kit.createTrainCar(t.theme, t.withRamp);
      obj.position.set(t.lane * LANE_WIDTH, 0, PLAYER_Z - t.centerMeters);
      obj.visible = false;
      this.courseRoot.add(obj);
      this.trains.push({
        object: obj,
        lane: t.lane,
        baseCenterMeters: t.centerMeters,
        liveCenterMeters: t.centerMeters,
        withRamp: t.withRamp,
        movingSpeed: t.movingSpeed ?? 0,
        hitConsumed: false,
      });
    }

    for (const trail of stageDef.coinTrails) {
      for (let i = 0; i < trail.count; i += 1) {
        if (this.coinsList.length >= MAX_COINS_INSTANCED) break;
        const atMeters = trail.startMeters + i * trail.spacingMeters;
        const progress = trail.count <= 1 ? 0.5 : i / (trail.count - 1);
        let baseY = 1.18;
        if (trail.mode === "jump") {
          baseY = 1.18 + Math.sin(progress * Math.PI) * 1.65;
        } else if (trail.mode === "roof") {
          baseY = TRAIN_ROOF_HEIGHT + 1.08;
        } else if (trail.mode === "ramp") {
          baseY = 0.98 + progress * TRAIN_ROOF_HEIGHT;
        } else if (trail.mode === "sky") {
          // High-Altitude Sky Shell-Coin Highway peaking ~7.2m above the tracks!
          baseY = 2.4 + Math.sin(progress * Math.PI) * 4.85;
        }
        this.coinsList.push({
          lane: trail.lane,
          atMeters,
          baseY,
          magnetX: trail.lane * LANE_WIDTH,
          magnetY: baseY,
          magnetZ: PLAYER_Z - atMeters,
          magnetized: false,
          consumed: false,
        });
      }
    }

    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX_COINS_INSTANCED; i += 1) {
      this.instancedCoins.setMatrixAt(i, zero);
      this.instancedCoinGlows.setMatrixAt(i, zero);
    }
    this.instancedCoins.instanceMatrix.needsUpdate = true;
    this.instancedCoinGlows.instanceMatrix.needsUpdate = true;

    this.finishArch = this.kit.createFinishStationArch(LANE_WIDTH);
    this.finishArch.position.set(0, 0, PLAYER_Z - stageDef.lengthMeters);
    this.courseRoot.add(this.finishArch);
  }

  private showCallout(message: string): void {
    if (!this.hud?.callout || !this.hud.calloutText) return;
    this.hud.calloutText.textContent = message;
    this.hud.callout.classList.add("is-visible");
    this.calloutTimer = 1.05;
  }

  private showSplashThenLobby(): void {
    this.phase = "splash";
    this.hud = null;
    this.player.setBoost(false);
    this.player.setFacingY(Math.PI - 0.32, true);
    this.player.play("idle", true);
    this.dong.setFacingY(Math.PI - 0.38, true);
    this.dong.play("idle", true);
    this.courseRoot.visible = false;

    this.status.innerHTML = `
      <div class="splash-screen" data-splash>
        <div class="splash-rays" aria-hidden="true"></div>
        <div class="splash-hero"><img src="${nailongAvatarUrl}" alt="奶龙" /></div>
        <div class="splash-logo">
          <span>SUBWAY TOWN RUNNER</span>
          <h1>奶龙历险记</h1>
        </div>
        <div class="splash-bar-wrap">
          <div class="splash-bar-fill" data-splash-fill></div>
          <div class="splash-bar-label" data-splash-label>LOADING... 35%</div>
        </div>
      </div>
    `;

    const fill = this.status.querySelector<HTMLElement>("[data-splash-fill]");
    const label = this.status.querySelector<HTMLElement>("[data-splash-label]");
    window.setTimeout(() => {
      if (fill) fill.style.width = "78%";
      if (label) label.textContent = "LOADING... 78%";
    }, 260);
    window.setTimeout(() => {
      if (fill) fill.style.width = "100%";
      if (label) label.textContent = "READY! 100%";
    }, 600);
    window.setTimeout(() => {
      const splash = this.status.querySelector<HTMLElement>("[data-splash]");
      splash?.classList.add("is-hiding");
      window.setTimeout(() => this.showLobby(), 360);
    }, 920);
  }

  private showLobby(): void {
    this.phase = "lobby";
    this.hud = null;
    this.distanceMeters = 0;
    this.comboFever.reset();
    this.player.setBoost(false);
    this.vfx.reset(-1.32, 0, 4.35);
    this.courseRoot.visible = false;
    this.resetScrollingScenery(0);
    this.player.setFacingY(Math.PI - 0.34, true);
    this.player.play("idle", true);
    this.dong.setFacingY(Math.PI - 0.38, true);
    this.dong.play("idle", true);

    const stageDef = SUBWAY_STAGES[this.selectedStage];
    this.status.innerHTML = `
      <section class="clean-lobby">
        <header class="lobby-topbar">
          <div class="profile-pill">
            <div class="profile-pill__avatar"><img src="${nailongAvatarUrl}" alt="奶龙" /></div>
            <div class="profile-pill__info">
              <strong>奶龙 NAI LONG</strong>
              <div class="profile-pill__lv"><span>LV.${this.selectedStage}</span><i><b></b></i></div>
            </div>
          </div>

          <div class="lobby-target-chip">
            <img src="${dongdongyaoAvatarUrl}" alt="洞洞幺" />
            <div>
              <small>本关追逐目标</small>
              <strong>洞洞幺 · 飞天追逐战</strong>
            </div>
          </div>

          <div class="lobby-currencies">
            <div class="stat-pill" title="历史最高分">
              <i class="svg-badge svg-badge--gold">${SVG_STAR}</i>
              <span>${this.bestScore}</span>
            </div>
            <div class="stat-pill" title="累计收集星贝">
              <i class="svg-badge svg-badge--shell">${SVG_SHELL_COIN}</i>
              <span>${this.totalCoins}</span>
            </div>
            <button class="icon-circle-btn" type="button" data-action="audio" aria-label="声音开关">
              ${SVG_SPEAKER}
            </button>
          </div>
        </header>

        <div class="help-popover" data-help-popover hidden>
          <div><kbd>A</kbd> <kbd>D</kbd> 或 方向键左右：切换铁轨</div>
          <div><kbd>W</kbd> / <kbd>空格</kbd>：跳跃栏杆 · 踩粉色弹射台直冲云霄飞天</div>
          <div><kbd>S</kbd> / 方向键下：滑铲过栏杆 · 满能量触发星焰暴走无敌磁吸</div>
        </div>

        <nav class="lobby-dock-left" aria-label="快捷功能">
          <button class="dock-tile dock-tile--pink" type="button" data-action="pose">
            <i class="dock-svg">${SVG_SPARK_POSE}</i><span>互动</span>
          </button>
          <button class="dock-tile dock-tile--blue" type="button" data-action="camera">
            <i class="dock-svg">${SVG_CAMERA}</i><span data-lobby-cam>${this.cameraAngle === "classic" ? "正追" : "斜追"}</span>
          </button>
          <button class="dock-tile dock-tile--purple" type="button" data-action="help">
            <i class="dock-svg">${SVG_GAMEPAD}</i><span>操作</span>
          </button>
        </nav>

        <div class="lobby-play-zone">
          <div class="play-cta-card">
            <div class="chapter-pill">STAGE ${stageDef.stage} · ${stageDef.title}</div>
            <button class="play-big-btn" type="button" data-action="start">
              <strong>PLAY</strong>
              <small>开始飞天追逐 (${stageDef.lengthMeters}m)</small>
            </button>
          </div>
          <div class="stage-nodes" role="group" aria-label="选择关卡">
            ${([1, 2, 3, 4] as const).map((s) => `
              <button class="stage-node ${s === this.selectedStage ? "is-active" : ""}" type="button" data-action="stage" data-stage="${s}" aria-label="第 ${s} 关">${s}</button>
            `).join("")}
          </div>
        </div>
      </section>
    `;
    this.syncAudioButtons();
  }

  private startRun(): void {
    const stageDef = SUBWAY_STAGES[this.selectedStage];
    this.rebuildStageObjects(stageDef);
    this.courseRoot.visible = true;
    this.runner.reset();
    this.comboFever.reset();
    this.vfx.reset(0, 0, PLAYER_Z);
    this.distanceMeters = 0;
    this.runCoins = 0;
    this.hits = 0;
    this.calloutTimer = 0;
    this.currentRunSpeed = stageDef.baseSpeed;
    this.cameraShake = 0;
    this.wasGrounded = true;

    this.dongLeadMeters = 20;
    this.dongLane = 0;
    this.dongX = 0;
    this.dongY = 0;
    this.dongZ = PLAYER_Z - 20;
    this.dongGroundY = 0;
    this.dongLaneCooldown = 0;

    this.phase = "running";
    this.player.setBoost(false);
    this.player.setFacingY(0, true);
    this.player.play("running", true);

    this.dong.setFacingY(0, true);
    this.dong.play("running", true);
    this.audio.setIntensity("chase");

    this.status.innerHTML = `
      <div class="subway-hud">
        <div class="boost-speed-lines" data-boost-overlay aria-hidden="true"></div>

        <div class="hud-corner-left">
          <button class="hud-pill-btn" type="button" data-action="lobby" aria-label="返回大厅">
            <i class="btn-svg">${SVG_HOME}</i><span>大厅</span>
          </button>
          <div class="hearts-pill" data-hearts>
            <i>${SVG_HEART}</i><i>${SVG_HEART}</i><i>${SVG_HEART}</i>
          </div>
          <button class="hud-pill-btn" type="button" data-action="camera">
            <i class="btn-svg">${SVG_CAMERA}</i>
            <span data-hud-cam>${this.cameraAngle === "classic" ? "正追视角" : "3/4 视角"}</span>
          </button>
          <button class="icon-circle-btn" type="button" data-action="audio" aria-label="声音开关">
            ${SVG_SPEAKER}
          </button>
        </div>

        <div class="chase-hud-pill">
          <div class="chase-hud-pill__avatar">
            <img src="${dongdongyaoAvatarUrl}" alt="洞洞幺" />
          </div>
          <div class="chase-hud-pill__body">
            <div class="chase-hud-pill__row">
              <span>追逐洞洞幺</span>
              <strong data-chase-dist>20m</strong>
            </div>
            <div class="chase-hud-pill__bar"><b data-chase-fill></b></div>
          </div>
          <span class="boost-tag" data-boost-badge hidden>${SVG_BOLT}<b>飞天极速</b></span>
        </div>

        <div class="action-callout" data-callout aria-live="off">
          <i class="callout-svg">${SVG_STAR}</i>
          <span data-callout-text>星焰暴走 · 无敌磁吸</span>
        </div>

        <div class="hud-corner-right">
          <div class="score-row">
            <span class="multiplier-badge" data-multiplier>x1</span>
            <strong class="big-score" data-score>000000</strong>
          </div>
          <div class="coin-counter-pill">
            <i class="coin-shell-svg">${SVG_SHELL_COIN}</i>
            <span data-coins>0</span>
          </div>
          <div class="progress-mini">
            <span data-progress-text>0 / ${stageDef.lengthMeters}m</span>
            <div class="progress-mini__track"><b data-progress-fill></b></div>
          </div>
        </div>

        <div class="fever-energy-pill" data-fever-wrap>
          <i class="fever-svg">${SVG_FLAME}</i>
          <div class="fever-energy-pill__body">
            <div class="fever-energy-pill__top">
              <span data-fever-label>星焰飞天充能</span>
              <strong data-fever-val>0%</strong>
            </div>
            <div class="fever-energy-pill__track"><b data-fever-fill></b></div>
          </div>
        </div>

        <div class="ready-banner" data-ready-banner>GO · ${stageDef.title}</div>

        <div class="touch-pad">
          <button type="button" data-action="left" aria-label="左移">${SVG_ARROW_LEFT}</button>
          <button type="button" data-action="jump" aria-label="跳跃">${SVG_ARROW_UP}</button>
          <button type="button" data-action="slide" aria-label="下滑">${SVG_ARROW_DOWN}</button>
          <button type="button" data-action="right" aria-label="右移">${SVG_ARROW_RIGHT}</button>
        </div>
      </div>
    `;

    this.hud = {
      score: this.status.querySelector("[data-score]"),
      multiplier: this.status.querySelector("[data-multiplier]"),
      coins: this.status.querySelector("[data-coins]"),
      progressFill: this.status.querySelector("[data-progress-fill]"),
      progressText: this.status.querySelector("[data-progress-text]"),
      chaseDist: this.status.querySelector("[data-chase-dist]"),
      chaseFill: this.status.querySelector("[data-chase-fill]"),
      boostOverlay: this.status.querySelector("[data-boost-overlay]"),
      boostBadge: this.status.querySelector("[data-boost-badge]"),
      feverBarWrap: this.status.querySelector("[data-fever-wrap]"),
      feverFill: this.status.querySelector("[data-fever-fill]"),
      feverLabel: this.status.querySelector("[data-fever-label]"),
      feverVal: this.status.querySelector("[data-fever-val]"),
      callout: this.status.querySelector("[data-callout]"),
      calloutText: this.status.querySelector("[data-callout-text]"),
      hearts: Array.from(this.status.querySelectorAll<HTMLElement>("[data-hearts] i")),
      camLabel: this.status.querySelector<HTMLElement>("[data-hud-cam]"),
    };
    this.syncAudioButtons();

    window.setTimeout(() => {
      this.status.querySelector("[data-ready-banner]")?.remove();
    }, 850);
  }

  private finishRun(completed: boolean): void {
    this.phase = "result";
    this.hud = null;
    this.player.setBoost(false);
    this.audio.setIntensity("normal");

    const finalScore = this.comboFever.snapshot().score;
    if (finalScore > this.bestScore) this.bestScore = finalScore;
    this.totalCoins += this.runCoins;
    this.persistSave();

    const stageDef = SUBWAY_STAGES[this.selectedStage];
    const stars = !completed
      ? 0
      : this.hits === 0 && this.runCoins >= stageDef.targetCoins
        ? 3
        : this.hits <= 1 || this.runCoins >= Math.floor(stageDef.targetCoins * 0.6)
          ? 2
          : 1;

    this.player.setFacingY(Math.PI);
    this.dong.setFacingY(Math.PI - 0.25);
    if (completed) {
      this.audio.play("reward");
      this.player.play("celebrate", true);
      this.dong.play("idle", true);
    } else {
      this.player.play("idle", true);
      this.dong.play("look_back", true);
    }

    const canAdvance = completed && this.selectedStage < 4;
    const starsMarkup = [1, 2, 3]
      .map((idx) => `<span class="result-star ${idx <= stars ? "is-earned" : "is-empty"}">${SVG_STAR}</span>`)
      .join("");

    this.status.innerHTML = `
      <section class="result-overlay">
        <article class="result-modal">
          <span class="result-badge ${completed ? "" : "result-badge--fail"}">${completed ? `STAGE ${stageDef.stage} CLEAR` : "TRY AGAIN"}</span>
          <h2>${completed ? `成功追上洞洞幺 · ${stageDef.title}` : "差一点就追上洞洞幺啦"}</h2>
          <div class="result-stars-row" aria-label="星级评价 ${stars} 星">${starsMarkup}</div>
          <div class="result-stats-grid">
            <div><small>本局得分</small><strong>${finalScore}</strong></div>
            <div><small>贝壳星币</small><strong>${this.runCoins}</strong></div>
            <div><small>追逐距离</small><strong>${Math.floor(this.distanceMeters)}m</strong></div>
          </div>
          <div class="result-btn-row">
            ${canAdvance
              ? `<button class="result-btn-primary" type="button" data-action="next-stage">下一关 (Stage ${this.selectedStage + 1})</button>`
              : `<button class="result-btn-primary" type="button" data-action="start">再玩一次</button>`}
            <button class="result-btn-secondary" type="button" data-action="lobby">返回大厅</button>
          </div>
        </article>
      </section>
    `;
  }

  private syncAudioButtons(): void {
    const muted = this.audio.isMuted();
    this.status.querySelectorAll<HTMLButtonElement>("[data-action='audio']").forEach((btn) => {
      btn.classList.toggle("is-muted", muted);
    });
  }

  private readonly onStatusClick = (event: MouseEvent): void => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-action]");
    if (!button) return;
    const action = button.dataset.action;

    if (action === "audio") {
      void this.audio.toggleMuted().then(() => this.syncAudioButtons());
      return;
    }
    if (action === "start") {
      void this.audio.unlock().then(() => this.audio.play("start"));
      this.startRun();
      return;
    }
    if (action === "next-stage") {
      if (this.selectedStage < 4) {
        this.selectedStage = (this.selectedStage + 1) as 1 | 2 | 3 | 4;
      }
      this.audio.play("start");
      this.startRun();
      return;
    }
    if (action === "lobby") {
      this.audio.play("button");
      this.showLobby();
      return;
    }
    if (action === "stage") {
      const nextStage = Number(button.dataset.stage) as 1 | 2 | 3 | 4;
      if (nextStage >= 1 && nextStage <= 4) {
        this.selectedStage = nextStage;
        this.audio.play("button");
        this.showLobby();
      }
      return;
    }
    if (action === "pose") {
      this.audio.play("jump");
      this.player.triggerSpinFlip(1);
      this.player.play("celebrate", true);
      this.dong.triggerSpinFlip(1);
      this.vfx.emitSkyLaunch(this.player.root.position.x, 0.2, this.player.root.position.z);
      window.setTimeout(() => {
        if (this.phase === "lobby") {
          this.player.play("idle");
          this.dong.play("idle");
        }
      }, 950);
      return;
    }
    if (action === "camera") {
      this.cameraAngle = this.cameraAngle === "classic" ? "angled" : "classic";
      this.audio.play("button");
      const lobbyCam = this.status.querySelector("[data-lobby-cam]");
      if (lobbyCam) lobbyCam.textContent = this.cameraAngle === "classic" ? "正追" : "斜追";
      if (this.hud?.camLabel) {
        this.hud.camLabel.textContent = this.cameraAngle === "classic" ? "正追视角" : "3/4 视角";
      }
      return;
    }
    if (action === "help") {
      this.audio.play("button");
      const pop = this.status.querySelector<HTMLElement>("[data-help-popover]");
      if (pop) pop.hidden = !pop.hidden;
      return;
    }
    if (action === "left") this.performAction("left");
    if (action === "right") this.performAction("right");
    if (action === "jump") this.performAction("jump");
    if (action === "slide") this.performAction("slide");
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    const key = event.key.toLowerCase();
    if (["arrowleft", "arrowright", "arrowup", "arrowdown", " ", "a", "d", "w", "s"].includes(key)) {
      event.preventDefault();
    }
    if (this.phase === "lobby" && (key === " " || key === "enter")) {
      void this.audio.unlock().then(() => this.audio.play("start"));
      this.startRun();
      return;
    }
    if (key === "c") {
      this.cameraAngle = this.cameraAngle === "classic" ? "angled" : "classic";
      if (this.hud?.camLabel) {
        this.hud.camLabel.textContent = this.cameraAngle === "classic" ? "正追视角" : "3/4 视角";
      }
      return;
    }
    if (key === "arrowleft" || key === "a") this.performAction("left");
    if (key === "arrowright" || key === "d") this.performAction("right");
    if (key === "arrowup" || key === "w" || key === " ") this.performAction("jump");
    if (key === "arrowdown" || key === "s") this.performAction("slide");
  };

  private performAction(action: RunnerAction): void {
    if (this.phase !== "running") return;
    const snap = this.runner.snapshot();
    const fever = this.comboFever.snapshot().feverActive;
    let accepted = false;
    if (action === "left") {
      accepted = this.runner.moveLane(-1);
      if (accepted) this.player.triggerLaneBank(-1);
    }
    if (action === "right") {
      accepted = this.runner.moveLane(1);
      if (accepted) this.player.triggerLaneBank(1);
    }
    if (action === "jump") {
      accepted = this.runner.jump();
      if (accepted) {
        this.player.triggerJump();
        this.vfx.emitJumpPuff(snap.x, snap.y, PLAYER_Z, fever);
      }
    }
    if (action === "slide") {
      accepted = this.runner.slide();
    }
    if (accepted) this.audio.play(action);
  }

  private resetScrollingScenery(distance: number): void {
    this.groundTexture.offset.y = (distance / this.groundTileLength) % 1;

    const bldgStride = 12.0;
    const bldgSpan = BUILDING_ROWS * bldgStride;
    for (let i = 0; i < this.townProps.length; i += 1) {
      const row = Math.floor(i / 2);
      const rawZ = 12 - row * bldgStride + (distance % bldgSpan);
      this.townProps[i].position.z = rawZ > 24 ? rawZ - bldgSpan : rawZ;
    }

    const beamStride = 26.0;
    const beamSpan = SUNBEAM_COUNT * beamStride;
    for (let i = 0; i < this.sunbeams.length; i += 1) {
      const rawZ = 2 - i * beamStride + (distance * 0.65 % beamSpan);
      this.sunbeams[i].position.z = rawZ > 18 ? rawZ - beamSpan : rawZ;
    }

    const archStride = 64;
    const archSpan = this.overpassArches.length * archStride;
    for (let i = 0; i < this.overpassArches.length; i += 1) {
      const rawZ = -52 - i * archStride + (distance % archSpan);
      const z = rawZ > 18 ? rawZ - archSpan : rawZ;
      this.overpassArches[i].position.z = z;
      this.overpassArches[i].visible = z < 3.0;
    }
  }

  private activateFeverBurst(snap: RunnerSnapshot): void {
    this.audio.play("fever");
    this.audio.setIntensity("fever");
    this.player.triggerSpinFlip(1);
    this.vfx.emitFeverBurst(snap.x, snap.y, PLAYER_Z);
    this.showCallout("星焰暴走 · 无敌磁吸开启");
  }

  private update(stepSeconds: number): void {
    const active = this.phase === "running";
    const stageDef = SUBWAY_STAGES[this.selectedStage];

    if (active) {
      this.comboFever.update(stepSeconds);
      const feverSnap = this.comboFever.snapshot();
      const skyFlying = this.runner.isSkyFlying();

      this.player.setBoost(feverSnap.feverActive || feverSnap.turboActive || skyFlying);
      this.audio.setIntensity(feverSnap.feverActive ? "fever" : "chase");

      const speedRamp = 1 + Math.min(0.16, (this.distanceMeters / stageDef.lengthMeters) * 0.16);
      this.currentRunSpeed = stageDef.baseSpeed * speedRamp * feverSnap.speedMultiplier;
      const deltaMeters = this.currentRunSpeed * stepSeconds;
      this.distanceMeters += deltaMeters;
      this.comboFever.addDistanceScore(deltaMeters * 2.5);

      if (this.calloutTimer > 0) {
        this.calloutTimer = Math.max(0, this.calloutTimer - stepSeconds);
        if (this.calloutTimer === 0) {
          this.hud?.callout?.classList.remove("is-visible");
        }
      }

      this.resetScrollingScenery(this.distanceMeters);
      this.stepCoursePhysics(stepSeconds);
      this.stepDongdongyaoChase(stepSeconds, stageDef, feverSnap.feverActive || feverSnap.turboActive);

      if (this.distanceMeters >= stageDef.lengthMeters) {
        this.finishRun(true);
        return;
      }
    }

    this.runner.update(stepSeconds);
    const snap = this.runner.snapshot();
    const feverSnap = this.comboFever.snapshot();
    const skyFlying = active && this.runner.isSkyFlying();

    if (!this.wasGrounded && snap.grounded && active) {
      this.player.triggerLand();
      this.vfx.emitJumpPuff(snap.x, snap.y, PLAYER_Z, feverSnap.feverActive);
    }
    this.wasGrounded = snap.grounded;

    if (active) {
      this.player.play(snap.motion);
    }
    this.player.update(stepSeconds, this.elapsedSeconds);
    this.dong.update(stepSeconds, this.elapsedSeconds + 0.35);

    this.vfx.update(stepSeconds, this.elapsedSeconds, {
      active,
      speed: this.currentRunSpeed,
      playerX: snap.x,
      playerY: snap.y,
      playerZ: PLAYER_Z,
      grounded: snap.grounded,
      sliding: snap.motion === "sliding",
      boost: feverSnap.turboActive,
      fever: feverSnap.feverActive,
      skyFlying,
      dongX: this.dongX,
      dongY: this.dongY,
      dongZ: this.dongZ,
    });

    // Dynamic Sky & Golden-Hour Radiance Shift (matches reference video 00:03-00:14!)
    const targetRadiance = active
      ? feverSnap.feverActive
        ? 1.0
        : skyFlying
          ? 0.65
          : 0.0
      : 0.0;
    this.radianceBlend += (targetRadiance - this.radianceBlend) * Math.min(1, stepSeconds * 6.5);

    const uniforms = this.skyDome.material.uniforms;
    uniforms.uTime.value = this.elapsedSeconds;
    (uniforms.topColor.value as THREE.Color).copy(DAY_SKY_TOP).lerp(FEVER_SKY_TOP, this.radianceBlend);
    (uniforms.horizonColor.value as THREE.Color).copy(DAY_SKY_HORIZON).lerp(FEVER_SKY_HORIZON, this.radianceBlend);
    (uniforms.sunColor.value as THREE.Color).copy(DAY_SUN_COL).lerp(FEVER_SUN_COL, this.radianceBlend);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(DAY_FOG_COL).lerp(FEVER_FOG_COL, this.radianceBlend);
    }
    this.sunLight.intensity = 2.25 + this.radianceBlend * 0.45;

    this.cameraShake *= Math.exp(-12 * stepSeconds);
  }

  private stepDongdongyaoChase(stepSeconds: number, stageDef: StageDefinition, powered: boolean): void {
    const progress = THREE.MathUtils.clamp(this.distanceMeters / stageDef.lengthMeters, 0, 1);
    const baseLead = THREE.MathUtils.lerp(20.5, 9.2, progress);
    const boostPull = powered ? -3.4 : 0;
    const targetLead = Math.max(6.2, baseLead + boostPull + Math.sin(this.elapsedSeconds * 1.6) * 1.1);
    this.dongLeadMeters += (targetLead - this.dongLeadMeters) * Math.min(1, stepSeconds * 4.2);

    const dongMeters = Math.min(stageDef.lengthMeters + 3, this.distanceMeters + this.dongLeadMeters);
    this.dongLaneCooldown = Math.max(0, this.dongLaneCooldown - stepSeconds);

    const halfBody = TRAIN_BODY_LENGTH / 2;
    const evaluateLane = (lane: Lane): { blocked: boolean; groundY: number; hopY: number } => {
      let groundY = 0;
      let blocked = false;
      for (const tr of this.trains) {
        if (tr.lane !== lane) continue;
        const offset = tr.liveCenterMeters - dongMeters;
        if (tr.withRamp && offset >= halfBody && offset <= halfBody + TRAIN_RAMP_LENGTH + 0.8) {
          const rampT = 1 - THREE.MathUtils.clamp((offset - halfBody) / TRAIN_RAMP_LENGTH, 0, 1);
          groundY = Math.max(groundY, rampT * TRAIN_ROOF_HEIGHT);
        } else if (Math.abs(offset) <= halfBody + 1.2) {
          if (this.dongY >= TRAIN_ROOF_HEIGHT - 0.7 || tr.withRamp) {
            groundY = Math.max(groundY, TRAIN_ROOF_HEIGHT);
          } else {
            blocked = true;
          }
        } else if (!tr.withRamp && offset > halfBody && offset < halfBody + 6.5 && this.dongY < TRAIN_ROOF_HEIGHT - 0.7) {
          blocked = true;
        }
      }

      let hopY = 0;
      for (const b of this.barriers) {
        if (b.lane !== lane || b.consumed) continue;
        const dist = b.atMeters - dongMeters;
        if (b.kind === "high" && dist > -1.0 && dist < 4.5 && groundY < 0.5) {
          blocked = true;
        } else if (b.kind === "low" && Math.abs(dist) < 2.6 && groundY < 0.5) {
          const arc = 1 - Math.abs(dist) / 2.6;
          hopY = Math.max(hopY, Math.sin(arc * Math.PI * 0.5) * 1.45);
        }
      }
      return { blocked, groundY, hopY };
    };

    let currentEval = evaluateLane(this.dongLane);
    if (currentEval.blocked && this.dongLaneCooldown <= 0) {
      const candidates: Lane[] = [-1, 0, 1];
      for (const candidate of candidates) {
        if (candidate === this.dongLane) continue;
        const ev = evaluateLane(candidate);
        if (!ev.blocked) {
          const dir = candidate > this.dongLane ? 1 : -1;
          this.dongLane = candidate;
          this.dong.triggerLaneBank(dir);
          this.dongLaneCooldown = 0.48;
          currentEval = ev;
          break;
        }
      }
    }

    const targetX = this.dongLane * LANE_WIDTH;
    this.dongX += (targetX - this.dongX) * Math.min(1, stepSeconds * 9.5);
    this.dongGroundY = currentEval.groundY;
    const targetY = currentEval.groundY + currentEval.hopY;
    this.dongY += (targetY - this.dongY) * Math.min(1, stepSeconds * 12);
    this.dongZ = PLAYER_Z - (dongMeters - this.distanceMeters);

    const glanceBack = Math.sin(this.elapsedSeconds * 1.45) > 0.55;
    this.dong.play(glanceBack ? "look_back" : "running");
    this.dong.setFacingY(glanceBack ? 0.32 : 0);
  }

  private stepCoursePhysics(stepSeconds: number): void {
    const snap = this.runner.snapshot();
    const feverSnap = this.comboFever.snapshot();
    const invulnerablePower = feverSnap.feverActive || feverSnap.turboActive || this.runner.isSkyFlying();
    let supportHeight = 0;

    // 1. Trains
    const halfBody = TRAIN_BODY_LENGTH / 2;
    for (const train of this.trains) {
      if (train.movingSpeed > 0 && train.liveCenterMeters - this.distanceMeters < 88) {
        train.liveCenterMeters -= train.movingSpeed * stepSeconds;
      }
      const relCenter = train.liveCenterMeters - this.distanceMeters;
      const visible = relCenter > -18 && relCenter < 96;
      train.object.visible = visible;
      if (!visible) continue;

      const trainWorldZ = PLAYER_Z - relCenter;
      train.object.position.set(train.lane * LANE_WIDTH, 0, trainWorldZ);

      const dx = Math.abs(snap.x - train.object.position.x);
      if (dx < 1.12) {
        const localZ = PLAYER_Z - trainWorldZ;
        if (train.withRamp && localZ >= halfBody && localZ <= halfBody + TRAIN_RAMP_LENGTH + 0.4) {
          const rampT = 1 - THREE.MathUtils.clamp((localZ - halfBody) / TRAIN_RAMP_LENGTH, 0, 1);
          supportHeight = Math.max(supportHeight, rampT * TRAIN_ROOF_HEIGHT);
        } else if (localZ >= -halfBody - 0.35 && localZ <= halfBody + 0.35) {
          if (snap.y >= TRAIN_ROOF_HEIGHT - 0.58) {
            supportHeight = Math.max(supportHeight, TRAIN_ROOF_HEIGHT);
          } else if (!train.hitConsumed) {
            train.hitConsumed = true;
            if (invulnerablePower) {
              this.runner.skyLaunch(18.5, 0.9);
              this.player.triggerSpinFlip(1);
              this.vfx.emitObstacleSmash(snap.x, snap.y + 0.5, PLAYER_Z);
              this.audio.play("smash");
              this.comboFever.triggerObstacleSmash();
              this.showCallout("飞跃列车顶 +150");
            } else {
              this.triggerPlayerHit(snap);
            }
          }
        }
      }
    }

    this.runner.setGroundHeight(supportHeight);

    // 2. Sky-Launch Spring Pads ("飞天效果" -> launches Nailong up to ~7.2m through the Sky Shell-Coin Highway!)
    for (const skyPad of this.skyPads) {
      const rel = skyPad.atMeters - this.distanceMeters;
      const visible = rel > -8 && rel < 92;
      skyPad.object.visible = visible;
      if (!visible) continue;
      const sz = PLAYER_Z - rel;
      skyPad.object.position.z = sz;
      if (skyPad.arrow) {
        skyPad.arrow.position.y = Math.sin(this.elapsedSeconds * 5.2 + skyPad.atMeters) * 0.16;
        skyPad.arrow.rotation.y = this.elapsedSeconds * 2.4;
      }

      if (!skyPad.consumed && Math.abs(sz - PLAYER_Z) < 1.85 && Math.abs(snap.x - skyPad.object.position.x) < 1.22 && snap.y < 1.8) {
        skyPad.consumed = true;
        this.runner.skyLaunch(20.6, 1.48);
        this.player.triggerSpinFlip(1);
        this.audio.play("boost");
        this.vfx.emitSkyLaunch(snap.x, snap.y, PLAYER_Z);
        const res = this.comboFever.triggerNearMiss();
        this.showCallout("飞天弹射 · 直冲云霄 +150");
        if (res.triggeredFever) {
          this.activateFeverBurst(snap);
        }
      }
    }

    // 3. Towering Neon Holographic Boost Gates ("霓虹加速门")
    for (const pad of this.boostPads) {
      const rel = pad.atMeters - this.distanceMeters;
      const visible = rel > -8 && rel < 92;
      pad.object.visible = visible;
      if (!visible) continue;
      const pz = PLAYER_Z - rel;
      pad.object.position.z = pz;

      if (!pad.consumed && Math.abs(pz - PLAYER_Z) < 2.1 && Math.abs(snap.x - pad.object.position.x) < 1.22 && snap.y < 3.2) {
        pad.consumed = true;
        this.player.triggerSpinFlip(1);
        this.audio.play("boost");
        this.vfx.emitBoostBurst(snap.x, snap.y, PLAYER_Z);
        const res = this.comboFever.triggerBoostPad();
        this.showCallout("霓虹加速门 · 极速磁吸 +120");
        if (res.triggeredFever) {
          this.activateFeverBurst(snap);
        }
      }
    }

    // 4. Barriers (Smashed effortlessly during Star-Flame Fever or Turbo!)
    for (const b of this.barriers) {
      const rel = b.atMeters - this.distanceMeters;
      const visible = rel > -8 && rel < 92;
      b.object.visible = visible;
      if (!visible || b.consumed) continue;

      const bz = PLAYER_Z - rel;
      b.object.position.z = bz;
      if (Math.abs(bz - PLAYER_Z) < 0.78 && Math.abs(snap.x - b.object.position.x) < 0.98) {
        const cleared = b.kind === "low"
          ? snap.y >= 0.72
          : snap.motion === "sliding" || snap.y >= 2.2;
        if (!cleared) {
          b.consumed = true;
          if (feverSnap.feverActive || feverSnap.turboActive) {
            b.object.visible = false;
            this.audio.play("smash");
            this.vfx.emitObstacleSmash(snap.x, snap.y + 0.6, PLAYER_Z);
            this.comboFever.triggerObstacleSmash();
            this.showCallout("粉碎冲撞 +150");
          } else {
            this.triggerPlayerHit(snap);
          }
        }
      }
    }

    // 5. Glossy Multi-Material Shell-Coins + 1-Draw-Call Luminous Halos + Sky/Fever Magnet!
    const spinY = this.elapsedSeconds * 3.4;
    const skyFlying = this.runner.isSkyFlying();
    const magnetActive = feverSnap.magnetActive || skyFlying;
    const camQuat = this.camera.quaternion;

    for (let i = 0; i < this.coinsList.length; i += 1) {
      const c = this.coinsList[i];
      const rel = c.atMeters - this.distanceMeters;
      if (c.consumed || (rel < -6 && !c.magnetized) || rel > 92) {
        this.coinDummy.scale.set(0, 0, 0);
        this.coinDummy.updateMatrix();
        this.instancedCoins.setMatrixAt(i, this.coinDummy.matrix);
        this.instancedCoinGlows.setMatrixAt(i, this.coinDummy.matrix);
        continue;
      }

      let cx = c.lane * LANE_WIDTH;
      let cy = c.baseY + Math.sin(this.elapsedSeconds * 4 + c.atMeters * 0.5) * 0.09;
      let cz = PLAYER_Z - rel;

      if (magnetActive && rel > -2 && rel < (feverSnap.feverActive ? 15.0 : 11.5)) {
        // In Sky-Flight only magnetize elevated/nearby coins; in Fever magnetize all lanes!
        if (feverSnap.magnetActive || Math.abs(cy - (snap.y + 1.2)) < 3.2) {
          if (!c.magnetized) {
            c.magnetized = true;
            c.magnetX = cx;
            c.magnetY = cy;
            c.magnetZ = cz;
          }
        }
      }

      if (c.magnetized) {
        const pull = Math.min(1, stepSeconds * 15);
        c.magnetX += (snap.x - c.magnetX) * pull;
        c.magnetY += (snap.y + 1.15 - c.magnetY) * pull;
        c.magnetZ += (PLAYER_Z - c.magnetZ) * pull;
        cx = c.magnetX;
        cy = c.magnetY;
        cz = c.magnetZ;
      }

      if (
        Math.abs(cz - PLAYER_Z) < 1.38 &&
        Math.abs(snap.x - cx) < 1.28 &&
        Math.abs((snap.y + 1.15) - cy) < 1.65
      ) {
        c.consumed = true;
        this.coinDummy.scale.set(0, 0, 0);
        this.coinDummy.updateMatrix();
        this.instancedCoins.setMatrixAt(i, this.coinDummy.matrix);
        this.instancedCoinGlows.setMatrixAt(i, this.coinDummy.matrix);

        this.runCoins += 1;
        const coinRes = this.comboFever.collectCoin();
        this.audio.playCoin(coinRes.combo);
        this.vfx.emitCoinPop(cx, cy, PLAYER_Z, feverSnap.feverActive);
        if (coinRes.triggeredFever) {
          this.activateFeverBurst(snap);
        }
        continue;
      }

      this.coinDummy.position.set(cx, cy, cz);
      this.coinDummy.rotation.set(Math.sin(spinY + i) * 0.08, spinY + i * 0.35, 0);
      this.coinDummy.scale.setScalar(1.08);
      this.coinDummy.updateMatrix();
      this.instancedCoins.setMatrixAt(i, this.coinDummy.matrix);

      this.glowDummy.position.set(cx, cy, cz - 0.05);
      this.glowDummy.quaternion.copy(camQuat);
      this.glowDummy.scale.setScalar(1 + Math.sin(spinY * 1.5 + i) * 0.12);
      this.glowDummy.updateMatrix();
      this.instancedCoinGlows.setMatrixAt(i, this.glowDummy.matrix);
    }
    this.instancedCoins.instanceMatrix.needsUpdate = true;
    this.instancedCoinGlows.instanceMatrix.needsUpdate = true;

    // 6. Finish Arch
    const stageDef = SUBWAY_STAGES[this.selectedStage];
    const finishRel = stageDef.lengthMeters - this.distanceMeters;
    this.finishArch.visible = finishRel > -15 && finishRel < 105;
    if (this.finishArch.visible) {
      this.finishArch.position.z = PLAYER_Z - finishRel;
    }
  }

  private triggerPlayerHit(snap: RunnerSnapshot): void {
    if (!this.runner.hit()) return;
    this.hits += 1;
    this.comboFever.onHit();
    this.player.triggerHit();
    this.audio.play("hit");
    this.vfx.emitHitBurst(snap.x, snap.y, PLAYER_Z);
    this.cameraShake = 0.35;
    document.body.classList.add("is-hit");
    window.setTimeout(() => document.body.classList.remove("is-hit"), 220);

    if (this.hits >= MAX_HITS) {
      this.finishRun(false);
    }
  }

  private updateCameraAndHud(snap: RunnerSnapshot, dtSeconds: number): void {
    const camSmooth = 1 - Math.exp(-11 * dtSeconds);

    if (this.phase === "splash" || this.phase === "lobby") {
      const lobbyX = -1.32;
      const lobbyZ = 4.35;
      this.player.root.position.set(lobbyX, 0, lobbyZ);
      this.playerShadow.position.set(lobbyX, 0.05, lobbyZ);
      this.playerShadow.scale.setScalar(1);
      this.playerShadow.material.opacity = 0.58;

      const dongLobbyX = 1.58;
      const dongLobbyZ = -1.5;
      this.dong.root.visible = true;
      this.dongShadow.visible = true;
      this.dong.root.position.set(dongLobbyX, 0, dongLobbyZ);
      this.dongShadow.position.set(dongLobbyX, 0.05, dongLobbyZ);
      this.dongShadow.scale.setScalar(0.95);
      this.dongShadow.material.opacity = 0.52;

      const gentleSway = Math.sin(this.elapsedSeconds * 0.65) * 0.18;
      this.camera.position.set(0.32 + gentleSway, 2.38, 9.2);
      this.camera.lookAt(-0.08, 1.35, 1.0);
      if (Math.abs(46 - this.camera.fov) > 0.05) {
        this.camera.fov += (46 - this.camera.fov) * camSmooth;
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    if (this.phase === "result") {
      const completed = this.distanceMeters >= SUBWAY_STAGES[this.selectedStage].lengthMeters;
      const pX = completed ? snap.x - 0.68 : snap.x;
      this.player.root.position.set(pX, 0, PLAYER_Z);
      this.playerShadow.position.set(pX, 0.05, PLAYER_Z);

      const dX = completed ? snap.x + 0.92 : snap.x + 1.35;
      const dZ = completed ? PLAYER_Z - 0.35 : PLAYER_Z - 5.2;
      this.dong.root.position.set(dX, 0, dZ);
      this.dongShadow.position.set(dX, 0.05, dZ);

      this.camera.position.x += (snap.x - this.camera.position.x) * camSmooth;
      this.camera.position.y += (2.5 - this.camera.position.y) * camSmooth;
      this.camera.position.z += (PLAYER_Z + 6.4 - this.camera.position.z) * camSmooth;
      this.camera.lookAt(snap.x, 1.35, PLAYER_Z - 0.3);
      return;
    }

    // Active Gameplay: Nailong + Dongdongyao + Sky-Flight Panoramic Camera
    this.player.root.position.set(snap.x, snap.y, PLAYER_Z);
    const groundRef = snap.y >= TRAIN_ROOF_HEIGHT - 0.1 && snap.y < TRAIN_ROOF_HEIGHT + 1.2 ? TRAIN_ROOF_HEIGHT : 0;
    const heightAboveSurface = Math.max(0, snap.y - groundRef);
    this.playerShadow.position.set(snap.x, groundRef + 0.05, PLAYER_Z);
    this.playerShadow.scale.setScalar(Math.max(0.45, 1 - heightAboveSurface * 0.09));
    this.playerShadow.material.opacity = Math.max(0.14, 0.58 - heightAboveSurface * 0.08);

    this.dong.root.visible = true;
    this.dongShadow.visible = true;
    this.dong.root.position.set(this.dongX, this.dongY, this.dongZ);
    const dongHeightAbove = Math.max(0, this.dongY - this.dongGroundY);
    this.dongShadow.position.set(this.dongX, this.dongGroundY + 0.05, this.dongZ);
    this.dongShadow.scale.setScalar(Math.max(0.5, 0.95 - dongHeightAbove * 0.12));
    this.dongShadow.material.opacity = Math.max(0.14, 0.54 - dongHeightAbove * 0.12);

    const shakeX = this.cameraShake > 0.005 ? Math.sin(this.elapsedSeconds * 55) * this.cameraShake : 0;
    const shakeY = this.cameraShake > 0.005 ? Math.cos(this.elapsedSeconds * 48) * this.cameraShake * 0.7 : 0;

    const feverSnap = this.comboFever.snapshot();
    const skyFlying = this.runner.isSkyFlying();
    const angled = this.cameraAngle === "angled";
    const targetCamX = angled ? snap.x * 0.55 + 1.85 : snap.x * 0.45;
    const targetCamY = 5.6 + snap.y * 0.76;
    const targetCamZ = (angled ? 9.4 : 10.2) + (skyFlying ? 0.65 : 0);

    this.camera.position.x += (targetCamX - this.camera.position.x) * camSmooth;
    this.camera.position.y += (targetCamY - this.camera.position.y) * camSmooth;
    this.camera.position.z += (targetCamZ - this.camera.position.z) * camSmooth;
    this.camera.lookAt(snap.x * 0.35 + shakeX, 1.68 + snap.y * 0.62 + shakeY, -16);

    const powered = feverSnap.feverActive || feverSnap.turboActive || skyFlying;
    const targetFov = powered ? 66 : snap.y >= TRAIN_ROOF_HEIGHT - 0.2 ? 62 : 58;
    if (Math.abs(targetFov - this.camera.fov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * camSmooth;
      this.camera.updateProjectionMatrix();
    }

    const hud = this.hud;
    if (!hud) return;
    const stageDef = SUBWAY_STAGES[this.selectedStage];
    const mult = Math.min(5, 1 + Math.floor(feverSnap.combo / 4));
    if (hud.score) hud.score.textContent = feverSnap.score.toString().padStart(6, "0");
    if (hud.multiplier) hud.multiplier.textContent = `x${mult}`;
    if (hud.coins) hud.coins.textContent = this.runCoins.toString();
    if (hud.progressText) {
      hud.progressText.textContent = `${Math.min(stageDef.lengthMeters, Math.floor(this.distanceMeters))} / ${stageDef.lengthMeters}m`;
    }
    if (hud.progressFill) {
      hud.progressFill.style.width = `${Math.min(100, (this.distanceMeters / stageDef.lengthMeters) * 100)}%`;
    }
    if (hud.chaseDist) {
      hud.chaseDist.textContent = `${Math.max(1, Math.round(this.dongLeadMeters))}m`;
    }
    if (hud.chaseFill) {
      const catchRatio = THREE.MathUtils.clamp(1 - (this.dongLeadMeters - 6) / 16, 0.12, 1);
      hud.chaseFill.style.width = `${Math.round(catchRatio * 100)}%`;
    }
    if (hud.boostOverlay) {
      hud.boostOverlay.classList.toggle("is-active", powered);
    }
    if (hud.boostBadge) {
      hud.boostBadge.hidden = !powered;
    }
    if (hud.feverBarWrap && hud.feverFill && hud.feverLabel && hud.feverVal) {
      hud.feverBarWrap.classList.toggle("is-fever", feverSnap.feverActive);
      hud.feverFill.style.width = `${Math.round(feverSnap.feverProgress * 100)}%`;
      hud.feverLabel.textContent = feverSnap.feverActive ? "星焰暴走 · 无敌磁吸" : "星焰飞天充能";
      hud.feverVal.textContent = feverSnap.feverActive
        ? `${feverSnap.feverRemaining.toFixed(1)}s`
        : `${Math.round(feverSnap.feverEnergy)}%`;
    }
    for (let i = 0; i < hud.hearts.length; i += 1) {
      hud.hearts[i].classList.toggle("is-lost", i >= Math.max(0, MAX_HITS - this.hits));
    }
  }

  private readonly resize = (): void => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.35));
    this.renderer.setSize(width, height, false);
  };

  private readonly render = (timeMs: number): void => {
    const rawDt = this.lastFrameMs === null ? 1 / 60 : Math.min(0.05, Math.max(0.001, (timeMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = timeMs;
    this.elapsedSeconds = timeMs / 1000;

    // Native refresh-rate stepping (60Hz / 120Hz ProMotion zero-jitter!) with safe sub-step cap
    const subSteps = Math.max(1, Math.ceil(rawDt / (1 / 55)));
    const subDt = rawDt / subSteps;
    for (let s = 0; s < subSteps; s += 1) {
      this.update(subDt);
    }

    this.updateCameraAndHud(this.runner.snapshot(), rawDt);
    this.renderer.render(this.scene, this.camera);
    this.frameHandle = requestAnimationFrame(this.render);
  };
}
