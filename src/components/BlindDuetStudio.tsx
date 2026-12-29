"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Link2,
  Lock,
  RotateCcw,
  ShieldCheck,
  Unlock,
  Users,
} from "lucide-react";
import {
  extractPoemText,
  intersectIndices,
  parseMultirange,
  wordBrushRadius,
  wordTiltDeg,
  type InkStyle,
} from "@/lib/multirange";
import type { BookPageSeed } from "@/lib/public-domain-pages";
import {
  commitBlindDuetSlot,
  createBlindDuetAndSealSlotA,
  fetchBlindDuet,
  getOrCreatePoetToken,
  resetLocalDemoDuet,
  type BlindDuetRecord,
  type DuetSubmissionRecord,
} from "@/lib/undertext-client";

interface BlindDuetStudioProps {
  page: BookPageSeed;
  pages: BookPageSeed[];
  inkStyle: InkStyle;
  initialDuetSlug?: string | null;
  onOpenProofDrawer: () => void;
}

export function BlindDuetStudio({
  page,
  pages,
  inkStyle,
  initialDuetSlug,
  onOpenProofDrawer,
}: BlindDuetStudioProps) {
  const [duet, setDuet] = useState<BlindDuetRecord | null>(null);
  const [subs, setSubs] = useState<DuetSubmissionRecord[]>([]);
  const [draftKept, setDraftKept] = useState<number[]>([]);
  const [labelInput, setLabelInput] = useState("Guest Poet B");
  const [titleInput, setTitleInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [lastMergeAction, setLastMergeAction] = useState<string | null>(null);

  const loadDuet = async (slugOrId: string) => {
    setErrorMsg(null);
    const res = await fetchBlindDuet(slugOrId);
    setDuet(res.duet);
    setSubs(res.visibleSubmissions);
    setDraftKept([]);
    setLastMergeAction(null);
  };

  useEffect(() => {
    let cancelled = false;
    const target = initialDuetSlug || "duet-demo-sealed";
    void (async () => {
      const res = await fetchBlindDuet(target);
      if (cancelled) return;
      setDuet(res.duet);
      setSubs(res.visibleSubmissions);
    })();
    return () => {
      cancelled = true;
    };
  }, [initialDuetSlug]);

  const duetPage = useMemo(() => {
    if (!duet) return page;
    return pages.find((p) => p.id === duet.page_id) ?? page;
  }, [duet, page, pages]);

  const draftSet = useMemo(() => new Set(draftKept), [draftKept]);
  const draftPoemText = useMemo(
    () => extractPoemText(duetPage.words, draftKept),
    [duetPage.words, draftKept]
  );

  const subA = subs.find((s) => s.slot === "A") ?? null;
  const subB = subs.find((s) => s.slot === "B") ?? null;
  const sharedIndices = useMemo(() => {
    if (!subA || !subB) return new Set<number>();
    return new Set(
      intersectIndices(parseMultirange(subA.spans), parseMultirange(subB.spans))
    );
  }, [subA, subB]);

  const setA = useMemo(
    () => new Set(subA ? parseMultirange(subA.spans) : []),
    [subA]
  );
  const setB = useMemo(
    () => new Set(subB ? parseMultirange(subB.spans) : []),
    [subB]
  );

  const toggleDraftWord = (idx: number) => {
    setDraftKept((curr) =>
      curr.includes(idx)
        ? curr.filter((x) => x !== idx)
        : [...curr, idx].sort((a, b) => a - b)
    );
  };

  const handleQuickPickDraft = () => {
    // Pick 7 evocative words different from typical opening words
    const picks: number[] = [];
    for (let i = 18; i < duetPage.word_count && picks.length < 7; i += 21) {
      picks.push(i);
    }
    setDraftKept(picks);
  };

  const handleCreateOwnDuet = async () => {
    if (draftKept.length === 0) {
      setErrorMsg("Pick at least 1 word before sealing Slot A.");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await createBlindDuetAndSealSlotA({
        pageId: page.id,
        title: titleInput || `${page.title} Blind Duet`,
        authorLabel: labelInput || "Partner A",
        keptIndices: draftKept,
        inkStyle,
      });
      if (!res.ok || !res.duet) {
        setErrorMsg(res.error ?? "Could not create Blind Duet.");
        return;
      }
      await loadDuet(res.duet.slug);
    } finally {
      setBusy(false);
    }
  };

  const handleSealPartnerB = async () => {
    if (!duet) return;
    if (draftKept.length === 0) {
      setErrorMsg("Keep at least 1 word before sealing Partner B.");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await commitBlindDuetSlot({
        duetId: duet.id,
        slot: "B",
        authorLabel: labelInput || "Partner B",
        keptIndices: draftKept,
        inkStyle,
        pageId: duet.page_id,
      });
      if (!res.ok || !res.result) {
        setErrorMsg(res.error ?? "Failed to seal Partner B.");
        return;
      }
      setLastMergeAction(res.result.merge_action);
      const updated = await fetchBlindDuet(duet.id);
      setDuet(updated.duet);
      setSubs(updated.visibleSubmissions);
    } finally {
      setBusy(false);
    }
  };

  const handleCopyInvite = async () => {
    if (!duet) return;
    const url = `${window.location.origin}/?duet=${encodeURIComponent(duet.slug)}`;
    try {
      await navigator.clipboard.writeText(url);
      setInviteCopied(true);
      window.setTimeout(() => setInviteCopied(false), 2400);
    } catch {
      setErrorMsg(`Share link: ${url}`);
    }
  };

  const isMySlotA = Boolean(subA && subA.author_token === getOrCreatePoetToken());

  return (
    <section className="max-w-[1440px] mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5 animate-folio-enter">
      {/* Header & Chamber Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4" style={{ color: "var(--ink-b)" }} />
            <span className="folio-eyebrow">
              PostgreSQL 17 RLS · Atomic Mutual Reveal
            </span>
          </div>
          <h1 className="font-book text-2xl sm:text-3xl font-semibold mt-0.5">
            {duet ? duet.title : "Start a Blind Duet"}
          </h1>
          <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
            Neither poet can read the other’s poem—even in browser DevTools—until
            both seal their half and PostgreSQL 17’s <code>MERGE</code> unlocks the room together.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              resetLocalDemoDuet();
              void loadDuet("duet-demo-sealed");
            }}
            className="px-3 py-1.5 rounded-full border text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Judge Split-Screen Demo</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setDuet(null);
              setSubs([]);
              setDraftKept([]);
              setLabelInput("Partner A");
              setTitleInput("");
            }}
            className="px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: "var(--ink-a)",
              color: "#fcfaf5",
            }}
          >
            + New Invite Link
          </button>
        </div>
      </div>

      {/* MODE A: CREATE A NEW REAL BLIND DUET (Seal Slot A -> Share ?duet=...) */}
      {!duet && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 book-leaf rounded-2xl px-6 py-7 sm:px-10 sm:py-9 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: "var(--border-subtle)" }}>
              <span className="folio-eyebrow">
                {page.folio_no} · {page.title} ({page.pub_year})
              </span>
              <button
                type="button"
                onClick={handleQuickPickDraft}
                className="text-xs font-medium underline cursor-pointer"
                style={{ color: "var(--ink-b)" }}
              >
                Auto-pick 7 sample words
              </button>
            </div>
            <div className="font-book text-[1.15rem] sm:text-[1.3rem] leading-[1.9] max-w-[58ch] mx-auto" style={{ textAlign: "justify" }}>
              {page.words.map((word, idx) => {
                const kept = draftSet.has(idx);
                return (
                  <React.Fragment key={`new-duet-${idx}`}>
                    <span
                      role="button"
                      tabIndex={0}
                      className={`word-token ${kept ? "word-kept" : "word-redacted-india"}`}
                      style={{
                        borderRadius: wordBrushRadius(page.id, idx),
                        transform: kept ? "rotate(0deg)" : `rotate(${wordTiltDeg(page.id, idx)}deg)`,
                        cursor: "pointer",
                      }}
                      onClick={() => toggleDraftWord(idx)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          toggleDraftWord(idx);
                        }
                      }}
                    >
                      {word}
                    </span>{" "}
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          <aside className="lg:col-span-4 studio-card rounded-2xl p-5 space-y-4">
            <div className="folio-eyebrow">Seal Slot A &amp; Invite a Friend</div>
            <div className="space-y-2.5 text-xs">
              <input
                type="text"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="Duet Title (e.g. Midnight Frankenstein)"
                className="w-full px-3 py-2 rounded-xl border outline-none"
                style={{ backgroundColor: "var(--bg-subtle)", borderColor: "var(--border-subtle)" }}
              />
              <input
                type="text"
                value={labelInput}
                onChange={(e) => setLabelInput(e.target.value)}
                placeholder="Your Pen Name"
                className="w-full px-3 py-2 rounded-xl border outline-none"
                style={{ backgroundColor: "var(--bg-subtle)", borderColor: "var(--border-subtle)" }}
              />
            </div>

            <div className="p-3.5 rounded-xl border min-h-[110px]" style={{ backgroundColor: "var(--bg-leaf)", borderColor: "var(--border-subtle)" }}>
              {draftPoemText ? (
                <pre className="font-book text-[1.08rem] leading-[1.6] whitespace-pre-wrap">{draftPoemText}</pre>
              ) : (
                <p className="font-book italic text-sm" style={{ color: "var(--text-muted)" }}>
                  Tap words on the page to draft Slot A.
                </p>
              )}
            </div>

            {errorMsg && <p className="text-xs" style={{ color: "var(--ink-a)" }}>{errorMsg}</p>}

            <button
              type="button"
              disabled={busy || draftKept.length === 0}
              onClick={() => void handleCreateOwnDuet()}
              className="w-full py-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
              style={{ backgroundColor: "var(--ink-a)", color: "#fcfaf5" }}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>{busy ? "Sealing..." : "Seal Slot A & Create Invite Link"}</span>
            </button>
          </aside>
        </div>
      )}

      {/* MODE B: SEALED CHAMBER (Split-Screen Proof of RLS withholding Partner A!) */}
      {duet && duet.status === "sealed" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Partner A Chamber — Physically Sealed by PostgreSQL RLS */}
          <div
            className="lg:col-span-4 studio-card rounded-2xl p-6 space-y-4 border-2 border-dashed"
            style={{ borderColor: isMySlotA ? "var(--ink-b-border)" : "var(--ink-a-border)" }}
          >
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4" style={{ color: "var(--ink-a)" }} />
              <span className="folio-eyebrow" style={{ color: "var(--ink-a)" }}>
                Slot A · {isMySlotA ? "Your Sealed Half" : "Partner A Sealed"}
              </span>
            </div>

            {isMySlotA && subA ? (
              <>
                <div className="p-4 rounded-xl border" style={{ backgroundColor: "var(--bg-leaf)", borderColor: "var(--border-subtle)" }}>
                  <pre className="font-book text-[1.1rem] leading-[1.65] whitespace-pre-wrap">
                    {subA.poem_text}
                  </pre>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                  Share this invite link with a friend. They cannot see your poem until they seal Slot B.
                </p>
                <button
                  type="button"
                  onClick={() => void handleCopyInvite()}
                  className="w-full py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                  style={{ backgroundColor: "var(--ink-b)", color: "#fcfaf5" }}
                >
                  {inviteCopied ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                  <span>{inviteCopied ? "Invite Link Copied!" : "Copy Blind-Duet Invite Link"}</span>
                </button>
              </>
            ) : (
              <>
                <div
                  className="p-6 rounded-xl border text-center space-y-2"
                  style={{ backgroundColor: "var(--bg-subtle)", borderColor: "var(--border-subtle)" }}
                >
                  <ShieldCheck className="w-7 h-7 mx-auto" style={{ color: "var(--ink-a)" }} />
                  <div className="font-mono-tab text-xs font-semibold">
                    SEALED BY POSTGRES RLS
                  </div>
                  <p className="text-[11px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                    <strong>0 rows returned</strong> for Partner A’s submission over{" "}
                    <code>GET /rest/duet_submissions</code>. Seal your words on the
                    right to unlock both poems simultaneously.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenProofDrawer}
                  className="w-full py-2 rounded-xl border text-xs font-medium cursor-pointer"
                  style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
                >
                  Verify 0 Rows in Engine Proof ↗
                </button>
              </>
            )}
          </div>

          {/* Partner B Live Carving Leaf */}
          <div className="lg:col-span-8 space-y-4">
            <div className="book-leaf rounded-2xl px-6 py-7 sm:px-10 sm:py-9 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: "var(--border-subtle)" }}>
                <span className="folio-eyebrow">
                  Slot B · Carve Blind on {duetPage.title} ({duetPage.pub_year})
                </span>
                <button
                  type="button"
                  onClick={handleQuickPickDraft}
                  className="text-xs font-medium underline cursor-pointer"
                  style={{ color: "var(--ink-b)" }}
                >
                  Quick-pick 7 words
                </button>
              </div>
              <div className="font-book text-[1.15rem] sm:text-[1.28rem] leading-[1.9] max-w-[58ch] mx-auto" style={{ textAlign: "justify" }}>
                {duetPage.words.map((word, idx) => {
                  const kept = draftSet.has(idx);
                  return (
                    <React.Fragment key={`slotb-${idx}`}>
                      <span
                        role="button"
                        tabIndex={0}
                        className={`word-token ${kept ? "word-kept" : "word-redacted-india"}`}
                        style={{
                          borderRadius: wordBrushRadius(duetPage.id, idx),
                          transform: kept ? "rotate(0deg)" : `rotate(${wordTiltDeg(duetPage.id, idx)}deg)`,
                          cursor: "pointer",
                        }}
                        onClick={() => toggleDraftWord(idx)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            toggleDraftWord(idx);
                          }
                        }}
                      >
                        {word}
                      </span>{" "}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>

            <div className="studio-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs">
                <input
                  type="text"
                  value={labelInput}
                  onChange={(e) => setLabelInput(e.target.value)}
                  placeholder="Your Name"
                  className="px-3 py-2 rounded-xl border outline-none w-40"
                  style={{ backgroundColor: "var(--bg-subtle)", borderColor: "var(--border-subtle)" }}
                />
                <span className="font-mono-tab text-[11px]" style={{ color: "var(--text-muted)" }}>
                  {draftKept.length} words drafted
                </span>
              </div>

              {errorMsg && <span className="text-xs" style={{ color: "var(--ink-a)" }}>{errorMsg}</span>}

              <button
                type="button"
                disabled={busy || draftKept.length === 0}
                onClick={() => void handleSealPartnerB()}
                className="px-5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-45"
                style={{ backgroundColor: "var(--ink-b)", color: "#fcfaf5" }}
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>
                  {busy
                    ? "Running PG17 MERGE..."
                    : "Seal Slot B & Trigger Atomic Reveal"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODE C: REVEALED MUTUAL DUET (Dual-Ink X-Ray Spread!) */}
      {duet && duet.status === "revealed" && (
        <div className="space-y-5 animate-stamp-reveal">
          <div
            className="p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3"
            style={{ backgroundColor: "var(--ink-b-bg)", borderColor: "var(--ink-b-border)" }}
          >
            <div className="flex items-center gap-2.5 text-sm font-medium">
              <Unlock className="w-4 h-4" style={{ color: "var(--ink-b)" }} />
              <span>
                <strong>Both Poems Unveiled Together</strong>
                {lastMergeAction ? ` (PG17 MERGE ${lastMergeAction})` : ""} —{" "}
                {duet.shared_word_count === 0
                  ? "0 shared words! Two completely disjoint minds."
                  : `${duet.shared_word_count} shared hinge word${duet.shared_word_count === 1 ? "" : "s"} highlighted in gold.`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyInvite()}
              className="px-3 py-1.5 rounded-full border text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>{inviteCopied ? "Copied!" : "Share Reveal"}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 book-leaf rounded-2xl px-6 py-7 sm:px-10 sm:py-9">
              <div className="font-book text-[1.15rem] sm:text-[1.3rem] leading-[1.9] max-w-[58ch] mx-auto" style={{ textAlign: "justify" }}>
                {duetPage.words.map((word, idx) => {
                  const isShared = sharedIndices.has(idx);
                  const inA = setA.has(idx);
                  const inB = setB.has(idx);
                  const cls = isShared
                    ? "word-token word-xray-hinge"
                    : inA
                      ? "word-token word-xray-a"
                      : inB
                        ? "word-token word-xray-b"
                        : "word-token word-xray-ghost";
                  return (
                    <React.Fragment key={`rev-${idx}`}>
                      <span className={cls} style={{ borderRadius: wordBrushRadius(duetPage.id, idx) }}>
                        {word}
                      </span>{" "}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>

            <aside className="lg:col-span-4 space-y-4">
              {subA && (
                <div className="studio-card rounded-2xl p-5 border-l-4 space-y-2" style={{ borderLeftColor: "var(--ink-a)" }}>
                  <div className="folio-eyebrow" style={{ color: "var(--ink-a)" }}>
                    Slot A · {subA.author_label}
                  </div>
                  <pre className="font-book text-[1.1rem] leading-[1.6] whitespace-pre-wrap">{subA.poem_text}</pre>
                </div>
              )}
              {subB && (
                <div className="studio-card rounded-2xl p-5 border-l-4 space-y-2" style={{ borderLeftColor: "var(--ink-b)" }}>
                  <div className="folio-eyebrow" style={{ color: "var(--ink-b)" }}>
                    Slot B · {subB.author_label}
                  </div>
                  <pre className="font-book text-[1.1rem] leading-[1.6] whitespace-pre-wrap">{subB.poem_text}</pre>
                </div>
              )}
            </aside>
          </div>
        </div>
      )}
    </section>
  );
}
