"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  Check,
  Eye,
  EyeOff,
  Link2,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Unlock,
  Users,
  X,
} from "lucide-react";
import {
  extractPoemText,
  intersectIndices,
  parseMultirange,
  wordBrushRadius,
  wordTiltDeg,
  type InkStyle,
} from "@/lib/multirange";
import {
  STARTER_POEMS,
  type BookPageSeed,
} from "@/lib/public-domain-pages";
import {
  commitBlindDuetSlot,
  createBlindDuetAndSealSlotA,
  fetchBlindDuet,
  getOrStartSessionDemoDuet,
  getTrackedDuetsServerSnapshot,
  getTrackedDuetsSnapshot,
  hydrateTrackedDuets,
  markTrackedDuetViewed,
  peekBlindDuetStatus,
  removeTrackedDuet,
  startFreshJudgeDemoDuet,
  subscribeTrackedDuets,
  upsertTrackedDuet,
  type BlindDuetRecord,
  type DuetSubmissionRecord,
} from "@/lib/undertext-client";

interface BlindDuetStudioProps {
  page: BookPageSeed;
  pages: BookPageSeed[];
  inkStyle: InkStyle;
  initialDuetSlug?: string | null;
  onSelectDuetSlug?: (slug: string | null) => void;
  onOpenProofDrawer: (tab?: "ranges" | "rls") => void;
}

