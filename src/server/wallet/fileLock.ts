import {
  closeSync,
  mkdirSync,
  openSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname } from "node:path";

export const DEFAULT_LOCK_STALE_MS = 10_000;
export const DEFAULT_LOCK_WAIT_TIMEOUT_MS = 2_000;
export const DEFAULT_LOCK_POLL_INTERVAL_MS = 5;

export interface FileLockOptions {
  readonly staleMs?: number;
  readonly waitTimeoutMs?: number;
  readonly pollIntervalMs?: number;
}

export type FileLockAcquireResult = "acquired" | "busy" | "error";

export function sleepSyncMs(ms: number): void {
  if (ms <= 0) return;
  if (
    typeof SharedArrayBuffer !== "undefined" &&
    typeof Atomics?.wait === "function"
  ) {
    const view = new Int32Array(new SharedArrayBuffer(4));
    Atomics.wait(view, 0, 0, ms);
    return;
  }
  const until = Date.now() + ms;
  while (Date.now() < until) {
    // Bounded fallback spin when SharedArrayBuffer is unavailable.
  }
}

export function acquireFileLock(
  lockFilePath: string,
  options: FileLockOptions = {}
): FileLockAcquireResult {
  const staleMs = options.staleMs ?? DEFAULT_LOCK_STALE_MS;
  const waitTimeoutMs = options.waitTimeoutMs ?? DEFAULT_LOCK_WAIT_TIMEOUT_MS;
  const pollIntervalMs = options.pollIntervalMs ?? DEFAULT_LOCK_POLL_INTERVAL_MS;

  try {
    mkdirSync(dirname(lockFilePath), { recursive: true });
  } catch {
    return "error";
  }

  const deadlineMs = Date.now() + waitTimeoutMs;
  while (true) {
    try {
      const fd = openSync(lockFilePath, "wx");
      try {
        writeFileSync(
          fd,
          JSON.stringify({ pid: process.pid, createdAtMs: Date.now() }),
          "utf-8"
        );
      } finally {
        closeSync(fd);
      }
      return "acquired";
    } catch (error) {
      const code = (error as NodeJS.ErrnoException | null)?.code;
      if (code !== "EEXIST") {
        return "error";
      }
      try {
        const stat = statSync(lockFilePath);
        if (Date.now() - stat.mtimeMs > staleMs) {
          try {
            unlinkSync(lockFilePath);
          } catch {
            // Another process already removed the stale lock.
          }
          continue;
        }
      } catch {
        // Lock disappeared between EEXIST and statSync; retry immediately.
        continue;
      }
      if (Date.now() >= deadlineMs) {
        return "busy";
      }
      sleepSyncMs(pollIntervalMs);
    }
  }
}

export function releaseFileLock(lockFilePath: string): void {
  try {
    unlinkSync(lockFilePath);
  } catch {
    // Ignore ENOENT if already removed.
  }
}
