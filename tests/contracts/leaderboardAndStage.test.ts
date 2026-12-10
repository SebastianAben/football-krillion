import { describe, expect, it } from "vitest";
import { RANKED_DIVISIONS } from "@/contracts/leaderboard";
import {
  DEFAULT_STAGE_VIEWPORT_CONFIG,
  INITIAL_STAGE_STATE,
} from "@/contracts/stage";
import { computeUtcWeeklyResetWindow } from "@/repositories/local/localLeaderboardRepository";

describe("leaderboard & stage contracts", () => {
  it("orders all 6 ranked divisions from Sunday League to Krillion Legend", () => {
    expect(RANKED_DIVISIONS.map((d) => d.id)).toEqual([
      "sunday_league",
      "amateur",
      "semi_pro",
      "pro",
      "world_class",
      "krillion_legend",
    ]);

    for (let i = 1; i < RANKED_DIVISIONS.length; i += 1) {
      expect(RANKED_DIVISIONS[i]!.minRating).toBeGreaterThan(
        RANKED_DIVISIONS[i - 1]!.minRating
      );
    }
  });

  it("anchors weekly ranked reset window strictly to Monday 00:00 UTC", () => {
    // Thursday 2026-12-10 14:30:00Z -> Monday 2026-12-07 00:00:00Z to Monday 2026-12-14 00:00:00Z
    const window = computeUtcWeeklyResetWindow(
      new Date("2026-12-10T14:30:00.000Z")
    );
    expect(window.startsAtUtcIso).toBe("2026-12-07T00:00:00.000Z");
    expect(window.endsAtUtcIso).toBe("2026-12-14T00:00:00.000Z");
    expect(window.resetDayUtc).toBe("monday");
    expect(window.resetHourUtc).toBe(0);
    expect(window.weekId).toBe("2026-W50");
  });

  it("locks PixiJS v8 viewport defaults to crisp 640x360 nearest-neighbor 60 FPS config", () => {
    expect(DEFAULT_STAGE_VIEWPORT_CONFIG.logicalWidth).toBe(640);
    expect(DEFAULT_STAGE_VIEWPORT_CONFIG.logicalHeight).toBe(360);
    expect(DEFAULT_STAGE_VIEWPORT_CONFIG.pixelScaleMode).toBe("nearest");
    expect(DEFAULT_STAGE_VIEWPORT_CONFIG.targetFps).toBe(60);
    expect(DEFAULT_STAGE_VIEWPORT_CONFIG.pauseOnHidden).toBe(true);
    expect(INITIAL_STAGE_STATE.phase).toBe("booting");
    expect(INITIAL_STAGE_STATE.isReady).toBe(false);
  });
});
