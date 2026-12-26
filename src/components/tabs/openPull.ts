import type { GachaPullRequest } from "@/contracts/gacha";

/**
 * The pull that has no answer yet. It outlives the Gacha page and a reload: sending it again with the
 * same id gives the same skins and is paid once, while a new pull would be paid again.
 */
export interface OpenPull {
  readonly request: GachaPullRequest;
  /** The player was told that it did not work, so only another press sends it again. */
  readonly failed: boolean;
}

const KEY = "football_krillion:open_pull:v1";
/** For a browser that blocks storage. */
let memory: string | null = null;

export function readOpenPull(): OpenPull | null {
  let saved = memory;
  try {
    saved = window.sessionStorage.getItem(KEY) ?? memory;
  } catch {
    // The copy in memory is all there is.
  }
  try {
    const open = JSON.parse(saved ?? "null") as OpenPull | null;
    return typeof open?.request?.requestId === "string" ? open : null;
  } catch {
    return null;
  }
}

export function writeOpenPull(open: OpenPull | null): void {
  memory = open && JSON.stringify(open);
  try {
    if (memory) window.sessionStorage.setItem(KEY, memory);
    else window.sessionStorage.removeItem(KEY);
  } catch {
    // Kept in memory.
  }
}
