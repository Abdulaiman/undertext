"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Brush,
  Check,
  Download,
  Eraser,
  Eye,
  EyeOff,
  Hand,
  Link2,
  Lock,
  RotateCcw,
  Sparkles,
  Undo2,
  X,
} from "lucide-react";
import {
  extractPoemText,
  parseMultirange,
  wordBrushRadius,
  wordTiltDeg,
  type InkStyle,
} from "@/lib/multirange";
import {
  STARTER_POEMS,
  type BookPageSeed,
} from "@/lib/public-domain-pages";
import type { PoemRecord } from "@/lib/undertext-client";

interface CarveStudioProps {
  page: BookPageSeed;
  pages: BookPageSeed[];
  onSelectPage: (pageId: string) => void;
  keptIndices: number[];
  onChangeKept: (next: number[]) => void;
  inkStyle: InkStyle;
  onChangeInkStyle: (style: InkStyle) => void;
  parentPoem: PoemRecord | null;
  onClearParentPoem: () => void;
  authorLabel: string;
  onChangeAuthorLabel: (val: string) => void;
  onFindTwin: () => Promise<void>;
  onCopyShareLink: () => Promise<string | null>;
  busy: boolean;
  lastError: string | null;
}

const INK_OPTIONS: Array<{ id: InkStyle; label: string; swatch: string }> = [
  { id: "india-ink", label: "India Ink", swatch: "#1a1918" },
  { id: "charcoal", label: "Charcoal", swatch: "#4a453f" },
  { id: "gold-leaf", label: "Gold-Leaf", swatch: "#c69e49" },
];

