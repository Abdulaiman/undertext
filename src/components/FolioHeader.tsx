"use client";

import React from "react";
import { BookOpen, Feather, Moon, Sun, User, UserCheck } from "lucide-react";
import type { BookPageSeed } from "@/lib/public-domain-pages";
import type { AuthUser } from "@/lib/undertext-client";

export type StudioTab = "carve" | "twin" | "duet";

interface FolioHeaderProps {
  activeTab: StudioTab;
  onSelectTab: (tab: StudioTab) => void;
  pages: BookPageSeed[];
  selectedPageId: string;
  onSelectPage: (pageId: string) => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  user: AuthUser | null;
  onOpenAuth: () => void;
  duetReadyCount?: number;
  duetWaitingCount?: number;
}

const TABS: Array<{ id: StudioTab; num: string; label: string; short: string }> = [
  { id: "carve", num: "01", label: "Carve", short: "Carve" },
  { id: "twin", num: "02", label: "Negative-Space Twin", short: "Twin" },
  { id: "duet", num: "03", label: "Blind Duet", short: "Duet" },
];

export function FolioHeader({
  activeTab,
  onSelectTab,
  pages,
  selectedPageId,
  onSelectPage,
  theme,
  onToggleTheme,
  user,
  onOpenAuth,
  duetReadyCount = 0,
  duetWaitingCount = 0,
}: FolioHeaderProps) {
  return (
    <header
      className="sticky top-0 z-40 h-14 border-b backdrop-blur-md transition-colors"
      style={{
        backgroundColor: "var(--bg-glass)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="max-w-[1440px] h-full mx-auto px-2 sm:px-6 flex items-center justify-between gap-1.5 sm:gap-2 flex-nowrap overflow-hidden">
        {/* Left: Wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab("carve")}
          className="flex items-center gap-1.5 sm:gap-2 shrink-0 cursor-pointer hover:opacity-80 transition-opacity"
        >
          <span
            className="w-7 h-7 rounded-md flex items-center justify-center border shrink-0"
            style={{
              backgroundColor: "var(--ink-a-bg)",
              borderColor: "var(--ink-a-border)",
              color: "var(--ink-a)",
            }}
          >
            <Feather className="w-3.5 h-3.5" />
          </span>
          <span className="font-book text-[16px] sm:text-[22px] font-semibold tracking-tight leading-none">
            UNDERTEXT
          </span>
        </button>

        {/* Center: 3 Focused Studio Pillars */}
        <nav
          aria-label="Studio modes"
          className="inline-flex items-center p-0.5 rounded-full border gap-0.5 shrink-0"
          style={{
            backgroundColor: "var(--bg-subtle)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {TABS.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectTab(t.id)}
                className="px-2 sm:px-3.5 py-1.5 rounded-full text-[11px] sm:text-xs font-medium flex items-center gap-1 sm:gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                style={
                  active
                    ? {
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--text-primary)",
                        boxShadow: "0 1px 4px rgba(0,0,0,0.1)",
                      }
                    : { color: "var(--text-secondary)" }
                }
              >
                <span
                  className="font-mono-tab text-[10px] font-semibold hidden sm:inline"
                  style={{ color: active ? "var(--ink-a)" : "var(--text-muted)" }}
                >
                  {t.num}
                </span>
                <span className="hidden md:inline font-semibold">{t.label}</span>
                <span className="md:hidden font-semibold">{t.short}</span>
                {t.id === "duet" && duetReadyCount > 0 && (
                  <span
                    className="px-1.5 py-0.5 rounded-full text-[9px] font-bold leading-none"
                    style={{ backgroundColor: "var(--ink-b)", color: "#fcfaf5" }}
                  >
                    <span className="lg:hidden">{duetReadyCount}</span>
                    <span className="hidden lg:inline">{duetReadyCount} Ready</span>
                  </span>
                )}
                {t.id === "duet" && duetReadyCount === 0 && duetWaitingCount > 0 && (
                  <span
                    title="Waiting on a friend to finish your Blind Duet"
                    className="w-1.5 h-1.5 rounded-full animate-pulse shrink-0"
                    style={{ backgroundColor: "var(--ink-a)" }}
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Right: Folio Picker, Theme Dimmer, Optional Sign In */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="relative hidden lg:flex items-center">
            <BookOpen
              className="w-3.5 h-3.5 absolute left-2.5 pointer-events-none"
              style={{ color: "var(--text-muted)" }}
            />
            <select
              id="header-folio-select"
              name="folio"
              value={selectedPageId}
              onChange={(e) => onSelectPage(e.target.value)}
              aria-label="Choose classic public-domain book folio"
              className="pl-8 pr-3 py-1.5 rounded-full border text-xs font-medium cursor-pointer outline-none"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              {pages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.folio_no} · {p.title} ({p.pub_year})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={
              theme === "light"
                ? "Switch to Ink-Room (Dark Mode)"
                : "Switch to Archival Paper (Light Mode)"
            }
            title={
              theme === "light"
                ? "Switch to Ink-Room (Dark Mode)"
                : "Switch to Archival Paper (Light Mode)"
            }
            className="px-2 sm:px-2.5 py-1.5 rounded-full border text-xs font-medium flex items-center gap-1.5 cursor-pointer hover:opacity-85 transition-opacity whitespace-nowrap"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            {theme === "light" ? (
              <>
                <Sun className="w-3.5 h-3.5" style={{ color: "var(--ink-a)" }} />
                <span className="hidden xl:inline">Archival Paper</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5" style={{ color: "var(--ink-b)" }} />
                <span className="hidden xl:inline">Ink-Room</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenAuth}
            aria-label={user ? `Account: ${user.name}` : "Sign In"}
            title="Optional sign-in to keep your poet attribution across devices"
            className="px-2 sm:px-2.5 py-1.5 rounded-full border text-xs font-medium flex items-center gap-1.5 cursor-pointer hover:opacity-85 transition-opacity whitespace-nowrap"
            style={
              user
                ? {
                    backgroundColor: "var(--ink-b-bg)",
                    borderColor: "var(--ink-b-border)",
                    color: "var(--ink-b)",
                  }
                : {
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }
            }
          >
            {user ? (
              <>
                <UserCheck className="w-3.5 h-3.5" />
                <span className="hidden sm:inline max-w-[90px] truncate">
                  {user.name}
                </span>
              </>
            ) : (
              <>
                <User className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign In</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
