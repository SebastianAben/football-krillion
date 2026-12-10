import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_USER_PREFERENCES,
  LOCAL_PREFERENCES_STORAGE_KEY,
  createLocalUserPreferencesRepository,
} from "@/repositories/local/userPreferencesRepository";

describe("local user preferences repository", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns sensible defaults when storage is empty", async () => {
    const repo = createLocalUserPreferencesRepository();
    const prefs = await repo.getPreferences();

    expect(prefs.theme).toBe(DEFAULT_USER_PREFERENCES.theme);
    expect(prefs.isMuted).toBe(false);
    expect(prefs.equippedSkinId).toBeNull();
    expect(prefs.reducedMotion).toBe(false);
  });

  it("persists theme toggle, mute toggle, and equipped skin across repository instances", async () => {
    const repoA = createLocalUserPreferencesRepository();
    await repoA.savePreferences({
      theme: "christmas",
      isMuted: true,
      equippedSkinId: "fixture-skin-team-entity",
    });

    const repoB = createLocalUserPreferencesRepository();
    const loaded = await repoB.getPreferences();

    expect(loaded.theme).toBe("christmas");
    expect(loaded.isMuted).toBe(true);
    expect(loaded.equippedSkinId).toBe("fixture-skin-team-entity");
    expect(loaded.reducedMotion).toBe(false);

    await repoB.savePreferences({ theme: "matchday" });
    const toggledBack = await repoA.getPreferences();
    expect(toggledBack.theme).toBe("matchday");
    expect(toggledBack.isMuted).toBe(true);
  });

  it("recovers safely when localStorage contains malformed JSON", async () => {
    window.localStorage.setItem(LOCAL_PREFERENCES_STORAGE_KEY, "{not-valid");
    const repo = createLocalUserPreferencesRepository();

    const prefs = await repo.getPreferences();
    expect(prefs.theme).toBe("matchday");
    expect(prefs.isMuted).toBe(false);
  });

  it("resets stored preferences back to defaults", async () => {
    const repo = createLocalUserPreferencesRepository();
    await repo.savePreferences({
      theme: "christmas",
      isMuted: true,
      equippedSkinId: "fixture-skin-direct-player",
      reducedMotion: true,
    });

    const reset = await repo.resetPreferences();
    expect(reset.theme).toBe("matchday");
    expect(reset.isMuted).toBe(false);
    expect(reset.equippedSkinId).toBeNull();
    expect(reset.reducedMotion).toBe(false);
  });

  it("works safely in SSR environments where window is undefined", async () => {
    vi.stubGlobal("window", undefined);

    const repo = createLocalUserPreferencesRepository();
    const initial = await repo.getPreferences();
    expect(initial.theme).toBe("matchday");

    const updated = await repo.savePreferences({
      theme: "christmas",
      isMuted: true,
    });
    expect(updated.theme).toBe("christmas");
    expect(updated.isMuted).toBe(true);

    const reread = await repo.getPreferences();
    expect(reread.theme).toBe("christmas");
    expect(reread.isMuted).toBe(true);
  });
});
