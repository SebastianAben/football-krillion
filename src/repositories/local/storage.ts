export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const memoryFallbackStore = new Map<string, string>();
const overrideKeys = new Set<string>();

function getBrowserLocalStorage(): Storage | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function createSafeLocalStorage(): KeyValueStore {
  return {
    getItem(key: string): string | null {
      if (overrideKeys.has(key)) {
        return memoryFallbackStore.get(key) ?? null;
      }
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
          overrideKeys.delete(key);
          memoryFallbackStore.delete(key);
          return;
        } catch {
          // Fall through to in-memory fallback
        }
      }
      overrideKeys.add(key);
      memoryFallbackStore.set(key, value);
    },

    removeItem(key: string): void {
      memoryFallbackStore.delete(key);
      const storage = getBrowserLocalStorage();
      if (storage) {
        try {
          storage.removeItem(key);
          overrideKeys.delete(key);
          return;
        } catch {
          // Keep the in-memory deletion even if the durable value cannot be removed.
        }
      }
      overrideKeys.add(key);
    },
  };
}
