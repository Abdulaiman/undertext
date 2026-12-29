-- UNDERTEXT — PostgreSQL 17 Kernel, int4multirange Set Algebra, GiST & Blind-Duet RLS
-- AWS Amplify Gen 3 Managed Serverless PostgreSQL 17 (`maxBackendCapacityUnits: 1`)

CREATE EXTENSION IF NOT EXISTS "btree_gist" WITH SCHEMA extensions CASCADE;

-- ============================================================================
-- 1. IMMUTABLE SET-ALGEBRA HELPER
-- PostgreSQL does NOT have cardinality(int4multirange); compute exact word count
-- by summing canonical half-open [lower, upper) subrange lengths.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.span_word_count(mr int4multirange)
RETURNS int
LANGUAGE sql
IMMUTABLE
STRICT
PARALLEL SAFE
AS $$
  SELECT COALESCE(SUM(upper(r) - lower(r)), 0)::int
  FROM unnest(mr) AS r;
$$;

GRANT EXECUTE ON FUNCTION public.span_word_count(int4multirange) TO anon, authenticated;

-- ============================================================================
-- 2. TABLES
-- ============================================================================

-- 5 Public-Domain Classic Passages (tokenized deterministically)
CREATE TABLE IF NOT EXISTS public.book_pages (
  id text PRIMARY KEY,
  folio_no text NOT NULL,
  title text NOT NULL,
  author text NOT NULL,
  pub_year int NOT NULL,
  chapter_label text NOT NULL DEFAULT '',
  provenance_note text NOT NULL,
  words text[] NOT NULL,
  word_count int NOT NULL CHECK (word_count > 0)
);

