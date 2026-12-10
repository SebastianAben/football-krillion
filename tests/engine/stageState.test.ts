import { describe, expect, it } from "vitest";
import { SYNTHETIC_FIXTURE_SKINS } from "@/repositories/local/syntheticFixtures";
import {
  completeStageAnimation,
  createInitialStageControllerState,
  markStageReady,
  reduceStageControllerState,
  toPublicStageState,
} from "@/engine/stage/stageState";

describe("stage controller pure state reducer", () => {
  it("handles SET_THEME, SET_SKIN, and SET_REDUCED_MOTION cleanly", () => {
    const base = markStageReady(
      createInitialStageControllerState({ theme: "matchday" }),
      "webgl"
    );
    expect(base.phase).toBe("idle");
    expect(base.isReady).toBe(true);
    expect(base.rendererBackend).toBe("webgl");

    const winter = reduceStageControllerState(base, {
      type: "SET_THEME",
      theme: "christmas",
    });
    expect(winter.theme).toBe("christmas");

    const skin = SYNTHETIC_FIXTURE_SKINS[3]!;
    const withSkin = reduceStageControllerState(winter, {
      type: "SET_SKIN",
      skinId: skin.id,
      rig: skin.rig,
    });
    expect(withSkin.equippedSkinId).toBe(skin.id);
    expect(withSkin.equippedRig).toEqual(skin.rig);

    const reduced = reduceStageControllerState(withSkin, {
      type: "SET_REDUCED_MOTION",
      reducedMotion: true,
    });
    expect(reduced.reducedMotion).toBe(true);
  });

  it("transitions cleanly through PLAY_ANIMATION (goal & miss) and RESET_STAGE", () => {
    const ready = markStageReady(createInitialStageControllerState(), "webgl");

    const playingGoal = reduceStageControllerState(ready, {
      type: "PLAY_ANIMATION",
      animationId: "half_field_halfway_meteor_strike",
      outcome: "half_field",
      pointsAwarded: 100,
      skinBonusPoints: 20,
    });
    expect(playingGoal.phase).toBe("animating_goal");
    expect(playingGoal.activeAnimationId).toBe(
      "half_field_halfway_meteor_strike"
    );
    expect(playingGoal.lastPointsAwarded).toBe(100);
    expect(playingGoal.lastSkinBonusPoints).toBe(20);
    expect(playingGoal.animationSequence).toBe(1);

    const completed = completeStageAnimation(playingGoal);
    expect(completed.phase).toBe("idle");
    expect(completed.activeAnimationId).toBeNull();

    const playingMiss = reduceStageControllerState(completed, {
      type: "PLAY_ANIMATION",
      animationId: "miss_fingertip_save",
      outcome: "miss",
      pointsAwarded: 0,
      skinBonusPoints: 0,
    });
    expect(playingMiss.phase).toBe("animating_miss");
    expect(playingMiss.activeAnimationId).toBe("miss_fingertip_save");

    const reset = reduceStageControllerState(playingMiss, {
      type: "RESET_STAGE",
    });
    expect(reset.phase).toBe("idle");
    expect(reset.activeAnimationId).toBeNull();
    expect(reset.lastPointsAwarded).toBe(0);
    expect(reset.lastSkinBonusPoints).toBe(0);
  });

  it("preserves and restores active playback phase across SET_PAUSED toggles", () => {
    const ready = markStageReady(createInitialStageControllerState(), "webgl");
    const animating = reduceStageControllerState(ready, {
      type: "PLAY_ANIMATION",
      animationId: "screamer_30_yard_thunderbastard",
      outcome: "screamer",
      pointsAwarded: 75,
      skinBonusPoints: 0,
    });

    const paused = reduceStageControllerState(animating, {
      type: "SET_PAUSED",
      paused: true,
    });
    expect(paused.isPaused).toBe(true);
    expect(paused.phase).toBe("paused");

    const resumed = reduceStageControllerState(paused, {
      type: "SET_PAUSED",
      paused: false,
    });
    expect(resumed.isPaused).toBe(false);
    expect(resumed.phase).toBe("animating_goal");

    const pub = toPublicStageState(resumed);
    expect(pub).toEqual({
      phase: "animating_goal",
      theme: "matchday",
      equippedSkinId: null,
      activeAnimationId: "screamer_30_yard_thunderbastard",
      rendererBackend: "webgl",
      fps: 0,
      isReady: true,
      isPaused: false,
      errorMessage: null,
    });
  });
});
