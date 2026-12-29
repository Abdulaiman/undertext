-- UNDERTEXT Migration: Poetic Starter Anthology & Per-Visitor Judge Demo Duet RPC
-- NEVER edits already-applied migrations; updates all 30 starter rows & demo duets,
-- and adds rpc_start_judge_demo_duet() so every judge/visitor gets their own fresh
-- RLS-sealed room without mutating a shared global demo.

-- 1. Update all 30 Starter Anthology poems to natural, grammatical blackout poetry
UPDATE public.poems SET spans = '{[2,6),[9,11),[36,40),[46,49)}'::int4multirange, word_count_kept = 13, poem_text = 'on a dreary night I beheld

a spark of being at my feet', ink_style = 'india-ink' WHERE id = 'starter-frank-1';
UPDATE public.poems SET spans = '{[53,59),[60,63),[64,70)}'::int4multirange, word_count_kept = 15, poem_text = 'in the morning the rain pattered against the panes my candle was nearly burnt out', ink_style = 'charcoal' WHERE id = 'starter-frank-2';
UPDATE public.poems SET spans = '{[71,75),[76,81),[82,88)}'::int4multirange, word_count_kept = 15, poem_text = 'by the glimmer of half-extinguished light I saw the yellow eye of the creature open', ink_style = 'india-ink' WHERE id = 'starter-frank-3';
UPDATE public.poems SET spans = '{[98,104),[113,114),[115,117),[119,124)}'::int4multirange, word_count_kept = 14, poem_text = 'How can I describe my emotions
with infinite pains I had endeavoured to form', ink_style = 'gold-leaf' WHERE id = 'starter-frank-4';
UPDATE public.poems SET spans = '{[124,127),[136,137),[140,145),[148,152)}'::int4multirange, word_count_kept = 13, poem_text = 'His limbs were
beautiful His yellow skin scarcely covered muscles and arteries beneath', ink_style = 'charcoal' WHERE id = 'starter-frank-5';
UPDATE public.poems SET spans = '{[152,155),[157,161),[172,173),[174,180)}'::int4multirange, word_count_kept = 14, poem_text = 'his hair was lustrous black and flowing
a horrid contrast with his watery eyes', ink_style = 'india-ink' WHERE id = 'starter-frank-6';
UPDATE public.poems SET spans = '{[11,13),[15,16),[27,32),[37,39),[42,43)}'::int4multirange, word_count_kept = 11, poem_text = 'having little money
I thought I would sail the watery world', ink_style = 'india-ink' WHERE id = 'starter-moby-1';
UPDATE public.poems SET spans = '{[58,64),[67,77)}'::int4multirange, word_count_kept = 16, poem_text = 'Whenever I find myself growing grim whenever it is a damp drizzly November in my soul', ink_style = 'charcoal' WHERE id = 'starter-moby-2';
UPDATE public.poems SET spans = '{[77,86),[92,96)}'::int4multirange, word_count_kept = 13, poem_text = 'whenever I find myself involuntarily pausing before coffin warehouses every funeral I meet', ink_style = 'india-ink' WHERE id = 'starter-moby-3';
UPDATE public.poems SET spans = '{[109,118),[120,124)}'::int4multirange, word_count_kept = 13, poem_text = 'it requires a strong moral principle to prevent me stepping into the street', ink_style = 'gold-leaf' WHERE id = 'starter-moby-4';
UPDATE public.poems SET spans = '{[130,145)}'::int4multirange, word_count_kept = 15, poem_text = 'then I account it high time to get to sea as soon as I can', ink_style = 'charcoal' WHERE id = 'starter-moby-5';
UPDATE public.poems SET spans = '{[145,153),[163,169)}'::int4multirange, word_count_kept = 14, poem_text = 'This is my substitute for pistol and ball
I quietly take to the ship', ink_style = 'india-ink' WHERE id = 'starter-moby-6';
UPDATE public.poems SET spans = '{[0,6),[7,10),[16,23)}'::int4multirange, word_count_kept = 16, poem_text = 'It is a truth universally acknowledged a single man must be in want of a wife', ink_style = 'india-ink' WHERE id = 'starter-pride-1';
UPDATE public.poems SET spans = '{[23,28),[30,34),[36,42)}'::int4multirange, word_count_kept = 15, poem_text = 'However little known the feelings of such a man on his first entering a neighbourhood', ink_style = 'charcoal' WHERE id = 'starter-pride-2';
UPDATE public.poems SET spans = '{[42,55)}'::int4multirange, word_count_kept = 13, poem_text = 'this truth is so well fixed in the minds of the surrounding families', ink_style = 'gold-leaf' WHERE id = 'starter-pride-3';
UPDATE public.poems SET spans = '{[70,72),[76,77),[81,91)}'::int4multirange, word_count_kept = 13, poem_text = 'My dear lady have you heard that Netherfield Park is let at last', ink_style = 'india-ink' WHERE id = 'starter-pride-4';
UPDATE public.poems SET spans = '{[122,128),[136,141),[142,146)}'::int4multirange, word_count_kept = 15, poem_text = 'Do you not want to know
You want to tell me I have no objection', ink_style = 'charcoal' WHERE id = 'starter-pride-5';
UPDATE public.poems SET spans = '{[149,153),[167,178)}'::int4multirange, word_count_kept = 15, poem_text = 'This was invitation enough
a young man of large fortune from the north of England', ink_style = 'india-ink' WHERE id = 'starter-pride-6';
UPDATE public.poems SET spans = '{[0,6),[14,19),[21,24)}'::int4multirange, word_count_kept = 14, poem_text = 'I celebrate myself and sing myself
every atom belonging to me belongs to you', ink_style = 'gold-leaf' WHERE id = 'starter-whitman-1';
UPDATE public.poems SET spans = '{[24,30),[37,43)}'::int4multirange, word_count_kept = 12, poem_text = 'I loafe and invite my soul
observing a spear of summer grass', ink_style = 'india-ink' WHERE id = 'starter-whitman-2';
UPDATE public.poems SET spans = '{[43,45),[48,58)}'::int4multirange, word_count_kept = 12, poem_text = 'My tongue my blood formed from this soil this air born here', ink_style = 'charcoal' WHERE id = 'starter-whitman-3';
UPDATE public.poems SET spans = '{[71,72),[76,86)}'::int4multirange, word_count_kept = 11, poem_text = 'I in perfect health begin hoping to cease not till death', ink_style = 'india-ink' WHERE id = 'starter-whitman-4';
UPDATE public.poems SET spans = '{[101,103),[109,113),[116,122)}'::int4multirange, word_count_kept = 12, poem_text = 'never forgotten I permit to speak Nature without check with original energy', ink_style = 'gold-leaf' WHERE id = 'starter-whitman-5';
UPDATE public.poems SET spans = '{[122,129),[153,160),[163,169)}'::int4multirange, word_count_kept = 20, poem_text = 'A child said What is the grass

