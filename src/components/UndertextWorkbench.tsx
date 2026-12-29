"use client";

import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Terminal } from "lucide-react";
import {
  BOOK_PAGES,
  getBookPageById,
  STARTER_POEMS,
  type BookPageSeed,
} from "@/lib/public-domain-pages";
import {
  extractPoemText,
  indicesToMultirange,
  parseMultirange,
  type InkStyle,
} from "@/lib/multirange";
import {
  fetchBookPages,
  fetchPoemBySlug,
  fetchPoemsForPage,
  findNegativeSpaceTwins,
  getCurrentUser,
  getTrackedDuetsServerSnapshot,
  getTrackedDuetsSnapshot,
  getWireLogsServerSnapshot,
  getWireLogsSnapshot,
  hydrateTrackedDuets,
  markTrackedDuetViewed,
  refreshTrackedDuetsStatus,
  saveCarvedPoem,
  subscribeTrackedDuets,
  subscribeWireLogs,
  type AuthUser,
  type PoemRecord,
  type TwinMatch,
} from "@/lib/undertext-client";
import { FolioHeader, type StudioTab } from "./FolioHeader";
import { CarveStudio } from "./CarveStudio";
import { TwinInterlockView } from "./TwinInterlockView";
import { BlindDuetStudio } from "./BlindDuetStudio";
import { EngineProofDrawer } from "./EngineProofDrawer";
import { AuthModal } from "./AuthModal";

function subscribeTheme(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("undertext-theme-change", cb);
  return () => window.removeEventListener("undertext-theme-change", cb);
}

function getThemeSnapshot(): "light" | "dark" {
  if (typeof document === "undefined") return "light";
  return document.documentElement.getAttribute("data-theme") === "dark"
    ? "dark"
    : "light";
}

function getThemeServerSnapshot(): "light" | "dark" {
  return "light";
}

const INITIAL_STARTER_RECORDS: PoemRecord[] = STARTER_POEMS.map((s) => ({
  id: s.id,
  slug: s.slug,
  page_id: s.page_id,
  owner_user_id: null,
  author_label: s.author_label,
  is_starter: true,
  ink_style: s.ink_style,
  spans: s.spans,
  word_count_kept: s.word_count_kept,
  poem_text: s.poem_text,
  parent_poem_id: null,
  created_at: "2026-12-28T00:00:00Z",
}));

