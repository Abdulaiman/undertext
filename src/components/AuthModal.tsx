"use client";

import React, { useState } from "react";
import { KeyRound, LogOut, X } from "lucide-react";
import {
  hasConfiguredAmplifyBackend,
  signInEmail,
  signOutPoet,
  signUpEmail,
  type AuthUser,
} from "@/lib/undertext-client";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: AuthUser | null;
  onAuthChanged: (user: AuthUser | null) => void;
}

export function AuthModal({
  isOpen,
  onClose,
  user,
  onAuthChanged,
}: AuthModalProps) {
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const isLive = hasConfiguredAmplifyBackend();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (password.length < 10) {
      setErrorMsg("Password must be at least 10 characters.");
      return;
    }
    setBusy(true);
    try {
      const res =
        mode === "signup"
          ? await signUpEmail(name.trim() || "Visiting Poet", email.trim(), password)
          : await signInEmail(email.trim(), password);
      if (res.error || !res.user) {
        setErrorMsg(res.error ?? "Authentication failed.");
      } else {
        onAuthChanged(res.user);
        onClose();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await signOutPoet();
      onAuthChanged(null);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="studio-card w-full max-w-md rounded-2xl p-6 relative space-y-4 animate-folio-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign-in modal"
          className="absolute top-4 right-4 p-1.5 rounded-full cursor-pointer hover:opacity-75"
          style={{ color: "var(--text-muted)" }}
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center border"
            style={{
              backgroundColor: "var(--ink-b-bg)",
              borderColor: "var(--ink-b-border)",
              color: "var(--ink-b)",
            }}
          >
            <KeyRound className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-book text-2xl font-semibold leading-tight">
              Poet Account (Optional)
            </h2>
            <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
              {isLive
                ? "Powered by AWS Amplify Gen 3 Managed Better Auth"
                : "Local Parity Mode — no login required to carve or duet"}
            </p>
          </div>
        </div>

        {user ? (
          <div className="space-y-3">
            <div
              className="p-3.5 rounded-xl border text-xs space-y-1"
              style={{
                backgroundColor: "var(--ink-b-bg)",
                borderColor: "var(--ink-b-border)",
                color: "var(--ink-b)",
              }}
            >
              <div className="font-semibold">Signed in as {user.name}</div>
              <div className="font-mono-tab opacity-90">{user.email}</div>
            </div>
            <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
              Poems you carve and Blind Duet slots you seal are now linked to
              your Better Auth identity alongside your browser token.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={handleSignOut}
              className="w-full py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 border cursor-pointer"
              style={{
                backgroundColor: "var(--ink-a-bg)",
                borderColor: "var(--ink-a-border)",
                color: "var(--ink-a)",
              }}
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out (Continue Anonymously)</span>
            </button>
          </div>
        ) : (
          <>
            <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
              UNDERTEXT works completely without an account. Sign in only if you
              want your poet name attached to your poems across devices.
            </p>

            <div
              className="grid grid-cols-2 p-1 rounded-xl border"
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setErrorMsg(null);
                }}
                className="py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                style={
                  mode === "signup"
                    ? { backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" }
                    : { color: "var(--text-muted)" }
                }
              >
                Create Account
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setErrorMsg(null);
                }}
                className="py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                style={
                  mode === "signin"
                    ? { backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" }
                    : { color: "var(--text-muted)" }
                }
              >
                Sign In
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              {mode === "signup" && (
                <div>
                  <label htmlFor="auth-pen-name" className="block text-xs font-semibold mb-1">
                    Pen Name
                  </label>
                  <input
                    id="auth-pen-name"
                    name="name"
                    type="text"
                    autoComplete="nickname"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ada Lovelace"
                    className="w-full px-3 py-2 rounded-lg border text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-subtle)",
                      borderColor: "var(--border-strong)",
                    }}
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-xs font-semibold mb-1">Email</label>
                <input
                  id="auth-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="poet@example.com"
                  className="w-full px-3 py-2 rounded-lg border text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-subtle)",
                    borderColor: "var(--border-strong)",
                  }}
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs font-semibold mb-1">
                  Password (min 10 characters)
                </label>
                <input
                  id="auth-password"
                  name="password"
                  type="password"
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  required
                  minLength={10}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••"
                  className="w-full px-3 py-2 rounded-lg border text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-subtle)",
                    borderColor: "var(--border-strong)",
                  }}
                />
              </div>

              {errorMsg && (
                <div
                  className="p-2.5 rounded-lg border text-xs"
                  style={{
                    backgroundColor: "var(--ink-a-bg)",
                    borderColor: "var(--ink-a-border)",
                    color: "var(--ink-a)",
                  }}
                >
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
                style={{
                  backgroundColor: "var(--ink-b)",
                  color: "#ffffff",
                }}
              >
                {busy
                  ? "Connecting..."
                  : mode === "signup"
                    ? "Create Poet Account"
                    : "Sign In"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
