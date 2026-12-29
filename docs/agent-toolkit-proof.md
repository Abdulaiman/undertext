# AWS Agent Toolkit & `aws-amplify` Skill Proof — UNDERTEXT

**Project:** **UNDERTEXT** — Negative-Space Blackout Poetry & Blind-Duet Erasure Studio  
**Competition:** AWS *"Amplify Your Ideas"* (`#personal-expression`)  
**Stack:** AWS Amplify Gen 3 (`amplify.jsonc`, Next.js 16.5.3, `@aws-amplifygen3/adapter-nextjs`, Managed Serverless PostgreSQL 17, PostgREST `/rest`, Row-Level Security, Managed Better Auth)

## 1. Official `aws-amplify` Skill Installation & MCP Setup

Authenticated via `aws login` (`aws-cli/2.44.8`) with the official **AWS Agent Toolkit** (`aws-amplify` skill `v3` + AWS MCP Server configured for `us-east-1` + automatic update hooks):

### Installing `[3/26] aws-amplify`
![Installing AWS Amplify Skill](./proof/02-installing-aws-amplify-skill.png)

### Skills & MCP Server Configured
![AWS Skills and MCP Server Configured](./proof/03-skills-and-mcp-configured.png)

### Automatic Skill Update Hooks Enabled
![Automatic Skill Update Hooks](./proof/04-auto-update-hooks-complete.png)

## 2. Key Amplify Gen 3 & PostgreSQL 17 Decisions Guided by the Skill

1. **`amplify.jsonc` Free-Tier Cap:** Configured `maxBackendCapacityUnits: 1` for both `preview` and `production` so database compute cannot exceed the `$0/mo` Basic Plan cap.
2. **Allowlisted Extension Schema:** Installed `btree_gist` into `extensions` schema (`CREATE EXTENSION IF NOT EXISTS "btree_gist" WITH SCHEMA extensions CASCADE;`) and set `SET search_path = public, extensions` on all `SECURITY DEFINER` RPCs.
3. **InitPlan-Cached RLS with `text` `auth.uid()`:** Modeled user foreign keys as `text` referencing `auth."user"(id) ON DELETE SET NULL`, wrapped identity checks as `(SELECT auth.uid())`, and added header-token fallback (`x-undertext-token`) on `duet_submissions` so zero-login Blind Duets stay sealed until revealed.
4. **Canonical `int4multirange` Helpers:** Replaced missing `cardinality(int4multirange)` with `IMMUTABLE` `public.span_word_count(int4multirange)` and rewrote disjoint twin matching as positive containment `p.spans <@ (page_universe - target.spans)` so PostgreSQL's composite `btree_gist` index accelerates lookups.
5. **Sub-20 KB Seed Migration:** Generated `migrations/20261229100005_seed_undertext_5_classics_and_30_starters.sql` (`17.1 KB`) directly from TypeScript source—well under Amplify Gen 3's `1 MB` per-migration ceiling.