export function UndertextWorkbench() {
  const theme = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getThemeServerSnapshot
  );
  const wireLogs = useSyncExternalStore(
    subscribeWireLogs,
    getWireLogsSnapshot,
    getWireLogsServerSnapshot
  );
  const trackedDuets = useSyncExternalStore(
    subscribeTrackedDuets,
    getTrackedDuetsSnapshot,
    getTrackedDuetsServerSnapshot
  );

  const [activeTab, setActiveTab] = useState<StudioTab>("carve");
  const [pages, setPages] = useState<BookPageSeed[]>(BOOK_PAGES);
  const [selectedPageId, setSelectedPageId] = useState<string>("frankenstein-1818");
  const [pagePoems, setPagePoems] = useState<PoemRecord[]>(
    INITIAL_STARTER_RECORDS.filter((p) => p.page_id === "frankenstein-1818")
  );

  // Carve state — pre-seed a crisp 8-word gentle example on Folio 01 so first paint feels alive immediately!
  const [keptIndices, setKeptIndices] = useState<number[]>(() =>
    STARTER_POEMS.find((s) => s.id === "starter-frank-1")?.kept_indices ?? []
  );
  const [inkStyle, setInkStyle] = useState<InkStyle>("india-ink");
  const [authorLabel, setAuthorLabel] = useState("");
  const [parentPoem, setParentPoem] = useState<PoemRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);

  // Twin state
  const [primaryPoem, setPrimaryPoem] = useState<PoemRecord | null>(
    INITIAL_STARTER_RECORDS.find((p) => p.id === "starter-frank-1") ?? null
  );
  const [twins, setTwins] = useState<TwinMatch[]>(() =>
    INITIAL_STARTER_RECORDS.filter(
      (p) => p.page_id === "frankenstein-1818" && p.id !== "starter-frank-1"
    )
      .slice(0, 5)
      .map((p) => ({
        ...p,
        match_tier: "exact_disjoint" as const,
        shared_words: 0,
        overlap_spans: "{}",
      }))
  );
  const [matchTier, setMatchTier] = useState<
    "exact_disjoint" | "closest_counterpart" | "none"
  >("exact_disjoint");

  // Duet & drawers
  const [initialDuetSlug, setInitialDuetSlug] = useState<string | null>(null);
  const [proofOpen, setProofOpen] = useState(false);
  const [proofInitialTab, setProofInitialTab] = useState<"ranges" | "rls">("ranges");
  const [authOpen, setAuthOpen] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const pageReqRef = useRef(0);

  const activePage = useMemo(
    () => pages.find((p) => p.id === selectedPageId) ?? getBookPageById(selectedPageId),
    [pages, selectedPageId]
  );

  // Hydrate live pages, poems, and shareable URL params (?poem=... / ?duet=...)
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const existingUser = getCurrentUser();
      if (existingUser && !cancelled) setUser(existingUser);

      const pageRes = await fetchBookPages();
      if (!cancelled && pageRes.pages.length > 0) {
        setPages(pageRes.pages);
      }

      const params = new URLSearchParams(window.location.search);
      const duetParam = params.get("duet");
      const poemParam = params.get("poem");

      if (duetParam && !cancelled) {
        setInitialDuetSlug(duetParam);
        setActiveTab("duet");
      } else if (poemParam) {
        const shared = await fetchPoemBySlug(poemParam);
        if (shared && !cancelled) {
          setSelectedPageId(shared.page_id);
          setPrimaryPoem(shared);
          setKeptIndices(parseMultirange(shared.spans));
          const twinRes = await findNegativeSpaceTwins(
            shared.page_id,
            parseMultirange(shared.spans),
            shared.id
          );
          if (!cancelled) {
            setTwins(twinRes.twins);
            setMatchTier(twinRes.matchTier);
            setActiveTab("twin");
          }
          const listRes = await fetchPoemsForPage(shared.page_id);
          if (!cancelled) setPagePoems(listRes.poems);
          return;
        }
      }

      const listRes = await fetchPoemsForPage("frankenstein-1818");
      if (!cancelled) setPagePoems(listRes.poems);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleToggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    const apply = () => {
      document.documentElement.setAttribute("data-theme", next);
      try {
        window.localStorage.setItem("undertext-theme", next);
      } catch {
        // Ignore storage error
      }
      window.dispatchEvent(new Event("undertext-theme-change"));
    };
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => void;
    };
    if (typeof doc.startViewTransition === "function") {
      doc.startViewTransition(apply);
    } else {
      apply();
    }
  };

  const handleSelectPage = async (pageId: string) => {
    const reqId = ++pageReqRef.current;
    setSelectedPageId(pageId);
    setParentPoem(null);
    setLastError(null);
    const starter = STARTER_POEMS.find((s) => s.page_id === pageId);
    setKeptIndices(starter ? starter.kept_indices : []);
    // Immediately scope displayed poems/twins to the selected folio so stale books never flash
    const localPagePoems = INITIAL_STARTER_RECORDS.filter((p) => p.page_id === pageId);
    setPagePoems(localPagePoems);
    if (starter) {
      const starterRec =
        localPagePoems.find((p) => p.id === starter.id) ?? null;
      setPrimaryPoem(starterRec);
      setTwins(
        localPagePoems
          .filter((p) => p.id !== starter.id)
          .slice(0, 5)
          .map((p) => ({
            ...p,
            match_tier: "exact_disjoint" as const,
            shared_words: 0,
            overlap_spans: "{}",
          }))
      );
      setMatchTier("exact_disjoint");
    } else {
      setPrimaryPoem(null);
      setTwins([]);
    }

    const listRes = await fetchPoemsForPage(pageId);
    if (reqId !== pageReqRef.current) return;
    setPagePoems(listRes.poems);
    if (starter) {
      const rec =
        listRes.poems.find((p) => p.id === starter.id) ??
        localPagePoems.find((p) => p.id === starter.id) ??
        null;
      if (rec) {
        setPrimaryPoem(rec);
        const twinRes = await findNegativeSpaceTwins(
          pageId,
          parseMultirange(rec.spans),
          rec.id
        );
        if (reqId !== pageReqRef.current) return;
        setTwins(twinRes.twins.filter((t) => t.page_id === pageId));
        setMatchTier(twinRes.matchTier);
      }
    }
  };

  // Hydrate tracked personal duets & poll silently while any duet awaits a friend
  useEffect(() => {
    const initial = hydrateTrackedDuets();
    if (initial.some((d) => d.status === "sealed")) {
      void refreshTrackedDuetsStatus();
    }
  }, []);

  const hasPendingTrackedDuet = trackedDuets.some((d) => d.status === "sealed");
  useEffect(() => {
    if (!hasPendingTrackedDuet) return;
    const runVisibleRefresh = () => {
      if (document.visibilityState === "visible") {
        void refreshTrackedDuetsStatus();
      }
    };
    const interval = window.setInterval(runVisibleRefresh, 8000);
    window.addEventListener("focus", runVisibleRefresh);
    document.addEventListener("visibilitychange", runVisibleRefresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", runVisibleRefresh);
      document.removeEventListener("visibilitychange", runVisibleRefresh);
    };
  }, [hasPendingTrackedDuet]);

  const unreadRevealDuets = trackedDuets.filter((d) => d.unreadReveal);
  const pendingWaitingCount = trackedDuets.filter(
    (d) => d.status === "sealed" && d.mySlot === "A"
  ).length;
  const activeAlertDuet = unreadRevealDuets[0] ?? null;

  const handleFindTwin = async () => {
    setLastError(null);
    if (keptIndices.length < 3) {
      setLastError("Pick at least 3 words to form a complete poem first.");
      return;
    }
    setBusy(true);
    try {
      const targetSpans = indicesToMultirange(keptIndices);
      const existingMatch = !parentPoem
        ? pagePoems.find(
            (p) => p.page_id === activePage.id && p.spans === targetSpans
          )
        : undefined;

      let savedPoem: PoemRecord;
      if (existingMatch) {
        savedPoem = existingMatch;
      } else {
        const saveRes = await saveCarvedPoem({
          pageId: activePage.id,
          keptIndices,
          inkStyle,
          authorLabel: authorLabel.trim() || user?.name || "Anonymous Poet",
          parentPoemId: parentPoem?.id ?? null,
        });

        if (saveRes.ok && saveRes.poem) {
          savedPoem = saveRes.poem;
        } else {
          setLastError(saveRes.error ?? "Unable to save poem.");
          return;
        }

        const listRes = await fetchPoemsForPage(activePage.id);
        setPagePoems(listRes.poems);
      }

      if (parentPoem) {
        // Show the newly carved reply paired directly with its locked parent!
        setPrimaryPoem(parentPoem);
        setTwins([
          {
            ...savedPoem,
            match_tier: "exact_disjoint",
            shared_words: 0,
            overlap_spans: "{}",
          },
        ]);
        setMatchTier("exact_disjoint");
        setParentPoem(null);
        setActiveTab("twin");
        return;
      }

      setPrimaryPoem(savedPoem);
      const twinRes = await findNegativeSpaceTwins(
        activePage.id,
        keptIndices,
        savedPoem.id
      );
      setTwins(twinRes.twins);
      setMatchTier(twinRes.matchTier);
      setActiveTab("twin");
    } finally {
      setBusy(false);
    }
  };

  const handleCopyShareLink = async (): Promise<string | null> => {
    setLastError(null);
    if (keptIndices.length < 3) {
      setLastError("Pick at least 3 words before copying a share link.");
      return null;
    }
    const targetSpans = indicesToMultirange(keptIndices);
    const existingMatch = !parentPoem
      ? pagePoems.find(
          (p) => p.page_id === activePage.id && p.spans === targetSpans
        )
      : undefined;

    let poemToShare: PoemRecord | null = existingMatch ?? null;
    if (!poemToShare) {
      const saveRes = await saveCarvedPoem({
        pageId: activePage.id,
        keptIndices,
        inkStyle,
        authorLabel: authorLabel.trim() || user?.name || "Anonymous Poet",
        parentPoemId: parentPoem?.id ?? null,
      });
      if (!saveRes.ok || !saveRes.poem) {
        setLastError(saveRes.error ?? "Could not generate share link.");
        return null;
      }
      poemToShare = saveRes.poem;
    }
    const url = `${window.location.origin}/?poem=${encodeURIComponent(poemToShare.slug)}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Fallback: display link in error/info box
      setLastError(`Share link: ${url}`);
    }
    return url;
  };

  const handleSelectPrimaryFromAnthology = async (poem: PoemRecord) => {
    setPrimaryPoem(poem);
    const twinRes = await findNegativeSpaceTwins(
      poem.page_id,
      parseMultirange(poem.spans),
      poem.id
    );
    setTwins(twinRes.twins);
    setMatchTier(twinRes.matchTier);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleCarveNegativeSpace = (parent: PoemRecord) => {
    setSelectedPageId(parent.page_id);
    setParentPoem(parent);
    setKeptIndices([]);
    setLastError(null);
    setActiveTab("carve");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Ensure a clean temporary poem record exists for Collision Proof button
  const proofPoem: PoemRecord | null = useMemo(() => {
    if (primaryPoem) return primaryPoem;
    if (keptIndices.length === 0) return null;
    return {
      id: "draft-preview",
      slug: "draft-preview",
      page_id: activePage.id,
      owner_user_id: null,
      author_label: authorLabel || "Draft",
      is_starter: false,
      ink_style: inkStyle,
      spans: indicesToMultirange(keptIndices),
      word_count_kept: keptIndices.length,
      poem_text: extractPoemText(activePage.words, keptIndices),
      parent_poem_id: null,
      created_at: "",
    };
  }, [primaryPoem, keptIndices, activePage, authorLabel, inkStyle]);

  return (
    <div className="min-h-screen flex flex-col pb-24">
      <FolioHeader
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        pages={pages}
        selectedPageId={selectedPageId}
        onSelectPage={(id) => void handleSelectPage(id)}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        user={user}
        onOpenAuth={() => setAuthOpen(true)}
        duetReadyCount={unreadRevealDuets.length}
        duetWaitingCount={pendingWaitingCount}
      />

      {activeAlertDuet &&
        (activeTab !== "duet" || initialDuetSlug !== activeAlertDuet.slug) && (
          <div className="max-w-[1440px] mx-auto w-full px-3 sm:px-6 pt-3">
            <div
              className="px-4 py-2.5 rounded-2xl border flex flex-wrap items-center justify-between gap-2 text-xs"
              style={{
                backgroundColor: "var(--ink-b-bg)",
                borderColor: "var(--ink-b-border)",
              }}
            >
              <span>
                <strong>Your friend finished your Blind Duet</strong> (“
                {activeAlertDuet.title}”)! Both poems are unlocked and ready.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    markTrackedDuetViewed(activeAlertDuet.id);
                    setInitialDuetSlug(activeAlertDuet.slug);
                    setActiveTab("duet");
                  }}
                  className="px-3 py-1 rounded-full font-semibold cursor-pointer"
                  style={{ backgroundColor: "var(--ink-b)", color: "#fcfaf5" }}
                >
                  See Both Poems →
                </button>
                <button
                  type="button"
                  onClick={() => markTrackedDuetViewed(activeAlertDuet.id)}
                  className="px-2 py-1 opacity-75 hover:opacity-100 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          </div>
        )}

      <main className="flex-1">
        {activeTab === "carve" && (
          <CarveStudio
            page={activePage}
            pages={pages}
            onSelectPage={(id) => void handleSelectPage(id)}
            keptIndices={keptIndices}
            onChangeKept={setKeptIndices}
            inkStyle={inkStyle}
            onChangeInkStyle={setInkStyle}
            parentPoem={parentPoem}
            onClearParentPoem={() => setParentPoem(null)}
            authorLabel={authorLabel || user?.name || ""}
            onChangeAuthorLabel={setAuthorLabel}
            onFindTwin={handleFindTwin}
            onCopyShareLink={handleCopyShareLink}
            busy={busy}
            lastError={lastError}
          />
        )}

        {activeTab === "twin" && (
          <TwinInterlockView
            page={activePage}
            primaryPoem={primaryPoem}
            twins={twins}
            matchTier={matchTier}
            allPagePoems={pagePoems}
            onSelectPrimaryPoem={handleSelectPrimaryFromAnthology}
            onCarveNegativeSpace={handleCarveNegativeSpace}
            onJumpToCarve={() => setActiveTab("carve")}
          />
        )}

        {activeTab === "duet" && (
          <BlindDuetStudio
            page={activePage}
            pages={pages}
            inkStyle={inkStyle}
            initialDuetSlug={initialDuetSlug}
            onSelectDuetSlug={setInitialDuetSlug}
            onOpenProofDrawer={(tab = "ranges") => {
              setProofInitialTab(tab);
              setProofOpen(true);
            }}
          />
        )}
      </main>

      {/* Quiet Colophon Trigger: inline centered footer on mobile, bottom-right pill on desktop */}
      <div className="sm:hidden flex justify-center pt-2 pb-4 px-4">
        <button
          type="button"
          onClick={() => {
            setProofInitialTab("ranges");
            setProofOpen(true);
          }}
          className="px-3.5 py-2 rounded-full border text-[11px] font-mono-tab font-medium flex items-center gap-1.5 cursor-pointer"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-strong)",
            color: "var(--text-secondary)",
          }}
        >
          <Terminal className="w-3.5 h-3.5" style={{ color: "var(--ink-b)" }} />
          <span>Engine Proof</span>
        </button>
      </div>

      <button
        type="button"
        onClick={() => {
          setProofInitialTab("ranges");
          setProofOpen(true);
        }}
        className="hidden sm:flex fixed bottom-4 right-4 z-30 px-3 py-1.5 rounded-full border text-[11px] font-mono-tab font-medium items-center gap-1.5 cursor-pointer backdrop-blur-md transition-opacity hover:opacity-100 opacity-85"
        style={{
          backgroundColor: "var(--bg-glass)",
          borderColor: "var(--border-strong)",
          color: "var(--text-secondary)",
        }}
      >
        <Terminal className="w-3.5 h-3.5" style={{ color: "var(--ink-b)" }} />
        <span>Engine Proof</span>
        {wireLogs.length > 0 && (
          <span
            className="px-1.5 rounded-full text-[10px]"
            style={{ backgroundColor: "var(--ink-b-bg)", color: "var(--ink-b)" }}
          >
            {wireLogs.length}
          </span>
        )}
      </button>

      <EngineProofDrawer
        key={proofOpen ? `open-${proofInitialTab}` : "closed"}
        isOpen={proofOpen}
        onClose={() => setProofOpen(false)}
        initialTab={proofInitialTab}
        wireLogs={wireLogs}
        activePoem={proofPoem}
        activeTwin={twins[0] ?? null}
        demoDuetId="duet-demo-sealed"
      />

      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
        user={user}
        onAuthChanged={setUser}
      />
    </div>
  );
}
