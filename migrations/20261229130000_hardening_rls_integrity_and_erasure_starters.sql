-- UNDERTEXT Security Hardening, Integrity & True Weaving Erasure Starters
-- Fixes C1 (author_token leak), C2 (duet-demo-sealed lockout), C3 (server-derived poem_text),
-- H1 (revoke direct duet_submissions writes), H2 (empty-token RLS bypass + header token check),
-- H3 (atomic rpc_create_blind_duet), M1 (TTL prune old judge-demo-% rows),
-- M2 (NULL-safe GiST twins + bounded Tier-2 + SECURITY INVOKER trigger + id/slug CHECKs),
-- AND updates all 30 Starter Anthology poems to true full-page-weaving erasure (<= 3 consecutive words).

-- ============================================================================
-- 1. SERVER-SIDE POEM TEXT EXTRACTION (C3) — mirrors src/lib/multirange.ts
-- ============================================================================
CREATE OR REPLACE FUNCTION public.extract_poem_text(p_words text[], p_spans int4multirange)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
STRICT
PARALLEL SAFE
AS $$
DECLARE
  v_indices int[];
  v_len int;
  v_word_count int;
  v_idx int;
  v_prev_idx int;
  v_prev_raw text;
  v_raw text;
  v_token text;
  v_gap int;
  v_prev_ended_clause boolean;
  v_lines text[] := ARRAY[]::text[];
  v_current text[] := ARRAY[]::text[];
  v_stanza_lines int := 0;
  v_stanza_words int := 0;
  v_i int;
BEGIN
  v_word_count := COALESCE(array_length(p_words, 1), 0);
  IF v_word_count = 0 OR isempty(p_spans) THEN
    RETURN '';
  END IF;

  SELECT ARRAY_AGG(n ORDER BY n) INTO v_indices
  FROM unnest(p_spans) AS r,
       generate_series(GREATEST(0, lower(r)), LEAST(v_word_count - 1, upper(r) - 1)) AS n;

  v_len := COALESCE(array_length(v_indices, 1), 0);
  IF v_len = 0 THEN
    RETURN '';
  END IF;

  v_raw := p_words[v_indices[1] + 1];
  v_token := regexp_replace(v_raw, '^[“"‘(]+|[”"]+$', '', 'g');
  IF v_token !~* '^(Mr|Mrs|Ms|Dr|St)\.$' THEN
    v_token := regexp_replace(v_token, '[,.;:]+$', '', 'g');
  END IF;
  IF trim(v_token) = '' THEN v_token := v_raw; END IF;
  v_current := ARRAY[trim(v_token)];
  v_stanza_words := 1;

  FOR v_i IN 2..v_len LOOP
    v_prev_idx := v_indices[v_i - 1];
    v_idx := v_indices[v_i];
    v_prev_raw := p_words[v_prev_idx + 1];
    v_raw := p_words[v_idx + 1];
    v_gap := v_idx - v_prev_idx;

    v_token := regexp_replace(v_raw, '^[“"‘(]+|[”"]+$', '', 'g');
    IF v_token !~* '^(Mr|Mrs|Ms|Dr|St)\.$' THEN
      v_token := regexp_replace(v_token, '[,.;:]+$', '', 'g');
    END IF;
    IF trim(v_token) = '' THEN v_token := v_raw; END IF;
    v_token := trim(v_token);

    v_prev_ended_clause := (v_prev_raw ~ '[.!?;]$') AND (v_prev_raw !~* '^(Mr|Mrs|Ms|Dr|St)\.$');

    IF v_gap > 32 AND (v_stanza_lines >= 1 OR v_stanza_words >= 4) THEN
      v_lines := array_append(v_lines, array_to_string(v_current, ' '));
      v_lines := array_append(v_lines, '');
      v_current := ARRAY[v_token];
      v_stanza_lines := 0;
      v_stanza_words := 1;
    ELSIF v_gap >= 5 OR array_length(v_current, 1) >= 5 OR v_prev_ended_clause THEN
      v_lines := array_append(v_lines, array_to_string(v_current, ' '));
      v_stanza_lines := v_stanza_lines + 1;
      v_current := ARRAY[v_token];
      v_stanza_words := v_stanza_words + 1;
    ELSE
      v_current := array_append(v_current, v_token);
      v_stanza_words := v_stanza_words + 1;
    END IF;
  END LOOP;

  v_lines := array_append(v_lines, array_to_string(v_current, ' '));
  RETURN array_to_string(v_lines, E'\n');
