/**
 * Pattern store — **P3-30** Define Pattern.
 * Stores structure + optional small thumbnail dimensions only.
 * Pattern *pixels* live as paint-host layer snapshots (ExportPsy slice) or
 * deferred — never put full canvas ArrayBuffers in React state (Rule 2).
 */

export interface PatternEntry {
  readonly id: string;
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly createdAtMs: number;
  /** Opaque host ref: layer id or 'document' for define-from-selection. */
  readonly sourceRef: string;
}

const patterns: PatternEntry[] = [];
const MAX = 32;

export function listPatterns(): readonly PatternEntry[] {
  return patterns.slice();
}

export function definePattern(entry: Omit<PatternEntry, 'id' | 'createdAtMs'>): PatternEntry {
  const p: PatternEntry = {
    ...entry,
    id: `pat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    createdAtMs: Date.now(),
  };
  patterns.push(p);
  while (patterns.length > MAX) patterns.shift();
  return p;
}

export function deletePattern(id: string): boolean {
  const i = patterns.findIndex((p) => p.id === id);
  if (i < 0) return false;
  patterns.splice(i, 1);
  return true;
}

export function clearPatterns(): void {
  patterns.length = 0;
}

export function patternCount(): number {
  return patterns.length;
}

export function nextPatternName(existing: readonly string[] = patterns.map((p) => p.name)): string {
  let i = 1;
  while (existing.includes(`Pattern ${i}`)) i += 1;
  return `Pattern ${i}`;
}
