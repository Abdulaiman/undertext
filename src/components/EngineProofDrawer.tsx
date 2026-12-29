"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Lock,
  ShieldAlert,
  Terminal,
  X,
  Zap,
} from "lucide-react";
import {
  fetchBlindDuet,
  hasConfiguredAmplifyBackend,
  testParentCollisionReject,
  type PoemRecord,
  type WireLogEntry,
} from "@/lib/undertext-client";
import { formatMultirangePreview } from "@/lib/multirange";

interface EngineProofDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: "ranges" | "rls";
  wireLogs: WireLogEntry[];
  activePoem: PoemRecord | null;
  activeTwin: PoemRecord | null;
  demoDuetId: string;
}

export function EngineProofDrawer({
  isOpen,
  onClose,
  initialTab = "ranges",
  wireLogs,
  activePoem,
  activeTwin,
  demoDuetId,
}: EngineProofDrawerProps) {
  const [tab, setTab] = useState<"ranges" | "rls">(initialTab);
  const [collisionResult, setCollisionResult] = useState<{
    rejected: boolean;
    status: number;
    message: string;
  } | null>(null);
  const [rlsCheck, setRlsCheck] = useState<{
    status: string;
    rowCount: number;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  if (!isOpen) return null;

  const isLive = hasConfiguredAmplifyBackend();

  const handleTestCollision = async () => {
    if (!activePoem) return;
    setBusy(true);
    try {
      const res = await testParentCollisionReject(activePoem);
      setCollisionResult(res);
    } finally {
      setBusy(false);
    }
  };

  const handleInspectRls = async () => {
    setBusy(true);
    try {
      const res = await fetchBlindDuet(demoDuetId);
      setRlsCheck({
        status: res.duet?.status ?? "missing",
        rowCount: res.visibleSubmissions.length,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <aside
        aria-label="PostgreSQL 17 and RLS Engine Proof"
        className="studio-card w-full max-w-lg h-full overflow-y-auto p-5 sm:p-6 flex flex-col gap-4 border-l animate-folio-enter"
        style={{ borderColor: "var(--border-strong)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4" style={{ color: "var(--ink-b)" }} />
              <span className="folio-eyebrow">Under the Hood · Live Wire</span>
            </div>
            <h2 className="font-book text-2xl font-semibold mt-0.5">
              PostgreSQL 17 Engine Proof
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
              {isLive
                ? "Connected directly to AWS Amplify Gen 3 PostgREST /rest"
                : "Local parity mirror (switches to live AWS /rest upon deploy)"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close engine proof drawer"
            className="p-1.5 rounded-full border cursor-pointer"
            style={{
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2 Focused Proof Tabs */}
        <div
          className="grid grid-cols-2 p-1 rounded-xl border"
          style={{
            backgroundColor: "var(--bg-subtle)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => setTab("ranges")}
            className="py-1.5 px-2 rounded-lg text-xs font-semibold cursor-pointer"
            style={
              tab === "ranges"
                ? { backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" }
                : { color: "var(--text-muted)" }
            }
          >
            int4multirange Disjointness
          </button>
          <button
            type="button"
            onClick={() => setTab("rls")}
            className="py-1.5 px-2 rounded-lg text-xs font-semibold cursor-pointer"
            style={
              tab === "rls"
                ? { backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" }
                : { color: "var(--text-muted)" }
            }
          >
            Blind-Duet RLS (0 Rows)
          </button>
        </div>

        {tab === "ranges" && (
          <div className="space-y-3">
            <div
              className="p-3.5 rounded-xl border text-xs space-y-2"
              style={{
                backgroundColor: "var(--bg-code)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="folio-eyebrow">Live Positive GiST Predicate</div>
              <pre className="font-mono-tab text-[11px] overflow-x-auto leading-relaxed">
{`WHERE p.page_id = $page_id
  AND p.spans <@ (
    int4multirange(int4range(0, word_count)) - $target_spans
  )`}
              </pre>
              {activePoem && (
                <div className="pt-1 border-t space-y-1 font-mono-tab text-[11px]" style={{ borderColor: "var(--border-subtle)" }}>
                  <div style={{ color: "var(--ink-a)" }}>
                    Poem A: {formatMultirangePreview(activePoem.spans, 6)}
                  </div>
                  {activeTwin && (
                    <div style={{ color: "var(--ink-b)" }}>
                      Twin B: {formatMultirangePreview(activeTwin.spans, 6)}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={busy || !activePoem}
              onClick={handleTestCollision}
              className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 border cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: "var(--ink-a-bg)",
                borderColor: "var(--ink-a-border)",
                color: "var(--ink-a)",
              }}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Test 1-Word Collision (Trigger 23514 Reject)</span>
            </button>

            {collisionResult && (
              <div
                className="p-3 rounded-xl border text-xs space-y-1"
                style={{
                  backgroundColor: collisionResult.rejected
                    ? "var(--ink-b-bg)"
                    : "var(--ink-a-bg)",
                  borderColor: collisionResult.rejected
                    ? "var(--ink-b-border)"
                    : "var(--ink-a-border)",
                }}
              >
                <div className="font-semibold flex items-center gap-1.5">
                  {collisionResult.rejected ? (
                    <ShieldAlert className="w-3.5 h-3.5" style={{ color: "var(--ink-b)" }} />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  <span>
                    HTTP {collisionResult.status} —{" "}
                    {collisionResult.rejected ? "Rejected by PG17 Trigger" : "Accepted"}
                  </span>
                </div>
                <div className="font-mono-tab text-[11px] opacity-90">
                  {collisionResult.message}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === "rls" && (
          <div className="space-y-3">
            <div
              className="p-3.5 rounded-xl border text-xs space-y-2"
              style={{
                backgroundColor: "var(--bg-code)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="folio-eyebrow">duet_submissions SELECT Policy</div>
              <pre className="font-mono-tab text-[11px] overflow-x-auto leading-relaxed">
{`USING (
  EXISTS (
    SELECT 1 FROM public.blind_duets d
    WHERE d.id = duet_id AND d.status = 'revealed'
  )
  OR author_user_id = (SELECT auth.uid())
  OR author_token = header('x-undertext-token')
)`}
              </pre>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleInspectRls}
              className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 border cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: "var(--ink-b-bg)",
                borderColor: "var(--ink-b-border)",
                color: "var(--ink-b)",
              }}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Re-Query Sealed Duet via /rest</span>
            </button>

            {rlsCheck && (
              <div
                className="p-3 rounded-xl border text-xs font-mono-tab"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border-strong)",
                }}
              >
                status: <strong>{rlsCheck.status}</strong> · visible rows:{" "}
                <strong>{rlsCheck.rowCount}</strong>{" "}
                {rlsCheck.status === "sealed" && rlsCheck.rowCount === 0
                  ? "(Partner A physically withheld by RLS)"
                  : rlsCheck.status === "revealed"
                    ? "(Both poems unlocked atomically via MERGE)"
                    : ""}
              </div>
            )}
          </div>
        )}

        {/* Recent Instrumented Wire Log */}
        <div className="space-y-2 pt-2 border-t" style={{ borderColor: "var(--border-subtle)" }}>
          <div className="folio-eyebrow">Recent /rest &amp; /auth Calls ({wireLogs.length})</div>
          {wireLogs.length === 0 ? (
            <p className="text-xs italic" style={{ color: "var(--text-muted)" }}>
              Carve a poem, find a twin, or inspect a sealed duet to stream live wire telemetry.
            </p>
          ) : (
            <div className="space-y-2">
              {wireLogs.slice(0, 10).map((log) => (
                <div
                  key={log.id}
                  className="p-2.5 rounded-xl border text-[11px] space-y-1"
                  style={{
                    backgroundColor: log.isConflict ? "var(--ink-a-bg)" : "var(--bg-code)",
                    borderColor: log.isConflict ? "var(--ink-a-border)" : "var(--border-subtle)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2 font-mono-tab">
                    <span className="font-semibold truncate">
                      {log.method} {log.endpoint}
                    </span>
                    <span className="shrink-0">
                      {log.status} · {log.durationMs}ms
                    </span>
                  </div>
                  <div style={{ color: "var(--text-secondary)" }}>
                    {log.highlightNote}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