END;
$$;

GRANT EXECUTE ON FUNCTION public.extract_poem_text(text[], int4multirange) TO anon, authenticated;

-- ============================================================================
-- 2. HARDEN TABLES & CONSTRAINTS (C3, H2, M2)
-- ============================================================================
-- Rotate duet-demo-sealed secret tokens away from public source literal BEFORE adding constraints (C2)
DELETE FROM public.duet_submissions WHERE duet_id = 'duet-demo-sealed' AND slot = 'B';
DO $$
DECLARE
  v_new_secret text := 'srv-ref-' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
BEGIN
  UPDATE public.blind_duets
  SET creator_token = v_new_secret,
      status = 'sealed',
      shared_word_count = NULL,
      revealed_at = NULL
  WHERE id = 'duet-demo-sealed';

  UPDATE public.duet_submissions
  SET author_token = v_new_secret
  WHERE duet_id = 'duet-demo-sealed' AND slot = 'A';
END;
$$;

-- Length & format CHECK constraints (NOT VALID skipped since existing rows satisfy them)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_poems_author_len') THEN
    ALTER TABLE public.poems ADD CONSTRAINT chk_poems_author_len CHECK (length(trim(author_label)) BETWEEN 1 AND 60) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_poems_text_len') THEN
    ALTER TABLE public.poems ADD CONSTRAINT chk_poems_text_len CHECK (length(poem_text) <= 4000) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_poems_id_fmt') THEN
    ALTER TABLE public.poems ADD CONSTRAINT chk_poems_id_fmt CHECK (id ~ '^[a-z0-9-]{4,80}$' AND (is_starter OR id NOT LIKE 'starter-%')) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_poems_slug_fmt') THEN
    ALTER TABLE public.poems ADD CONSTRAINT chk_poems_slug_fmt CHECK (slug ~ '^[a-z0-9-]{3,80}$') NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_duets_token_len') THEN
    ALTER TABLE public.blind_duets ADD CONSTRAINT chk_duets_token_len CHECK (length(trim(creator_token)) >= 12) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_duets_title_len') THEN
    ALTER TABLE public.blind_duets ADD CONSTRAINT chk_duets_title_len CHECK (length(trim(title)) BETWEEN 1 AND 100) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_duet_subs_token_len') THEN
    ALTER TABLE public.duet_submissions ADD CONSTRAINT chk_duet_subs_token_len CHECK (length(trim(author_token)) >= 12) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_duet_subs_author_len') THEN
    ALTER TABLE public.duet_submissions ADD CONSTRAINT chk_duet_subs_author_len CHECK (length(trim(author_label)) BETWEEN 1 AND 60) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_duet_subs_text_len') THEN
    ALTER TABLE public.duet_submissions ADD CONSTRAINT chk_duet_subs_text_len CHECK (length(poem_text) <= 4000) NOT VALID;
  END IF;
END;
$$;

-- ============================================================================
-- 3. COLUMN-LEVEL SELECT & RPC-ONLY WRITES ON BLIND DUETS (C1, H1, H2, H3)
-- ============================================================================
REVOKE SELECT, INSERT, UPDATE ON public.duet_submissions FROM anon, authenticated;
GRANT SELECT (duet_id, slot, author_user_id, author_label, spans, poem_text, ink_style, committed_at)
  ON public.duet_submissions TO anon, authenticated;

DROP POLICY IF EXISTS duet_submissions_sealed_insert ON public.duet_submissions;
DROP POLICY IF EXISTS duet_submissions_sealed_update ON public.duet_submissions;

-- Eliminate empty-token '' = '' bypass via NULLIF(TRIM(...), '')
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
      author_token = NULLIF(TRIM(COALESCE(
        NULLIF(current_setting('request.headers', true), '')::jsonb->>'x-undertext-token',
        ''
      )), '')
    )
  );