export function CarveStudio({
  page,
  pages,
  onSelectPage,
  keptIndices,
  onChangeKept,
  inkStyle,
  onChangeInkStyle,
  parentPoem,
  onClearParentPoem,
  authorLabel,
  onChangeAuthorLabel,
  onFindTwin,
  onCopyShareLink,
  busy,
  lastError,
}: CarveStudioProps) {
  const [history, setHistory] = useState<number[][]>([]);
  const [sampleCursor, setSampleCursor] = useState(0);
  const [toolMode, setToolMode] = useState<"carve" | "keep">("keep");
  const [previewBlackout, setPreviewBlackout] = useState(false);
  const [touchScrollMode, setTouchScrollMode] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const dragState = useRef<{ active: boolean; targetKeep: boolean; seen: Set<number> }>({
    active: false,
    targetKeep: true,
    seen: new Set(),
  });

  const keptSet = useMemo(() => new Set(keptIndices), [keptIndices]);
  const lockedSet = useMemo(() => {
    if (!parentPoem) return new Set<number>();
    return new Set(parseMultirange(parentPoem.spans));
  }, [parentPoem]);

  const poemText = useMemo(
    () => extractPoemText(page.words, keptIndices),
    [page.words, keptIndices]
  );

  const applyToken = (idx: number, wantKeep: boolean) => {
    if (lockedSet.has(idx)) return;
    if (wantKeep === keptSet.has(idx)) return;
    const next = wantKeep
      ? [...keptIndices, idx].sort((a, b) => a - b)
      : keptIndices.filter((k) => k !== idx);
    onChangeKept(next);
  };

  const handleWordPointerDown = (idx: number, e: React.PointerEvent) => {
    if (touchScrollMode || lockedSet.has(idx)) return;
    e.preventDefault();
    setHistory((h) => [...h.slice(-18), keptIndices]);
    const wantKeep = toolMode === "keep" ? !keptSet.has(idx) : false;
    dragState.current = {
      active: true,
      targetKeep: wantKeep,
      seen: new Set([idx]),
    };
    applyToken(idx, wantKeep);
  };

  const handleWordPointerEnter = (idx: number) => {
    const st = dragState.current;
    if (!st.active || touchScrollMode || lockedSet.has(idx)) return;
    if (st.seen.has(idx)) return;
    st.seen.add(idx);
    applyToken(idx, st.targetKeep);
  };

  const handlePointerUp = () => {
    dragState.current.active = false;
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    onChangeKept(prev);
  };

  const handleQuickExample = () => {
    setHistory((h) => [...h.slice(-18), keptIndices]);
    const pool = STARTER_POEMS.filter((s) => s.page_id === page.id).filter((s) =>
      s.kept_indices.every((idx) => !lockedSet.has(idx))
    );
    if (pool.length > 0) {
      const pick = pool[sampleCursor % pool.length];
      setSampleCursor((c) => c + 1);
      onChangeKept([...pick.kept_indices]);
      onChangeInkStyle(pick.ink_style);
      return;
    }
    onChangeKept([]);
  };

  const handleCopyLink = async () => {
    const url = await onCopyShareLink();
    if (url) {
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2400);
    }
  };

  const handleExportPng = () => {
    if (!poemText) return;
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 1500;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Warm archival cotton rag background
    ctx.fillStyle = "#F8F4EC";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle double museum frame border
    ctx.strokeStyle = "#C8BFB0";
    ctx.lineWidth = 2;
    ctx.strokeRect(56, 56, canvas.width - 112, canvas.height - 112);

    // Folio colophon header
    ctx.fillStyle = "#827668";
    ctx.font = "600 20px sans-serif";
    ctx.fillText(
      `${page.folio_no}  ·  ${page.title.toUpperCase()} (${page.pub_year})`,
      104,
      142
    );

    // Vermilion accent rule
    ctx.fillStyle = "#C83E2B";
    ctx.fillRect(104, 166, 72, 4);

    // Poem lines in editorial serif (word-wrapped — never horizontally squished!)
    ctx.fillStyle = "#1B1713";
    ctx.font = "400 50px Georgia, serif";
    const maxLineW = canvas.width - 208;
    const rawLines = poemText.split("\n");
    const wrappedLines: string[] = [];
    for (const rawLine of rawLines) {
      if (rawLine === "") {
        wrappedLines.push("");
        continue;
      }
      const wordsArr = rawLine.split(" ");
      let cur = "";
      for (const w of wordsArr) {
        const candidate = cur ? `${cur} ${w}` : w;
        if (ctx.measureText(candidate).width > maxLineW && cur) {
          wrappedLines.push(cur);
          cur = w;
        } else {
          cur = candidate;
        }
      }
      if (cur) wrappedLines.push(cur);
    }
    let y = 290;
    for (const line of wrappedLines) {
      if (y > canvas.height - 220) break;
      if (line === "") {
        y += 38;
      } else {
        ctx.fillText(line, 104, y);
        y += 72;
      }
    }

    // Attribution footer
    ctx.fillStyle = "#5A5044";
    ctx.font = "italic 28px Georgia, serif";
    ctx.fillText(
      `— carved by ${authorLabel.trim() || "Anonymous Poet"}`,
      104,
      canvas.height - 165
    );
    ctx.fillStyle = "#827668";
    ctx.font = "500 18px monospace";
    ctx.fillText(
      `UNDERTEXT  ·  ${page.author.toUpperCase()}  ·  PUBLIC DOMAIN`,
      104,
      canvas.height - 114
    );

    const link = document.createElement("a");
    link.download = `undertext-${page.id}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const unchosenClass = previewBlackout
    ? inkStyle === "charcoal"
      ? "word-redacted-charcoal"
      : inkStyle === "gold-leaf"
        ? "word-redacted-gold"
        : "word-redacted-india"
    : inkStyle === "charcoal"
      ? "word-draft-charcoal"
      : inkStyle === "gold-leaf"
        ? "word-draft-gold"
        : "word-draft-india";

  return (
    <section
      className="max-w-[1440px] mx-auto px-3 sm:px-6 py-4 sm:py-6 animate-folio-enter"
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
    >
      {/* Mobile Folio Selector */}
      <div className="lg:hidden mb-3">
        <select
          id="mobile-folio-select"
          name="mobile-folio"
          value={page.id}
          onChange={(e) => onSelectPage(e.target.value)}
          aria-label="Choose classic public-domain folio"
          className="w-full px-3.5 py-2 rounded-xl border text-xs font-medium outline-none"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {pages.map((p) => (
            <option key={p.id} value={p.id}>
              {p.folio_no} · {p.title} ({p.pub_year}) — {p.author}
            </option>
          ))}
        </select>
      </div>

      {/* Negative-Space Reply Locked Banner */}
      {parentPoem && (
        <div
          className="mb-4 px-4 py-3 rounded-2xl border flex flex-wrap items-center justify-between gap-3 text-xs"
          style={{
            backgroundColor: "var(--ink-a-bg)",
            borderColor: "var(--ink-a-border)",
          }}
        >
          <div className="flex items-center gap-2.5">
            <Lock className="w-4 h-4 shrink-0" style={{ color: "var(--ink-a)" }} />
            <span>
              <strong>Carving Negative Space:</strong>{" "}
              <span>
                {parentPoem.word_count_kept} words from{" "}
                <em>{parentPoem.author_label}</em> are held back in Vermilion so
                your reply is carved strictly from what remains.
              </span>
            </span>
          </div>
          <button
            type="button"
            onClick={onClearParentPoem}
            className="px-2.5 py-1 rounded-full border text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <X className="w-3 h-3" />
            <span>Exit Reply Mode</span>
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 items-start">
        {/* LEFT (8/12): TACTILE ARCHIVAL BOOK LEAF */}
        <div className="lg:col-span-8 space-y-3">
          {/* Quiet Instrument Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <div
                className="inline-flex items-center p-0.5 rounded-full border"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setToolMode("keep");
                    setTouchScrollMode(false);
                  }}
                  className="px-3 py-1 rounded-full text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                  style={
                    toolMode === "keep" && !touchScrollMode
                      ? { backgroundColor: "var(--ink-a-bg)", color: "var(--ink-a)" }
                      : { color: "var(--text-secondary)" }
                  }
                >
                  <Brush className="w-3 h-3" />
                  <span>Keep Words</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setToolMode("carve");
                    setTouchScrollMode(false);
                  }}
                  className="px-3 py-1 rounded-full text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                  style={
                    toolMode === "carve" && !touchScrollMode
                      ? { backgroundColor: "var(--bg-subtle)", color: "var(--text-primary)" }
                      : { color: "var(--text-secondary)" }
                  }
                >
                  <Eraser className="w-3 h-3" />
                  <span>Black Out</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTouchScrollMode((v) => !v)}
                  aria-label={touchScrollMode ? "Switch back to carving words" : "Enable scroll mode"}
                  className="sm:hidden px-2.5 py-1 rounded-full text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                  style={
                    touchScrollMode
                      ? { backgroundColor: "var(--ink-b-bg)", color: "var(--ink-b)" }
                      : { color: "var(--text-secondary)" }
                  }
                  title="Toggle mobile scroll lock"
                >
                  <Hand className="w-3 h-3" />
                  <span>{touchScrollMode ? "Scroll" : "Scroll"}</span>
                </button>
              </div>

              {/* 3 Tactile Ink Finishes */}
              <div
                className="inline-flex items-center p-0.5 rounded-full border gap-0.5"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {INK_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-label={`Ink finish: ${opt.label}`}
                    aria-pressed={inkStyle === opt.id}
                    onClick={() => onChangeInkStyle(opt.id)}
                    className="px-2.5 py-1 rounded-full text-[11px] font-medium flex items-center gap-1.5 cursor-pointer"
                    style={
                      inkStyle === opt.id
                        ? { backgroundColor: "var(--bg-subtle)", color: "var(--text-primary)" }
                        : { color: "var(--text-muted)" }
                    }
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{
                        backgroundColor: opt.swatch,
                        boxShadow: "0 0 0 1px rgba(168, 157, 142, 0.55)",
                      }}
                    />
                    <span className="hidden sm:inline">{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPreviewBlackout((v) => !v)}
                aria-pressed={previewBlackout}
                className="px-2.5 py-1 rounded-full border text-[11px] font-medium flex items-center gap-1 cursor-pointer hover:opacity-85"
                style={
                  previewBlackout
                    ? {
                        backgroundColor: "var(--text-primary)",
                        borderColor: "var(--text-primary)",
                        color: "var(--bg-leaf)",
                      }
                    : {
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }
                }
              >
                {previewBlackout ? (
                  <>
                    <EyeOff className="w-3 h-3" />
                    <span>Edit Words</span>
                  </>
                ) : (
                  <>
                    <Eye className="w-3 h-3" />
                    <span>Preview Ink</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleQuickExample}
                className="px-2.5 py-1 rounded-full border text-[11px] font-medium flex items-center gap-1 cursor-pointer hover:opacity-80"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <Sparkles className="w-3 h-3" style={{ color: "var(--ink-a)" }} />
                <span>Sample</span>
              </button>
              <button
                type="button"
                disabled={history.length === 0}
                onClick={handleUndo}
                aria-label="Undo last stroke"
                className="p-1.5 rounded-full border cursor-pointer disabled:opacity-35"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={keptIndices.length === 0}
                onClick={() => {
                  setHistory((h) => [...h.slice(-18), keptIndices]);
                  onChangeKept([]);
                }}
                aria-label="Reset page"
                className="p-1.5 rounded-full border cursor-pointer disabled:opacity-35"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Framed Cotton-Rag Book Leaf */}
          <article className="book-leaf rounded-2xl px-6 py-7 sm:px-11 sm:py-10 relative">
            <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 mb-6 border-b" style={{ borderColor: "var(--border-subtle)" }}>
              <div>
                <div className="folio-eyebrow">
                  {page.folio_no} · {page.chapter_label}
                </div>
                <h1 className="font-book text-2xl sm:text-3xl italic font-normal mt-0.5">
                  {page.title}{" "}
                  <span className="not-italic text-base" style={{ color: "var(--text-muted)" }}>
                    ({page.pub_year})
                  </span>
                </h1>
                <p className="text-xs mt-1" style={{ color: "var(--text-secondary)" }}>
                  Carve a poem from this classic page — then meet a second poem hidden in the words you left behind.
                </p>
              </div>
              <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {previewBlackout
                  ? "Ink preview · click Edit Words to continue carving"
                  : parentPoem
                    ? "Vermilion words held back · tap or drag open words"
                    : "Tap or drag the words you want to keep"}
              </span>
            </div>

            <div
              className={`font-book text-[1.18rem] sm:text-[1.36rem] leading-[1.92] max-w-[58ch] mx-auto ${
                touchScrollMode ? "" : "touch-none"
              }`}
              style={{ textAlign: "justify" }}
            >
              {page.words.map((word, idx) => {
                const isLocked = lockedSet.has(idx);
                const isKept = keptSet.has(idx);
                const tilt = wordTiltDeg(page.id, idx);
                const radius = wordBrushRadius(page.id, idx);

                const className = isLocked
                  ? "word-token word-locked-parent"
                  : isKept
                    ? "word-token word-kept"
                    : `word-token ${unchosenClass}`;

                return (
                  <React.Fragment key={`${page.id}-${idx}`}>
                    <span
                      role="button"
                      tabIndex={isLocked ? -1 : 0}
                      aria-pressed={isKept}
                      aria-disabled={isLocked}
                      className={className}
                      style={{
                        borderRadius: radius,
                        transform:
                          isKept || !previewBlackout
                            ? "rotate(0deg)"
                            : `rotate(${tilt}deg)`,
                        cursor: isLocked ? "not-allowed" : "pointer",
                      }}
                      onPointerDown={(e) => handleWordPointerDown(idx, e)}
                      onPointerEnter={() => handleWordPointerEnter(idx)}
                      onKeyDown={(e) => {
                        if (isLocked) return;
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setHistory((h) => [...h.slice(-18), keptIndices]);
                          applyToken(idx, !isKept);
                        }
                      }}
                    >
                      {word}
                    </span>{" "}
                  </React.Fragment>
                );
              })}
            </div>

            <div
              className="mt-8 pt-3 border-t flex flex-wrap items-center justify-between gap-2 text-[11px]"
              style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}
            >
              <span>{page.provenance_note}</span>
              <span className="font-mono-tab">
                {keptIndices.length} / {page.word_count} words kept
              </span>
            </div>
          </article>
        </div>

        {/* RIGHT (4/12): EXTRACTED POEM MARGIN CARD */}
        <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
          <div className="studio-card rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <span className="folio-eyebrow">
                {parentPoem ? "Your Negative-Space Reply" : "Extracted Poem"}
              </span>
              <span
                className="font-mono-tab text-[11px] px-2 py-0.5 rounded-full border"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                {keptIndices.length} {keptIndices.length === 1 ? "word" : "words"}
              </span>
            </div>

            {/* Live Typeset Poem */}
            <div
              className="min-h-[160px] p-4 rounded-xl border flex flex-col justify-center"
              style={{
                backgroundColor: "var(--bg-leaf)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {poemText ? (
                <pre
                  className="font-book text-[1.22rem] leading-[1.68] whitespace-pre-wrap"
                  style={{ color: "var(--text-primary)" }}
                >
                  {poemText}
                </pre>
              ) : (
                <p
                  className="font-book italic text-base leading-relaxed"
                  style={{ color: "var(--text-muted)" }}
                >
                  Uncover words on the page to hear what hides beneath the ink.
                </p>
              )}
            </div>

            {/* Optional Pen Name */}
            <div className="space-y-1">
              <label className="folio-eyebrow block" htmlFor="poet-pen-name">
                Attribution (optional)
              </label>
              <input
                id="poet-pen-name"
                name="poet-pen-name"
                type="text"
                maxLength={40}
                value={authorLabel}
                onChange={(e) => onChangeAuthorLabel(e.target.value)}
                placeholder="Anonymous Poet"
                className="w-full px-3 py-2 rounded-xl border text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </div>

            {lastError && (
              <div
                className="p-2.5 rounded-xl border text-xs"
                style={{
                  backgroundColor: "var(--ink-a-bg)",
                  borderColor: "var(--ink-a-border)",
                  color: "var(--ink-a)",
                }}
              >
                {lastError}
              </div>
            )}

            {/* Primary CTA: Save & Jump Straight to Dual-Ink X-Ray Twin */}
            <button
              type="button"
              disabled={busy || keptIndices.length === 0}
              onClick={() => void onFindTwin()}
              className="w-full py-3 px-4 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-opacity hover:opacity-92 disabled:opacity-45"
              style={{
                backgroundColor: "var(--ink-a)",
                color: "#fcfaf5",
              }}
            >
              <span>
                {busy
                  ? "Finding your twin..."
                  : parentPoem
                    ? "Seal Reply & View X-Ray"
                    : "Find My Negative-Space Twin"}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {/* Secondary Export & Share Controls */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={keptIndices.length === 0 || busy}
                onClick={() => void handleCopyLink()}
                className="py-2 px-3 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {copiedUrl ? (
                  <>
                    <Check className="w-3.5 h-3.5" style={{ color: "var(--ink-b)" }} />
                    <span>Link Copied</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Share Link</span>
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={keptIndices.length === 0}
                onClick={handleExportPng}
                className="py-2 px-3 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Save PNG</span>
              </button>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
