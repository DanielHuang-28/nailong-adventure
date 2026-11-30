export interface ComboFeverConfig {
  comboDecaySeconds: number;
  feverDurationSeconds: number;
  turboDurationSeconds: number;
  coinEnergy: number;
  nearMissEnergy: number;
  boostPadEnergy: number;
}

export interface ComboFeverSnapshot {
  combo: number;
  maxCombo: number;
  score: number;
  feverEnergy: number;
  feverActive: boolean;
  feverRemaining: number;
  feverProgress: number;
  turboRemaining: number;
  turboActive: boolean;
  speedMultiplier: number;
  magnetActive: boolean;
}

export const DEFAULT_COMBO_FEVER_CONFIG: ComboFeverConfig = {
  comboDecaySeconds: 3.8,
  feverDurationSeconds: 5.5,
  turboDurationSeconds: 2.3,
  coinEnergy: 13.5,
  nearMissEnergy: 22,
  boostPadEnergy: 36,
};

export class ComboFeverTracker {
  private combo = 0;
  private maxCombo = 0;
  private comboTimer = 0;
  private score = 0;
  private feverEnergy = 0;
  private feverRemaining = 0;
  private turboRemaining = 0;

  constructor(private readonly config: ComboFeverConfig = DEFAULT_COMBO_FEVER_CONFIG) {}

  reset(): void {
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.score = 0;
    this.feverEnergy = 0;
    this.feverRemaining = 0;
    this.turboRemaining = 0;
  }

  addDistanceScore(deltaMeters: number): void {
    if (deltaMeters <= 0) return;
    const bonus = this.feverRemaining > 0 ? 2 : 1;
    this.score += deltaMeters * 3 * bonus;
  }

  collectCoin(): { points: number; combo: number; triggeredFever: boolean } {
    this.incrementCombo();
    const multiplier = Math.min(5, 1 + Math.floor(this.combo / 4));
    const points = 50 * multiplier * (this.feverRemaining > 0 ? 2 : 1);
    this.score += points;
    const triggeredFever = this.addEnergy(this.config.coinEnergy);
    return { points, combo: this.combo, triggeredFever };
  }

  triggerNearMiss(): { points: number; combo: number; triggeredFever: boolean } {
    this.incrementCombo();
    const points = 90 + Math.min(160, this.combo * 15);
    this.score += points;
    const triggeredFever = this.addEnergy(this.config.nearMissEnergy);
    return { points, combo: this.combo, triggeredFever };
  }

  triggerBoostPad(): { points: number; triggeredFever: boolean } {
    this.incrementCombo();
    const points = 120;
    this.score += points;
    this.turboRemaining = Math.max(this.turboRemaining, this.config.turboDurationSeconds);
    const triggeredFever = this.addEnergy(this.config.boostPadEnergy);
    return { points, triggeredFever };
  }

  triggerObstacleSmash(): { points: number; combo: number } {
    this.incrementCombo();
    const points = 150;
    this.score += points;
    return { points, combo: this.combo };
  }

  onHit(): void {
    this.combo = 0;
    this.comboTimer = 0;
    this.turboRemaining = 0;
    if (this.feverRemaining <= 0) {
      this.feverEnergy = Math.max(0, this.feverEnergy - 22);
    }
  }

  update(stepSeconds: number): void {
    if (stepSeconds <= 0) return;
    if (this.turboRemaining > 0) {
      this.turboRemaining = Math.max(0, this.turboRemaining - stepSeconds);
    }
    if (this.feverRemaining > 0) {
      this.feverRemaining = Math.max(0, this.feverRemaining - stepSeconds);
      this.feverEnergy = (this.feverRemaining / this.config.feverDurationSeconds) * 100;
      if (this.feverRemaining === 0) {
        this.feverEnergy = 0;
      }
    } else if (this.combo > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - stepSeconds);
      if (this.comboTimer === 0) {
        this.combo = 0;
      }
    }
  }

  snapshot(): ComboFeverSnapshot {
    const feverActive = this.feverRemaining > 0;
    const turboActive = this.turboRemaining > 0;
    const speedMultiplier = feverActive && turboActive
      ? 1.44
      : feverActive
        ? 1.32
        : turboActive
          ? 1.28
          : 1 + Math.min(0.12, this.combo * 0.008);
    return {
      combo: this.combo,
      maxCombo: this.maxCombo,
      score: Math.round(this.score),
      feverEnergy: Math.min(100, Math.max(0, this.feverEnergy)),
      feverActive,
      feverRemaining: this.feverRemaining,
      feverProgress: feverActive
        ? this.feverRemaining / this.config.feverDurationSeconds
        : Math.min(1, this.feverEnergy / 100),
      turboRemaining: this.turboRemaining,
      turboActive,
      speedMultiplier,
      magnetActive: feverActive || turboActive,
    };
  }

  private incrementCombo(): void {
    this.combo += 1;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.comboTimer = this.config.comboDecaySeconds;
  }

  private addEnergy(amount: number): boolean {
    if (this.feverRemaining > 0) return false;
    this.feverEnergy = Math.min(100, this.feverEnergy + amount);
    if (this.feverEnergy >= 100) {
      this.feverRemaining = this.config.feverDurationSeconds;
      this.comboTimer = this.config.comboDecaySeconds;
      return true;
    }
    return false;
  }
}
