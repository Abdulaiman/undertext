/**
 * Pure TypeScript mirror of PostgreSQL 17 `int4multirange` set algebra.
 * Canonical half-open integer ranges `[lo, hi)` represent kept word indices.
 */

export type InkStyle = "india-ink" | "charcoal" | "gold-leaf";

export interface Int4Range {
  lo: number; // inclusive
  hi: number; // exclusive
}

/** Normalize arbitrary word indices into sorted unique non-negative integers. */
export function normalizeIndices(indices: number[]): number[] {
  const seen = new Set<number>();
  for (const idx of indices) {
    if (Number.isInteger(idx) && idx >= 0) {
      seen.add(idx);
    }
  }
  return Array.from(seen).sort((a, b) => a - b);
}

/** Convert word indices into canonical merged half-open `[lo, hi)` ranges. */
export function indicesToRanges(indices: number[]): Int4Range[] {
  const sorted = normalizeIndices(indices);
  if (sorted.length === 0) return [];
  const ranges: Int4Range[] = [];
  let lo = sorted[0];
  let hi = sorted[0] + 1;
  for (let i = 1; i < sorted.length; i++) {
    const n = sorted[i];
    if (n === hi) {
      hi = n + 1;
    } else {
      ranges.push({ lo, hi });
      lo = n;
      hi = n + 1;
    }
  }
  ranges.push({ lo, hi });
  return ranges;
}

/** Serialize word indices into PostgreSQL 17 `int4multirange` text literal. */
export function indicesToMultirange(indices: number[]): string {
  const ranges = indicesToRanges(indices);
  if (ranges.length === 0) return "{}";
  return `{${ranges.map((r) => `[${r.lo},${r.hi})`).join(",")}}`;
}

/** Parse a PostgreSQL 17 `int4multirange` literal (e.g. `{[4,6),[19,20)}`) back to sorted indices. */
export function parseMultirange(literal: string | null | undefined): number[] {
  if (!literal || literal.trim() === "" || literal.trim() === "{}") return [];
  const out: number[] = [];
  const rangePattern = /(\[|\()\s*(-?\d+)\s*,\s*(-?\d+)\s*(\]|\))/g;
  let match: RegExpExecArray | null;
  while ((match = rangePattern.exec(literal)) !== null) {
    const openInc = match[1] === "[";
    const closeInc = match[4] === "]";
    const rawLo = Number.parseInt(match[2], 10);
    const rawHi = Number.parseInt(match[3], 10);
    const lo = openInc ? rawLo : rawLo + 1;
    const hi = closeInc ? rawHi + 1 : rawHi;
    const safeLo = Math.max(0, lo);
    const safeHi = Math.min(hi, 2000);
    for (let i = safeLo; i < safeHi; i++) {
      out.push(i);
    }
  }
  return normalizeIndices(out);
}

/** Compute `a * b` (shared word indices between two poems). */
export function intersectIndices(a: number[], b: number[]): number[] {
  const setB = new Set(normalizeIndices(b));
  return normalizeIndices(a).filter((idx) => setB.has(idx));
}

/** Compute `a - b` (indices in `a` not present in `b`). */
export function subtractIndices(a: number[], b: number[]): number[] {
  const setB = new Set(normalizeIndices(b));
  return normalizeIndices(a).filter((idx) => !setB.has(idx));
}

/** Returns true iff `a` and `b` share ZERO word indices (`NOT (a && b)`). */
export function isDisjoint(a: number[], b: number[]): boolean {
  const setB = new Set(normalizeIndices(b));
  for (const idx of a) {
    if (setB.has(idx)) return false;
  }
  return true;
}

/** Equivalent to PostgreSQL helper `span_word_count(int4multirange)`. */
export function spanWordCount(indicesOrLiteral: number[] | string): number {
  const arr =
    typeof indicesOrLiteral === "string"
      ? parseMultirange(indicesOrLiteral)
      : normalizeIndices(indicesOrLiteral);
  return arr.length;
}

