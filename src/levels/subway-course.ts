import type { TrainTheme } from "../worlds/subway-town-kit";

export type Lane = -1 | 0 | 1;

export interface BarrierSpec {
  atMeters: number;
  lane: Lane;
  kind: "low" | "high";
}

export interface TrainSpec {
  centerMeters: number;
  lane: Lane;
  theme: TrainTheme;
  withRamp: boolean;
  movingSpeed?: number;
}

export interface CoinArcSpec {
  startMeters: number;
  count: number;
  spacingMeters: number;
  lane: Lane;
  mode: "ground" | "jump" | "roof" | "ramp" | "sky";
}

export interface StageDefinition {
  stage: 1 | 2 | 3 | 4;
  title: string;
  subtitle: string;
  lengthMeters: number;
  baseSpeed: number;
  targetCoins: number;
  barriers: BarrierSpec[];
  trains: TrainSpec[];
  coinTrails: CoinArcSpec[];
  boostPads: Array<{ atMeters: number; lane: Lane }>;
  skyPads: Array<{ atMeters: number; lane: Lane }>;
}

function buildStageCourse(stage: 1 | 2 | 3 | 4): StageDefinition {
  const configs: Record<1 | 2 | 3 | 4, { title: string; subtitle: string; length: number; speed: number; targetCoins: number }> = {
    1: { title: "阳光始发站", subtitle: "踩上飞天弹射台直冲云霄，顺高空虹道收集贝壳星币！", length: 540, speed: 20.0, targetCoins: 28 },
    2: { title: "童话钟楼街", subtitle: "穿梭霓虹加速门与列车顶，开启星焰暴走追上洞洞幺！", length: 620, speed: 22.0, targetCoins: 35 },
    3: { title: "疾风拱桥线", subtitle: "迎着丁达尔阳光飞跃特快列车，灵活换轨闪避！", length: 700, speed: 23.8, targetCoins: 42 },
    4: { title: "皇家终点站", subtitle: "全速飞天冲向金色终点拱门，拿下三星满贯！", length: 780, speed: 25.5, targetCoins: 48 },
  };
  const cfg = configs[stage];

  const barriers: BarrierSpec[] = [];
  const trains: TrainSpec[] = [];
  const coinTrails: CoinArcSpec[] = [];
  const skyPads: Array<{ atMeters: number; lane: Lane }> = [];

  // Hand-authored opening sequence (0m - 178m) featuring an IMMEDIATE early Sky-Launch ("飞天效果") & Neon Boost Gate!
  coinTrails.push({ startMeters: 14, count: 5, spacingMeters: 3.0, lane: 0, mode: "ground" });

  // 1st Signature Sky-Launch Pad right at 44m in center lane -> launches Nailong high above the tracks through a 9-coin Sky Arc!
  skyPads.push({ atMeters: 44, lane: 0 });
  coinTrails.push({ startMeters: 48, count: 9, spacingMeters: 3.4, lane: 0, mode: "sky" });
  barriers.push({ atMeters: 56, lane: -1, kind: "low" });
  barriers.push({ atMeters: 66, lane: 0, kind: "high" });

  // Neon Holographic Boost Gate at 88m leading straight onto the Ramp Train!
  trains.push({ centerMeters: 112, lane: 0, theme: "blue", withRamp: true });
  coinTrails.push({ startMeters: 99, count: 3, spacingMeters: 2.6, lane: 0, mode: "ramp" });
  coinTrails.push({ startMeters: 107, count: 5, spacingMeters: 2.6, lane: 0, mode: "roof" });

  trains.push({ centerMeters: 130, lane: 1, theme: "red", withRamp: false });
  coinTrails.push({ startMeters: 124, count: 5, spacingMeters: 2.6, lane: 1, mode: "roof" });

  // 2nd Sky-Launch Pad on right lane at 150m soaring over twin barriers!
  skyPads.push({ atMeters: 150, lane: 1 });
  coinTrails.push({ startMeters: 154, count: 8, spacingMeters: 3.4, lane: 1, mode: "sky" });
  barriers.push({ atMeters: 162, lane: 0, kind: "low" });
  barriers.push({ atMeters: 162, lane: -1, kind: "high" });

  // Rhythmic Subway-Surfers + Sky-Flight patterns from 190m up to finish!
  const themes: TrainTheme[] = ["blue", "red", "teal"];
  const lanes: Lane[] = [-1, 0, 1];
  let cursor = 192;
  let patternIdx = stage;

  while (cursor < cfg.length - 46) {
    const kind = patternIdx % 4;
    const primaryLane = lanes[patternIdx % 3];
    const altLane = lanes[(patternIdx + 1) % 3];
    const thirdLane = lanes[(patternIdx + 2) % 3];

    if (kind === 0) {
      trains.push({ centerMeters: cursor + 12, lane: primaryLane, theme: themes[patternIdx % 3], withRamp: true });
      trains.push({ centerMeters: cursor + 31, lane: primaryLane, theme: themes[(patternIdx + 1) % 3], withRamp: false });
      barriers.push({ atMeters: cursor + 14, lane: altLane, kind: "low" });
      coinTrails.push({ startMeters: cursor - 1, count: 3, spacingMeters: 2.5, lane: primaryLane, mode: "ramp" });
      coinTrails.push({ startMeters: cursor + 7, count: 8, spacingMeters: 3.1, lane: primaryLane, mode: "roof" });
      cursor += 48;
    } else if (kind === 1) {
      // Sky-Launch Pad soaring high above trains & barriers!
      skyPads.push({ atMeters: cursor, lane: primaryLane });
      coinTrails.push({ startMeters: cursor + 4, count: 9, spacingMeters: 3.4, lane: primaryLane, mode: "sky" });
      trains.push({ centerMeters: cursor + 18, lane: primaryLane, theme: "teal", withRamp: false });
      barriers.push({ atMeters: cursor + 16, lane: altLane, kind: "high" });
      barriers.push({ atMeters: cursor + 24, lane: thirdLane, kind: "low" });
      cursor += 44;
    } else if (kind === 2) {
      const moving = stage >= 2 ? 9 + stage * 2 : 0;
      trains.push({ centerMeters: cursor + 14, lane: primaryLane, theme: "red", withRamp: false, movingSpeed: moving });
      trains.push({ centerMeters: cursor + 16, lane: altLane, theme: "teal", withRamp: true });
      coinTrails.push({ startMeters: cursor + 4, count: 6, spacingMeters: 3.0, lane: thirdLane, mode: "ground" });
      coinTrails.push({ startMeters: cursor + 11, count: 4, spacingMeters: 2.6, lane: altLane, mode: "roof" });
      cursor += 42;
    } else {
      barriers.push({ atMeters: cursor, lane: -1, kind: "low" });
      barriers.push({ atMeters: cursor, lane: 0, kind: "high" });
      trains.push({ centerMeters: cursor + 10, lane: 1, theme: "blue", withRamp: true });
      coinTrails.push({ startMeters: cursor - 3, count: 3, spacingMeters: 2.5, lane: 1, mode: "ramp" });
      coinTrails.push({ startMeters: cursor + 5, count: 5, spacingMeters: 2.6, lane: 1, mode: "roof" });
      cursor += 38;
    }
    patternIdx += 1;
  }

  // Victory sprint coin line into Finish Station Arch
  coinTrails.push({ startMeters: cfg.length - 28, count: 7, spacingMeters: 3.0, lane: 0, mode: "ground" });

  const boostPads: Array<{ atMeters: number; lane: Lane }> = [
    { atMeters: 88, lane: 0 },
    { atMeters: 202, lane: 0 },
    { atMeters: 332, lane: -1 },
    { atMeters: 458, lane: 0 },
  ];
  if (cfg.length > 580) boostPads.push({ atMeters: 560, lane: 1 });
  if (cfg.length > 660) boostPads.push({ atMeters: 658, lane: 0 });

  return {
    stage,
    title: cfg.title,
    subtitle: cfg.subtitle,
    lengthMeters: cfg.length,
    baseSpeed: cfg.speed,
    targetCoins: cfg.targetCoins,
    barriers,
    trains,
    coinTrails,
    boostPads,
    skyPads,
  };
}

export const SUBWAY_STAGES: Record<1 | 2 | 3 | 4, StageDefinition> = {
  1: buildStageCourse(1),
  2: buildStageCourse(2),
  3: buildStageCourse(3),
  4: buildStageCourse(4),
};