export function BlindDuetStudio({
  page,
  pages,
  inkStyle,
  initialDuetSlug,
  onSelectDuetSlug,
  onOpenProofDrawer,
}: BlindDuetStudioProps) {
  const trackedDuets = useSyncExternalStore(
    subscribeTrackedDuets,
    getTrackedDuetsSnapshot,
    getTrackedDuetsServerSnapshot
  );

  const [duet, setDuet] = useState<BlindDuetRecord | null>(null);
  const [subs, setSubs] = useState<DuetSubmissionRecord[]>([]);
  const [draftKept, setDraftKept] = useState<number[]>([]);
  const [labelInput, setLabelInput] = useState("Poet B");
  const [titleInput, setTitleInput] = useState("");
  const [sampleCursor, setSampleCursor] = useState(1);
  const [busy, setBusy] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const [previewBlackout, setPreviewBlackout] = useState(false);
  const [showSelfTestB, setShowSelfTestB] = useState(false);
  const [autoRevealedJustNow, setAutoRevealedJustNow] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);
  const duetReqRef = useRef(0);
  const internalSlugChangeRef = useRef(false);

  const syncUrlToDuet = useCallback((slug: string | null) => {
    if (typeof window === "undefined") return;
    const nextUrl = slug
      ? `/?duet=${encodeURIComponent(slug)}`
      : window.location.pathname;
    try {
      window.history.replaceState(null, "", nextUrl);
    } catch {
      // Ignore history errors
    }
  }, []);

  const loadDuet = useCallback(
    async (
      slugOrId: string,
      opts?: { fromAutoReveal?: boolean; syncUrl?: boolean }
    ) => {
      const reqId = ++duetReqRef.current;
      setErrorMsg(null);
      setInitializing(true);
      try {
        const res = await fetchBlindDuet(slugOrId);
        if (reqId !== duetReqRef.current) return;
        setDuet(res.duet);
        setSubs(res.visibleSubmissions);
        setDraftKept([]);
        setPreviewBlackout(false);
        setShowSelfTestB(false);
        setAutoRevealedJustNow(Boolean(opts?.fromAutoReveal));
        if (res.duet) {
          markTrackedDuetViewed(res.duet.id);
          if (opts?.syncUrl) {
            syncUrlToDuet(res.duet.slug);
          }
          internalSlugChangeRef.current = true;
          onSelectDuetSlug?.(res.duet.slug);
        }
        if (opts?.fromAutoReveal) {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      } finally {
        if (reqId === duetReqRef.current) setInitializing(false);
      }
    },
    [onSelectDuetSlug, syncUrlToDuet]
  );

  const handleStartNewDemoRoom = async (pageId: string) => {
    const reqId = ++duetReqRef.current;
    setErrorMsg(null);
    setBusy(true);
    setInitializing(true);
    setAutoRevealedJustNow(false);
    setShowSelfTestB(false);
    try {
      const res = await startFreshJudgeDemoDuet(pageId);
      if (reqId !== duetReqRef.current) return;
      setDuet(res.duet);
      setSubs(res.visibleSubmissions);
      setDraftKept([]);
      setPreviewBlackout(false);
      internalSlugChangeRef.current = true;
      onSelectDuetSlug?.(null);
      syncUrlToDuet(null);
    } finally {
      if (reqId === duetReqRef.current) {
        setBusy(false);
        setInitializing(false);
      }
    }
  };

  useEffect(() => {
    if (internalSlugChangeRef.current) {
      internalSlugChangeRef.current = false;
      return;
    }
    let active = true;
    const reqId = ++duetReqRef.current;
    void (async () => {
      setInitializing(true);
      const localTracked = hydrateTrackedDuets();
      let res;
      if (initialDuetSlug) {
        res = await fetchBlindDuet(initialDuetSlug);
      } else {
        // Smart Resume: prefer any unread revealed duet, then a waiting Slot A invite, then most recent personal duet
        const preferred =
          localTracked.find((d) => d.unreadReveal) ??
          localTracked.find((d) => d.status === "sealed" && d.mySlot === "A") ??
          localTracked[0] ??
          null;
        res = preferred
          ? await fetchBlindDuet(preferred.slug)
          : await getOrStartSessionDemoDuet(page.id);
      }
      if (!active || reqId !== duetReqRef.current) return;
      setDuet(res.duet);
      setSubs(res.visibleSubmissions);
      setInitializing(false);
      if (res.duet && !res.duet.id.startsWith("judge-demo-") && !res.duet.id.startsWith("duet-demo-")) {
        markTrackedDuetViewed(res.duet.id);
        syncUrlToDuet(res.duet.slug);
      }
    })();
    return () => {
      active = false;
    };
    // Only re-run when deep-link slug changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    const pool = STARTER_POEMS.filter((s) => s.page_id === duetPage.id);
    if (pool.length === 0) return;
    const pick = pool[sampleCursor % pool.length];
    setSampleCursor((c) => c + 1);
    setDraftKept([...pick.kept_indices]);
  };

  const handleCreateOwnDuet = async () => {
    if (draftKept.length < 3) {
      setErrorMsg("Pick at least 3 words before sealing Poet A.");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await createBlindDuetAndSealSlotA({
        pageId: page.id,
        title: titleInput || `${page.title} Blind Duet`,
        authorLabel: labelInput || "Poet A",
        keptIndices: draftKept,
        inkStyle,
      });
      if (!res.ok || !res.duet) {
        setErrorMsg(res.error ?? "Could not create Blind Duet.");
        return;
      }
      await loadDuet(res.duet.slug, { syncUrl: true });
      setLabelInput("Poet B");
    } finally {
      setBusy(false);
    }
  };

  const handleSealPartnerB = async () => {
    if (!duet) return;
    if (draftKept.length < 3) {
      setErrorMsg("Pick at least 3 words before sealing your poem.");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await commitBlindDuetSlot({
        duetId: duet.id,
        slot: "B",
        authorLabel: labelInput || "Poet B",
        keptIndices: draftKept,
        inkStyle,
        pageId: duet.page_id,
      });
      if (!res.ok || !res.result) {
        setErrorMsg(res.error ?? "Failed to seal Poet B.");
        return;
      }
      const updated = await fetchBlindDuet(duet.id);
      setDuet(updated.duet);
      setSubs(updated.visibleSubmissions);
      setShowSelfTestB(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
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

  // While sealed, RLS only returns Poet A's row if the current caller owns it.
  const isMySlotA = Boolean(duet && duet.status === "sealed" && subA);
  const isRealPersonalDuet = Boolean(
    duet && !duet.id.startsWith("judge-demo-") && !duet.id.startsWith("duet-demo-")
  );

  // Live Auto-Reveal Polling for Poet A while waiting on their friend
  const checkDuetRevealedNow = useCallback(
    async (manual = false) => {
      if (!duet || duet.status !== "sealed" || !isMySlotA) return;
      if (manual) setCheckingStatus(true);
      try {
        const latest = await peekBlindDuetStatus(duet.id);
        if (latest && latest.status === "revealed") {
          if (isRealPersonalDuet) {
            upsertTrackedDuet({
              ...latest,
              mySlot: "A",
              unreadReveal: false,
            });
          }
          await loadDuet(latest.slug, { fromAutoReveal: true, syncUrl: true });
        }
      } finally {
        if (manual) setCheckingStatus(false);
      }
    },
    [duet, isMySlotA, isRealPersonalDuet, loadDuet]
  );

  useEffect(() => {
    if (!duet || duet.status !== "sealed" || !isMySlotA) return;
    const runVisibleCheck = () => {
      if (document.visibilityState === "visible") {
        void checkDuetRevealedNow(false);
      }
    };
    const interval = window.setInterval(runVisibleCheck, 5000);
    window.addEventListener("focus", runVisibleCheck);
    document.addEventListener("visibilitychange", runVisibleCheck);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", runVisibleCheck);
      document.removeEventListener("visibilitychange", runVisibleCheck);
    };
  }, [duet, isMySlotA, checkDuetRevealedNow]);

  const duetUnchosenClass = previewBlackout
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
    <section className="max-w-[1440px] mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-24 space-y-5 animate-folio-enter">
      {/* Header & Chamber Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4" style={{ color: "var(--ink-b)" }} />
            <span className="folio-eyebrow">
              Blind Duet · Mutual Reveal
            </span>
          </div>
          <h1 className="font-book text-2xl sm:text-3xl font-semibold mt-0.5">
            {initializing && !duet
              ? "Preparing a Fresh Sealed Room..."
              : duet
                ? duet.title
                : "Start a Blind Duet"}
          </h1>
          <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
            Two poets carve the same page in secret. Neither poem leaves the
            server until both of you seal your half and unlock together.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleStartNewDemoRoom(page.id)}
            className="px-3 py-1.5 rounded-full border text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Fresh Sealed Room</span>
          </button>

          <button
            type="button"
            onClick={() => void loadDuet("duet-demo-revealed")}
            className="px-3 py-1.5 rounded-full border text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor: "var(--ink-b-bg)",
              borderColor: "var(--ink-b-border)",
              color: "var(--ink-b)",
            }}
          >
            <Unlock className="w-3.5 h-3.5" />
            <span>View Revealed Example</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setDuet(null);
              setSubs([]);
              setDraftKept([]);
              setPreviewBlackout(false);
              setShowSelfTestB(false);
              setAutoRevealedJustNow(false);
              setLabelInput("Poet A");
              setTitleInput("");
              internalSlugChangeRef.current = true;
              onSelectDuetSlug?.(null);
              syncUrlToDuet(null);
            }}
            className="px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: "var(--ink-a)",
              color: "#fcfaf5",
            }}
          >
            + Invite a Friend
          </button>
        </div>
      </div>

      {/* YOUR SHARED DUETS TRACKER — never lose a sent invite or miss when a friend finishes */}
      {trackedDuets.length > 0 && (
        <div
          className="rounded-2xl border p-3 flex flex-wrap items-center gap-2"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <span
            className="text-[10px] font-semibold uppercase tracking-widest px-1.5"
            style={{ color: "var(--text-muted)" }}
          >
            Your Duets
          </span>
          {trackedDuets.map((entry) => {
            const selected = duet?.id === entry.id;
            const revealed = entry.status === "revealed";
            return (
              <div
                key={entry.id}
                className="inline-flex items-center rounded-full border text-xs transition-colors"
                style={{
                  backgroundColor: selected
                    ? revealed
                      ? "var(--ink-b-bg)"
                      : "var(--ink-a-bg)"
                    : "var(--bg-subtle)",
                  borderColor: entry.unreadReveal
                    ? "var(--ink-b)"
                    : selected
                      ? revealed
                        ? "var(--ink-b-border)"
                        : "var(--ink-a-border)"
                      : "var(--border-subtle)",
                }}
              >
                <button
                  type="button"
                  onClick={() => void loadDuet(entry.slug, { syncUrl: true })}
                  className="pl-3 pr-1.5 py-1.5 flex items-center gap-1.5 cursor-pointer"
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${!revealed ? "animate-pulse" : ""}`}
                    style={{
                      backgroundColor: revealed ? "var(--ink-b)" : "var(--ink-a)",
                    }}
                  />
                  <span className="font-medium max-w-[160px] truncate">
                    {entry.title}
                  </span>
                  <span
                    className="text-[10px] font-semibold"
                    style={{
                      color: revealed ? "var(--ink-b)" : "var(--text-secondary)",
                    }}
                  >
                    {entry.unreadReveal
                      ? "NEW · View!"
                      : revealed
                        ? "Revealed"
                        : "Waiting..."}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${entry.title} from Your Duets`}
                  onClick={() => removeTrackedDuet(entry.id)}
                  className="pr-2.5 pl-0.5 py-1.5 opacity-60 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* MODE A: CREATE A NEW REAL BLIND DUET (Seal Slot A -> Share ?duet=...) */}
      {!initializing && !duet && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 book-leaf rounded-2xl px-6 py-7 sm:px-10 sm:py-9 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: "var(--border-subtle)" }}>
              <span className="folio-eyebrow">
                {page.folio_no} · {page.title} ({page.pub_year})
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setPreviewBlackout((v) => !v)}
                  className="text-xs font-medium flex items-center gap-1 cursor-pointer"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {previewBlackout ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{previewBlackout ? "Edit Words" : "Preview Ink"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleQuickPickDraft}
                  className="text-xs font-medium underline cursor-pointer"
                  style={{ color: "var(--ink-b)" }}
                >
                  Sample
                </button>
              </div>
            </div>
            <div className="font-book text-[1.15rem] sm:text-[1.3rem] leading-[1.9] max-w-[58ch] mx-auto" style={{ textAlign: "justify" }}>
              {page.words.map((word, idx) => {
                const kept = draftSet.has(idx);
                return (
                  <React.Fragment key={`new-duet-${idx}`}>
                    <span
                      role="button"
                      tabIndex={0}
                      className={`word-token ${kept ? "word-kept" : duetUnchosenClass}`}
                      style={{
                        borderRadius: wordBrushRadius(page.id, idx),
                        transform: kept || !previewBlackout ? "rotate(0deg)" : `rotate(${wordTiltDeg(page.id, idx)}deg)`,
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
            <div className="folio-eyebrow">Seal Poet A &amp; Invite a Friend</div>
            <div className="space-y-2.5 text-xs">
              <input
                type="text"
                id="duet-title-input"
                name="duet-title"
                aria-label="Duet Title"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="Duet Title (e.g. Midnight Frankenstein)"
                className="w-full px-3 py-2 rounded-xl border outline-none"
                style={{ backgroundColor: "var(--bg-subtle)", borderColor: "var(--border-subtle)" }}
              />
              <input
                type="text"
                id="duet-author-a"
                name="duet-author-a"
                aria-label="Your Pen Name"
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
                  Tap words on the page to draft your poem.
                </p>
              )}
            </div>

            {errorMsg && <p className="text-xs" style={{ color: "var(--ink-a)" }}>{errorMsg}</p>}

            <button
              type="button"
              disabled={busy || draftKept.length < 3}
              onClick={() => void handleCreateOwnDuet()}
              className="w-full py-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
              style={{ backgroundColor: "var(--ink-a)", color: "#fcfaf5" }}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>
                {busy
                  ? "Sealing..."
                  : draftKept.length < 3
                    ? `Pick ${3 - draftKept.length} more word${3 - draftKept.length === 1 ? "" : "s"} to seal`
                    : "Seal Poet A & Create Invite Link"}
              </span>
            </button>
          </aside>
        </div>
      )}

      {/* MODE B: SEALED CHAMBER (Split-Screen Proof OR Live Auto-Reveal Waiting Room for Poet A!) */}
      {duet && duet.status === "sealed" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Partner A Chamber — Physically Sealed by PostgreSQL RLS */}
          <div
            className={`${isMySlotA && isRealPersonalDuet && !showSelfTestB ? "lg:col-span-12 max-w-2xl mx-auto w-full" : "lg:col-span-4"} studio-card rounded-2xl p-6 space-y-4 border-2 border-dashed`}
            style={{ borderColor: isMySlotA ? "var(--ink-b-border)" : "var(--ink-a-border)" }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4" style={{ color: "var(--ink-a)" }} />
                <span className="folio-eyebrow" style={{ color: "var(--ink-a)" }}>
                  Poet A · {isMySlotA ? "Your Sealed Poem" : "Sealed & Waiting"}
                </span>
              </div>
              {isMySlotA && (
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium"
                  style={{ backgroundColor: "var(--ink-b-bg)", color: "var(--ink-b)" }}
                >
                  <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ backgroundColor: "var(--ink-b)" }} />
                  Live Waiting Room
                </span>
              )}
            </div>

            {isMySlotA && subA ? (
              <>
                <div className="p-4 rounded-xl border" style={{ backgroundColor: "var(--bg-leaf)", borderColor: "var(--border-subtle)" }}>
                  <pre className="font-book text-[1.15rem] leading-[1.65] whitespace-pre-wrap">
                    {subA.poem_text}
                  </pre>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                  <strong>No second link needed:</strong> Send this invite link to a friend.
                  They cannot see your poem until they finish theirs. The moment they seal
                  it, <strong>this page unlocks both poems automatically</strong> — and you
                  will also see a <strong>Ready</strong> alert on the Blind Duet tab if you
                  switch tabs or come back later.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyInvite()}
                    className="flex-1 min-w-[200px] py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                    style={{ backgroundColor: "var(--ink-b)", color: "#fcfaf5" }}
                  >
                    {inviteCopied ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                    <span>{inviteCopied ? "Invite Link Copied!" : "Copy Blind-Duet Invite Link"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={checkingStatus}
                    onClick={() => void checkDuetRevealedNow(true)}
                    className="py-2.5 px-4 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${checkingStatus ? "animate-spin" : ""}`} />
                    <span>{checkingStatus ? "Checking..." : "Check Now"}</span>
                  </button>
                </div>
                {isRealPersonalDuet && (
                  <button
                    type="button"
                    onClick={() => setShowSelfTestB((v) => !v)}
                    className="text-[11px] font-medium underline cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {showSelfTestB ? "Hide Poet B self-test" : "Want to test Poet B yourself on this device?"}
                  </button>
                )}
              </>
            ) : (
              <>
                <div
                  className="p-6 rounded-xl border text-center space-y-2"
                  style={{ backgroundColor: "var(--bg-subtle)", borderColor: "var(--border-subtle)" }}
                >
                  <ShieldCheck className="w-7 h-7 mx-auto" style={{ color: "var(--ink-a)" }} />
                  <div className="text-xs font-semibold tracking-wide uppercase">
                    Sealed Until You Finish
                  </div>
                  <p className="text-[11px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                    Poet A has already sealed a poem from this page. It is held
                    privately on the server until you seal your half — then both
                    poems appear together.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenProofDrawer("rls")}
                  className="w-full py-2 rounded-xl border text-xs font-medium cursor-pointer"
                  style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
                >
                  How is it kept secret? ↗
                </button>
              </>
            )}
          </div>

          {/* Poet B Live Carving Leaf */}
          {(!isMySlotA || !isRealPersonalDuet || showSelfTestB) && (
          <div className="lg:col-span-8 space-y-4">
            {/* Compact Top Action Bar so CTA & live draft preview are never buried below 180 words */}
            <div className="studio-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex-1 min-w-[200px] space-y-1">
                <div className="flex items-center gap-2 text-xs">
                  <input
                    type="text"
                    id="duet-author-b"
                    name="duet-author-b"
                    aria-label="Your Name"
                    value={labelInput}
                    onChange={(e) => setLabelInput(e.target.value)}
                    placeholder="Your Name"
                    className="px-3 py-1.5 rounded-xl border outline-none w-36"
                    style={{ backgroundColor: "var(--bg-subtle)", borderColor: "var(--border-subtle)" }}
                  />
                  <span className="font-mono-tab text-[11px]" style={{ color: "var(--text-muted)" }}>
                    {draftKept.length} words drafted
                  </span>
                </div>
                {draftPoemText && (
                  <p className="font-book text-sm truncate" style={{ color: "var(--text-primary)" }}>
                    “{draftPoemText.replace(/\s+/g, " ")}”
                  </p>
                )}
              </div>

              {errorMsg && <span className="text-xs w-full" style={{ color: "var(--ink-a)" }}>{errorMsg}</span>}

              <button
                type="button"
                disabled={busy || draftKept.length < 3}
                onClick={() => void handleSealPartnerB()}
                className="px-5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-45 shrink-0"
                style={{ backgroundColor: "var(--ink-b)", color: "#fcfaf5" }}
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>
                  {busy
                    ? "Sealing & revealing..."
                    : draftKept.length < 3
                      ? `Pick ${3 - draftKept.length} more word${3 - draftKept.length === 1 ? "" : "s"}`
                      : "Seal My Poem & Reveal Both"}
                </span>
              </button>
            </div>

            <div className="book-leaf rounded-2xl px-6 py-7 sm:px-10 sm:py-9 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: "var(--border-subtle)" }}>
                <span className="folio-eyebrow">
                  Poet B · Carve Blind on {duetPage.title} ({duetPage.pub_year})
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setPreviewBlackout((v) => !v)}
                    className="text-xs font-medium flex items-center gap-1 cursor-pointer"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {previewBlackout ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{previewBlackout ? "Edit Words" : "Preview Ink"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleQuickPickDraft}
                    className="text-xs font-medium underline cursor-pointer"
                    style={{ color: "var(--ink-b)" }}
                  >
                    Sample
                  </button>
                </div>
              </div>
              <div className="font-book text-[1.15rem] sm:text-[1.28rem] leading-[1.9] max-w-[58ch] mx-auto" style={{ textAlign: "justify" }}>
                {duetPage.words.map((word, idx) => {
                  const kept = draftSet.has(idx);
                  return (
                    <React.Fragment key={`slotb-${idx}`}>
                      <span
                        role="button"
                        tabIndex={0}
                        className={`word-token ${kept ? "word-kept" : duetUnchosenClass}`}
                        style={{
                          borderRadius: wordBrushRadius(duetPage.id, idx),
                          transform: kept || !previewBlackout ? "rotate(0deg)" : `rotate(${wordTiltDeg(duetPage.id, idx)}deg)`,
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
          </div>
          )}
        </div>
      )}

      {/* MODE C: REVEALED MUTUAL DUET (Dual-Ink X-Ray Spread!) */}
      {duet && duet.status === "revealed" && (
        <div className="space-y-5 animate-stamp-reveal">
          {autoRevealedJustNow && (
            <div
              className="p-4 rounded-2xl border flex items-center gap-2.5 text-sm font-medium"
              style={{
                backgroundColor: "var(--ink-a-bg)",
                borderColor: "var(--ink-a-border)",
                color: "var(--text-primary)",
              }}
            >
              <Sparkles className="w-4 h-4 shrink-0" style={{ color: "var(--ink-a)" }} />
              <span>
                <strong>Your friend just finished their poem</strong> — both poems
                unlocked automatically right here!
              </span>
            </div>
          )}

          <div
            className="p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3"
            style={{ backgroundColor: "var(--ink-b-bg)", borderColor: "var(--ink-b-border)" }}
          >
            <div className="flex items-center gap-2.5 text-sm font-medium">
              <Unlock className="w-4 h-4" style={{ color: "var(--ink-b)" }} />
              <span>
                <strong>Both Poems Unveiled Together</strong> —{" "}
                {duet.shared_word_count === 0
                  ? "0 shared words! Two completely separate poems."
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
                    Poet A · {subA.author_label}
                  </div>
                  <pre className="font-book text-[1.1rem] leading-[1.6] whitespace-pre-wrap">{subA.poem_text}</pre>
                </div>
              )}
              {subB && (
                <div className="studio-card rounded-2xl p-5 border-l-4 space-y-2" style={{ borderLeftColor: "var(--ink-b)" }}>
                  <div className="folio-eyebrow" style={{ color: "var(--ink-b)" }}>
                    Poet B · {subB.author_label}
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
