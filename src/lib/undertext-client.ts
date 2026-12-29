import { BackendClient, createClient } from "@aws-amplifygen3/backend-client-js";
import {
  extractPoemText,
  indicesToMultirange,
  intersectIndices,
  isDisjoint,
  normalizeIndices,
  parseMultirange,
  spanWordCount,
  type InkStyle,
} from "./multirange";
import {
  BOOK_PAGES,
  getBookPageById,
  STARTER_POEMS,
  type BookPageSeed,
} from "./public-domain-pages";

export interface PoemRecord {
  id: string;
  slug: string;
  page_id: string;
  owner_user_id: string | null;
  author_label: string;
  is_starter: boolean;
  ink_style: InkStyle;
  spans: string;
  word_count_kept: number;
  poem_text: string;
  parent_poem_id: string | null;
  created_at: string;
}

export interface TwinMatch extends PoemRecord {
  match_tier: "exact_disjoint" | "closest_counterpart";
  shared_words: number;
  overlap_spans: string;
}

export interface BlindDuetRecord {
  id: string;
  slug: string;
  page_id: string;
  title: string;
  creator_token?: string;
  status: "sealed" | "revealed";
  shared_word_count: number | null;
  revealed_at: string | null;
  created_at: string;
}

export interface DuetSubmissionRecord {
  duet_id: string;
  slot: "A" | "B";
  author_user_id: string | null;
  author_token?: string;
  author_label: string;
  spans: string;
  poem_text: string;
  ink_style: InkStyle;
  committed_at: string;
}

