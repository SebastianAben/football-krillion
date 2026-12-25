import { DEVICE_ID_COOKIE } from "@/contracts/gacha";
import { DEVICE_ID_PATTERN } from "@/contracts/repositories";
import { createSafeLocalStorage, type KeyValueStore } from "./storage";

export const DEVICE_ID_STORAGE_KEY = "football_krillion:device_id:v1";

function generateDeviceId(): string | null {
  const crypto = globalThis.crypto;
  if (!crypto) {
    return null;
  }
  if (typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  // getRandomValues is also available when serving the game over HTTP on a LAN.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

/** The server's copy. It outlives the browser's own storage, which Safari clears after a week away. */
function readDeviceIdCookie(): string | null {
  try {
    const pair = document.cookie.split("; ").find((entry) => entry.startsWith(`${DEVICE_ID_COOKIE}=`));
    const id = pair?.slice(DEVICE_ID_COOKIE.length + 1) ?? "";
    return DEVICE_ID_PATTERN.test(id) ? id : null;
  } catch {
    return null;
  }
}

export function getDeviceId(store?: KeyValueStore): string | null {
  if (!store && typeof window === "undefined") {
    // A server process must not share a generated identity among all guests.
    return null;
  }
  const storage = store ?? createSafeLocalStorage();
  const existing = storage.getItem(DEVICE_ID_STORAGE_KEY);
  if (existing && DEVICE_ID_PATTERN.test(existing)) {
    return existing;
  }
  const created = (store ? null : readDeviceIdCookie()) ?? generateDeviceId();
  if (created) {
    storage.setItem(DEVICE_ID_STORAGE_KEY, created);
  }
  return created;
}