-- Carved Blackout Poems (40-byte int4multirange spans; zero S3/blob overhead)
CREATE TABLE IF NOT EXISTS public.poems (
  id text PRIMARY KEY,
  slug text UNIQUE NOT NULL,
  page_id text NOT NULL REFERENCES public.book_pages(id) ON DELETE CASCADE,
  owner_user_id text REFERENCES auth."user"(id) ON DELETE SET NULL,
  author_label text NOT NULL DEFAULT 'Anonymous Poet',
  is_starter boolean NOT NULL DEFAULT false,
  ink_style text NOT NULL DEFAULT 'india-ink'
    CHECK (ink_style IN ('india-ink', 'charcoal', 'gold-leaf')),
  spans int4multirange NOT NULL CHECK (NOT isempty(spans)),
  word_count_kept int NOT NULL CHECK (word_count_kept > 0),
  poem_text text NOT NULL,
  parent_poem_id text REFERENCES public.poems(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Composite btree_gist index accelerating positive containment queries:
-- `p.spans <@ (page_universe - target.spans)`
CREATE INDEX IF NOT EXISTS idx_poems_page_spans_gist
  ON public.poems USING gist (page_id, spans);

CREATE INDEX IF NOT EXISTS idx_poems_page_created
  ON public.poems (page_id, created_at DESC);

-- Validation trigger: enforces exact bounds AND zero-overlap invariant on
-- Negative-Space Replies (`parent_poem_id IS NOT NULL`), raising SQLSTATE 23514.
CREATE OR REPLACE FUNCTION public.fn_validate_poem_spans()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_wc int;
  v_parent_spans int4multirange;
  v_parent_page text;
  v_overlap_count int;
BEGIN
  SELECT word_count INTO v_wc
  FROM public.book_pages
  WHERE id = NEW.page_id;

  IF v_wc IS NULL THEN
    RAISE EXCEPTION 'Unknown book_page id: %', NEW.page_id
      USING ERRCODE = '23503';
  END IF;

  IF NOT (NEW.spans <@ int4multirange(int4range(0, v_wc))) THEN
    RAISE EXCEPTION 'Poem spans exceed page word bounds [0, %)', v_wc
      USING ERRCODE = '23514';
  END IF;

  NEW.word_count_kept := public.span_word_count(NEW.spans);
  IF NEW.word_count_kept <= 0 THEN
    RAISE EXCEPTION 'Poem must keep at least 1 word'
      USING ERRCODE = '23514';
  END IF;

  IF NEW.parent_poem_id IS NOT NULL THEN
    SELECT spans, page_id INTO v_parent_spans, v_parent_page
    FROM public.poems
    WHERE id = NEW.parent_poem_id;

    IF v_parent_spans IS NULL THEN
      RAISE EXCEPTION 'Parent poem not found: %', NEW.parent_poem_id
        USING ERRCODE = '23503';
    END IF;

    IF v_parent_page <> NEW.page_id THEN
      RAISE EXCEPTION 'Negative-Space Reply must be carved on the same book page'
        USING ERRCODE = '23514';
    END IF;

    IF NEW.spans && v_parent_spans THEN
      v_overlap_count := public.span_word_count(NEW.spans * v_parent_spans);
      RAISE EXCEPTION 'Poem collides with parent poem words (% shared word(s))', v_overlap_count
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_poem_spans ON public.poems;
CREATE TRIGGER trg_validate_poem_spans
  BEFORE INSERT OR UPDATE ON public.poems
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_validate_poem_spans();

-- Blind Duet Chambers (2-person mutual-reveal erasure rooms)
CREATE TABLE IF NOT EXISTS public.blind_duets (
  id text PRIMARY KEY,
  slug text UNIQUE NOT NULL,
  page_id text NOT NULL REFERENCES public.book_pages(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'Blind Duet',
  creator_token text NOT NULL,
  status text NOT NULL DEFAULT 'sealed'
    CHECK (status IN ('sealed', 'revealed')),
  shared_word_count int,
  revealed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Blind Duet Submissions — sealed by Row-Level Security until both A and B commit
CREATE TABLE IF NOT EXISTS public.duet_submissions (
  duet_id text NOT NULL REFERENCES public.blind_duets(id) ON DELETE CASCADE,
  slot text NOT NULL CHECK (slot IN ('A', 'B')),
  author_user_id text REFERENCES auth."user"(id) ON DELETE SET NULL,
  author_token text NOT NULL,
  author_label text NOT NULL,
  spans int4multirange NOT NULL CHECK (NOT isempty(spans)),
  poem_text text NOT NULL,
  ink_style text NOT NULL DEFAULT 'india-ink'
    CHECK (ink_style IN ('india-ink', 'charcoal', 'gold-leaf')),
  committed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (duet_id, slot)
);

-- ============================================================================
-- 3. GRANTS & ROW-LEVEL SECURITY (InitPlan-cached `(SELECT auth.uid())`)
-- ============================================================================
ALTER TABLE public.book_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poems ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blind_duets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.duet_submissions ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.book_pages TO anon, authenticated;
GRANT SELECT, INSERT ON public.poems TO anon, authenticated;
GRANT SELECT, INSERT ON public.blind_duets TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.duet_submissions TO anon, authenticated;

-- book_pages: public read
DROP POLICY IF EXISTS book_pages_public_select ON public.book_pages;
CREATE POLICY book_pages_public_select
  ON public.book_pages
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- poems: public read & zero-login carve insert (disjointness enforced by trigger)
DROP POLICY IF EXISTS poems_public_select ON public.poems;
CREATE POLICY poems_public_select
  ON public.poems
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS poems_public_insert ON public.poems;
CREATE POLICY poems_public_insert
  ON public.poems
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    is_starter = false
    AND (owner_user_id IS NULL OR owner_user_id = (SELECT auth.uid()))
  );

-- blind_duets: public read & zero-login room creation
DROP POLICY IF EXISTS blind_duets_public_select ON public.blind_duets;
CREATE POLICY blind_duets_public_select
  ON public.blind_duets
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS blind_duets_public_insert ON public.blind_duets;
CREATE POLICY blind_duets_public_insert
  ON public.blind_duets
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (status = 'sealed');

-- duet_submissions: SIGNATURE BLIND-DUET RLS
-- Partner rows are PHYSICALLY WITHHELD by Postgres until blind_duets.status = 'revealed',
-- unless caller owns the row via Better Auth auth.uid() or matching x-undertext-token header.
DROP POLICY IF EXISTS duet_submissions_blind_select ON public.duet_submissions;
CREATE POLICY duet_submissions_blind_select
  ON public.duet_submissions
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.blind_duets d
      WHERE d.id = duet_id
        AND d.status = 'revealed'
    )
    OR (author_user_id IS NOT NULL AND author_user_id = (SELECT auth.uid()))
    OR (
      author_token = COALESCE(
        NULLIF(current_setting('request.headers', true), '')::jsonb->>'x-undertext-token',
        ''
      )
    )
  );

DROP POLICY IF EXISTS duet_submissions_sealed_insert ON public.duet_submissions;
CREATE POLICY duet_submissions_sealed_insert
  ON public.duet_submissions
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.blind_duets d
      WHERE d.id = duet_id
        AND d.status = 'sealed'
    )
    AND (author_user_id IS NULL OR author_user_id = (SELECT auth.uid()))
    AND (
      author_token = COALESCE(
        NULLIF(current_setting('request.headers', true), '')::jsonb->>'x-undertext-token',
        ''
      )
    )
  );

