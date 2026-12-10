export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const memoryFallbackStore = new Map<string, string>();

function getBrowserLocalStorage(): Storage | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const storage = window.localStorage;
    const probeKey = "__football_krillion_storage_probe__";
    storage.setItem(probeKey, "1");
    storage.removeItem(probeKey);
    return storage;
  } catch {
    return null;
  }
}

export function createSafeLocalStorage(): KeyValueStore {
  return {
    getItem(key: string): string | null {
      const storage = getBrowserLocalStorage();
      if (storage) {
        try {
          return storage.getItem(key);
        } catch {
          // Fall through to in-memory fallback
        }
      }
      return memoryFallbackStore.get(key) ?? null;
    },

    setItem(key: string, value: string): void {
      const storage = getBrowserLocalStorage();
      if (storage) {
        try {
          storage.setItem(key, value);
          return;
        } catch {
          // Fall through to in-memory fallback
        }
      }
      memoryFallbackStore.set(key, value);
    },

    removeItem(key: string): void {
      const storage = getBrowserLocalStorage();
      if (storage) {
        try {
          storage.removeItem(key);
        } catch {
          // Ignore storage removal errors
        }
      }
      memoryFallbackStore.delete(key);
    },
  };
}
