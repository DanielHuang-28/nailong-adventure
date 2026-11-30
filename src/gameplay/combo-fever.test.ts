import { describe, expect, it } from "vitest";
import { ComboFeverTracker } from "./combo-fever";

describe("ComboFeverTracker", () => {
  it("builds combo, multiplies coin score, and decays when idle", () => {
    const tracker = new ComboFeverTracker();
    const first = tracker.collectCoin();
    expect(first.combo).toBe(1);
    expect(first.points).toBe(50);

    for (let i = 0; i < 4; i += 1) tracker.collectCoin();
    expect(tracker.snapshot().combo).toBe(5);
    expect(tracker.snapshot().maxCombo).toBe(5);

    tracker.update(4.0);
    expect(tracker.snapshot().combo).toBe(0);
    expect(tracker.snapshot().maxCombo).toBe(5);
  });

  it("triggers fever mode at full energy and grants magnet + speed boost", () => {
    const tracker = new ComboFeverTracker();
    let triggered = false;
    for (let i = 0; i < 12; i += 1) {
      if (tracker.collectCoin().triggeredFever) triggered = true;
    }
    expect(triggered).toBe(true);
    const active = tracker.snapshot();
    expect(active.feverActive).toBe(true);
    expect(active.magnetActive).toBe(true);
    expect(active.speedMultiplier).toBeGreaterThan(1.25);

    tracker.update(6.0);
    expect(tracker.snapshot().feverActive).toBe(false);
    expect(tracker.snapshot().feverEnergy).toBe(0);
  });

  it("activates turbo speed on boost pads and resets combo on hit", () => {
    const tracker = new ComboFeverTracker();
    tracker.triggerBoostPad();
    expect(tracker.snapshot().turboActive).toBe(true);
    expect(tracker.snapshot().speedMultiplier).toBeGreaterThan(1.2);

    tracker.onHit();
    expect(tracker.snapshot().combo).toBe(0);
    expect(tracker.snapshot().turboActive).toBe(false);
  });
});