DROP POLICY IF EXISTS duet_submissions_sealed_update ON public.duet_submissions;
CREATE POLICY duet_submissions_sealed_update
  ON public.duet_submissions
  FOR UPDATE
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.blind_duets d
      WHERE d.id = duet_id
        AND d.status = 'sealed'
    )
    AND (
      (author_user_id IS NOT NULL AND author_user_id = (SELECT auth.uid()))
      OR (
        author_token = COALESCE(
          NULLIF(current_setting('request.headers', true), '')::jsonb->>'x-undertext-token',
          ''
        )
      )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.blind_duets d
      WHERE d.id = duet_id
        AND d.status = 'sealed'
    )
  );

-- ============================================================================
-- 4. POSTGRESQL 17 RPCs
-- ============================================================================

-- RPC 1: 3-Tier Negative-Space Twin Matcher
-- Tier 1 uses POSITIVE `<@` containment against `v_neg_space` so the
-- composite `btree_gist` index (page_id, spans) accelerates lookups!
-- Tier 2 returns minimum-overlap "Closest Counterparts" with exact hinge words
-- if no exact 0-overlap twin exists on this page.
CREATE OR REPLACE FUNCTION public.rpc_find_negative_space_twins(
  p_page_id text,
  p_spans int4multirange,
  p_exclude_poem_id text DEFAULT NULL
)
RETURNS TABLE (
  id text,
  slug text,
  page_id text,
  author_label text,
  is_starter boolean,
  ink_style text,
  spans int4multirange,
  word_count_kept int,
  poem_text text,
  parent_poem_id text,
  created_at timestamptz,
  match_tier text,
  shared_words int,
  overlap_spans int4multirange
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
DECLARE
  v_wc int;
  v_neg_space int4multirange;
  v_exact_count int := 0;
BEGIN
  SELECT bp.word_count INTO v_wc
  FROM public.book_pages bp
  WHERE bp.id = p_page_id;

  IF v_wc IS NULL THEN
    RETURN;
  END IF;

  v_neg_space := int4multirange(int4range(0, v_wc)) - p_spans;

  -- Tier 1: Exact 0-overlap Negative-Space Twins (positive <@ uses GiST index)
  RETURN QUERY
  SELECT
    p.id,
    p.slug,
    p.page_id,
    p.author_label,
    p.is_starter,
    p.ink_style,
    p.spans,
    p.word_count_kept,
    p.poem_text,
    p.parent_poem_id,
    p.created_at,
    'exact_disjoint'::text AS match_tier,
    0 AS shared_words,
    '{}'::int4multirange AS overlap_spans
  FROM public.poems p
  WHERE p.page_id = p_page_id
    AND (p_exclude_poem_id IS NULL OR p.id <> p_exclude_poem_id)
    AND p.spans <@ v_neg_space
  ORDER BY p.is_starter ASC, p.created_at DESC
  LIMIT 6;

  GET DIAGNOSTICS v_exact_count = ROW_COUNT;
  IF v_exact_count > 0 THEN
    RETURN;
  END IF;

  -- Tier 2: Closest Counterpart fallback (ranked by fewest shared hinge words)
  RETURN QUERY
  SELECT
    p.id,
    p.slug,
    p.page_id,
    p.author_label,
    p.is_starter,
    p.ink_style,
    p.spans,
    p.word_count_kept,
    p.poem_text,
    p.parent_poem_id,
    p.created_at,
    'closest_counterpart'::text AS match_tier,
    public.span_word_count(p.spans * p_spans) AS shared_words,
    (p.spans * p_spans) AS overlap_spans
  FROM public.poems p
  WHERE p.page_id = p_page_id
    AND (p_exclude_poem_id IS NULL OR p.id <> p_exclude_poem_id)
  ORDER BY
    public.span_word_count(p.spans * p_spans) ASC,
    p.is_starter ASC,
    p.word_count_kept DESC
  LIMIT 4;
END;
$$;

GRANT EXECUTE ON FUNCTION public.rpc_find_negative_space_twins(text, int4multirange, text) TO anon, authenticated;

-- RPC 2: Atomic Blind-Duet Commit & Reveal using PostgreSQL 17 `MERGE ... RETURNING merge_action()`
CREATE OR REPLACE FUNCTION public.rpc_commit_blind_duet(
  p_duet_id text,
  p_slot text,
  p_author_token text,
  p_author_label text,
  p_spans int4multirange,
  p_poem_text text,
  p_ink_style text DEFAULT 'india-ink'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_page_id text;
  v_status text;
  v_wc int;
  v_action text;
  v_count int;
  v_spans_a int4multirange;
  v_spans_b int4multirange;
  v_shared int := NULL;
  v_disjoint boolean := NULL;
  v_uid text := NULL;
  v_existing_token text;
BEGIN
  IF p_slot NOT IN ('A', 'B') THEN
    RAISE EXCEPTION 'Invalid duet slot: %', p_slot USING ERRCODE = '22023';
  END IF;

  SELECT page_id, status INTO v_page_id, v_status
  FROM public.blind_duets
  WHERE id = p_duet_id
  FOR UPDATE;

  IF v_page_id IS NULL THEN
    RAISE EXCEPTION 'Blind duet not found: %', p_duet_id USING ERRCODE = '23503';
  END IF;

  IF v_status = 'revealed' THEN
    RAISE EXCEPTION 'Blind duet is already revealed and locked' USING ERRCODE = '23514';
  END IF;

  SELECT word_count INTO v_wc
  FROM public.book_pages
  WHERE id = v_page_id;

  IF NOT (p_spans <@ int4multirange(int4range(0, v_wc))) OR isempty(p_spans) THEN
    RAISE EXCEPTION 'Duet spans out of page bounds [0, %)', v_wc USING ERRCODE = '23514';
  END IF;

  SELECT author_token INTO v_existing_token
  FROM public.duet_submissions
  WHERE duet_id = p_duet_id AND slot = p_slot;

  IF v_existing_token IS NOT NULL AND v_existing_token <> p_author_token THEN
    RAISE EXCEPTION 'Duet slot % is already sealed by another poet', p_slot USING ERRCODE = '42501';
  END IF;

  BEGIN
    v_uid := auth.uid();
  EXCEPTION WHEN OTHERS THEN
    v_uid := NULL;
  END;

  -- PostgreSQL 17 atomic MERGE ... RETURNING merge_action()
  WITH merged AS (
    MERGE INTO public.duet_submissions AS ds
    USING (
      SELECT
        p_duet_id AS duet_id,
        p_slot AS slot,
        v_uid AS author_user_id,
        p_author_token AS author_token,
        COALESCE(NULLIF(TRIM(p_author_label), ''), 'Poet ' || p_slot) AS author_label,
        p_spans AS spans,
        p_poem_text AS poem_text,
        COALESCE(NULLIF(p_ink_style, ''), 'india-ink') AS ink_style
    ) AS src
    ON ds.duet_id = src.duet_id AND ds.slot = src.slot
    WHEN MATCHED THEN
      UPDATE SET
        spans = src.spans,
        poem_text = src.poem_text,
        author_label = src.author_label,
        ink_style = src.ink_style,
        committed_at = now()
    WHEN NOT MATCHED THEN
      INSERT (duet_id, slot, author_user_id, author_token, author_label, spans, poem_text, ink_style)
      VALUES (src.duet_id, src.slot, src.author_user_id, src.author_token, src.author_label, src.spans, src.poem_text, src.ink_style)
    RETURNING merge_action() AS action
  )
  SELECT action INTO v_action FROM merged LIMIT 1;

  SELECT COUNT(*) INTO v_count
  FROM public.duet_submissions
  WHERE duet_id = p_duet_id;

  IF v_count >= 2 THEN
    SELECT spans INTO v_spans_a FROM public.duet_submissions WHERE duet_id = p_duet_id AND slot = 'A';
    SELECT spans INTO v_spans_b FROM public.duet_submissions WHERE duet_id = p_duet_id AND slot = 'B';

    v_shared := public.span_word_count(v_spans_a * v_spans_b);
    v_disjoint := NOT (v_spans_a && v_spans_b);

    UPDATE public.blind_duets
    SET
      status = 'revealed',
      shared_word_count = v_shared,
      revealed_at = now()
    WHERE id = p_duet_id;

    v_status := 'revealed';
  END IF;

  RETURN jsonb_build_object(
    'duet_id', p_duet_id,
    'slot', p_slot,
    'status', v_status,
    'merge_action', v_action,
    'shared_word_count', v_shared,
    'is_disjoint', v_disjoint
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.rpc_commit_blind_duet(text, text, text, text, int4multirange, text, text) TO anon, authenticated;
