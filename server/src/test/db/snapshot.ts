import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

// Snapshot files: one JSON file per group of requests, in test/snapshots/.
// Each entry records what the API answered for one request, so a change to the
// SQL, the driver or the database engine shows up as a readable difference.

export type Recorded = { request: string; status: number; body: unknown };
export type Group = Record<string, Recorded>;

export const SNAPSHOT_DIR = fileURLToPath(new URL("../snapshots/", import.meta.url));

export function groupFile(name: string) {
  return join(SNAPSHOT_DIR, `${name}.json`);
}

export function readGroup(name: string): Group | undefined {
  return existsSync(groupFile(name)) ? JSON.parse(readFileSync(groupFile(name), "utf8")) : undefined;
}

export function writeGroup(name: string, group: Group) {
  mkdirSync(SNAPSHOT_DIR, { recursive: true });
  writeFileSync(groupFile(name), format(group, "") + "\n");
}

export function existingGroupNames(): string[] {
  return existsSync(SNAPSHOT_DIR)
    ? readdirSync(SNAPSHOT_DIR).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5))
    : [];
}

export function deleteGroup(name: string) {
  unlinkSync(groupFile(name));
}

/**
 * JSON for humans and for git: objects are indented, but each array element
 * (one database row) sits on a single line, so a changed row is a one-line diff.
 */
export function format(value: unknown, indent: string): string {
  const inner = indent + "  ";
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    return "[\n" + value.map((v) => inner + JSON.stringify(v)).join(",\n") + "\n" + indent + "]";
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value);
    if (entries.length === 0) return "{}";
    return "{\n" + entries.map(([k, v]) => `${inner}${JSON.stringify(k)}: ${format(v, inner)}`).join(",\n") + "\n" + indent + "}";
  }
  return JSON.stringify(value);
}

/**
 * Floating point answers may differ in the last digits between database engines
 * (a distance computed by two different SQL dialects, say). Anything beyond this
 * relative error is a real difference.
 */
export const FLOAT_TOLERANCE = 1e-9;

const show = (v: unknown) => {
  const text = JSON.stringify(v);
  return text === undefined ? "undefined" : text.length > 80 ? text.slice(0, 77) + "..." : text;
};

/** Human-readable differences between two JSON values, at most `limit` of them. */
export function findDifferences(expected: unknown, actual: unknown, path = "$", limit = 12): string[] {
  const out: string[] = [];
  const walk = (e: unknown, a: unknown, at: string) => {
    if (out.length >= limit) return;
    if (typeof e === "number" && typeof a === "number") {
      if (e !== a && Math.abs(e - a) > FLOAT_TOLERANCE * Math.max(1, Math.abs(e), Math.abs(a))) {
        out.push(`${at}: expected ${e}, got ${a}`);
      }
      return;
    }
    if (Array.isArray(e) || Array.isArray(a)) {
      if (!Array.isArray(e) || !Array.isArray(a)) { out.push(`${at}: expected ${show(e)}, got ${show(a)}`); return; }
      if (e.length !== a.length) out.push(`${at}: expected ${e.length} items, got ${a.length}`);
      for (let i = 0; i < Math.min(e.length, a.length); i++) walk(e[i], a[i], `${at}[${i}]`);
      return;
    }
    if (e !== null && a !== null && typeof e === "object" && typeof a === "object") {
      const ek = Object.keys(e as object), ak = Object.keys(a as object);
      for (const k of ek) if (!(k in (a as object))) out.push(`${at}.${k}: missing (expected ${show((e as any)[k])})`);
      for (const k of ak) if (!(k in (e as object))) out.push(`${at}.${k}: unexpected (got ${show((a as any)[k])})`);
      for (const k of ek) if (k in (a as object)) walk((e as any)[k], (a as any)[k], `${at}.${k}`);
      return;
    }
    if (e !== a) out.push(`${at}: expected ${show(e)}, got ${show(a)}`);
  };
  walk(expected, actual, path);
  return out;
}
