"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Feather,
  Info,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import {
  formatMultirangePreview,
  parseMultirange,
  wordBrushRadius,
  wordTiltDeg,
} from "@/lib/multirange";
import type { BookPageSeed } from "@/lib/public-domain-pages";
import type { PoemRecord, TwinMatch } from "@/lib/undertext-client";

interface TwinInterlockViewProps {
  page: BookPageSeed;
  primaryPoem: PoemRecord | null;
  twins: TwinMatch[];
  matchTier: "exact_disjoint" | "closest_counterpart" | "none";
  allPagePoems: PoemRecord[];
  onSelectPrimaryPoem: (poem: PoemRecord) => Promise<void>;
  onCarveNegativeSpace: (parent: PoemRecord) => void;
  onJumpToCarve: () => void;
}

type LayerView = "a" | "xray" | "b";

export function TwinInterlockView({
  page,
  primaryPoem,
  twins,
  matchTier,
  allPagePoems,
  onSelectPrimaryPoem,
  onCarveNegativeSpace,
  onJumpToCarve,
}: TwinInterlockViewProps) {
  const [selectedTwinIdx, setSelectedTwinIdx] = useState(0);
  const [layerView, setLayerView] = useState<LayerView>("xray");
  const [bloomKey, setBloomKey] = useState(0);
  // 0 = ink bars visible, 1 = ink dissolved, 2 = Poem A blooms, 3 = Poem B blooms, 4 = stamp visible
  const [bloomStage, setBloomStage] = useState(4);

  const safeTwinIdx = selectedTwinIdx < twins.length ? selectedTwinIdx : 0;
  const activeTwin = twins[safeTwinIdx] ?? null;

  // 2.8-second Dual-Ink X-Ray Interlock Choreography
  useEffect(() => {
    const t0 = window.setTimeout(() => setBloomStage(0), 0);
    const t1 = window.setTimeout(() => setBloomStage(1), 80);
    const t2 = window.setTimeout(() => setBloomStage(2), 620);
    const t3 = window.setTimeout(() => setBloomStage(3), 1360);
    const t4 = window.setTimeout(() => setBloomStage(4), 2150);
    return () => {
      window.clearTimeout(t0);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
    };
  }, [bloomKey, primaryPoem?.id, activeTwin?.id]);

  const setA = useMemo(
    () => new Set(primaryPoem ? parseMultirange(primaryPoem.spans) : []),
    [primaryPoem]
  );
  const setB = useMemo(
    () => new Set(activeTwin ? parseMultirange(activeTwin.spans) : []),
    [activeTwin]
  );
  const setHinge = useMemo(
    () => new Set(activeTwin ? parseMultirange(activeTwin.overlap_spans) : []),
    [activeTwin]
  );

  // Build ordered stagger ranks so words illuminate sequentially left-to-right
  const rankA = useMemo(() => {
    const map = new Map<number, number>();
    Array.from(setA)
      .sort((x, y) => x - y)
      .forEach((idx, r) => map.set(idx, r));
    return map;
  }, [setA]);

  const rankB = useMemo(() => {
    const map = new Map<number, number>();
    Array.from(setB)
      .sort((x, y) => x - y)
      .forEach((idx, r) => map.set(idx, r));
    return map;
  }, [setB]);

  if (!primaryPoem) {
    return (
      <section className="max-w-3xl mx-auto px-4 py-12 text-center space-y-4">
        <h2 className="font-book text-3xl font-semibold">
          Carve a poem first to find its Negative-Space Twin
        </h2>
        <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
          Every poem leaves behind an unchosen negative space. PostgreSQL 17 searches
          for a second poem carved strictly inside the words you blacked out.
        </p>
        <button
          type="button"
          onClick={onJumpToCarve}
          className="px-5 py-2.5 rounded-full text-xs font-semibold cursor-pointer"
          style={{ backgroundColor: "var(--ink-a)", color: "#fcfaf5" }}
        >
          Go to 01 Carve
        </button>
      </section>
    );
  }

  const sharedCount = activeTwin?.shared_words ?? 0;

  return (
    <section className="max-w-[1440px] mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-6 animate-folio-enter">
      {/* Top Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="folio-eyebrow">
            {page.folio_no} · Dual-Ink X-Ray Interlock
          </div>
          <h1 className="font-book text-2xl sm:text-3xl font-semibold mt-0.5">
            {matchTier === "exact_disjoint"
              ? "Two Poems, Zero Shared Words"
              : matchTier === "closest_counterpart"
                ? `Closest Counterpart (${sharedCount} Shared Hinge Word${sharedCount === 1 ? "" : "s"})`
                : "Ready for Its Negative-Space Reply"}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 3-Position Layer Switch */}
          <div
            className="inline-flex items-center p-0.5 rounded-full border text-xs font-medium"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <button
              type="button"
              onClick={() => setLayerView("a")}
              className="px-3 py-1.5 rounded-full cursor-pointer"
              style={
                layerView === "a"
                  ? { backgroundColor: "var(--ink-a-bg)", color: "var(--ink-a)" }
                  : { color: "var(--text-secondary)" }
              }
            >
              Poem A
            </button>
            <button
              type="button"
              onClick={() => setLayerView("xray")}
              className="px-3 py-1.5 rounded-full cursor-pointer font-semibold"
              style={
                layerView === "xray"
                  ? { backgroundColor: "var(--bg-subtle)", color: "var(--text-primary)" }
                  : { color: "var(--text-secondary)" }
              }
            >
              X-Ray Interlock
            </button>
            <button
              type="button"
              disabled={!activeTwin}
              onClick={() => setLayerView("b")}
              className="px-3 py-1.5 rounded-full cursor-pointer disabled:opacity-40"
              style={
                layerView === "b"
                  ? { backgroundColor: "var(--ink-b-bg)", color: "var(--ink-b)" }
                  : { color: "var(--text-secondary)" }
              }
            >
              Twin B
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setLayerView("xray");
              setBloomKey((k) => k + 1);
            }}
            className="px-3 py-1.5 rounded-full border text-xs font-medium flex items-center gap-1.5 cursor-pointer hover:opacity-85"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Replay Bloom</span>
          </button>

          <button
            type="button"
            onClick={() => onCarveNegativeSpace(primaryPoem)}
            className="px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor: "var(--ink-b)",
              color: "#fcfaf5",
            }}
          >
            <Feather className="w-3.5 h-3.5" />
            <span>Carve Its Negative Space</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 items-start">
        {/* LEFT (8/12): THE INTERLOCKED DUAL-INK BOOK LEAF */}
        <div className="lg:col-span-8 space-y-3">
          <article className="book-leaf rounded-2xl px-6 py-7 sm:px-11 sm:py-10">
            <div
              className="font-book text-[1.18rem] sm:text-[1.36rem] leading-[1.92] max-w-[58ch] mx-auto"
              style={{ textAlign: "justify" }}
            >
              {page.words.map((word, idx) => {
                const inA = setA.has(idx);
                const inB = setB.has(idx);
                const isHinge = setHinge.has(idx);
                const tilt = wordTiltDeg(page.id, idx);
                const radius = wordBrushRadius(page.id, idx);

                let cls = "word-token word-xray-ghost";
                let delayMs = 0;

                if (layerView === "a") {
                  cls = inA ? "word-token word-xray-a" : "word-token word-redacted-india";
                } else if (layerView === "b") {
                  cls = inB ? "word-token word-xray-b" : "word-token word-redacted-india";
                } else {
                  // X-Ray Interlock choreography
                  if (bloomStage === 0) {
                    cls =
                      inA || inB
                        ? "word-token word-kept"
                        : "word-token word-redacted-india";
                  } else if (isHinge && bloomStage >= 3) {
                    cls = "word-token word-xray-hinge";
                  } else if (inA && bloomStage >= 2) {
                    cls = "word-token word-xray-a";
                    delayMs = (rankA.get(idx) ?? 0) * 42;
                  } else if (inB && bloomStage >= 3) {
                    cls = "word-token word-xray-b";
                    delayMs = (rankB.get(idx) ?? 0) * 42;
                  } else {
                    cls = "word-token word-xray-ghost";
                  }
                }

                return (
                  <React.Fragment key={`xray-${page.id}-${idx}`}>
                    <span
                      className={cls}
                      style={{
                        borderRadius: radius,
                        transform: cls.includes("redacted") ? `rotate(${tilt}deg)` : "rotate(0deg)",
                        transitionDelay: `${delayMs}ms`,
                      }}
                    >
                      {word}
                    </span>{" "}
                  </React.Fragment>
                );
              })}
            </div>

            {/* Bottom Museum Verification Telemetry Stamp */}
            {bloomStage >= 4 && activeTwin && (
              <div
                className="mt-8 pt-4 border-t flex flex-wrap items-center justify-between gap-2 animate-stamp-reveal"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div className="flex flex-wrap items-center gap-2 font-mono-tab text-[11px] font-semibold">
                  <span style={{ color: "var(--ink-a)" }}>
                    POEM A: {primaryPoem.word_count_kept} WORDS
                  </span>
                  <span style={{ color: "var(--text-muted)" }}>·</span>
                  <span style={{ color: "var(--ink-b)" }}>
                    TWIN B: {activeTwin.word_count_kept} WORDS
                  </span>
                  <span style={{ color: "var(--text-muted)" }}>·</span>
                  <span
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border"
                    style={
                      sharedCount === 0
                        ? {
                            backgroundColor: "var(--ink-b-bg)",
                            borderColor: "var(--ink-b-border)",
                            color: "var(--ink-b)",
                          }
                        : {
                            backgroundColor: "var(--hinge-bg)",
                            borderColor: "var(--hinge-border)",
                            color: "var(--hinge-fg)",
                          }
                    }
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    <span>
                      SHARED WORDS: {sharedCount} · VERIFIED BY POSTGRES int4multirange
                    </span>
                  </span>
                </div>
              </div>
            )}
          </article>
        </div>

        {/* RIGHT (4/12): SIDE-BY-SIDE POEMS & ALTERNATE TWINS */}
        <aside className="lg:col-span-4 space-y-4">
          {/* Poem A (Vermilion) */}
          <div
            className="studio-card rounded-2xl p-5 space-y-2 border-l-4"
            style={{ borderLeftColor: "var(--ink-a)" }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="folio-eyebrow" style={{ color: "var(--ink-a)" }}>
                Poem A · Vermilion Ink
              </span>
              <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {primaryPoem.is_starter ? "Starter Anthology" : primaryPoem.author_label}
              </span>
            </div>
            <pre className="font-book text-[1.12rem] leading-[1.62] whitespace-pre-wrap">
              {primaryPoem.poem_text}
            </pre>
            <div className="font-mono-tab text-[10px]" style={{ color: "var(--text-muted)" }}>
              {formatMultirangePreview(primaryPoem.spans, 4)}
            </div>
          </div>

          {/* Twin B (Prussian Blue) */}
          {activeTwin ? (
            <div
              className="studio-card rounded-2xl p-5 space-y-2 border-l-4"
              style={{ borderLeftColor: "var(--ink-b)" }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="folio-eyebrow" style={{ color: "var(--ink-b)" }}>
                  Twin B · Prussian Ink
                </span>
                <span
                  className="text-[10px] px-2 py-0.5 rounded-full border font-medium"
                  style={{
                    backgroundColor: "var(--bg-subtle)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                  title={
                    activeTwin.is_starter
                      ? "Curated by the creator to seed this page's negative space"
                      : "Carved by a visitor"
                  }
                >
                  {activeTwin.is_starter ? "Starter Anthology" : activeTwin.author_label}
                </span>
              </div>
              <pre className="font-book text-[1.12rem] leading-[1.62] whitespace-pre-wrap">
                {activeTwin.poem_text}
              </pre>
              {activeTwin.is_starter && (
                <p
                  className="text-[11px] flex items-start gap-1.5 pt-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    Curated Starter Anthology poem seeding this page’s negative space
                    — never faked as a random stranger.
                  </span>
                </p>
              )}
              <div className="font-mono-tab text-[10px]" style={{ color: "var(--text-muted)" }}>
                {formatMultirangePreview(activeTwin.spans, 4)}
              </div>
            </div>
          ) : (
            <div className="studio-card rounded-2xl p-5 space-y-3 text-xs">
              <p style={{ color: "var(--text-secondary)" }}>
                No counterpart poem yet on this folio. Carve its negative space yourself!
              </p>
              <button
                type="button"
                onClick={() => onCarveNegativeSpace(primaryPoem)}
                className="w-full py-2 rounded-xl font-semibold cursor-pointer"
                style={{ backgroundColor: "var(--ink-b)", color: "#fcfaf5" }}
              >
                Carve Its Negative Space
              </button>
            </div>
          )}

          {/* Switch Between Found Twins */}
          {twins.length > 1 && (
            <div className="studio-card rounded-2xl p-4 space-y-2">
              <div className="folio-eyebrow">
                {twins.length} Matching Counterparts on This Page
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {twins.map((t, i) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setSelectedTwinIdx(i);
                      setBloomKey((k) => k + 1);
                    }}
                    className="w-full text-left p-2.5 rounded-xl border text-xs transition-colors cursor-pointer"
                    style={
                      i === safeTwinIdx
                        ? {
                            backgroundColor: "var(--ink-b-bg)",
                            borderColor: "var(--ink-b-border)",
                          }
                        : {
                            backgroundColor: "var(--bg-subtle)",
                            borderColor: "var(--border-subtle)",
                          }
                    }
                  >
                    <div className="flex items-center justify-between gap-2 font-medium">
                      <span className="truncate">
                        {t.poem_text.split("\n")[0]}
                      </span>
                      <span className="font-mono-tab text-[10px] shrink-0">
                        {t.shared_words === 0 ? "0 ovl" : `${t.shared_words} shared`}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Curated Starter Anthology Shelf (Bottom of Pillar 2) */}
      <div className="pt-4 border-t space-y-3" style={{ borderColor: "var(--border-subtle)" }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5" style={{ color: "var(--ink-a)" }} />
            <span className="folio-eyebrow">
              {page.title} Anthology ({allPagePoems.length} Poems — Starter Poems Partitioned to Pair Disjointly)
            </span>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {allPagePoems.slice(0, 9).map((p) => {
            const isActive = p.id === primaryPoem.id;
            return (
              <div
                key={p.id}
                className="studio-card rounded-2xl p-4 flex flex-col justify-between gap-3"
                style={{
                  borderColor: isActive ? "var(--ink-a-border)" : "var(--border-subtle)",
                }}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="folio-eyebrow">
                      {p.is_starter ? "Starter Anthology" : p.author_label}
                    </span>
                    <span className="font-mono-tab" style={{ color: "var(--text-muted)" }}>
                      {p.word_count_kept}w
                    </span>
                  </div>
                  <p className="font-book text-[1.02rem] leading-snug line-clamp-3 whitespace-pre-line">
                    {p.poem_text}
                  </p>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void onSelectPrimaryPoem(p)}
                    className="flex-1 py-1.5 px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-subtle)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    Find Twin
                  </button>
                  <button
                    type="button"
                    onClick={() => onCarveNegativeSpace(p)}
                    className="flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer"
                    style={{
                      backgroundColor: "var(--ink-b-bg)",
                      color: "var(--ink-b)",
                    }}
                  >
                    Reply in Space
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
