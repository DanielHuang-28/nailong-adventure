import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export type TrainTheme = "blue" | "red" | "teal";

export const TRAIN_ROOF_HEIGHT = 2.68;
export const TRAIN_BODY_LENGTH = 13.8;
export const TRAIN_RAMP_LENGTH = 5.4;

export function makeRailwayCorridorTexture(laneWidth: number, totalWidth: number): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D unavailable");

  // Realistic concrete station platform tiles on outer sidewalks
  ctx.fillStyle = "#cfc8bd";
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = "rgba(90, 84, 76, 0.28)";
  ctx.lineWidth = 2;
  for (let y = 0; y < 512; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  const pxPerMeter = 512 / totalWidth;
  const centerPx = 256;
  const bedHalfPx = ((laneWidth * 3 + 1.8) * 0.5) * pxPerMeter;
  const curbPx = 0.55 * pxPerMeter;

  // Granite platform curbs + bright yellow station safety tactile strips!
  ctx.fillStyle = "#a89f93";
  ctx.fillRect(centerPx - bedHalfPx - curbPx, 0, curbPx, 512);
  ctx.fillRect(centerPx + bedHalfPx, 0, curbPx, 512);

  ctx.fillStyle = "#f0be2b";
  ctx.fillRect(centerPx - bedHalfPx - curbPx - 7, 0, 5, 512);
  ctx.fillRect(centerPx + bedHalfPx + curbPx + 2, 0, 5, 512);

  // Crushed granite railway ballast with subtle depth gradient
  const bedGrad = ctx.createLinearGradient(centerPx - bedHalfPx, 0, centerPx + bedHalfPx, 0);
  bedGrad.addColorStop(0, "#5e5750");
  bedGrad.addColorStop(0.12, "#787067");
  bedGrad.addColorStop(0.5, "#80776d");
  bedGrad.addColorStop(0.88, "#787067");
  bedGrad.addColorStop(1, "#5e5750");
  ctx.fillStyle = bedGrad;
  ctx.fillRect(centerPx - bedHalfPx, 0, bedHalfPx * 2, 512);

  // Realistic crushed stone ballast grain
  for (let i = 0; i < 650; i += 1) {
    const gx = centerPx - bedHalfPx + ((i * 79 + 13) % Math.floor(bedHalfPx * 2));
    const gy = (i * 149 + 29) % 512;
    ctx.fillStyle = i % 3 === 0 ? "rgba(42,38,34,0.38)" : i % 2 === 0 ? "rgba(168,158,146,0.32)" : "rgba(95,86,76,0.3)";
    ctx.fillRect(gx, gy, 3 + (i % 2), 3);
  }

  // Weathered timber sleepers + cast-iron rail tie plates & bolts!
  const sleeperHalfW = 1.02 * pxPerMeter;
  const railOffsetPx = 0.62 * pxPerMeter;
  for (const lane of [-1, 0, 1]) {
    const laneCenterPx = centerPx + lane * laneWidth * pxPerMeter;
    for (let s = 0; s < 8; s += 1) {
      const sy = s * 64 + 16;
      // Drop shadow under sleeper
      ctx.fillStyle = "rgba(25, 20, 16, 0.45)";
      ctx.fillRect(laneCenterPx - sleeperHalfW - 2, sy + 4, sleeperHalfW * 2 + 4, 26);
      // Dark weathered oak sleeper
      ctx.fillStyle = "#4d3320";
      ctx.fillRect(laneCenterPx - sleeperHalfW, sy, sleeperHalfW * 2, 24);
      // Wood grain highlight
      ctx.fillStyle = "#6c4930";
      ctx.fillRect(laneCenterPx - sleeperHalfW + 3, sy + 3, sleeperHalfW * 2 - 6, 9);
      ctx.fillStyle = "#5b3d27";
      ctx.fillRect(laneCenterPx - sleeperHalfW + 3, sy + 14, sleeperHalfW * 2 - 6, 6);
      // Cast-iron tie plates where steel rails sit
      ctx.fillStyle = "#333940";
      ctx.fillRect(laneCenterPx - railOffsetPx - 6, sy - 1, 12, 26);
      ctx.fillRect(laneCenterPx + railOffsetPx - 6, sy - 1, 12, 26);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeShellCoinTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D unavailable");

  // Glossy mirror-gold outer bevel + deep burnished gold inner medallion for high-contrast Shell relief
  const outerGrad = ctx.createRadialGradient(92, 80, 10, 128, 128, 128);
  outerGrad.addColorStop(0, "#ffffec");
  outerGrad.addColorStop(0.35, "#ffe869");
  outerGrad.addColorStop(0.78, "#f3a814");
  outerGrad.addColorStop(1, "#ffd84d");
  ctx.fillStyle = outerGrad;
  ctx.fillRect(0, 0, 256, 256);

  // Recessed burnished-gold inner coin well so the bright Scallop Shell pops clearly at distance!
  const wellGrad = ctx.createRadialGradient(140, 142, 12, 128, 128, 96);
  wellGrad.addColorStop(0, "#d9880a");
  wellGrad.addColorStop(0.7, "#b86b04");
  wellGrad.addColorStop(1, "#945000");
  ctx.fillStyle = wellGrad;
  ctx.beginPath();
  ctx.arc(128, 128, 94, 0, Math.PI * 2);
  ctx.fill();

  // Embossed outer coin rim + gleaming gold inner ring
  ctx.strokeStyle = "#8a4b00";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "#fff9cc";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(128, 128, 96, 0, Math.PI * 2);
  ctx.stroke();

  // Specular diagonal sheen across the coin face
  const sheen = ctx.createLinearGradient(32, 32, 220, 220);
  sheen.addColorStop(0, "rgba(255,255,255,0)");
  sheen.addColorStop(0.46, "rgba(255,255,255,0.28)");
  sheen.addColorStop(0.54, "rgba(255,255,255,0)");
  ctx.fillStyle = sheen;
  ctx.beginPath();
  ctx.arc(128, 128, 94, 0, Math.PI * 2);
  ctx.fill();

  // Center Embossed Scallop Shell (贝壳图案) with 3D shadow & bright pearlescent gold relief!
  const drawShell = (ox: number, oy: number, fill: string | CanvasGradient) => {
    ctx.save();
    ctx.translate(128 + ox, 144 + oy);
    ctx.fillStyle = fill;

    // 7 fan-shaped scallop ribs radiating upward from the shell hinge
    for (let i = -3; i <= 3; i += 1) {
      ctx.save();
      ctx.rotate(i * 0.245);
      const topY = -62 + Math.abs(i) * 5;
      ctx.beginPath();
      ctx.moveTo(0, 32);
      ctx.quadraticCurveTo(-14, -24, -11, topY);
      ctx.arc(0, topY, 11, Math.PI, 0, false);
      ctx.quadraticCurveTo(14, -24, 0, 32);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Scallop hinge base ears
    ctx.beginPath();
    ctx.roundRect(-28, 24, 56, 15, 7);
    ctx.fill();
    ctx.restore();
  };

  const shellGrad = ctx.createLinearGradient(128, 72, 128, 178);
  shellGrad.addColorStop(0, "#ffffff");
  shellGrad.addColorStop(0.55, "#fff4b8");
  shellGrad.addColorStop(1, "#ffd54f");

  drawShell(4, 5, "#6e3900");
  drawShell(0, 0, shellGrad);

  // Crisp rib grooves on the scallop shell
  ctx.save();
  ctx.translate(128, 144);
  ctx.strokeStyle = "#9e5600";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  for (let i = -2; i <= 2; i += 1) {
    ctx.beginPath();
    ctx.moveTo(0, 26);
    ctx.lineTo(Math.sin(i * 0.25) * 56, -Math.cos(i * 0.25) * 56);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeHazardStripeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D unavailable");
  ctx.fillStyle = "#f7f4ed";
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = "#d9322b";
  for (let x = -64; x < 320; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 24, 64);
    ctx.lineTo(x + 56, 0);
    ctx.lineTo(x + 32, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(30,35,42,0.35)";
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 2, 256, 60);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeRampTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D unavailable");
  ctx.fillStyle = "#2b333d";
  ctx.fillRect(0, 0, 128, 256);
  // Diamond-plate metallic tread lines
  ctx.fillStyle = "rgba(255,255,255,0.07)";
  for (let y = 0; y < 256; y += 8) {
    ctx.fillRect(12, y, 104, 2);
  }
  ctx.fillStyle = "#ffd335";
  for (let y = 24; y < 240; y += 56) {
    ctx.beginPath();
    ctx.moveTo(20, y + 28);
    ctx.lineTo(64, y);
    ctx.lineTo(108, y + 28);
    ctx.lineTo(108, y + 44);
    ctx.lineTo(64, y + 16);
    ctx.lineTo(20, y + 44);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillRect(0, 0, 10, 256);
  ctx.fillRect(118, 0, 10, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBoostPadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D unavailable");
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "#00f2fe");
  g.addColorStop(0.5, "#4facfe");
  g.addColorStop(1, "#00e1ff");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 256);
  ctx.fillStyle = "#ffffff";
  for (let y = 22; y < 236; y += 52) {
    ctx.beginPath();
    ctx.moveTo(16, y + 30);
    ctx.lineTo(64, y);
    ctx.lineTo(112, y + 30);
    ctx.lineTo(112, y + 46);
    ctx.lineTo(64, y + 16);
    ctx.lineTo(16, y + 46);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = "#ffe24d";
  ctx.fillRect(0, 0, 9, 256);
  ctx.fillRect(119, 0, 9, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRealisticFacadeTexture(wallHex: string, brickHex: string, trimHex: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D unavailable");

  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle realistic masonry brick courses & mortar lines!
  ctx.fillStyle = brickHex;
  for (let y = 0; y < 182; y += 10) {
    const offset = (y / 10) % 2 === 0 ? 0 : 12;
    for (let x = -12; x < 256; x += 24) {
      ctx.fillRect(x + offset + 1, y + 1, 21, 8);
    }
  }

  // Ground floor rusticated ashlar stone base
  ctx.fillStyle = "#d8cfc2";
  ctx.fillRect(0, 180, 256, 76);
  ctx.strokeStyle = "rgba(80,72,62,0.25)";
  ctx.lineWidth = 2;
  for (let y = 188; y < 256; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  // Carved stone cornices + corner quoins
  ctx.fillStyle = trimHex;
  ctx.fillRect(0, 82, 256, 8);
  ctx.fillRect(0, 174, 256, 9);
  for (let y = 4; y < 174; y += 16) {
    ctx.fillRect(0, y, 10, 11);
    ctx.fillRect(246, y, 10, 11);
  }

  // Detailed arched multi-pane windows with sky reflection & warm interior glow
  for (const wy of [20, 102]) {
    for (const wx of [26, 104, 182]) {
      ctx.fillStyle = "rgba(25, 22, 18, 0.25)";
      ctx.beginPath();
      ctx.roundRect(wx - 3, wy - 2, 56, 55, [18, 18, 4, 4]);
      ctx.fill();

      ctx.fillStyle = trimHex;
      ctx.beginPath();
      ctx.roundRect(wx - 4, wy - 4, 56, 54, [18, 18, 4, 4]);
      ctx.fill();

      const glassGrad = ctx.createLinearGradient(wx, wy, wx + 44, wy + 44);
      glassGrad.addColorStop(0, "#4b7fa8");
      glassGrad.addColorStop(0.45, "#23415c");
      glassGrad.addColorStop(1, "#3d3326");
      ctx.fillStyle = glassGrad;
      ctx.beginPath();
      ctx.roundRect(wx + 2, wy + 2, 44, 42, [14, 14, 2, 2]);
      ctx.fill();

      // Mullion crossbars
      ctx.fillStyle = trimHex;
      ctx.fillRect(wx + 22, wy + 3, 3, 40);
      ctx.fillRect(wx + 3, wy + 23, 42, 3);
    }
  }

  // Warm illuminated bakery/café shopfront & paneled oak door
  ctx.fillStyle = "#5c3d28";
  ctx.fillRect(22, 192, 104, 64);
  const shopGlow = ctx.createLinearGradient(28, 198, 28, 250);
  shopGlow.addColorStop(0, "#ffeaa0");
  shopGlow.addColorStop(1, "#f2a93b");
  ctx.fillStyle = shopGlow;
  ctx.fillRect(28, 198, 92, 52);

  ctx.fillStyle = "#4d2f1c";
  ctx.beginPath();
  ctx.roundRect(156, 190, 62, 66, [16, 16, 0, 0]);
  ctx.fill();
  ctx.strokeStyle = "#caa468";
  ctx.lineWidth = 2;
  ctx.strokeRect(166, 204, 42, 46);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function boxAt(w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}

function makeSoftGlowTexture(innerHex: string, midHex: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D unavailable");
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, innerHex);
  grad.addColorStop(0.38, midHex);
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSunbeamGradientTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D unavailable");
  const vGrad = ctx.createLinearGradient(0, 0, 0, 256);
  vGrad.addColorStop(0, "rgba(255, 246, 190, 0)");
  vGrad.addColorStop(0.22, "rgba(255, 244, 178, 0.95)");
  vGrad.addColorStop(0.68, "rgba(255, 226, 138, 0.55)");
  vGrad.addColorStop(1, "rgba(255, 214, 110, 0)");
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class SubwayTownKit {
  private readonly railMat = new THREE.MeshStandardMaterial({ color: 0xdce5ee, metalness: 0.78, roughness: 0.24 });
  private readonly postMat = new THREE.MeshStandardMaterial({ color: 0x343f4c, metalness: 0.55, roughness: 0.38 });
  private readonly hazardMat = new THREE.MeshStandardMaterial({ map: makeHazardStripeTexture(), roughness: 0.42 });
  private readonly rampMat = new THREE.MeshStandardMaterial({ map: makeRampTexture(), metalness: 0.35, roughness: 0.45 });
  private readonly boostPadMat = new THREE.MeshBasicMaterial({ map: makeBoostPadTexture() });
  private readonly goldGlowTex = makeSoftGlowTexture("rgba(255,250,192,0.95)", "rgba(255,198,48,0.42)");
  private readonly cyanGlowTex = makeSoftGlowTexture("rgba(210,255,255,0.95)", "rgba(56,225,255,0.42)");
  private readonly pinkGlowTex = makeSoftGlowTexture("rgba(255,232,246,0.95)", "rgba(255,108,184,0.45)");
  private readonly sunbeamMat = new THREE.MeshBasicMaterial({
    map: makeSunbeamGradientTexture(),
    color: 0xffdf72,
    transparent: true,
    opacity: 0.052,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  private readonly windowGlassMat = new THREE.MeshStandardMaterial({
    color: 0x1a334d,
    metalness: 0.78,
    roughness: 0.12,
  });
  private readonly headlightMat = new THREE.MeshBasicMaterial({ color: 0xfff8c8 });
  private readonly headlightBeamMat = new THREE.MeshBasicMaterial({
    color: 0xfff3b0,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  private readonly contactShadowMat = new THREE.MeshBasicMaterial({
    color: 0x121b28,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  private readonly brickMat = new THREE.MeshLambertMaterial({ color: 0x9e523b });
  private readonly stoneTrimMat = new THREE.MeshLambertMaterial({ color: 0xe5dccb });
  private readonly treeCrownMat = new THREE.MeshLambertMaterial({ color: 0x459e48 });
  private readonly trunkMat = new THREE.MeshLambertMaterial({ color: 0x5c3c24 });

  // Glossy metallic gold embossed Shell-Coin + 1-draw-call instanced golden light halo!
  readonly coinGoldMat: THREE.MeshStandardMaterial;
  readonly coinEdgeMat: THREE.MeshStandardMaterial;
  readonly coinMergedGeo: THREE.BufferGeometry;
  readonly coinGlowGeo = new THREE.PlaneGeometry(1.92, 1.92);
  readonly coinGlowMat: THREE.MeshBasicMaterial;

  private readonly facadeMaterials: THREE.MeshLambertMaterial[];
  private readonly roofMaterials: THREE.MeshLambertMaterial[];
  private readonly trainBodyMats: Record<TrainTheme, THREE.MeshStandardMaterial>;
  private readonly trainStripeMats: Record<TrainTheme, THREE.MeshStandardMaterial>;
  private readonly trainRoofMat = new THREE.MeshStandardMaterial({ color: 0xd8e0e8, metalness: 0.35, roughness: 0.38 });

  private readonly lowBarrierPostsGeo: THREE.BufferGeometry;
  private readonly lowBarrierBoardGeo: THREE.BufferGeometry;
  private readonly highBarrierPostsGeo: THREE.BufferGeometry;
  private readonly highBarrierBoardGeo: THREE.BufferGeometry;

  constructor() {
    const shellTex = makeShellCoinTexture();
    this.coinGoldMat = new THREE.MeshStandardMaterial({
      map: shellTex,
      color: 0xffffff,
      emissive: 0x8f5200,
      emissiveIntensity: 0.25,
      metalness: 0.72,
      roughness: 0.15,
    });
    this.coinEdgeMat = new THREE.MeshStandardMaterial({
      color: 0xffcf2e,
      emissive: 0x995800,
      emissiveIntensity: 0.28,
      metalness: 0.82,
      roughness: 0.14,
    });
    this.coinGlowMat = new THREE.MeshBasicMaterial({
      map: this.goldGlowTex,
      color: 0xffe46b,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const palettes: Array<[string, string, string]> = [
      ["#d99b56", "#c78642", "#f5ede0"],
      ["#7fa7c4", "#6c95b3", "#f4f7fa"],
      ["#c96d55", "#b55a43", "#f7eee4"],
      ["#84ad8c", "#719c7a", "#f2f7f2"],
      ["#d4b062", "#c29c4e", "#faf4e6"],
    ];
    this.facadeMaterials = palettes.map(
      ([wall, brick, trim]) => new THREE.MeshLambertMaterial({ map: makeRealisticFacadeTexture(wall, brick, trim) }),
    );
    this.roofMaterials = [0x8c3b32, 0x34566e, 0x7a4a2e, 0x3b5e4c].map(
      (color) => new THREE.MeshLambertMaterial({ color }),
    );
    this.trainBodyMats = {
      blue: new THREE.MeshStandardMaterial({ color: 0x225eb8, metalness: 0.42, roughness: 0.22 }),
      red: new THREE.MeshStandardMaterial({ color: 0xc4322b, metalness: 0.42, roughness: 0.22 }),
      teal: new THREE.MeshStandardMaterial({ color: 0x1d827c, metalness: 0.42, roughness: 0.22 }),
    };
    this.trainStripeMats = {
      blue: new THREE.MeshStandardMaterial({ color: 0xf7d354, metalness: 0.25, roughness: 0.3 }),
      red: new THREE.MeshStandardMaterial({ color: 0xf5efe2, metalness: 0.25, roughness: 0.3 }),
      teal: new THREE.MeshStandardMaterial({ color: 0xffce47, metalness: 0.25, roughness: 0.3 }),
    };

    this.lowBarrierPostsGeo = mergeGeometries([
      boxAt(0.14, 1.05, 0.14, -0.82, 0.52, 0),
      boxAt(0.28, 0.1, 0.52, -0.82, 0.05, 0),
      boxAt(0.14, 1.05, 0.14, 0.82, 0.52, 0),
      boxAt(0.28, 0.1, 0.52, 0.82, 0.05, 0),
    ]);
    this.lowBarrierBoardGeo = boxAt(2.15, 0.52, 0.2, 0, 0.78, 0);

    this.highBarrierPostsGeo = mergeGeometries([
      boxAt(0.16, 2.65, 0.16, -0.96, 1.32, 0),
      boxAt(0.16, 2.65, 0.16, 0.96, 1.32, 0),
    ]);
    this.highBarrierBoardGeo = boxAt(2.26, 1.02, 0.22, 0, 2.02, 0);

    // Smooth 32-segment glossy golden Shell-Coin cylinder with upright planar cap UVs on both faces!
    const coinRadius = 0.58;
    const coinCyl = new THREE.CylinderGeometry(coinRadius, coinRadius, 0.17, 32);
    coinCyl.rotateX(Math.PI / 2);
    const posAttr = coinCyl.getAttribute("position");
    const normAttr = coinCyl.getAttribute("normal");
    const uvAttr = coinCyl.getAttribute("uv");
    for (let i = 0; i < posAttr.count; i += 1) {
      const nz = normAttr.getZ(i);
      if (Math.abs(nz) > 0.7) {
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        const u = (nz > 0 ? vx : -vx) / (coinRadius * 2) + 0.5;
        const v = vy / (coinRadius * 2) + 0.5;
        uvAttr.setXY(i, u, v);
      }
    }
    uvAttr.needsUpdate = true;
    this.coinMergedGeo = coinCyl;
  }

  createSkyDome(): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x2878c8) },
        horizonColor: { value: new THREE.Color(0xdbeeff) },
        sunColor: { value: new THREE.Color(0xfff0b5) },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 sunColor;
        uniform float uTime;
        varying vec3 vWorldPos;
        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                     mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        void main() {
          vec3 d = normalize(vWorldPos);
          float h = smoothstep(-0.04, 0.66, d.y);
          vec3 col = mix(horizonColor, topColor, h);

          if (d.y > 0.02) {
            vec2 uv = d.xz / (d.y + 0.28) * 2.1 + vec2(uTime * 0.018, 0.0);
            float n = noise(uv) * 0.6 + noise(uv * 2.3) * 0.3 + noise(uv * 4.8) * 0.1;
            float cloud = smoothstep(0.48, 0.78, n) * smoothstep(0.02, 0.18, d.y) * smoothstep(0.75, 0.25, d.y);
            col = mix(col, vec3(0.99, 0.99, 0.98), cloud * 0.56);
          }

          // Warm Tyndall sunburst rays + solar corona (matches reference video lighting!)
          vec3 sunDir = normalize(vec3(-0.34, 0.48, -0.81));
          float sd = max(dot(d, sunDir), 0.0);
          float rayAngle = atan(d.y - sunDir.y, d.x - sunDir.x);
          float sunRays = pow(sd, 4.0) * (0.5 + 0.5 * sin(rayAngle * 11.0 + uTime * 0.28)) * 0.22;
          col += sunColor * (pow(sd, 9.0) * 0.28 + sunRays * 0.8 + pow(sd, 96.0) * 0.85);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(220, 32, 18), material);
    sky.renderOrder = -10;
    return sky;
  }

  createSunbeamShaft(): THREE.Mesh {
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 5.6, 36, 10, 1, true), this.sunbeamMat);
    beam.rotation.z = -0.35;
    beam.rotation.x = 0.14;
    beam.position.y = 10.2;
    return beam;
  }

  createStaticRailwayCorridor(laneWidth: number, maxAnisotropy: number): {
    group: THREE.Group;
    groundTexture: THREE.CanvasTexture;
    tileRepeatLength: number;
  } {
    const group = new THREE.Group();
    const totalWidth = 24;
    const totalLength = 156;
    const tileRepeatLength = 8;

    const groundTexture = makeRailwayCorridorTexture(laneWidth, totalWidth);
    groundTexture.anisotropy = maxAnisotropy;
    groundTexture.repeat.set(1, totalLength / tileRepeatLength);

    const groundPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(totalWidth, totalLength),
      new THREE.MeshLambertMaterial({ map: groundTexture }),
    );
    groundPlane.rotation.x = -Math.PI / 2;
    groundPlane.position.set(0, 0, -totalLength / 2 + 16);
    groundPlane.receiveShadow = true;
    group.add(groundPlane);

    const railGeos: THREE.BufferGeometry[] = [];
    for (const lane of [-1, 0, 1]) {
      for (const rx of [-0.62, 0.62]) {
        railGeos.push(boxAt(0.10, 0.13, totalLength, lane * laneWidth + rx, 0.065, -totalLength / 2 + 16));
      }
    }
    const mergedRails = new THREE.Mesh(mergeGeometries(railGeos), this.railMat);
    group.add(mergedRails);

    return { group, groundTexture, tileRepeatLength };
  }

  createTownBlock(seed: number, side: -1 | 1): THREE.Group {
    const group = new THREE.Group();
    const width = 5.5;
    const depth = 7.5 + (seed % 3) * 1.0;
    const height = 7.2 + (seed % 4) * 1.7;

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, depth),
      this.facadeMaterials[seed % this.facadeMaterials.length],
    );
    body.position.y = height / 2;
    body.castShadow = side < 0;
    group.add(body);

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(width * 0.78, 2.0, 4),
      this.roofMaterials[seed % this.roofMaterials.length],
    );
    roof.position.y = height + 1.0;
    roof.rotation.y = Math.PI / 4;
    group.add(roof);

    const awning = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.2, depth * 0.66), this.hazardMat);
    awning.position.set(-side * (width / 2 + 0.36), 2.25, 0);
    awning.rotation.z = side * 0.24;
    group.add(awning);

    if (seed % 2 === 0) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.09, 3.6, 8), this.postMat);
      pole.position.set(-side * (width / 2 + 1.35), 1.8, depth * 0.3);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), this.headlightMat);
      lamp.position.set(pole.position.x, 3.7, pole.position.z);
      const lampGlow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.goldGlowTex,
          color: 0xffe484,
          transparent: true,
          opacity: 0.68,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      lampGlow.position.set(pole.position.x, 3.7, pole.position.z);
      lampGlow.scale.set(2.35, 2.35, 1);
      group.add(pole, lamp, lampGlow);
    } else {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 1.5, 6), this.trunkMat);
      trunk.position.set(-side * (width / 2 + 1.45), 0.75, -depth * 0.25);
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(1.02, 1), this.treeCrownMat);
      crown.position.set(trunk.position.x, 2.15, trunk.position.z);
      crown.castShadow = true;
      group.add(trunk, crown);
    }

    return group;
  }

  createOverpassArch(laneWidth: number): THREE.Group {
    const group = new THREE.Group();
    const span = laneWidth * 3 + 2.6;
    const brickGeo = mergeGeometries([
      boxAt(1.55, 6.3, 3.5, -(span / 2 + 0.55), 3.15, 0),
      boxAt(1.55, 6.3, 3.5, span / 2 + 0.55, 3.15, 0),
      boxAt(span + 2.7, 1.65, 3.6, 0, 6.55, 0),
    ]);
    const brickMesh = new THREE.Mesh(brickGeo, this.brickMat);
    brickMesh.castShadow = true;
    group.add(brickMesh);
    group.add(new THREE.Mesh(boxAt(span + 2.9, 0.34, 3.75, 0, 5.62, 0), this.stoneTrimMat));
    return group;
  }

  createFinishStationArch(laneWidth: number): THREE.Group {
    const group = new THREE.Group();
    const span = laneWidth * 3 + 2.4;
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xffc636, metalness: 0.65, roughness: 0.22 });
    const royalMat = new THREE.MeshStandardMaterial({ color: 0x26529c, metalness: 0.35, roughness: 0.35 });

    for (const side of [-1, 1]) {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.78, 6.8, 12), royalMat);
      tower.position.set(side * (span / 2), 3.4, 0);
      group.add(tower);
    }
    group.add(new THREE.Mesh(boxAt(span + 1.2, 1.35, 0.55, 0, 6.2, 0), goldMat));
    return group;
  }

  createLowBarrier(): THREE.Group {
    const group = new THREE.Group();
    group.add(new THREE.Mesh(this.lowBarrierPostsGeo, this.postMat));
    group.add(new THREE.Mesh(this.lowBarrierBoardGeo, this.hazardMat));
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.78), this.contactShadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    group.add(shadow);
    return group;
  }

  createHighBarrier(): THREE.Group {
    const group = new THREE.Group();
    group.add(new THREE.Mesh(this.highBarrierPostsGeo, this.postMat));
    group.add(new THREE.Mesh(this.highBarrierBoardGeo, this.hazardMat));
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.78), this.contactShadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    group.add(shadow);
    return group;
  }

  createBoostPad(): THREE.Group {
    const group = new THREE.Group();
    const pad = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.1, 4.2), this.boostPadMat);
    pad.position.y = 0.08;
    group.add(pad);

    // Towering Neon Holographic Boost Gate (matches reference video 00:03 & 00:16!)
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.26, 0.15, 0),
      new THREE.Vector3(-1.18, 2.55, 0),
      new THREE.Vector3(0, 3.65, 0),
      new THREE.Vector3(1.18, 2.55, 0),
      new THREE.Vector3(1.26, 0.15, 0),
    ]);
    const outerArch = new THREE.Mesh(
      new THREE.TubeGeometry(archCurve, 18, 0.14, 8, false),
      new THREE.MeshBasicMaterial({ color: 0x56f4ff }),
    );
    const innerArch = new THREE.Mesh(
      new THREE.TubeGeometry(archCurve, 16, 0.075, 8, false),
      new THREE.MeshBasicMaterial({ color: 0xfff37d }),
    );
    innerArch.scale.set(0.88, 0.9, 1);
    group.add(outerArch, innerArch);

    const gateGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.cyanGlowTex,
        color: 0x62f4ff,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    gateGlow.position.set(0, 2.15, 0);
    gateGlow.scale.set(4.8, 4.6, 1);
    group.add(gateGlow);

    return group;
  }

  createSkyLaunchPad(): THREE.Group {
    const group = new THREE.Group();

    // Glowing hydraulic spring base + golden energy ring + floating 3D upward launch arrow (matches video 00:01 & 00:08!)
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.12, 0.24, 20),
      new THREE.MeshStandardMaterial({
        color: 0xff4fa2,
        emissive: 0xc21d68,
        emissiveIntensity: 0.55,
        metalness: 0.35,
        roughness: 0.25,
      }),
    );
    base.position.y = 0.14;
    group.add(base);

    const goldRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.86, 0.09, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xffe65c }),
    );
    goldRing.rotation.x = Math.PI / 2;
    goldRing.position.y = 0.28;
    group.add(goldRing);

    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.52, 0.065, 8, 20),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    innerRing.rotation.x = Math.PI / 2;
    innerRing.position.y = 0.35;
    group.add(innerRing);

    // Floating 3D Golden Upward Arrow above the Sky-Launch Pad!
    const arrowGeo = mergeGeometries([
      boxAt(0.28, 0.72, 0.14, 0, 1.38, 0),
      (() => {
        const cone = new THREE.ConeGeometry(0.52, 0.62, 4);
        cone.rotateY(Math.PI / 4);
        cone.scale(1, 1, 0.32);
        cone.translate(0, 1.98, 0);
        return cone;
      })(),
    ]);
    const arrowMesh = new THREE.Mesh(arrowGeo, new THREE.MeshBasicMaterial({ color: 0xffe85e }));
    arrowMesh.name = "sky-arrow";
    group.add(arrowMesh);

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.pinkGlowTex,
        color: 0xff9ad5,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    halo.position.set(0, 1.25, 0);
    halo.scale.set(3.8, 3.8, 1);
    group.add(halo);

    return group;
  }

  createTrainCar(theme: TrainTheme, withRamp: boolean): THREE.Group {
    const group = new THREE.Group();
    const frontZ = TRAIN_BODY_LENGTH / 2;

    // 1. Metallic streamlined hull + lower dark undercarriage skirt
    const hull = new THREE.Mesh(
      boxAt(2.24, TRAIN_ROOF_HEIGHT - 0.34, TRAIN_BODY_LENGTH, 0, (TRAIN_ROOF_HEIGHT - 0.34) / 2 + 0.28, 0),
      this.trainBodyMats[theme],
    );
    hull.castShadow = true;
    hull.receiveShadow = true;
    group.add(hull);
    group.add(new THREE.Mesh(boxAt(2.08, 0.26, TRAIN_BODY_LENGTH - 0.4, 0, 0.16, 0), this.postMat));

    // 2. Corrugated metallic roof + AC HVAC pods (merged!)
    const roofGeo = mergeGeometries([
      boxAt(2.14, 0.12, TRAIN_BODY_LENGTH - 0.2, 0, TRAIN_ROOF_HEIGHT - 0.06, 0),
      boxAt(1.25, 0.14, 2.2, 0, TRAIN_ROOF_HEIGHT + 0.04, -3.2),
      boxAt(1.25, 0.14, 2.2, 0, TRAIN_ROOF_HEIGHT + 0.04, 2.8),
    ]);
    const roofMesh = new THREE.Mesh(roofGeo, this.trainRoofMat);
    roofMesh.receiveShadow = true;
    group.add(roofMesh);

    // 3. Livery accent belt
    group.add(new THREE.Mesh(boxAt(2.27, 0.26, TRAIN_BODY_LENGTH + 0.02, 0, 1.14, 0), this.trainStripeMats[theme]));

    // 4. Reflective glass windows + front windshield (merged!)
    const winGeos: THREE.BufferGeometry[] = [boxAt(1.88, 0.80, 0.08, 0, 1.86, frontZ + 0.02)];
    for (let wz = -4.6; wz <= 4.6; wz += 2.3) {
      winGeos.push(boxAt(2.28, 0.68, 1.55, 0, 1.84, wz));
    }
    group.add(new THREE.Mesh(mergeGeometries(winGeos), this.windowGlassMat));

    // 5. Twin glowing headlights + subtle volumetric light cones!
    const hlGeo = mergeGeometries([
      boxAt(0.34, 0.22, 0.08, -0.68, 0.74, frontZ + 0.03),
      boxAt(0.34, 0.22, 0.08, 0.68, 0.74, frontZ + 0.03),
    ]);
    group.add(new THREE.Mesh(hlGeo, this.headlightMat));

    if (!withRamp) {
      const cone = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 4.2), this.headlightBeamMat);
      cone.rotation.x = -Math.PI / 2;
      cone.position.set(0, 0.04, frontZ + 2.1);
      group.add(cone);
    }

    // Contact shadow
    const shadowLen = TRAIN_BODY_LENGTH + (withRamp ? TRAIN_RAMP_LENGTH : 0.8);
    const shadowZ = withRamp ? TRAIN_RAMP_LENGTH / 2 : 0;
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, shadowLen), this.contactShadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0, 0.025, shadowZ);
    group.add(shadow);

    if (withRamp) {
      const rampHyp = Math.hypot(TRAIN_RAMP_LENGTH, TRAIN_ROOF_HEIGHT);
      const rampAngle = Math.atan2(TRAIN_ROOF_HEIGHT, TRAIN_RAMP_LENGTH);
      const rampDeck = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.16, rampHyp), this.rampMat);
      rampDeck.position.set(0, TRAIN_ROOF_HEIGHT / 2, frontZ + TRAIN_RAMP_LENGTH / 2);
      rampDeck.rotation.x = rampAngle;
      rampDeck.receiveShadow = true;
      group.add(rampDeck);
    }

    return group;
  }
}