I guess it must be the flag out of hopeful green stuff woven', ink_style = 'charcoal' WHERE id = 'starter-whitman-6';
UPDATE public.poems SET spans = '{[0,1),[2,13),[15,20)}'::int4multirange, word_count_kept = 17, poem_text = 'Tyger burning bright in the forests of the night what immortal hand could frame thy fearful symmetry', ink_style = 'india-ink' WHERE id = 'starter-blake-1';
UPDATE public.poems SET spans = '{[20,32)}'::int4multirange, word_count_kept = 12, poem_text = 'In what distant deeps or skies burnt the fire of thine eyes', ink_style = 'gold-leaf' WHERE id = 'starter-blake-2';
UPDATE public.poems SET spans = '{[46,47),[50,58),[59,65)}'::int4multirange, word_count_kept = 15, poem_text = 'what art could twist the sinews of thy heart when thy heart began to beat', ink_style = 'charcoal' WHERE id = 'starter-blake-3';
UPDATE public.poems SET spans = '{[72,73),[74,75),[78,84),[90,95)}'::int4multirange, word_count_kept = 13, poem_text = 'What hammer in what furnace was thy brain dare its deadly terrors clasp', ink_style = 'india-ink' WHERE id = 'starter-blake-4';
UPDATE public.poems SET spans = '{[95,108)}'::int4multirange, word_count_kept = 13, poem_text = 'When the stars threw down their spears and watered heaven with their tears', ink_style = 'gold-leaf' WHERE id = 'starter-blake-5';
UPDATE public.poems SET spans = '{[123,131),[140,145),[149,157)}'::int4multirange, word_count_kept = 21, poem_text = 'O Rose thou art sick The invisible worm
has found out thy bed his dark secret love does thy life destroy', ink_style = 'charcoal' WHERE id = 'starter-blake-6';

-- 2. Update seeded demo Blind Duet submissions to match the new poetic starters
UPDATE public.duet_submissions SET spans = '{[2,6),[9,11),[36,40),[46,49)}'::int4multirange, poem_text = 'on a dreary night I beheld

a spark of being at my feet', ink_style = 'india-ink' WHERE duet_id = 'duet-demo-sealed' AND slot = 'A';
UPDATE public.duet_submissions SET spans = '{[53,59),[60,63),[64,70)}'::int4multirange, poem_text = 'in the morning the rain pattered against the panes my candle was nearly burnt out', ink_style = 'india-ink' WHERE duet_id = 'duet-demo-revealed' AND slot = 'A';
UPDATE public.duet_submissions SET spans = '{[71,75),[76,81),[82,88)}'::int4multirange, poem_text = 'by the glimmer of half-extinguished light I saw the yellow eye of the creature open', ink_style = 'gold-leaf' WHERE duet_id = 'duet-demo-revealed' AND slot = 'B';

-- 3. Ephemeral Per-Judge Demo Room RPC
-- Creates a fresh, sealed Blind Duet room with a server-side secret creator_token
-- (NEVER returned to the caller), seeded with Slot A from the page's first starter poem.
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

  v_rand := substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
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
    'Starter Anthology (Partner A)',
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

GRANT EXECUTE ON FUNCTION public.rpc_start_judge_demo_duet(text) TO anon, authenticated;