-- Direct INSERT on blind_duets revoked; creation now goes atomically through rpc_create_blind_duet
REVOKE INSERT ON public.blind_duets FROM anon, authenticated;
DROP POLICY IF EXISTS blind_duets_public_insert ON public.blind_duets;

-- ============================================================================
-- 4. HARDEN TRIGGER & RPCs (C2, C3, H2, H3, M1, M2)
-- ============================================================================
-- fn_validate_poem_spans: SECURITY INVOKER + server-derived poem_text (ignores client text!)
CREATE OR REPLACE FUNCTION public.fn_validate_poem_spans()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, extensions
AS $$
DECLARE
  v_wc int;
  v_words text[];
  v_parent_spans int4multirange;
  v_parent_page text;
  v_overlap_count int;
BEGIN
  SELECT word_count, words INTO v_wc, v_words
  FROM public.book_pages
  WHERE id = NEW.page_id;

  IF v_wc IS NULL THEN
    RAISE EXCEPTION 'Unknown book_page id: %', NEW.page_id
      USING ERRCODE = '23503';
  END IF;

  IF NEW.spans IS NULL OR isempty(NEW.spans) OR NOT (NEW.spans <@ int4multirange(int4range(0, v_wc))) THEN
    RAISE EXCEPTION 'Poem spans exceed page word bounds [0, %)', v_wc
      USING ERRCODE = '23514';
  END IF;

  NEW.word_count_kept := public.span_word_count(NEW.spans);
  IF NEW.word_count_kept <= 0 THEN
    RAISE EXCEPTION 'Poem must keep at least 1 word'
      USING ERRCODE = '23514';
  END IF;

  -- Server-derived poem text blocks spam/profanity/link injection (C3)
  NEW.poem_text := public.extract_poem_text(v_words, NEW.spans);
  NEW.author_label := COALESCE(NULLIF(TRIM(NEW.author_label), ''), 'Anonymous Poet');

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

-- Helper: safely read x-undertext-token header
CREATE OR REPLACE FUNCTION public.current_poet_token()
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(TRIM(COALESCE(
    NULLIF(current_setting('request.headers', true), '')::jsonb->>'x-undertext-token',
    ''
  )), '');
$$;

GRANT EXECUTE ON FUNCTION public.current_poet_token() TO anon, authenticated;

-- rpc_find_negative_space_twins: NULL-safe, clamped, bounded Tier-2 scan (M1, M2)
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
  v_clamped int4multirange;
  v_neg_space int4multirange;
  v_exact_count int := 0;
BEGIN
  IF p_spans IS NULL OR isempty(p_spans) THEN
    RETURN;
  END IF;

  SELECT bp.word_count INTO v_wc
  FROM public.book_pages bp
  WHERE bp.id = p_page_id;

  IF v_wc IS NULL THEN
    RETURN;
  END IF;

  v_clamped := p_spans * int4multirange(int4range(0, v_wc));
  IF isempty(v_clamped) THEN
    RETURN;
  END IF;

  v_neg_space := int4multirange(int4range(0, v_wc)) - v_clamped;

  -- Tier 1: Exact 0-overlap Negative-Space Twins (positive <@ uses GiST index)
  RETURN QUERY
  SELECT
    p.id, p.slug, p.page_id, p.author_label, p.is_starter, p.ink_style,
    p.spans, p.word_count_kept, p.poem_text, p.parent_poem_id, p.created_at,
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

  -- Tier 2: Bounded Closest Counterpart fallback (top 200 recent poems)
  RETURN QUERY
  WITH pool AS (
    SELECT p.*
    FROM public.poems p
    WHERE p.page_id = p_page_id
      AND (p_exclude_poem_id IS NULL OR p.id <> p_exclude_poem_id)
    ORDER BY p.is_starter DESC, p.created_at DESC
    LIMIT 200
  )
  SELECT
    p.id, p.slug, p.page_id, p.author_label, p.is_starter, p.ink_style,
    p.spans, p.word_count_kept, p.poem_text, p.parent_poem_id, p.created_at,
    'closest_counterpart'::text AS match_tier,
    public.span_word_count(p.spans * v_clamped) AS shared_words,
    (p.spans * v_clamped) AS overlap_spans
  FROM pool p
  ORDER BY
    public.span_word_count(p.spans * v_clamped) ASC,
    p.is_starter ASC,
    p.word_count_kept DESC
  LIMIT 4;
