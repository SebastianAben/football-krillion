import { GAME_MODES, THEME_IDS, type GameMode, type ThemeId } from "@/contracts/game";
import type {
  UserPreferences,
  UserPreferencesPatch,
  UserPreferencesRepository,
} from "@/contracts/repositories";
import { createSafeLocalStorage, type KeyValueStore } from "./storage";

export const LOCAL_PREFERENCES_STORAGE_KEY =
  "football_krillion:user_preferences:v1";

export const DEFAULT_USER_PREFERENCES: Omit<UserPreferences, "updatedAtIso"> = {
  theme: "matchday",
  isMuted: false,
  equippedSkinId: null,
  reducedMotion: false,
} as const;

function isValidThemeId(value: unknown): value is ThemeId {
  return (
    typeof value === "string" &&
    (THEME_IDS as readonly string[]).includes(value)
  );
}

function isValidGameMode(value: unknown): value is GameMode {
  return (
    typeof value === "string" &&
    (GAME_MODES as readonly string[]).includes(value)
  );
}

function sanitizePreferences(raw: unknown): UserPreferences {
  const fallback: UserPreferences = {
    ...DEFAULT_USER_PREFERENCES,
    updatedAtIso: new Date().toISOString(),
  };

  if (!raw || typeof raw !== "object") {
    return fallback;
  }

  const candidate = raw as Record<string, unknown>;

  return {
    theme: isValidThemeId(candidate.theme)
      ? candidate.theme
      : DEFAULT_USER_PREFERENCES.theme,
    isMuted:
      typeof candidate.isMuted === "boolean"
        ? candidate.isMuted
        : DEFAULT_USER_PREFERENCES.isMuted,
    equippedSkinId:
      typeof candidate.equippedSkinId === "string" ||
      candidate.equippedSkinId === null
        ? candidate.equippedSkinId
        : DEFAULT_USER_PREFERENCES.equippedSkinId,
    reducedMotion:
      typeof candidate.reducedMotion === "boolean"
        ? candidate.reducedMotion
        : DEFAULT_USER_PREFERENCES.reducedMotion,
    ...(isValidGameMode(candidate.lastMode)
      ? { lastMode: candidate.lastMode }
      : {}),
    ...(typeof candidate.goalSkinId === "string" ? { goalSkinId: candidate.goalSkinId } : {}),
    ...(typeof candidate.quickReveal === "boolean" ? { quickReveal: candidate.quickReveal } : {}),
    updatedAtIso:
      typeof candidate.updatedAtIso === "string"
        ? candidate.updatedAtIso
        : fallback.updatedAtIso,
  };
}

export function createLocalUserPreferencesRepository(
  store: KeyValueStore = createSafeLocalStorage()
): UserPreferencesRepository {
  function read(): UserPreferences {
    const serialized = store.getItem(LOCAL_PREFERENCES_STORAGE_KEY);
    if (!serialized) {
      return {
        ...DEFAULT_USER_PREFERENCES,
        updatedAtIso: new Date().toISOString(),
      };
    }

    try {
      const parsed: unknown = JSON.parse(serialized);
      return sanitizePreferences(parsed);
    } catch {
      return {
        ...DEFAULT_USER_PREFERENCES,
        updatedAtIso: new Date().toISOString(),
      };
    }
  }

  return {
    async getPreferences(): Promise<UserPreferences> {
      return read();
    },

    async savePreferences(
      patch: UserPreferencesPatch
    ): Promise<UserPreferences> {
      // No await between read and write: two saves at once would drop one of the changes.
      const current = read();
      const next: UserPreferences = sanitizePreferences({
        ...current,
        ...patch,
        updatedAtIso: new Date().toISOString(),
      });
      store.setItem(LOCAL_PREFERENCES_STORAGE_KEY, JSON.stringify(next));
      return next;
    },

    async resetPreferences(): Promise<UserPreferences> {
      store.removeItem(LOCAL_PREFERENCES_STORAGE_KEY);
      return {
        ...DEFAULT_USER_PREFERENCES,
        updatedAtIso: new Date().toISOString(),
      };
    },
  };
}
