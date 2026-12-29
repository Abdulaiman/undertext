-- Security Hardening: Prevent creator_token from ever being exposed over PostgREST
-- Replaces table-level SELECT on blind_duets with explicit safe column-level SELECT
-- grants so neither anon nor authenticated callers can read another poet's secret token.

REVOKE SELECT ON public.blind_duets FROM anon, authenticated;
GRANT SELECT (id, slug, page_id, title, status, shared_word_count, revealed_at, created_at)
  ON public.blind_duets TO anon, authenticated;
