# UNDERTEXT

**Negative-Space Blackout Poetry & Blind-Duet Erasure Studio — Powered by AWS Amplify Gen 3 & PostgreSQL 17**

> **AWS "Amplify Your Ideas" Competition Submission** • Category: `#personal-expression`  
> **Live App:** https://undertext.amplify.app  
> **Demo Video:** https://youtu.be/ZO9bRkUj80I  
> **GitHub Repository:** https://github.com/Abdulaiman/undertext  
> **Zero Login Wall • Zero Generative AI • Zero S3 Storage • Runs on the Amplify Basic Plan (`$0/mo`)**  
> **Agentic Build Proof:** Built with the official [AWS Agent Toolkit `aws-amplify` skill (v3)](docs/agent-toolkit-proof.md)

---

## What UNDERTEXT Does

**UNDERTEXT** starts from a classic pre-1928 public-domain book page (*Frankenstein*, *Moby-Dick*, *Pride and Prejudice*, *Leaves of Grass*, *Songs of Experience*) and lets anyone carve a blackout poem in seconds—then adds **two mechanics the blackout tools I tried didn't offer**:

1. **Negative-Space Twins (`0` Shared Words):** Every poem leaves behind unchosen words. I haven't seen another blackout tool do this: UNDERTEXT asks **PostgreSQL 17 (`int4multirange` + `btree_gist`)** for a second poem carved *strictly inside the exact words you left out*—then dissolves the ink to reveal both poems interlocked on one page (**Vermilion** vs. **Prussian Blue**). You can also click **Carve Its Negative Space** on any poem to hold back its words and write a mathematically disjoint reply.
2. **Blind Duets (Mutual Reveal):** Send a 1-click invite link (`?duet=<slug>`) so two poets carve the same page strictly blind. **PostgREST Row-Level Security** physically withholds each poet's submission (`0 rows` even in browser DevTools) until both commit—when **PostgreSQL 17 `MERGE`** unveils both poems simultaneously. Every visitor clicking **Fresh Sealed Room** gets their own isolated sealed room via `rpc_start_judge_demo_duet()`.

---

## Three Focused Studio Pillars

| Pillar | What You Do | Load-Bearing AWS Amplify Gen 3 / PG17 Mechanic |
|---|---|---|
| **`01 Carve`** | Tap or drag legible drafting washes (India Ink, Charcoal, or Gold-Leaf) across 5 public-domain folios; toggle **Preview Ink** to see the finished blackout page, export word-wrapped PNG cards, or copy `?poem=<slug>` share links. | Compact `int4multirange` spans (under `150 bytes` of range data, zero S3) + server-derived `poem_text` + `BEFORE INSERT` bounds, **minimum 3-word rule**, and disjoint-reply trigger (`SQLSTATE 23514`). |
| **`02 Negative-Space Twin`** | Watch the ~2.5s Dual-Ink X-Ray Interlock bloom, switch `[Poem A / X-Ray / Twin B]`, inspect gold hinge words on Closest Counterparts, or click **Carve Its Negative Space**. | Composite `btree_gist` index `(page_id, spans)` accelerating positive containment `p.spans <@ (page_universe - target.spans)` + 6 honestly-badged, complete, weaving `Starter Anthology` erasure poems per page (`>= 7` words, `<= 4` consecutive words). |
| **`03 Blind Duet`** | Create a real shareable `?duet=<slug>` invite via atomic `rpc_create_blind_duet()` (auto-reveals within ~5s in Poet A's **Live Waiting Room** with no second link needed, tracked in **"Your Duets"** with tab `Ready` alerts), launch an isolated **Fresh Sealed Room**, or click **View Revealed Example**. | Column-hardened **Row-Level Security** (`0 rows` until revealed; secret tokens never exposed via PostgREST) + `rpc_start_judge_demo_duet()` (auto-pruned after 12h) + atomic **PG17 `MERGE ... RETURNING merge_action()`** reveal RPC (`rpc_commit_blind_duet`). |

Open **`>_ Engine Proof`** in the bottom-right corner at any time to inspect live `/rest` packets, fire a real 1-word collision (`SQLSTATE 23514`), or re-query a sealed Blind Duet (`0 rows`).

---

## Architecture on AWS Amplify Gen 3

```mermaid
flowchart LR
  Browser["Next.js 16.5 Studio\nArchival Paper & Ink-Room"] --> CDN["Amplify Hosting\nStatic Prerender (○ /)"]
  Browser -->|"Direct /rest + x-undertext-token\n(+ optional Better Auth JWT)"| API["PostgREST Data API (/rest)"]
  Browser -->|"Optional Sign-Up / Sign-In"| Auth["Managed Better Auth (/auth)"]
  API --> PG17[("Managed Serverless PostgreSQL 17\nmaxBackendCapacityUnits: 1\n• int4multirange + btree_gist (page_id, spans)\n• PG17 MERGE ... RETURNING merge_action()\n• Blind-Duet Row-Level Security")]
```

---

## Running Locally

```bash
npm install
npm run test:math
npm run lint
npm run dev
```

Open http://localhost:3000. Offline local parity mirrors all PostgreSQL 17 `int4multirange`, `SQLSTATE 23514` collision, and Blind-Duet RLS semantics with zero Docker required.

## Building for AWS Amplify Gen 3

```bash
npx @aws-amplifygen3/adapter-nextjs
aws login
# Deploy preview environment (default):
aws amplifygen3 deploy --region us-east-1
# Deploy production environment:
aws amplifygen3 deploy -e production --region us-east-1
```

## Public-Domain Corpus & Hygiene

All five included literary passages are pre-1928 globally public-domain editions (*Frankenstein* 1818, *Moby-Dick* 1851, *Pride and Prejudice* 1813, *Leaves of Grass* 1855, *Songs of Experience* 1794) with zero third-party boilerplate or trademarked headers. Starter poems are honestly labeled **`Starter Anthology`** (*curated by the creator to seed each page's negative space*).

## License

Released under the OSI-approved [MIT License](LICENSE).
