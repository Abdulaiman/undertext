-- UNDERTEXT Meaningful Starter Poems, Natural Line-Breaking & Smoke-Row Cleanup
-- 1. Syncs public.extract_poem_text() with src/lib/multirange.ts (groups natural 3–7 word clauses).
-- 2. Enforces minimum 3 words on poems & blind duets (AFTER parent_poem_id collision check so 23514 proof stays intact).
-- 3. Purges pre-launch smoke/test rows (including the 2-word 'night / collected' row) and stale judge-demo-% rooms.
-- 4. Updates all 30 Starter Anthology poems + duet-demo-sealed & duet-demo-revealed to complete, readable poems.

-- ============================================================================
-- 1. SYNC SERVER-SIDE POEM TEXT EXTRACTION (mirrors src/lib/multirange.ts)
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
  v_prev_ended_sentence boolean;
  v_prev_ended_comma boolean;
  v_lines text[] := ARRAY[]::text[];
  v_current text[] := ARRAY[]::text[];
  v_stanza_lines int := 0;
  v_cur_len int;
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

    v_cur_len := COALESCE(array_length(v_current, 1), 0);
    v_prev_ended_sentence := (v_prev_raw ~ '[.!?;:]$') AND (v_prev_raw !~* '^(Mr|Mrs|Ms|Dr|St)\.$');
    v_prev_ended_comma := (v_prev_raw ~ ',$') AND (v_cur_len >= 2);

    IF v_gap > 65 AND v_stanza_lines >= 2 THEN
      v_lines := array_append(v_lines, array_to_string(v_current, ' '));
      v_lines := array_append(v_lines, '');
      v_current := ARRAY[v_token];
      v_stanza_lines := 0;
    ELSIF v_cur_len >= 8
          OR v_prev_ended_sentence
          OR v_prev_ended_comma
          OR (v_cur_len >= 4 AND v_gap >= 5)
          OR (v_cur_len >= 3 AND v_gap >= 10) THEN
      v_lines := array_append(v_lines, array_to_string(v_current, ' '));
      v_stanza_lines := v_stanza_lines + 1;
      v_current := ARRAY[v_token];
    ELSE
      v_current := array_append(v_current, v_token);
    END IF;
  END LOOP;

  v_lines := array_append(v_lines, array_to_string(v_current, ' '));
  RETURN array_to_string(v_lines, E'\n');
END;
$$;

GRANT EXECUTE ON FUNCTION public.extract_poem_text(text[], int4multirange) TO anon, authenticated;

-- ============================================================================
-- 2. ENFORCE MINIMUM 3 WORDS (AFTER PARENT COLLISION CHECK!)
-- ============================================================================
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

  -- Parent collision check runs BEFORE the minimum-word rule so Engine Proof's
  -- 23514 collision probe always reports the exact word-overlap violation.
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

  IF NEW.word_count_kept < 3 THEN
    RAISE EXCEPTION 'Pick at least 3 words to form a poem (kept %)', NEW.word_count_kept
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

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

  IF public.span_word_count(p_spans) < 3 THEN
    RAISE EXCEPTION 'Pick at least 3 words before sealing your duet poem'
      USING ERRCODE = '23514';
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

  IF public.span_word_count(p_spans) < 3 THEN
    RAISE EXCEPTION 'Pick at least 3 words before sealing your duet poem'
      USING ERRCODE = '23514';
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

-- ============================================================================
-- 3. PURGE POLLUTED PRE-LAUNCH SMOKE/TEST ROWS & STALE JUDGE DEMO ROOMS
-- ============================================================================
DELETE FROM public.poems
WHERE is_starter = false
  AND (
    id LIKE 'smoke-%'
    OR author_label IN ('Security Test', 'Collision Proof Probe')
    OR word_count_kept < 3
    OR id IN (
      'poem-my8t3cpq-j4le',
      'poem-my8swz7x-w86w',
      'poem-my8ofix3-bvwy',
      'poem-my8k0e74-lxuo'
    )
  );

DELETE FROM public.blind_duets
WHERE id LIKE 'judge-demo-%';

