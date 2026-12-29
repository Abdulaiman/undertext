import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const root = process.cwd();

function loadTsModule(relPath, deps = {}) {
  const fullPath = path.join(root, relPath);
  const src = fs.readFileSync(fullPath, "utf8");
  const { outputText } = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: fullPath,
  });
  const mod = { exports: {} };
  const fn = new Function("require", "module", "exports", outputText);
  fn((id) => {
    if (id in deps) return deps[id];
    throw new Error(`Unexpected import ${id} in ${relPath}`);
  }, mod, mod.exports);
  return mod.exports;
}

const multirange = loadTsModule("src/lib/multirange.ts");
const corpus = loadTsModule("src/lib/public-domain-pages.ts", {
  "./multirange": multirange,
});

const {
  indicesToMultirange,
  parseMultirange,
  intersectIndices,
  isDisjoint,
  spanWordCount,
} = multirange;
const { BOOK_PAGES, STARTER_POEMS } = corpus;

// 1. Round-trip multirange checks
const samples = [
  [],
  [0],
  [4, 5, 6, 19, 20, 42, 43, 44],
  [12, 10, 11, 10, 99, 100],
];
for (const sample of samples) {
  const lit = indicesToMultirange(sample);
  const back = parseMultirange(lit);
  const expected = Array.from(new Set(sample)).sort((a, b) => a - b);
  assert.deepEqual(back, expected, `Round-trip failed for ${JSON.stringify(sample)} -> ${lit}`);
  assert.equal(spanWordCount(lit), expected.length);
}
assert.equal(indicesToMultirange([4, 5, 6, 19, 20, 42, 43, 44]), "{[4,7),[19,21),[42,45)}");
assert.equal(isDisjoint([1, 2, 3], [4, 5, 6]), true);
assert.equal(isDisjoint([1, 2, 3], [3, 4, 5]), false);
assert.deepEqual(intersectIndices([1, 4, 5, 9], [4, 8, 9, 12]), [4, 9]);

// 2. Verify all 5 pages
assert.equal(BOOK_PAGES.length, 5, "Expected exactly 5 public-domain pages");
const pageMap = new Map();
for (const page of BOOK_PAGES) {
  assert(
    page.word_count >= 150 && page.word_count <= 210,
    `Page ${page.id} word_count ${page.word_count} outside [150..210]`
  );
  assert.equal(page.words.length, page.word_count);
  assert(
    !page.raw_text.toLowerCase().includes("gutenberg"),
    `Page ${page.id} must not include Project Gutenberg boilerplate`
  );
  pageMap.set(page.id, page);
  console.log(`  ${page.folio_no}: ${page.title} (${page.pub_year}) — ${page.word_count} words`);
}

// 3. Verify all 30 starter poems and 100% pairwise disjointness per page
assert.equal(STARTER_POEMS.length, 30, "Expected 30 starter poems (6 per page)");
for (const page of BOOK_PAGES) {
  const pageStarters = STARTER_POEMS.filter((s) => s.page_id === page.id);
  assert.equal(pageStarters.length, 6, `Page ${page.id} must have 6 starters`);

  for (const s of pageStarters) {
    assert(s.kept_indices.length >= 7, `Starter ${s.id} too short (${s.kept_indices.length} words)`);
    assert.equal(s.author_label, "Starter Anthology");
    assert.equal(s.is_starter, true);
    for (const idx of s.kept_indices) {
      assert(idx >= 0 && idx < page.word_count, `Starter ${s.id} index ${idx} out of bounds`);
    }
    const back = parseMultirange(s.spans);
    assert.deepEqual(back, s.kept_indices, `Starter ${s.id} multirange mismatch`);

    // Enforce true erasure poetry: <= 4 consecutive source words (allows natural English idioms without verbatim sentence copying)
    let run = 1;
    let maxRun = 1;
    for (let k = 1; k < s.kept_indices.length; k++) {
      if (s.kept_indices[k] === s.kept_indices[k - 1] + 1) {
        run++;
        if (run > maxRun) maxRun = run;
      } else {
        run = 1;
      }
    }
    assert(
      maxRun <= 4,
      `Starter ${s.id} has ${maxRun} consecutive words (must be <= 4 for true erasure): ${JSON.stringify(s.poem_text)}`
    );

    // Enforce full-page weaving so Dual-Ink X-Ray braids poems across the same paragraphs
    const spanSpread =
      s.kept_indices[s.kept_indices.length - 1] - s.kept_indices[0];
    assert(
      spanSpread >= 55,
      `Starter ${s.id} only spans ${spanSpread} words (must be >= 55 to weave across page)`
    );
  }

  for (let i = 0; i < pageStarters.length; i++) {
    for (let j = i + 1; j < pageStarters.length; j++) {
      const a = pageStarters[i];
      const b = pageStarters[j];
      const overlap = intersectIndices(a.kept_indices, b.kept_indices);
      assert.equal(
        overlap.length,
        0,
        `Starters ${a.id} and ${b.id} overlap on indices ${JSON.stringify(overlap)} (${overlap.map((k) => page.words[k]).join(", ")})`
      );
    }
  }
}

console.log(
  "PASS: All 5 public-domain pages & 30 partitioned starter poems verified 100% pairwise disjoint."
);