END;
$$;

-- rpc_create_blind_duet: atomic single-transaction creation + Slot A seal (H3, C3)
CREATE OR REPLACE FUNCTION public.rpc_create_blind_duet(
  p_page_id text,
  p_title text,
  p_author_label text,
  p_spans int4multirange,
  p_ink_style text DEFAULT 'india-ink'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_wc int;
  v_words text[];
  v_page_title text;
  v_token text;
  v_uid text := NULL;
  v_rand text;
  v_id text;
  v_slug text;
  v_title text;
  v_label text;
  v_poem_text text;
  v_ink text;
BEGIN
  v_token := public.current_poet_token();
  IF v_token IS NULL OR length(v_token) < 12 THEN
    RAISE EXCEPTION 'Missing or invalid x-undertext-token header (min 12 chars)'
      USING ERRCODE = '42501';
  END IF;

  SELECT word_count, words, title INTO v_wc, v_words, v_page_title
  FROM public.book_pages
  WHERE id = p_page_id;

  IF v_wc IS NULL THEN
    RAISE EXCEPTION 'Unknown book_page id: %', p_page_id USING ERRCODE = '23503';
  END IF;

  IF p_spans IS NULL OR isempty(p_spans) OR NOT (p_spans <@ int4multirange(int4range(0, v_wc))) THEN
    RAISE EXCEPTION 'Duet spans out of page bounds [0, %)', v_wc USING ERRCODE = '23514';
  END IF;

  BEGIN
    v_uid := auth.uid();
  EXCEPTION WHEN OTHERS THEN
    v_uid := NULL;
  END;

  v_rand := substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
  v_id := 'duet-' || v_rand;
  v_slug := 'd-' || v_rand;
  v_title := COALESCE(NULLIF(left(TRIM(p_title), 100), ''), v_page_title || ' Blind Duet');
  v_label := COALESCE(NULLIF(left(TRIM(p_author_label), 60), ''), 'Poet A');
  v_ink := CASE WHEN p_ink_style IN ('india-ink', 'charcoal', 'gold-leaf') THEN p_ink_style ELSE 'india-ink' END;
  v_poem_text := public.extract_poem_text(v_words, p_spans);

  INSERT INTO public.blind_duets (id, slug, page_id, title, creator_token, status, shared_word_count, revealed_at)
  VALUES (v_id, v_slug, p_page_id, v_title, v_token, 'sealed', NULL, NULL);

  INSERT INTO public.duet_submissions (duet_id, slot, author_user_id, author_token, author_label, spans, poem_text, ink_style)
  VALUES (v_id, 'A', v_uid, v_token, v_label, p_spans, v_poem_text, v_ink);

  RETURN jsonb_build_object(
    'id', v_id,
    'slug', v_slug,
    'page_id', p_page_id,
    'title', v_title,
    'status', 'sealed',
    'shared_word_count', NULL,
    'revealed_at', NULL,
    'created_at', now()
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.rpc_create_blind_duet(text, text, text, int4multirange, text) TO anon, authenticated;

-- rpc_commit_blind_duet: locks duet-demo-sealed (C2), header token (H2), server poem_text (C3)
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
  v_words text[];
  v_action text;
  v_count int;
  v_spans_a int4multirange;
  v_spans_b int4multirange;
  v_shared int := NULL;
  v_disjoint boolean := NULL;
  v_uid text := NULL;
  v_existing_token text;
  v_token text;
  v_poem_text text;
  v_label text;
  v_ink text;
BEGIN
  IF p_duet_id = 'duet-demo-sealed' THEN
    RAISE EXCEPTION 'The reference RLS proof room is permanently sealed — click Fresh Sealed Room to test reveal.'
      USING ERRCODE = '42501';
  END IF;

  IF p_slot NOT IN ('A', 'B') THEN
    RAISE EXCEPTION 'Invalid duet slot: %', p_slot USING ERRCODE = '22023';
  END IF;

  v_token := public.current_poet_token();
  IF v_token IS NULL OR length(v_token) < 12 THEN
    RAISE EXCEPTION 'Missing or invalid x-undertext-token header (min 12 chars)'
      USING ERRCODE = '42501';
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

  SELECT word_count, words INTO v_wc, v_words
  FROM public.book_pages
  WHERE id = v_page_id;

  IF p_spans IS NULL OR isempty(p_spans) OR NOT (p_spans <@ int4multirange(int4range(0, v_wc))) THEN
    RAISE EXCEPTION 'Duet spans out of page bounds [0, %)', v_wc USING ERRCODE = '23514';
  END IF;

  SELECT author_token INTO v_existing_token
  FROM public.duet_submissions
  WHERE duet_id = p_duet_id AND slot = p_slot;

  IF v_existing_token IS NOT NULL AND v_existing_token <> v_token THEN
    RAISE EXCEPTION 'Poet % is already sealed by another poet', p_slot USING ERRCODE = '42501';
  END IF;

  BEGIN
    v_uid := auth.uid();
  EXCEPTION WHEN OTHERS THEN
    v_uid := NULL;
  END;

  v_poem_text := public.extract_poem_text(v_words, p_spans);
  v_label := COALESCE(NULLIF(left(TRIM(p_author_label), 60), ''), 'Poet ' || p_slot);
  v_ink := CASE WHEN p_ink_style IN ('india-ink', 'charcoal', 'gold-leaf') THEN p_ink_style ELSE 'india-ink' END;

  WITH merged AS (
    MERGE INTO public.duet_submissions AS ds
    USING (
      SELECT
        p_duet_id AS duet_id,
        p_slot AS slot,
        v_uid AS author_user_id,
        v_token AS author_token,
        v_label AS author_label,
        p_spans AS spans,
        v_poem_text AS poem_text,
        v_ink AS ink_style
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

-- rpc_start_judge_demo_duet: prune expired rooms (>12h) before creating fresh sealed room (M1)
CREATE OR REPLACE FUNCTION public.rpc_start_judge_demo_duet(
  p_page_id text DEFAULT 'frankenstein-1818'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_page_id text;
  v_page_title text;
  v_starter record;
  v_rand text;
  v_duet_id text;
  v_slug text;
  v_secret_token text;
BEGIN
  DELETE FROM public.blind_duets
  WHERE id LIKE 'judge-demo-%'
    AND created_at < now() - interval '12 hours';

  SELECT id, title INTO v_page_id, v_page_title
  FROM public.book_pages
  WHERE id = COALESCE(NULLIF(p_page_id, ''), 'frankenstein-1818');

  IF v_page_id IS NULL THEN
    SELECT id, title INTO v_page_id, v_page_title
    FROM public.book_pages
    WHERE id = 'frankenstein-1818';
  END IF;

  SELECT spans, poem_text, ink_style INTO v_starter
  FROM public.poems
  WHERE page_id = v_page_id AND is_starter = true
  ORDER BY id ASC
  LIMIT 1;

  IF v_starter IS NULL THEN
    RAISE EXCEPTION 'No starter poem found for page %', v_page_id
      USING ERRCODE = '23503';
  END IF;

  v_rand := substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
  v_duet_id := 'judge-demo-' || v_rand;
  v_slug := 'demo-' || v_rand;
  v_secret_token := 'srv-' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');

  INSERT INTO public.blind_duets (id, slug, page_id, title, creator_token, status, shared_word_count, revealed_at)
  VALUES (
    v_duet_id,
    v_slug,
    v_page_id,
    v_page_title || ' Blind Duet',
    v_secret_token,
    'sealed',
    NULL,
    NULL
  );

  INSERT INTO public.duet_submissions (duet_id, slot, author_user_id, author_token, author_label, spans, poem_text, ink_style)
  VALUES (
    v_duet_id,
    'A',
    NULL,
    v_secret_token,
    'Starter Anthology (Poet A)',
    v_starter.spans,
    v_starter.poem_text,
    v_starter.ink_style
  );

  RETURN jsonb_build_object(
    'duet_id', v_duet_id,
    'slug', v_slug,
    'page_id', v_page_id,
    'status', 'sealed'
  );
END;
$$;

-- ============================================================================
-- 5. UPDATE ALL 30 STARTERS & DEMO DUETS TO TRUE WEAVING ERASURE POEMS
-- ============================================================================
UPDATE public.poems SET slug = 'frank-night-collected-me', spans = '{[5,6),[25,26),[31,32),[40,41),[55,56),[78,79),[89,90),[151,152)}'::int4multirange, word_count_kept = 8, poem_text = 'night
collected
me
into
morning
I
breathed

beneath', ink_style = 'india-ink' WHERE id = 'starter-frank-1';
UPDATE public.poems SET slug = 'frank-rain-saw-emotions', spans = '{[56,58),[79,80),[102,104),[157,158),[179,180)}'::int4multirange, word_count_kept = 7, poem_text = 'the rain
saw
my emotions

lustrous
eyes', ink_style = 'charcoal' WHERE id = 'starter-frank-2';
UPDATE public.poems SET slug = 'frank-candle-infinite-care', spans = '{[9,11),[29,30),[45,46),[65,66),[68,69),[115,116),[118,119)}'::int4multirange, word_count_kept = 8, poem_text = 'I beheld
life
lay
candle burnt

infinite care', ink_style = 'india-ink' WHERE id = 'starter-frank-3';
UPDATE public.poems SET slug = 'frank-toils-already-beautiful', spans = '{[14,16),[51,52),[69,70),[99,102),[137,138)}'::int4multirange, word_count_kept = 8, poem_text = 'my toils
already
out
can I describe

Beautiful!', ink_style = 'gold-leaf' WHERE id = 'starter-frank-4';
UPDATE public.poems SET slug = 'frank-dreary-spark-selected', spans = '{[4,5),[37,38),[60,61),[72,73),[83,84),[130,131),[132,133),[136,137)}'::int4multirange, word_count_kept = 8, poem_text = 'dreary
spark
against
the
eye

I selected beautiful', ink_style = 'charcoal' WHERE id = 'starter-frank-5';
UPDATE public.poems SET slug = 'frank-november-agony-limbs', spans = '{[7,8),[21,24),[61,63),[124,127),[144,145)}'::int4multirange, word_count_kept = 10, poem_text = 'November
amounted to agony

the panes
His limbs were
covered', ink_style = 'india-ink' WHERE id = 'starter-frank-6';
UPDATE public.poems SET slug = 'moby-no-money-in-soul', spans = '{[0,2),[14,16),[25,27),[74,77),[168,169)}'::int4multirange, word_count_kept = 10, poem_text = 'Call me
no money
on shore

in my soul
ship', ink_style = 'india-ink' WHERE id = 'starter-moby-1';
UPDATE public.poems SET slug = 'moby-never-mind-sail', spans = '{[6,8),[27,28),[30,32),[71,73),[123,124)}'::int4multirange, word_count_kept = 8, poem_text = 'never mind
I would sail

damp drizzly
street', ink_style = 'charcoal' WHERE id = 'starter-moby-2';
UPDATE public.poems SET slug = 'moby-world-quietly-take', spans = '{[42,45),[62,64),[118,119),[120,121),[163,166)}'::int4multirange, word_count_kept = 10, poem_text = 'world
It is
growing grim

from stepping
I quietly take', ink_style = 'india-ink' WHERE id = 'starter-moby-3';
UPDATE public.poems SET slug = 'moby-purse-into-sea', spans = '{[11,13),[16,19),[59,61),[121,123),[139,140)}'::int4multirange, word_count_kept = 10, poem_text = 'having little in my purse

I find
into the
sea', ink_style = 'gold-leaf' WHERE id = 'starter-moby-4';
UPDATE public.poems SET slug = 'moby-funeral-is-nothing', spans = '{[29,30),[36,38),[39,40),[93,96),[145,147),[171,172)}'::int4multirange, word_count_kept = 10, poem_text = 'I
see the part

funeral I meet
This is
nothing', ink_style = 'charcoal' WHERE id = 'starter-moby-5';
UPDATE public.poems SET slug = 'moby-years-upon-sword', spans = '{[4,6),[61,62),[82,83),[112,115),[160,163)}'::int4multirange, word_count_kept = 10, poem_text = 'years ago
myself
pausing
strong moral principle

upon his sword', ink_style = 'india-ink' WHERE id = 'starter-moby-6';
UPDATE public.poems SET slug = 'pride-truth-no-answer', spans = '{[3,4),[14,16),[27,28),[48,51),[119,122)}'::int4multirange, word_count_kept = 10, poem_text = 'truth
good fortune
feelings
in the minds

made no answer', ink_style = 'india-ink' WHERE id = 'starter-pride-1';
UPDATE public.poems SET slug = 'pride-single-told-me', spans = '{[7,10),[24,26),[112,114),[142,145)}'::int4multirange, word_count_kept = 10, poem_text = 'a single man
little known

told me
I have no', ink_style = 'charcoal' WHERE id = 'starter-pride-2';
UPDATE public.poems SET slug = 'pride-rightful-cried-enough', spans = '{[16,18),[22,23),[60,62),[132,135),[152,153)}'::int4multirange, word_count_kept = 9, poem_text = 'must be
wife

rightful property
cried his wife
enough', ink_style = 'gold-leaf' WHERE id = 'starter-pride-3';
UPDATE public.poems SET slug = 'pride-dear-tell-me', spans = '{[70,72),[79,81),[122,124),[125,126),[127,128),[139,141)}'::int4multirange, word_count_kept = 10, poem_text = 'My dear
one day

Do you want know
tell me', ink_style = 'india-ink' WHERE id = 'starter-pride-4';
UPDATE public.poems SET slug = 'pride-neighbourhood-invitation', spans = '{[26,27),[39,42),[108,110),[149,152)}'::int4multirange, word_count_kept = 9, poem_text = 'the
entering a neighbourhood

been here
This was invitation', ink_style = 'charcoal' WHERE id = 'starter-pride-5';
UPDATE public.poems SET slug = 'pride-families-north-england', spans = '{[53,55),[82,84),[98,99),[146,148),[168,169),[175,176),[177,178)}'::int4multirange, word_count_kept = 10, poem_text = 'surrounding families
you heard
But

to hearing
young
north England', ink_style = 'india-ink' WHERE id = 'starter-pride-6';
UPDATE public.poems SET slug = 'whitman-soul-never-forgotten', spans = '{[0,3),[27,30),[71,72),[79,80),[101,103)}'::int4multirange, word_count_kept = 10, poem_text = 'I celebrate myself
invite my soul

I
begin
never forgotten', ink_style = 'gold-leaf' WHERE id = 'starter-whitman-1';
UPDATE public.poems SET slug = 'whitman-atom-soil-woven', spans = '{[15,17),[22,24),[50,51),[52,54),[165,167),[168,169)}'::int4multirange, word_count_kept = 10, poem_text = 'atom belonging
to you
formed this soil

hopeful green woven', ink_style = 'india-ink' WHERE id = 'starter-whitman-2';
UPDATE public.poems SET slug = 'whitman-sing-death-energy', spans = '{[4,6),[41,43),[85,86),[110,113),[120,122)}'::int4multirange, word_count_kept = 10, poem_text = 'sing myself
summer grass

death
permit to speak
original energy', ink_style = 'charcoal' WHERE id = 'starter-whitman-3';
UPDATE public.poems SET slug = 'whitman-tongue-do-not-know', spans = '{[43,45),[49,50),[54,56),[116,119),[143,146)}'::int4multirange, word_count_kept = 11, poem_text = 'My tongue
blood
this air

Nature without check
do not know', ink_style = 'india-ink' WHERE id = 'starter-whitman-4';
UPDATE public.poems SET slug = 'whitman-lean-flag-disposition', spans = '{[24,25),[30,32),[39,40),[80,83),[158,160),[162,163)}'::int4multirange, word_count_kept = 10, poem_text = 'I
I lean
spear

hoping to cease
the flag disposition', ink_style = 'gold-leaf' WHERE id = 'starter-whitman-5';
UPDATE public.poems SET slug = 'whitman-child-full-hands', spans = '{[56,58),[77,79),[122,125),[134,136),[154,155)}'::int4multirange, word_count_kept = 10, poem_text = 'born here
perfect health

A child said
full hands
guess', ink_style = 'charcoal' WHERE id = 'starter-whitman-6';
UPDATE public.poems SET slug = 'blake-fire-dark-secret-love', spans = '{[0,1),[2,4),[28,29),[31,32),[61,63),[150,153)}'::int4multirange, word_count_kept = 10, poem_text = 'Tyger burning bright
fire eyes?
heart began

dark secret love', ink_style = 'india-ink' WHERE id = 'starter-blake-1';
UPDATE public.poems SET slug = 'blake-forests-stars-tears', spans = '{[6,7),[8,10),[22,23),[25,26),[97,99),[104,105),[107,108)}'::int4multirange, word_count_kept = 9, poem_text = 'forests the night
distant skies

stars threw
heaven tears', ink_style = 'gold-leaf' WHERE id = 'starter-blake-2';
UPDATE public.poems SET slug = 'blake-wings-storm-destroy', spans = '{[11,13),[34,35),[37,38),[63,65),[138,140),[155,157)}'::int4multirange, word_count_kept = 10, poem_text = 'immortal hand
wings aspire?
to beat

howling storm
life destroy', ink_style = 'charcoal' WHERE id = 'starter-blake-3';
UPDATE public.poems SET slug = 'blake-symmetry-invisible-worm', spans = '{[18,20),[41,43),[74,75),[80,81),[83,84),[128,131)}'::int4multirange, word_count_kept = 10, poem_text = 'fearful symmetry?
dare seize
hammer?
furnace brain?

The invisible worm', ink_style = 'india-ink' WHERE id = 'starter-blake-4';
UPDATE public.poems SET slug = 'blake-burnt-crimson-joy', spans = '{[26,28),[44,45),[52,53),[54,55),[92,95),[144,145),[146,148)}'::int4multirange, word_count_kept = 11, poem_text = 'burnt the
fire?
twist sinews

deadly terrors clasp!
bed crimson joy', ink_style = 'gold-leaf' WHERE id = 'starter-blake-5';
UPDATE public.poems SET slug = 'blake-spears-smile-sick', spans = '{[59,61),[101,102),[103,104),[110,111),[118,121),[125,128)}'::int4multirange, word_count_kept = 11, poem_text = 'when thy
spears watered
smile
made the Lamb
thou art sick', ink_style = 'charcoal' WHERE id = 'starter-blake-6';

UPDATE public.duet_submissions SET spans = '{[5,6),[25,26),[31,32),[40,41),[55,56),[78,79),[89,90),[151,152)}'::int4multirange, poem_text = 'night
collected
me
into
morning
I
breathed

beneath', author_label = 'Starter Anthology (Poet A)', ink_style = 'india-ink' WHERE duet_id = 'duet-demo-sealed' AND slot = 'A';
UPDATE public.duet_submissions SET spans = '{[5,6),[25,26),[31,32),[40,41),[55,56),[78,79),[89,90),[151,152)}'::int4multirange, poem_text = 'night
collected
me
into
morning
I
breathed

beneath', author_label = 'Starter Anthology (Poet A)', ink_style = 'india-ink' WHERE duet_id = 'duet-demo-revealed' AND slot = 'A';
UPDATE public.duet_submissions SET spans = '{[56,58),[79,80),[102,104),[157,158),[179,180)}'::int4multirange, poem_text = 'the rain
saw
my emotions

lustrous
eyes', author_label = 'Starter Anthology (Poet B)', ink_style = 'gold-leaf' WHERE duet_id = 'duet-demo-revealed' AND slot = 'B';
UPDATE public.blind_duets SET title = 'Night & Rain (Starter Example)', shared_word_count = 0 WHERE id = 'duet-demo-revealed';