export interface DuetCommitResult {
  duet_id: string;
  slot: "A" | "B";
  status: "sealed" | "revealed";
  merge_action: "INSERT" | "UPDATE";
  shared_word_count: number | null;
  is_disjoint: boolean | null;
  isLiveAws: boolean;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

export interface WireLogEntry {
  id: string;
  timestamp: string;
  method: "GET" | "POST" | "PATCH";
  endpoint: string;
  status: number;
  statusText: string;
  durationMs: number;
  rowCount: number | null;
  highlightNote: string;
  responsePreview: string;
  isConflict?: boolean;
  isLiveAws: boolean;
}

const BACKEND_URL = (process.env.AMPLIFY_BACKEND_URL ?? "").replace(/\/+$/, "");
const PUBLISHABLE_KEY = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? "";

export function hasConfiguredAmplifyBackend(): boolean {
  return Boolean(BACKEND_URL && PUBLISHABLE_KEY);
}

// ============================================================================
// Reactive Wire Logs Store (`useSyncExternalStore`-compatible)
// ============================================================================
let wireLogs: WireLogEntry[] = [];
const wireListeners = new Set<() => void>();

function emitWireLogs() {
  for (const l of wireListeners) l();
}

export function subscribeWireLogs(cb: () => void): () => void {
  wireListeners.add(cb);
  return () => wireListeners.delete(cb);
}

export function getWireLogsSnapshot(): WireLogEntry[] {
  return wireLogs;
}

const EMPTY_LOGS: WireLogEntry[] = [];
export function getWireLogsServerSnapshot(): WireLogEntry[] {
  return EMPTY_LOGS;
}

function logWire(entry: Omit<WireLogEntry, "id" | "timestamp">) {
  const now = new Date();
  const ts = now.toTimeString().slice(0, 8);
  const full: WireLogEntry = {
    ...entry,
    id: `wire-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: ts,
  };
  wireLogs = [full, ...wireLogs].slice(0, 32);
  emitWireLogs();
}

// ============================================================================
// Persistent Anonymous Poet Token (`x-undertext-token` for zero-login Blind Duets)
// ============================================================================
const TOKEN_KEY = "undertext-poet-token-v1";
const LOCAL_STORE_KEY = "undertext-local-parity-v2";
const MY_DUETS_KEY = "undertext-my-duets-v1";

export interface TrackedDuetEntry {
  id: string;
  slug: string;
  page_id: string;
  title: string;
  mySlot: "A" | "B";
  status: "sealed" | "revealed";
  shared_word_count: number | null;
  revealed_at: string | null;
  created_at: string;
  unreadReveal: boolean;
}

// ============================================================================
// Persistent "Your Duets" Store (`useSyncExternalStore`-compatible, SSR-safe)
// ============================================================================
const EMPTY_TRACKED_DUETS: TrackedDuetEntry[] = [];
let trackedDuetsCache: TrackedDuetEntry[] = EMPTY_TRACKED_DUETS;
let trackedDuetsHydrated = false;
const trackedDuetsListeners = new Set<() => void>();

function emitTrackedDuets() {
  for (const l of trackedDuetsListeners) l();
}

function readTrackedDuetsFromStorage(): TrackedDuetEntry[] {
  if (typeof window === "undefined") return EMPTY_TRACKED_DUETS;
  try {
    const raw = window.localStorage.getItem(MY_DUETS_KEY);
    if (!raw) return EMPTY_TRACKED_DUETS;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return EMPTY_TRACKED_DUETS;
    return parsed.filter(
      (x): x is TrackedDuetEntry =>
        Boolean(x) &&
        typeof x === "object" &&
        typeof (x as TrackedDuetEntry).id === "string" &&
        typeof (x as TrackedDuetEntry).slug === "string"
    );
  } catch {
    return EMPTY_TRACKED_DUETS;
  }
}

function writeTrackedDuets(next: TrackedDuetEntry[]) {
  trackedDuetsCache = next.slice(0, 20);
  trackedDuetsHydrated = true;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(MY_DUETS_KEY, JSON.stringify(trackedDuetsCache));
    } catch {
      // Ignore storage quota errors
    }
  }
  emitTrackedDuets();
}

export function hydrateTrackedDuets(): TrackedDuetEntry[] {
  if (typeof window === "undefined") return EMPTY_TRACKED_DUETS;
  if (!trackedDuetsHydrated) {
    trackedDuetsCache = readTrackedDuetsFromStorage();
    trackedDuetsHydrated = true;
    emitTrackedDuets();
  }
  return trackedDuetsCache;
}

export function subscribeTrackedDuets(cb: () => void): () => void {
  trackedDuetsListeners.add(cb);
  if (typeof window !== "undefined") {
    const onStorage = (e: StorageEvent) => {
      if (e.key === MY_DUETS_KEY) {
        trackedDuetsCache = readTrackedDuetsFromStorage();
        trackedDuetsHydrated = true;
        cb();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      trackedDuetsListeners.delete(cb);
      window.removeEventListener("storage", onStorage);
    };
  }
  return () => trackedDuetsListeners.delete(cb);
}

export function getTrackedDuetsSnapshot(): TrackedDuetEntry[] {
  return trackedDuetsCache;
}

export function getTrackedDuetsServerSnapshot(): TrackedDuetEntry[] {
  return EMPTY_TRACKED_DUETS;
}

function isPersonalDuetId(duetId: string): boolean {
  return !duetId.startsWith("judge-demo-") && !duetId.startsWith("duet-demo-");
}

export function upsertTrackedDuet(entry: {
  id: string;
  slug: string;
  page_id: string;
  title: string;
  mySlot: "A" | "B";
  status: "sealed" | "revealed";
  shared_word_count: number | null;
  revealed_at: string | null;
  created_at: string;
  unreadReveal?: boolean;
}) {
  if (typeof window === "undefined" || !isPersonalDuetId(entry.id)) return;
  const current = trackedDuetsHydrated ? trackedDuetsCache : readTrackedDuetsFromStorage();
  const existing = current.find((d) => d.id === entry.id);
  const nextEntry: TrackedDuetEntry = {
    id: entry.id,
    slug: entry.slug,
    page_id: entry.page_id,
    title: entry.title,
    mySlot: existing?.mySlot ?? entry.mySlot,
    status: entry.status,
    shared_word_count: entry.shared_word_count,
    revealed_at: entry.revealed_at,
    created_at: existing?.created_at ?? entry.created_at,
    unreadReveal: entry.unreadReveal ?? existing?.unreadReveal ?? false,
  };
  const next = [nextEntry, ...current.filter((d) => d.id !== entry.id)];
  writeTrackedDuets(next);
}

export function markTrackedDuetViewed(idOrSlug: string) {
  if (typeof window === "undefined") return;
  const current = trackedDuetsHydrated ? trackedDuetsCache : readTrackedDuetsFromStorage();
  let changed = false;
  const next = current.map((d) => {
    if ((d.id === idOrSlug || d.slug === idOrSlug) && d.unreadReveal) {
      changed = true;
      return { ...d, unreadReveal: false };
    }
    return d;
  });
  if (changed) writeTrackedDuets(next);
}

export function removeTrackedDuet(idOrSlug: string) {
  if (typeof window === "undefined") return;
  const current = trackedDuetsHydrated ? trackedDuetsCache : readTrackedDuetsFromStorage();
  const next = current.filter((d) => d.id !== idOrSlug && d.slug !== idOrSlug);
  writeTrackedDuets(next);
}

let cachedPoetToken: string | null = null;

export function getOrCreatePoetToken(): string {
  if (typeof window === "undefined") return "pt-ssr-preview";
  if (cachedPoetToken) return cachedPoetToken;
  try {
    const existing = window.localStorage.getItem(TOKEN_KEY);
    if (existing && existing.length >= 12) {
      cachedPoetToken = existing;
      return existing;
    }
    const fresh = `pt-${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
    window.localStorage.setItem(TOKEN_KEY, fresh);
    cachedPoetToken = fresh;
    return fresh;
  } catch {
    const fallback =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID().replace(/-/g, "").slice(0, 20)
        : Date.now().toString(36);
    cachedPoetToken = `pt-${fallback}`;
    return cachedPoetToken;
  }
}

// ============================================================================
// Auth State (Managed Better Auth when deployed; graceful local fallback)
// ============================================================================
let authClient: BackendClient | null = null;
let currentAccessToken: string | null = null;
let currentUser: AuthUser | null = null;

function getAuthClient(): BackendClient | null {
  if (!hasConfiguredAmplifyBackend()) return null;
  if (!authClient) {
    authClient = createClient(BACKEND_URL, PUBLISHABLE_KEY, {
      auth: {
        authMode: "token",
        sessionStore: "memory",
        crossTabSync: false,
      },
    });
  }
  return authClient;
}

export function getCurrentUser(): AuthUser | null {
  return currentUser;
}

export async function signUpEmail(
  name: string,
  email: string,
  password: string
): Promise<{ user: AuthUser | null; error: string | null }> {
  const client = getAuthClient();
  const t0 = performance.now();
  if (!client) {
    const localUser: AuthUser = {
      id: `local-${Math.random().toString(36).slice(2, 10)}`,
      email,
      name: name || "Visiting Poet",
    };
    currentUser = localUser;
    logWire({
      method: "POST",
      endpoint: "/auth/sign-up/email",
      status: 200,
      statusText: "OK (Local Parity)",
      durationMs: Math.round(performance.now() - t0),
      rowCount: 1,
      highlightNote: "Local parity session created (deploys to Managed Better Auth)",
      responsePreview: JSON.stringify({ user: localUser }, null, 2),
      isLiveAws: false,
    });
    return { user: localUser, error: null };
  }

  const { data, error } = await client.auth.signUp.email({ name, email, password });
  const dur = Math.round(performance.now() - t0);
  if (error || !data?.session?.user) {
    logWire({
      method: "POST",
      endpoint: "/auth/sign-up/email",
      status: 400,
      statusText: "ERROR",
      durationMs: dur,
      rowCount: 0,
      highlightNote: error?.message ?? "Sign-up failed",
      responsePreview: JSON.stringify({ error }, null, 2),
      isConflict: true,
      isLiveAws: true,
    });
    return { user: null, error: error?.message ?? "Sign-up failed." };
  }
  currentAccessToken = data.session.access_token ?? null;
  currentUser = {
    id: data.session.user.id,
    email: data.session.user.email ?? email,
    name: data.session.user.name ?? name,
  };
  logWire({
    method: "POST",
    endpoint: "/auth/sign-up/email",
    status: 200,
    statusText: "OK",
    durationMs: dur,
    rowCount: 1,
    highlightNote: "Managed Better Auth JWT issued for poet attribution",
    responsePreview: JSON.stringify({ user: currentUser }, null, 2),
    isLiveAws: true,
  });
  return { user: currentUser, error: null };
}

export async function signInEmail(
  email: string,
  password: string
): Promise<{ user: AuthUser | null; error: string | null }> {
  const client = getAuthClient();
  const t0 = performance.now();
  if (!client) {
    const localUser: AuthUser = {
      id: `local-${Math.random().toString(36).slice(2, 10)}`,
      email,
      name: email.split("@")[0] || "Visiting Poet",
    };
    currentUser = localUser;
    logWire({
      method: "POST",
      endpoint: "/auth/sign-in/email",
      status: 200,
      statusText: "OK (Local Parity)",
      durationMs: Math.round(performance.now() - t0),
      rowCount: 1,
      highlightNote: "Local parity sign-in active",
      responsePreview: JSON.stringify({ user: localUser }, null, 2),
      isLiveAws: false,
    });
    return { user: localUser, error: null };
  }

  const { data, error } = await client.auth.signIn.email({ email, password });
  const dur = Math.round(performance.now() - t0);
  if (error || !data?.session?.user) {
    return { user: null, error: error?.message ?? "Invalid email or password." };
  }
  currentAccessToken = data.session.access_token ?? null;
  currentUser = {
    id: data.session.user.id,
    email: data.session.user.email ?? email,
    name: data.session.user.name ?? email.split("@")[0],
  };
  logWire({
    method: "POST",
    endpoint: "/auth/sign-in/email",
    status: 200,
    statusText: "OK",
    durationMs: dur,
    rowCount: 1,
    highlightNote: "Managed Better Auth JWT verified",
    responsePreview: JSON.stringify({ user: currentUser }, null, 2),
    isLiveAws: true,
  });
  return { user: currentUser, error: null };
}

export async function signOutPoet(): Promise<void> {
  const client = getAuthClient();
  if (client) {
    try {
      await client.auth.signOut();
    } catch {
      // Ignore network hiccup on sign-out
    }
  }
  currentAccessToken = null;
  currentUser = null;
}

// ============================================================================
// Direct PostgREST `/rest` Fetch Helper (ALWAYS sends `x-undertext-token`)
// ============================================================================
async function restFetch<T>(
  method: "GET" | "POST" | "PATCH",
  path: string,
  options: {
    body?: unknown;
    prefer?: string;
    tokenOverride?: string;
  } = {}
): Promise<{
  ok: boolean;
  status: number;
  statusText: string;
  data: T | null;
  errorText: string | null;
  durationMs: number;
}> {
  const headers: Record<string, string> = {
    apikey: PUBLISHABLE_KEY,
    "Content-Type": "application/json",
    "x-undertext-token": options.tokenOverride ?? getOrCreatePoetToken(),
  };
  if (currentAccessToken) {
    headers.Authorization = `Bearer ${currentAccessToken}`;
  }
  if (options.prefer) {
    headers.Prefer = options.prefer;
  }

  const t0 = performance.now();
  try {
    const res = await fetch(`${BACKEND_URL}${path}`, {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const durationMs = Math.round(performance.now() - t0);
    const text = await res.text();
    let parsed: unknown = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }
    }
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        statusText: res.statusText || "ERROR",
        data: null,
        errorText:
          typeof parsed === "object" && parsed && "message" in parsed
            ? String((parsed as { message: unknown }).message)
            : text || `HTTP ${res.status}`,
        durationMs,
      };
    }
    return {
      ok: true,
      status: res.status,
      statusText: res.statusText || "OK",
      data: parsed as T,
      errorText: null,
      durationMs,
    };
  } catch (err) {
    const durationMs = Math.round(performance.now() - t0);
    return {
      ok: false,
      status: 0,
      statusText: "NETWORK_ERROR",
      data: null,
      errorText: err instanceof Error ? err.message : "Network request failed",
      durationMs,
    };
  }
}