-- ============================================================================
-- 4. UPDATE ALL 30 STARTER ANTHOLOGY POEMS TO MEANINGFUL, COMPLETE POEMS
-- ============================================================================
WITH starter_updates (id, slug, ink_style, spans) AS (
  VALUES
    -- Folio 01: Frankenstein (1818)
    ('starter-frank-1', 'frank-one-in-the-morning', 'india-ink', '{[52,56),[64,67),[68,70),[129,131),[143,147)}'::int4multirange),
    ('starter-frank-2', 'frank-collected-life-care', 'charcoal', '{[2,6),[24,26),[29,32),[113,114),[115,116),[118,119)}'::int4multirange),
    ('starter-frank-3', 'frank-describe-this-catastrophe', 'india-ink', '{[9,11),[14,16),[98,102),[105,107),[119,120),[121,124)}'::int4multirange),
    ('starter-frank-4', 'frank-rain-against-panes', 'gold-leaf', '{[56,59),[60,63),[78,80),[102,104),[176,177),[178,180)}'::int4multirange),
    ('starter-frank-5', 'frank-spark-at-my-feet', 'charcoal', '{[36,40),[45,49),[137,140)}'::int4multirange),
    ('starter-frank-6', 'frank-november-horrid-contrast', 'india-ink', '{[0,2),[7,8),[152,155),[157,159),[167,168),[170,173),[174,176)}'::int4multirange),
    -- Folio 02: Moby-Dick (1851)
    ('starter-moby-1', 'moby-take-to-the-ship', 'india-ink', '{[14,16),[19,21),[22,25),[163,164),[165,169)}'::int4multirange),
    ('starter-moby-2', 'moby-knocking-hats-off', 'charcoal', '{[59,62),[63,64),[109,113),[114,117),[126,130)}'::int4multirange),
    ('starter-moby-3', 'moby-november-in-my-soul', 'india-ink', '{[68,70),[73,77),[131,132),[137,140),[141,145)}'::int4multirange),
    ('starter-moby-4', 'moby-call-me-never-mind', 'gold-leaf', '{[0,2),[6,8),[78,81),[82,83),[120,124)}'::int4multirange),
    ('starter-moby-5', 'moby-in-my-purse', 'charcoal', '{[16,19),[47,49),[171,173)}'::int4multirange),
    ('starter-moby-6', 'moby-every-funeral-quietly', 'india-ink', '{[43,47),[49,52),[92,96),[164,165)}'::int4multirange),
    -- Folio 03: Pride and Prejudice (1813)
    ('starter-pride-1', 'pride-made-no-answer', 'india-ink', '{[7,10),[12,13),[14,16),[95,96),[119,122)}'::int4multirange),
    ('starter-pride-2', 'pride-no-objection', 'charcoal', '{[70,72),[82,83),[137,141),[142,146)}'::int4multirange),
    ('starter-pride-3', 'pride-rightful-property', 'gold-leaf', '{[31,34),[56,59),[60,62),[132,135)}'::int4multirange),
    ('starter-pride-4', 'pride-neighbours-must-know', 'india-ink', '{[36,38),[39,42),[52,55),[157,159)}'::int4multirange),
    ('starter-pride-5', 'pride-invitation-enough', 'charcoal', '{[79,81),[111,114),[115,117),[149,153)}'::int4multirange),
    ('starter-pride-6', 'pride-young-man-england', 'india-ink', '{[59,60),[76,77),[87,88),[130,131),[166,170),[173,174),[177,178)}'::int4multirange),
    -- Folio 04: Leaves of Grass (1855)
    ('starter-whitman-1', 'whitman-what-is-grass', 'gold-leaf', '{[38,39),[123,127),[128,129),[142,146)}'::int4multirange),
    ('starter-whitman-2', 'whitman-every-atom-belongs', 'india-ink', '{[14,16),[21,24),[50,54),[163,167),[168,169)}'::int4multirange),
    ('starter-whitman-3', 'whitman-now-begin', 'charcoal', '{[0,3),[71,73),[79,80),[91,95),[100,103)}'::int4multirange),
    ('starter-whitman-4', 'whitman-summer-disposition', 'india-ink', '{[30,32),[34,35),[36,38),[41,43),[147,149),[161,163)}'::int4multirange),
    ('starter-whitman-5', 'whitman-speak-without-check', 'gold-leaf', '{[8,12),[112,116),[117,119)}'::int4multirange),
    ('starter-whitman-6', 'whitman-with-full-hands', 'charcoal', '{[56,60),[64,66),[103,105),[106,107),[133,136)}'::int4multirange),
    -- Folio 05: Songs of Experience (1794)
    ('starter-blake-1', 'blake-did-he-smile', 'india-ink', '{[2,5),[8,10),[108,111),[113,115)}'::int4multirange),
    ('starter-blake-2', 'blake-seize-the-fire', 'gold-leaf', '{[35,37),[42,45),[96,100),[106,108)}'::int4multirange),
    ('starter-blake-3', 'blake-heart-in-the-storm', 'charcoal', '{[53,54),[61,65),[136,140)}'::int4multirange),
    ('starter-blake-4', 'blake-flies-in-the-night', 'india-ink', '{[20,21),[22,23),[25,29),[128,131),[132,136)}'::int4multirange),
    ('starter-blake-5', 'blake-crimson-joy', 'gold-leaf', '{[5,6),[11,13),[140,142),[146,148)}'::int4multirange),
    ('starter-blake-6', 'blake-dark-secret-love', 'charcoal', '{[10,11),[15,17),[18,20),[150,153)}'::int4multirange)
)
UPDATE public.poems AS p
SET
  slug = u.slug,
  ink_style = u.ink_style,
  spans = u.spans,
  word_count_kept = public.span_word_count(u.spans),
  poem_text = public.extract_poem_text(bp.words, u.spans)
FROM starter_updates AS u
JOIN public.poems AS existing ON existing.id = u.id
JOIN public.book_pages AS bp ON bp.id = existing.page_id
WHERE p.id = u.id;

-- Update demo Blind Duet rooms using the new meaningful Frankenstein starters
UPDATE public.duet_submissions AS ds
SET
  spans = p.spans,
  poem_text = p.poem_text,
  author_label = 'Starter Anthology (Poet A)',
  ink_style = 'india-ink'
FROM public.poems AS p
WHERE ds.duet_id = 'duet-demo-sealed' AND ds.slot = 'A' AND p.id = 'starter-frank-1';

UPDATE public.duet_submissions AS ds
SET
  spans = p.spans,
  poem_text = p.poem_text,
  author_label = 'Starter Anthology (Poet A)',
  ink_style = 'india-ink'
FROM public.poems AS p
WHERE ds.duet_id = 'duet-demo-revealed' AND ds.slot = 'A' AND p.id = 'starter-frank-1';

UPDATE public.duet_submissions AS ds
SET
  spans = p.spans,
  poem_text = p.poem_text,
  author_label = 'Starter Anthology (Poet B)',
  ink_style = 'gold-leaf'
FROM public.poems AS p
WHERE ds.duet_id = 'duet-demo-revealed' AND ds.slot = 'B' AND p.id = 'starter-frank-2';

UPDATE public.blind_duets
SET title = 'One in the Morning & Infinite Care',
    shared_word_count = 0
WHERE id = 'duet-demo-revealed';