/** Deterministic whitespace tokenizer matching PostgreSQL seed array `words text[]`. */
export function tokenizePageText(rawText: string): string[] {
  return rawText
    .replace(/\r\n/g, " ")
    .replace(/\n/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Clean outer punctuation for poetic lines while preserving `?` and `!`
 * and keeping abbreviations like `Mr.` / `Mrs.` intact.
 */
function cleanWordForLine(word: string): string {
  const trimmed = word.replace(/^["“‘(]+|["”’]+$/g, "").trim();
  if (/^(Mr|Mrs|Ms|Dr|St)\.$/i.test(trimmed)) return trimmed;
  return trimmed.replace(/[,.;:]+$/g, "").trim() || word;
}

/**
 * Format kept word indices into breathable poetic lines and stanzas.
 * - Breaks line when gap >= 5, current line reaches 5 words, or previous raw
 *   token ended a sentence/clause (`.`, `?`, `!`, `;`) with >= 2 words on the line.
 * - Inserts a blank stanza line only when gap > 32 AND the current stanza already
 *   has >= 2 lines or >= 4 words (prevents sparse poems shattering into 1-word islands).
 */
export function extractPoemText(words: string[], keptIndices: number[]): string {
  const sorted = normalizeIndices(keptIndices).filter((i) => i < words.length);
  if (sorted.length === 0) return "";
  const lines: string[] = [];
  let current: string[] = [cleanWordForLine(words[sorted[0]])];
  let stanzaLines = 0;
  let stanzaWords = 1;

  for (let i = 1; i < sorted.length; i++) {
    const prevRaw = words[sorted[i - 1]];
    const gap = sorted[i] - sorted[i - 1];
    const token = cleanWordForLine(words[sorted[i]]);
    const prevEndedClause =
      /[.!?;]$/.test(prevRaw) && !/^(Mr|Mrs|Ms|Dr|St)\.$/i.test(prevRaw);

    const shouldStanzaBreak =
      gap > 32 && (stanzaLines >= 1 || stanzaWords >= 4);
    const shouldLineBreak =
      gap >= 5 ||
      current.length >= 5 ||
      prevEndedClause;

    if (shouldStanzaBreak) {
      lines.push(current.join(" "));
      lines.push("");
      current = [token];
      stanzaLines = 0;
      stanzaWords = 1;
    } else if (shouldLineBreak) {
      lines.push(current.join(" "));
      stanzaLines++;
      current = [token];
      stanzaWords++;
    } else {
      current.push(token);
      stanzaWords++;
    }
  }
  lines.push(current.join(" "));
  return lines.join("\n");
}

/**
 * Deterministic per-word visual micro-tilt (-0.55deg to +0.55deg) so redaction bars
 * look hand-brushed rather than uniform HTML rectangles.
 */
export function wordTiltDeg(pageId: string, idx: number): number {
  let h = 2166136261;
  const key = `${pageId}:${idx}`;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const unit = ((h >>> 0) % 1000) / 1000;
  return Number(((unit - 0.5) * 1.1).toFixed(2));
}

/**
 * Deterministic asymmetric corner radius for organic India-ink brush strokes.
 */
export function wordBrushRadius(pageId: string, idx: number): string {
  let h = 1469598103 ^ idx;
  for (let i = 0; i < pageId.length; i++) {
    h ^= pageId.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const u = (shift: number) => 2 + (((h >>> shift) & 3)); // 2..5px
  return `${u(0)}px ${u(2)}px ${u(4)}px ${u(6)}px`;
}

/** Format a compact multirange preview for UI telemetry chips. */
export function formatMultirangePreview(
  indicesOrLiteral: number[] | string,
  maxRanges = 4
): string {
  const ranges =
    typeof indicesOrLiteral === "string"
      ? indicesToRanges(parseMultirange(indicesOrLiteral))
      : indicesToRanges(indicesOrLiteral);
  if (ranges.length === 0) return "{}";
  const shown = ranges.slice(0, maxRanges).map((r) => `[${r.lo},${r.hi})`);
  return ranges.length > maxRanges
    ? `{${shown.join(",")},+${ranges.length - maxRanges} more}`
    : `{${shown.join(",")}}`;
}
