# AWS Agent Toolkit & `aws-amplify` Skill Proof — UNDERTEXT

**Project:** **UNDERTEXT** — Negative-Space Blackout Poetry & Blind-Duet Erasure Studio  
**Competition:** AWS *"Amplify Your Ideas"* (`#personal-expression`)  
**Stack:** AWS Amplify Gen 3 (`amplify.jsonc`, Next.js 16.5.3, `@aws-amplifygen3/adapter-nextjs`, Managed Serverless PostgreSQL 17, PostgREST `/rest`, Row-Level Security, Managed Better Auth)

## 1. Official `aws-amplify` Skill Active in `undertext`

Authenticated via `aws login` (`aws-cli/2.44.8`) with the official **AWS Agent Toolkit** `aws-amplify` skill (`metadata.version: "3"`) installed globally once per machine and active inside `undertext`:

![AWS CLI and Official aws-amplify Skill Verified in UNDERTEXT](./proof/01-aws-amplify-skill-proof.png)

## 2. Key Amplify Gen 3 & PostgreSQL 17 Decisions Guided by the Skill

1. **`amplify.jsonc` Free-Tier Cap:** Configured `maxBackendCapacityUnits: 1` for both `preview` and `production` so database compute cannot exceed the `$0/mo` Basic Plan cap.
2. **Allowlisted Extension Schema:** Installed `btree_gist` into the `extensions` schema and set `SET search_path = public, extensions` on all RPCs.
3. **InitPlan-Cached RLS & Token Isolation:** Modeled user foreign keys as `text` referencing `auth."user"(id) ON DELETE SET NULL`, wrapped identity checks as `(SELECT auth.uid())`, revoked column-level `SELECT` on both `blind_duets.creator_token` and `duet_submissions.author_token`, and eliminated direct `INSERT`/`UPDATE` on `duet_submissions` and `blind_duets` in favor of hardened RPCs (`rpc_create_blind_duet`, `rpc_commit_blind_duet`).
4. **Canonical `int4multirange` Helpers & Server Integrity:** Replaced missing `cardinality(int4multirange)` with `IMMUTABLE` `public.span_word_count(int4multirange)`, rewrote disjoint twin matching as positive containment `p.spans <@ (page_universe - target.spans)` backed by a composite `btree_gist` index, and derived `poem_text` strictly server-side via `public.extract_poem_text()` so forged text can never be injected.
5. **6 Clean, Ordered Migrations (Never Editing Applied Ones):**
   - `20261229100000_undertext_pg17_kernel_and_rls.sql` — schema, `btree_gist`, triggers, RLS, RPCs.
   - `20261229100005_seed_undertext_5_classics_and_30_starters.sql` — 5 pre-1928 public-domain folios + 30 starters + demo duets (`17.1 KB`).
   - `20261229120000_poetic_starters_and_ephemeral_judge_demo.sql` — updated starters + `rpc_start_judge_demo_duet()`.
   - `20261229121500_hide_blind_duet_creator_token.sql` — revoked `SELECT` on `blind_duets.creator_token`.
   - `20261229130000_hardening_rls_integrity_and_erasure_starters.sql` — full security hardening (column-level `SELECT`, server-derived `poem_text`, locked `duet-demo-sealed`, atomic `rpc_create_blind_duet`, TTL pruning, `SECURITY INVOKER` trigger, bounded Tier-2 scan) + initial weaving erasure pass (`<= 3` consecutive words).
   - `20261229140000_meaningful_poems_and_duet_ux_cleanup.sql` — synced natural phrase line-breaking in `public.extract_poem_text()`, enforced minimum 3-word rule (after the parent-collision check so `SQLSTATE 23514` overlap probes stay intact), purged pre-launch smoke-test rows, and refined all 30 `Starter Anthology` poems to complete, readable sentences (`>= 7` words, `<= 4` consecutive words, `0` shared words per page).
