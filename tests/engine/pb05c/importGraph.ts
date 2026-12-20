/** Tiny static import scanner for the PB05c boundary / purity guard tests (no TS compiler needed). */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

export const REPO_ROOT = resolve(__dirname, "../../..");
export const SRC_ROOT = join(REPO_ROOT, "src");

export interface ImportRef {
  readonly specifier: string;
  /** `import type` / `export type` statements are erased at runtime. */
  readonly typeOnly: boolean;
}

const STATEMENT_RE =
  /(?:^|[;\n])\s*(import|export)(\s+type)?\b([^;"'`]*?)\bfrom\s*["']([^"']+)["']|(?:^|[;\n])\s*import\s*["']([^"']+)["']|\bimport\s*\(\s*["']([^"']+)["']\s*\)|\brequire\s*\(\s*["']([^"']+)["']\s*\)/g;

/** Every module specifier a source file imports or re-exports (static, side-effect, dynamic, require). */
export function extractImports(source: string): ImportRef[] {
  const out: ImportRef[] = [];
  for (const match of source.matchAll(STATEMENT_RE)) {
    if (match[4]) {
      // `import { type A, type B } from` is not marked type-only: it may still pull the module in
      // under some compilers, so treat it as a runtime import (conservative).
      out.push({ specifier: match[4], typeOnly: Boolean(match[2]) });
    } else {
      const specifier = match[5] ?? match[6] ?? match[7];
      if (specifier) out.push({ specifier, typeOnly: false });
    }
  }
  return out;
}

const EXTENSIONS = [".ts", ".tsx", ".js", ".mjs", ".json"];

/** Resolves `@/...` and relative specifiers to an absolute file path; bare packages return null. */
export function resolveSpecifier(fromFile: string, specifier: string): string | null {
  let base: string;
  if (specifier.startsWith("@/")) base = join(SRC_ROOT, specifier.slice(2));
  else if (specifier.startsWith("./") || specifier.startsWith("../")) base = resolve(dirname(fromFile), specifier);
  else return null;
  if (existsSync(base) && statSync(base).isFile()) return base;
  for (const ext of EXTENSIONS) if (existsSync(base + ext)) return base + ext;
  for (const ext of EXTENSIONS) {
    const index = join(base, `index${ext}`);
    if (existsSync(index)) return index;
  }
  return base;
}

export function listSourceFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...listSourceFiles(full));
    else if (/\.(ts|tsx|js|mjs)$/.test(entry) && !/\.d\.ts$/.test(entry)) out.push(full);
  }
  return out;
}

export function repoRelative(file: string): string {
  return relative(REPO_ROOT, file).split(sep).join("/");
}

export function isInside(file: string, dirRelativeToRepo: string): boolean {
  const rel = repoRelative(file);
  return rel === dirRelativeToRepo || rel.startsWith(`${dirRelativeToRepo}/`);
}

export interface RuntimeClosure {
  /** Repo-relative files reachable through runtime (non type-only) imports. */
  readonly files: readonly string[];
  /** Bare package specifiers reachable at runtime. */
  readonly packages: readonly string[];
}

/** Transitive runtime import closure of `entry`, following `@/` and relative imports inside the repo. */
export function runtimeImportClosure(entry: string): RuntimeClosure {
  const seen = new Set<string>();
  const packages = new Set<string>();
  const stack = [entry];
  while (stack.length > 0) {
    const file = stack.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    if (!/\.(ts|tsx|js|mjs)$/.test(file) || !existsSync(file)) continue;
    for (const ref of extractImports(readFileSync(file, "utf8"))) {
      if (ref.typeOnly) continue;
      const target = resolveSpecifier(file, ref.specifier);
      if (target === null) packages.add(ref.specifier);
      else stack.push(target);
    }
  }
  return { files: [...seen].map(repoRelative).sort(), packages: [...packages].sort() };
}