// ============================================================================
// Local Parity Store (Identical Semantics to PG17 + RLS for Zero-Docker Dev)
// ============================================================================
interface LocalParityDb {
  poems: PoemRecord[];
  duets: BlindDuetRecord[];
  submissions: DuetSubmissionRecord[];
}

function buildInitialLocalDb(): LocalParityDb {
  const starterPoems: PoemRecord[] = STARTER_POEMS.map((s) => ({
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

  const frankA = STARTER_POEMS.find((s) => s.id === "starter-frank-1")!;
  const frankB = STARTER_POEMS.find((s) => s.id === "starter-frank-2")!;

  const duets: BlindDuetRecord[] = [
    {
      id: "duet-demo-sealed",
      slug: "demo-frankenstein-duet",
      page_id: "frankenstein-1818",
      title: "Opening Night Blind Duet",
      status: "sealed",
      shared_word_count: null,
      revealed_at: null,
      created_at: "2026-12-28T00:00:00Z",
    },
    {
      id: "duet-demo-revealed",
      slug: "demo-frank-interlock",
      page_id: "frankenstein-1818",
      title: "One in the Morning & Infinite Care",
      status: "revealed",
      shared_word_count: 0,
      revealed_at: "2026-12-28T00:01:00Z",
      created_at: "2026-12-28T00:00:00Z",
    },
  ];

  const submissions: DuetSubmissionRecord[] = [
    {
      duet_id: "duet-demo-sealed",
      slot: "A",
      author_user_id: null,
      author_token: "local-only-sealed-ref",
      author_label: "Starter Anthology (Poet A)",
      spans: frankA.spans,
      poem_text: frankA.poem_text,
      ink_style: "india-ink",
      committed_at: "2026-12-28T00:00:00Z",
    },
    {
      duet_id: "duet-demo-revealed",
      slot: "A",
      author_user_id: null,
      author_token: "local-only-rev-a",
      author_label: "Starter Anthology (Poet A)",
      spans: frankA.spans,
      poem_text: frankA.poem_text,
      ink_style: "india-ink",
      committed_at: "2026-12-28T00:00:00Z",
    },
    {
      duet_id: "duet-demo-revealed",
      slot: "B",
      author_user_id: null,
      author_token: "local-only-rev-b",
      author_label: "Starter Anthology (Poet B)",
      spans: frankB.spans,
      poem_text: frankB.poem_text,
      ink_style: "gold-leaf",
      committed_at: "2026-12-28T00:00:00Z",
    },
  ];

  return { poems: starterPoems, duets, submissions };
}

function readLocalDb(): LocalParityDb {
  if (typeof window === "undefined") return buildInitialLocalDb();
  try {
    const raw = window.localStorage.getItem(LOCAL_STORE_KEY);
    if (!raw) return buildInitialLocalDb();
    const parsed = JSON.parse(raw) as LocalParityDb;
    if (!Array.isArray(parsed.poems) || parsed.poems.length < 30) {
      return buildInitialLocalDb();
    }
    return parsed;
  } catch {
    return buildInitialLocalDb();
  }
}

function writeLocalDb(db: LocalParityDb) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage quota errors
  }
}

// ============================================================================
// Public API Operations
// ============================================================================
export function makeSlug(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function fetchBookPages(): Promise<{
  pages: BookPageSeed[];
  isLiveAws: boolean;
}> {
  if (hasConfiguredAmplifyBackend()) {
    const res = await restFetch<
      Array<{
        id: string;
        folio_no: string;
        title: string;
        author: string;
        pub_year: number;
        chapter_label: string;
        provenance_note: string;
        words: string[];
        word_count: number;
      }>
    >("GET", "/rest/book_pages?order=folio_no.asc");
    if (res.ok && res.data && res.data.length > 0) {
      logWire({
        method: "GET",
        endpoint: "/rest/book_pages?order=folio_no.asc",
        status: res.status,
        statusText: res.statusText,
        durationMs: res.durationMs,
        rowCount: res.data.length,
        highlightNote: "Loaded 5 public-domain folios from AWS PostgreSQL 17",
        responsePreview: JSON.stringify(
          res.data.map((p) => ({ id: p.id, folio: p.folio_no, words: p.word_count })),
          null,
          2
        ),
        isLiveAws: true,
      });
      return {
        pages: res.data.map((r) => ({ ...r, raw_text: r.words.join(" ") })),
        isLiveAws: true,
      };
    }
  }
  return { pages: BOOK_PAGES, isLiveAws: false };
}

export async function fetchPoemsForPage(pageId: string): Promise<{
  poems: PoemRecord[];
  isLiveAws: boolean;
}> {
  if (hasConfiguredAmplifyBackend()) {
    const path = `/rest/poems?page_id=eq.${encodeURIComponent(pageId)}&order=is_starter.asc,created_at.desc`;
    const res = await restFetch<PoemRecord[]>("GET", path);
    if (res.ok && res.data) {
      logWire({
        method: "GET",
        endpoint: path,
        status: res.status,
        statusText: res.statusText,
        durationMs: res.durationMs,
        rowCount: res.data.length,
        highlightNote: `Fetched ${res.data.length} poems (int4multirange spans) on ${pageId}`,
        responsePreview: JSON.stringify(
          res.data.slice(0, 4).map((p) => ({
            id: p.id,
            author: p.author_label,
            spans: p.spans,
            words: p.word_count_kept,
          })),
          null,
          2
        ),
        isLiveAws: true,
      });
      return { poems: res.data, isLiveAws: true };
    }
  }

  const db = readLocalDb();
  const rows = db.poems.filter((p) => p.page_id === pageId);
  return { poems: rows, isLiveAws: false };
}

export async function fetchPoemBySlug(slug: string): Promise<PoemRecord | null> {
  if (hasConfiguredAmplifyBackend()) {
    const res = await restFetch<PoemRecord[]>(
      "GET",
      `/rest/poems?slug=eq.${encodeURIComponent(slug)}&limit=1`
    );
    if (res.ok && res.data && res.data[0]) {
      return res.data[0];
    }
  }
  const db = readLocalDb();
  return db.poems.find((p) => p.slug === slug) ?? null;
}

export async function saveCarvedPoem(input: {
  pageId: string;
  keptIndices: number[];
  inkStyle: InkStyle;
  authorLabel?: string;
  parentPoemId?: string | null;
}): Promise<{
  ok: boolean;
  poem: PoemRecord | null;
  error: string | null;
  status: number;
  isLiveAws: boolean;
}> {
  const page = getBookPageById(input.pageId);
  const kept = normalizeIndices(input.keptIndices).filter(
    (i) => i >= 0 && i < page.word_count
  );
  if (kept.length === 0) {
    return {
      ok: false,
      poem: null,
      error: "Keep at least 1 word before saving your poem.",
      status: 400,
      isLiveAws: false,
    };
  }
  if (kept.length < 3 && !input.parentPoemId) {
    return {
      ok: false,
      poem: null,
      error: "Pick at least 3 words to form a complete poem.",
      status: 400,
      isLiveAws: false,
    };
  }

  const spans = indicesToMultirange(kept);
  const poemText = extractPoemText(page.words, kept);
  const id = `poem-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const slug = makeSlug("p");
  const label =
    input.authorLabel?.trim() ||
    currentUser?.name ||
    "Anonymous Poet";

  const payload = {
    id,
    slug,
    page_id: input.pageId,
    owner_user_id: currentUser?.id ?? null,
    author_label: label,
    is_starter: false,
    ink_style: input.inkStyle,
    spans,
    word_count_kept: kept.length,
    poem_text: poemText,
    parent_poem_id: input.parentPoemId ?? null,
  };

  if (hasConfiguredAmplifyBackend()) {
    const res = await restFetch<PoemRecord[]>("POST", "/rest/poems", {
      body: payload,
      prefer: "return=representation",
    });
    logWire({
      method: "POST",
      endpoint: "/rest/poems",
      status: res.status,
      statusText: res.ok ? "Created" : res.statusText,
      durationMs: res.durationMs,
      rowCount: res.ok ? 1 : 0,
      highlightNote: res.ok
        ? input.parentPoemId
          ? `Disjoint Negative-Space Reply saved (${spans})`
          : `Saved carved poem (${spans})`
        : `PG17 trigger rejected insert: ${res.errorText}`,
      responsePreview: res.ok
        ? JSON.stringify(res.data?.[0] ?? payload, null, 2)
        : JSON.stringify({ status: res.status, error: res.errorText }, null, 2),
      isConflict: !res.ok,
      isLiveAws: true,
    });
    if (!res.ok) {
      return {
        ok: false,
        poem: null,
        error: res.errorText ?? "Database rejected poem spans.",
        status: res.status,
        isLiveAws: true,
      };
    }
    return {
      ok: true,
      poem: res.data?.[0] ?? { ...payload, created_at: new Date().toISOString() },
      error: null,
      status: res.status,
      isLiveAws: true,
    };
  }

  // Local Parity Trigger Enforcement (`trg_validate_poem_spans`)
  const t0 = performance.now();
  const db = readLocalDb();
  if (input.parentPoemId) {
    const parent = db.poems.find((p) => p.id === input.parentPoemId);
    if (parent) {
      const parentIndices = parseMultirange(parent.spans);
      const overlap = intersectIndices(kept, parentIndices);
      if (overlap.length > 0) {
        const msg = `Poem collides with parent poem words (${overlap.length} shared word(s))`;
        logWire({
          method: "POST",
          endpoint: "/rest/poems",
          status: 400,
          statusText: "23514 check_violation",
          durationMs: Math.round(performance.now() - t0),
          rowCount: 0,
          highlightNote: `SQLSTATE 23514 — ${msg}`,
          responsePreview: JSON.stringify(
            { code: "23514", message: msg, overlapping_indices: overlap, spans },
            null,
            2
          ),
          isConflict: true,
          isLiveAws: false,
        });
        return { ok: false, poem: null, error: msg, status: 400, isLiveAws: false };
      }
    }
  }
  if (kept.length < 3) {
    const msg = `Pick at least 3 words to form a poem (kept ${kept.length})`;
    return { ok: false, poem: null, error: msg, status: 400, isLiveAws: false };
  }

  const record: PoemRecord = {
    ...payload,
    created_at: new Date().toISOString(),
  };
  db.poems = [record, ...db.poems];
  writeLocalDb(db);
  logWire({
    method: "POST",
    endpoint: "/rest/poems",
    status: 201,
    statusText: "Created (Local Parity)",
    durationMs: Math.round(performance.now() - t0),
    rowCount: 1,
    highlightNote: input.parentPoemId
      ? `Verified disjoint reply (${spans})`
      : `Saved poem (${spans})`,
    responsePreview: JSON.stringify(record, null, 2),
    isLiveAws: false,
  });
  return { ok: true, poem: record, error: null, status: 201, isLiveAws: false };
}

export async function findNegativeSpaceTwins(
  pageId: string,
  keptIndices: number[],
  excludePoemId?: string | null
): Promise<{
  twins: TwinMatch[];
  matchTier: "exact_disjoint" | "closest_counterpart" | "none";
  isLiveAws: boolean;
}> {
  const spans = indicesToMultirange(keptIndices);

  if (hasConfiguredAmplifyBackend()) {
    const res = await restFetch<TwinMatch[]>(
      "POST",
      "/rest/rpc/rpc_find_negative_space_twins",
      {
        body: {
          p_page_id: pageId,
          p_spans: spans,
          p_exclude_poem_id: excludePoemId ?? null,
        },
      }
    );
    if (res.ok && res.data) {
      const tier = res.data[0]?.match_tier ?? "none";
      logWire({
        method: "POST",
        endpoint: "/rest/rpc/rpc_find_negative_space_twins",
        status: res.status,
        statusText: res.statusText,
        durationMs: res.durationMs,
        rowCount: res.data.length,
        highlightNote:
          tier === "exact_disjoint"
            ? `GiST <@ found ${res.data.length} exact 0-overlap twin(s)`
            : tier === "closest_counterpart"
              ? `Tier 2 fallback: closest counterpart (${res.data[0].shared_words} shared hinge word)`
              : "No counterparts on page yet",
        responsePreview: JSON.stringify(
          res.data.slice(0, 3).map((t) => ({
            id: t.id,
            author: t.author_label,
            tier: t.match_tier,
            shared_words: t.shared_words,
            spans: t.spans,
          })),
          null,
          2
        ),
        isLiveAws: true,
      });
      return { twins: res.data, matchTier: tier, isLiveAws: true };
    }
  }

  // Local Parity mirror of `rpc_find_negative_space_twins`
  const t0 = performance.now();
  const db = readLocalDb();
  const target = normalizeIndices(keptIndices);
  const candidates = db.poems.filter(
    (p) => p.page_id === pageId && p.id !== excludePoemId
  );

  const exact: TwinMatch[] = candidates
    .filter((p) => isDisjoint(parseMultirange(p.spans), target))
    .sort((a, b) => {
      if (a.is_starter !== b.is_starter) return a.is_starter ? 1 : -1;
      return b.created_at.localeCompare(a.created_at);
    })
    .slice(0, 6)
    .map((p) => ({
      ...p,
      match_tier: "exact_disjoint",
      shared_words: 0,
      overlap_spans: "{}",
    }));

  if (exact.length > 0) {
    logWire({
      method: "POST",
      endpoint: "/rest/rpc/rpc_find_negative_space_twins",
      status: 200,
      statusText: "OK (Local Parity)",
      durationMs: Math.round(performance.now() - t0),
      rowCount: exact.length,
      highlightNote: `GiST <@ mirror found ${exact.length} exact 0-overlap twin(s)`,
      responsePreview: JSON.stringify(
        exact.slice(0, 3).map((t) => ({ id: t.id, spans: t.spans, shared: 0 })),
        null,
        2
      ),
      isLiveAws: false,
    });
    return { twins: exact, matchTier: "exact_disjoint", isLiveAws: false };
  }

  const closest: TwinMatch[] = candidates
    .map((p) => {
      const ov = intersectIndices(parseMultirange(p.spans), target);
      return {
        ...p,
        match_tier: "closest_counterpart" as const,
        shared_words: ov.length,
        overlap_spans: indicesToMultirange(ov),
      };
    })
    .sort((a, b) => a.shared_words - b.shared_words || b.word_count_kept - a.word_count_kept)
    .slice(0, 4);

  return {
    twins: closest,
    matchTier: closest.length > 0 ? "closest_counterpart" : "none",
    isLiveAws: false,
  };
}

// ============================================================================
// Blind Duet Operations (RLS-Sealed Mutual Reveal via PG17 MERGE)
// ============================================================================
export async function fetchBlindDuet(slugOrId: string): Promise<{
  duet: BlindDuetRecord | null;
  visibleSubmissions: DuetSubmissionRecord[];
  isLiveAws: boolean;
}> {
  if (!/^[a-zA-Z0-9_-]{2,80}$/.test(slugOrId)) {
    return { duet: null, visibleSubmissions: [], isLiveAws: hasConfiguredAmplifyBackend() };
  }

  if (hasConfiguredAmplifyBackend()) {
    const duetRes = await restFetch<BlindDuetRecord[]>(
      "GET",
      `/rest/blind_duets?select=id,slug,page_id,title,status,shared_word_count,revealed_at,created_at&or=(slug.eq.${encodeURIComponent(slugOrId)},id.eq.${encodeURIComponent(slugOrId)})&limit=1`
    );
    const duet = duetRes.ok ? duetRes.data?.[0] ?? null : null;
    if (duet) {
      const subPath = `/rest/duet_submissions?select=duet_id,slot,author_user_id,author_label,spans,poem_text,ink_style,committed_at&duet_id=eq.${encodeURIComponent(duet.id)}&order=slot.asc`;
      const subRes = await restFetch<DuetSubmissionRecord[]>("GET", subPath);
      const subs = subRes.ok && subRes.data ? subRes.data : [];
      logWire({
        method: "GET",
        endpoint: `/rest/duet_submissions?duet_id=eq.${duet.id}`,
        status: subRes.status,
        statusText: subRes.statusText,
        durationMs: subRes.durationMs,
        rowCount: subs.length,
        highlightNote:
          duet.status === "sealed"
            ? `Blind-Duet RLS active: ${subs.length} row(s) returned (partner poem physically withheld)`
            : `Duet revealed: both submissions visible (${duet.shared_word_count ?? 0} shared words)`,
        responsePreview: JSON.stringify(subs, null, 2),
        isLiveAws: true,
      });
      return { duet, visibleSubmissions: subs, isLiveAws: true };
    }
  }

  // Local Parity RLS filter
  const t0 = performance.now();
  const db = readLocalDb();
  const duet =
    db.duets.find((d) => d.slug === slugOrId || d.id === slugOrId) ?? null;
  if (!duet) return { duet: null, visibleSubmissions: [], isLiveAws: false };

  const token = getOrCreatePoetToken();
  const visible = db.submissions.filter(
    (s) =>
      s.duet_id === duet.id &&
      (duet.status === "revealed" ||
        s.author_token === token ||
        (currentUser && s.author_user_id === currentUser.id))
  );
  logWire({
    method: "GET",
    endpoint: `/rest/duet_submissions?duet_id=eq.${duet.id}`,
    status: 200,
    statusText: "OK (Local RLS Parity)",
    durationMs: Math.round(performance.now() - t0),
    rowCount: visible.length,
    highlightNote:
      duet.status === "sealed"
        ? `Blind-Duet RLS mirror: ${visible.length} row(s) returned (partner sealed)`
        : `Duet revealed: both submissions unlocked`,
    responsePreview: JSON.stringify(visible, null, 2),
    isLiveAws: false,
  });
  return { duet, visibleSubmissions: visible, isLiveAws: false };
}

/**
 * Quiet status check for a single Blind Duet waiting room.
 * Does not spam wireLogs while the duet stays sealed.
 */
export async function peekBlindDuetStatus(
  duetId: string
): Promise<BlindDuetRecord | null> {
  if (!/^[a-zA-Z0-9_-]{2,80}$/.test(duetId)) return null;

  if (hasConfiguredAmplifyBackend()) {
    const res = await restFetch<BlindDuetRecord[]>(
      "GET",
      `/rest/blind_duets?select=id,slug,page_id,title,status,shared_word_count,revealed_at,created_at&id=eq.${encodeURIComponent(duetId)}&limit=1`
    );
    if (res.ok && res.data?.[0]) {
      const latest = res.data[0];
      if (latest.status === "revealed") {
        logWire({
          method: "GET",
          endpoint: `/rest/blind_duets?id=eq.${latest.id}`,
          status: res.status,
          statusText: res.statusText,
          durationMs: res.durationMs,
          rowCount: 1,
          highlightNote: "Friend finished Blind Duet -> status: revealed!",
          responsePreview: JSON.stringify(latest, null, 2),
          isLiveAws: true,
        });
      }
      return latest;
    }
    return null;
  }

  const db = readLocalDb();
  return db.duets.find((d) => d.id === duetId) ?? null;
}

/**
 * Batch-checks status of all tracked personal duets and marks newly revealed
 * duets with `unreadReveal = true` so Poet A gets notified automatically.
 */
export async function refreshTrackedDuetsStatus(): Promise<TrackedDuetEntry[]> {
  const current = hydrateTrackedDuets();
  const pending = current.filter((d) => d.status === "sealed");
  if (pending.length === 0) return current;

  const ids = pending.map((d) => d.id).filter((id) => /^[a-zA-Z0-9_-]{2,80}$/.test(id));
  if (ids.length === 0) return current;

  let fetched: BlindDuetRecord[] = [];
  if (hasConfiguredAmplifyBackend()) {
    const inList = ids.map(encodeURIComponent).join(",");
    const res = await restFetch<BlindDuetRecord[]>(
      "GET",
      `/rest/blind_duets?select=id,slug,page_id,title,status,shared_word_count,revealed_at,created_at&id=in.(${inList})`
    );
    if (!res.ok || !res.data) return current;
    fetched = res.data;
  } else {
    const db = readLocalDb();
    fetched = db.duets.filter((d) => ids.includes(d.id));
  }

  if (fetched.length === 0) return current;
  const byId = new Map(fetched.map((d) => [d.id, d]));
  let changed = false;

  const next = current.map((entry) => {
    const live = byId.get(entry.id);
    if (!live) return entry;
    const justRevealed = entry.status === "sealed" && live.status === "revealed";
    if (justRevealed || live.status !== entry.status || live.shared_word_count !== entry.shared_word_count) {
      changed = true;
      if (justRevealed) {
        logWire({
          method: "GET",
          endpoint: `/rest/blind_duets?id=in.(${ids.length})`,
          status: 200,
          statusText: "OK",
          durationMs: 0,
          rowCount: 1,
          highlightNote: `Friend finished Blind Duet "${live.title}" -> status: revealed!`,
          responsePreview: JSON.stringify(live, null, 2),
          isLiveAws: hasConfiguredAmplifyBackend(),
        });
      }
      return {
        ...entry,
        status: live.status,
        shared_word_count: live.shared_word_count,
        revealed_at: live.revealed_at,
        unreadReveal: justRevealed ? true : entry.unreadReveal,
      };
    }
    return entry;
  });

  if (changed) writeTrackedDuets(next);
  return changed ? next : current;
}

export async function createBlindDuetAndSealSlotA(input: {
  pageId: string;
  title: string;
  authorLabel: string;
  keptIndices: number[];
  inkStyle: InkStyle;
}): Promise<{
  ok: boolean;
  duet: BlindDuetRecord | null;
  error: string | null;
}> {
  const page = getBookPageById(input.pageId);
  const kept = normalizeIndices(input.keptIndices);
  if (kept.length < 3) {
    return {
      ok: false,
      duet: null,
      error: "Pick at least 3 words before sealing your poem.",
    };
  }

  const token = getOrCreatePoetToken();
  const id = `duet-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const slug = makeSlug("d");
  const title = input.title.trim() || `${page.title} Blind Duet`;
  const spans = indicesToMultirange(kept);
  const poemText = extractPoemText(page.words, kept);

  const duetPayload = {
    id,
    slug,
    page_id: input.pageId,
    title,
    creator_token: token,
    status: "sealed" as const,
  };

  if (hasConfiguredAmplifyBackend()) {
    const dRes = await restFetch<BlindDuetRecord>(
      "POST",
      "/rest/rpc/rpc_create_blind_duet",
      {
        tokenOverride: token,
        body: {
          p_page_id: input.pageId,
          p_title: title,
          p_author_label: input.authorLabel || "Poet A",
          p_spans: spans,
          p_ink_style: input.inkStyle,
        },
      }
    );
    logWire({
      method: "POST",
      endpoint: "/rest/rpc/rpc_create_blind_duet",
      status: dRes.status,
      statusText: dRes.ok ? dRes.statusText : "ERROR",
      durationMs: dRes.durationMs,
      rowCount: dRes.ok ? 1 : 0,
      highlightNote: dRes.ok
        ? `Created & sealed Poet A atomically (${dRes.data?.slug})`
        : `Create rejected: ${dRes.errorText}`,
      responsePreview: JSON.stringify(dRes.data ?? { error: dRes.errorText }, null, 2),
      isConflict: !dRes.ok,
      isLiveAws: true,
    });
    if (!dRes.ok || !dRes.data) {
      return { ok: false, duet: null, error: dRes.errorText };
    }
    upsertTrackedDuet({
      ...dRes.data,
      mySlot: "A",
      unreadReveal: false,
    });
    void poemText;
    return { ok: true, duet: dRes.data, error: null };
  }

  const db = readLocalDb();
  const created: BlindDuetRecord = {
    ...duetPayload,
    shared_word_count: null,
    revealed_at: null,
    created_at: new Date().toISOString(),
  };
  db.duets = [created, ...db.duets];
  db.submissions.push({
    duet_id: created.id,
    slot: "A",
    author_user_id: currentUser?.id ?? null,
    author_token: token,
    author_label: input.authorLabel || "Partner A",
    spans,
    poem_text: poemText,
    ink_style: input.inkStyle,
    committed_at: new Date().toISOString(),
  });
  writeLocalDb(db);
  upsertTrackedDuet({
    ...created,
    mySlot: "A",
    unreadReveal: false,
  });
  return { ok: true, duet: created, error: null };
}

export async function commitBlindDuetSlot(input: {
  duetId: string;
  slot: "A" | "B";
  authorLabel: string;
  keptIndices: number[];
  inkStyle: InkStyle;
  pageId: string;
  tokenOverride?: string;
}): Promise<{
  ok: boolean;
  result: DuetCommitResult | null;
  error: string | null;
}> {
  const page = getBookPageById(input.pageId);
  const kept = normalizeIndices(input.keptIndices);
  if (kept.length < 3) {
    return {
      ok: false,
      result: null,
      error: "Pick at least 3 words before sealing your poem.",
    };
  }
  const token = input.tokenOverride ?? getOrCreatePoetToken();
  const spans = indicesToMultirange(kept);
  const poemText = extractPoemText(page.words, kept);

  if (hasConfiguredAmplifyBackend()) {
    const res = await restFetch<Omit<DuetCommitResult, "isLiveAws">>(
      "POST",
      "/rest/rpc/rpc_commit_blind_duet",
      {
        tokenOverride: token,
        body: {
          p_duet_id: input.duetId,
          p_slot: input.slot,
          p_author_token: token,
          p_author_label: input.authorLabel || `Poet ${input.slot}`,
          p_spans: spans,
          p_poem_text: poemText,
          p_ink_style: input.inkStyle,
        },
      }
    );
    logWire({
      method: "POST",
      endpoint: "/rest/rpc/rpc_commit_blind_duet",
      status: res.status,
      statusText: res.ok ? res.statusText : "ERROR",
      durationMs: res.durationMs,
      rowCount: 1,
      highlightNote: res.ok
        ? `PG17 MERGE (${res.data?.merge_action}) -> status: ${res.data?.status}`
        : `Commit rejected: ${res.errorText}`,
      responsePreview: JSON.stringify(res.data ?? { error: res.errorText }, null, 2),
      isConflict: !res.ok,
      isLiveAws: true,
    });
    if (!res.ok || !res.data) {
      return { ok: false, result: null, error: res.errorText };
    }
    if (isPersonalDuetId(input.duetId)) {
      const liveMeta = await peekBlindDuetStatus(input.duetId);
      if (liveMeta) {
        upsertTrackedDuet({
          ...liveMeta,
          mySlot: input.slot,
          unreadReveal: false,
        });
      }
    }
    return { ok: true, result: { ...res.data, isLiveAws: true }, error: null };
  }

  // Local Parity mirror of `rpc_commit_blind_duet`
  const t0 = performance.now();
  const db = readLocalDb();
  const duet = db.duets.find((d) => d.id === input.duetId);
  if (!duet) return { ok: false, result: null, error: "Blind duet not found." };
  if (duet.status === "revealed") {
    return { ok: false, result: null, error: "Duet is already revealed." };
  }
  const existingIdx = db.submissions.findIndex(
    (s) => s.duet_id === input.duetId && s.slot === input.slot
  );
  const action: "INSERT" | "UPDATE" = existingIdx >= 0 ? "UPDATE" : "INSERT";
  const row: DuetSubmissionRecord = {
    duet_id: input.duetId,
    slot: input.slot,
    author_user_id: currentUser?.id ?? null,
    author_token: token,
    author_label: input.authorLabel || `Poet ${input.slot}`,
    spans,
    poem_text: poemText,
    ink_style: input.inkStyle,
    committed_at: new Date().toISOString(),
  };
  if (existingIdx >= 0) db.submissions[existingIdx] = row;
  else db.submissions.push(row);

  const subA = db.submissions.find((s) => s.duet_id === input.duetId && s.slot === "A");
  const subB = db.submissions.find((s) => s.duet_id === input.duetId && s.slot === "B");
  let shared: number | null = null;
  let disjoint: boolean | null = null;
  if (subA && subB) {
    shared = spanWordCount(intersectIndices(parseMultirange(subA.spans), parseMultirange(subB.spans)));
    disjoint = shared === 0;
    duet.status = "revealed";
    duet.shared_word_count = shared;
    duet.revealed_at = new Date().toISOString();
  }
  writeLocalDb(db);
  if (isPersonalDuetId(duet.id)) {
    upsertTrackedDuet({
      ...duet,
      mySlot: input.slot,
      unreadReveal: false,
    });
  }

  const result: DuetCommitResult = {
    duet_id: duet.id,
    slot: input.slot,
    status: duet.status,
    merge_action: action,
    shared_word_count: shared,
    is_disjoint: disjoint,
    isLiveAws: false,
  };
  logWire({
    method: "POST",
    endpoint: "/rest/rpc/rpc_commit_blind_duet",
    status: 200,
    statusText: "OK (Local Parity)",
    durationMs: Math.round(performance.now() - t0),
    rowCount: 1,
    highlightNote: `PG17 MERGE mirror (${action}) -> status: ${duet.status}`,
    responsePreview: JSON.stringify(result, null, 2),
    isLiveAws: false,
  });
  return { ok: true, result, error: null };
}

/** Resets ONLY the local parity demo duet so judges can replay the sealed -> reveal demo. */
export function resetLocalDemoDuet() {
  if (typeof window === "undefined") return;
  const db = readLocalDb();
  const duet = db.duets.find((d) => d.id === "duet-demo-sealed");
  if (duet) {
    duet.status = "sealed";
    duet.shared_word_count = null;
    duet.revealed_at = null;
  }
  db.submissions = db.submissions.filter(
    (s) => !(s.duet_id === "duet-demo-sealed" && s.slot === "B")
  );
  writeLocalDb(db);
}

const SESSION_DEMO_KEY = "undertext-session-demo-slug";

/**
 * Reuses the visitor's active ephemeral demo room slug across tab switches within
 * one browser session so opening `03 Duet` doesn't mint extra DB rows every click.
 */
export async function getOrStartSessionDemoDuet(pageId = "frankenstein-1818"): Promise<{
  duet: BlindDuetRecord | null;
  visibleSubmissions: DuetSubmissionRecord[];
  isLiveAws: boolean;
}> {
  if (typeof window !== "undefined") {
    try {
      const saved = window.sessionStorage.getItem(SESSION_DEMO_KEY);
      if (saved && /^[a-zA-Z0-9_-]{2,80}$/.test(saved)) {
        const existing = await fetchBlindDuet(saved);
        if (existing.duet && existing.duet.status === "sealed") {
          return existing;
        }
      }
    } catch {
      // Ignore storage errors
    }
  }
  const fresh = await startFreshJudgeDemoDuet(pageId);
  if (fresh.duet?.slug && typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(SESSION_DEMO_KEY, fresh.duet.slug);
    } catch {
      // Ignore storage errors
    }
  }
  return fresh;
}

/**
 * Starts a fresh, isolated sealed Blind Duet demo room on PostgreSQL 17 so every
 * visitor or judge gets their own private sealed room without mutating a shared global demo.
 */
export async function startFreshJudgeDemoDuet(pageId = "frankenstein-1818"): Promise<{
  duet: BlindDuetRecord | null;
  visibleSubmissions: DuetSubmissionRecord[];
  isLiveAws: boolean;
}> {
  if (hasConfiguredAmplifyBackend()) {
    const res = await restFetch<{
      duet_id: string;
      slug: string;
      page_id: string;
      status: "sealed";
    }>("POST", "/rest/rpc/rpc_start_judge_demo_duet", {
      body: { p_page_id: pageId },
    });
    if (res.ok && res.data?.slug) {
      try {
        if (typeof window !== "undefined") {
          window.sessionStorage.setItem(SESSION_DEMO_KEY, res.data.slug);
        }
      } catch {
        // Ignore storage error
      }
      logWire({
        method: "POST",
        endpoint: "/rest/rpc/rpc_start_judge_demo_duet",
        status: res.status,
        statusText: res.statusText,
        durationMs: res.durationMs,
        rowCount: 1,
        highlightNote: `Created isolated sealed demo room (${res.data.slug}) with server-side secret token`,
        responsePreview: JSON.stringify(res.data, null, 2),
        isLiveAws: true,
      });
      return fetchBlindDuet(res.data.slug);
    }
  }

  // Local Parity fallback: create a fresh isolated room in localStorage
  const db = readLocalDb();
  const page = getBookPageById(pageId);
  const starter =
    STARTER_POEMS.find((s) => s.page_id === page.id) ?? STARTER_POEMS[0];
  const rand = Math.random().toString(36).slice(2, 10);
  const created: BlindDuetRecord = {
    id: `judge-demo-${rand}`,
    slug: `demo-${rand}`,
    page_id: page.id,
    title: `${page.title} Blind Duet`,
    creator_token: `srv-local-${rand}`,
    status: "sealed",
    shared_word_count: null,
    revealed_at: null,
    created_at: new Date().toISOString(),
  };
  db.duets = [created, ...db.duets];
  db.submissions.push({
    duet_id: created.id,
    slot: "A",
    author_user_id: null,
    author_token: created.creator_token,
    author_label: "Starter Anthology (Partner A)",
    spans: starter.spans,
    poem_text: starter.poem_text,
    ink_style: starter.ink_style,
    committed_at: new Date().toISOString(),
  });
  writeLocalDb(db);
  return fetchBlindDuet(created.slug);
}

/**
 * Fires a genuine 1-word collision POST against `trg_validate_poem_spans`
 * to prove PostgreSQL 17 SQLSTATE 23514 enforcement in the Engine Proof drawer.
 */
export async function testParentCollisionReject(parentPoem: PoemRecord): Promise<{
  rejected: boolean;
  status: number;
  message: string;
}> {
  const parentIndices = parseMultirange(parentPoem.spans);
  const collidingIndices = parentIndices.slice(0, Math.min(3, Math.max(1, parentIndices.length)));
  const res = await saveCarvedPoem({
    pageId: parentPoem.page_id,
    keptIndices: collidingIndices,
    inkStyle: "india-ink",
    authorLabel: "Collision Proof Probe",
    parentPoemId: parentPoem.id,
  });
  return {
    rejected: !res.ok,
    status: res.status,
    message: res.error ?? "Unexpectedly accepted",
  };
}
