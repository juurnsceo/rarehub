# RareHub — what we're building

> Living document. Update the **Status** and **Decisions** sections at the end of every work session.
> Working name: RareHub (rename anytime).

## Why
Families with a rare genetic disease (starting with **BPAN**, WDR45) have no single place that shows
what research exists, who is doing it, how far along it is and what changed this week. Researchers
in turn get poor patient data from yearly surveys that nobody wants to fill in.

## What
One system, three layers, built once and repeated for every disease:

1. **The engine (brain).** Collects everything published or registered about a disease, every day,
   from public sources. Resolves who's who (the same researcher in five databases is one person),
   tags each item (approach, relevance) and writes a digest of what's new.
2. **The hub.** Mobile-first app and website on top of the engine. Parents, researchers, clinicians
   and organizations sign in, follow a disease, see who's working on what, and share documents.
   Researchers and organizations **claim** the profiles the engine already built for them.
3. **The parent log.** Parents record seizures, doses, symptoms, sleep, photos and video in real
   time — the data researchers and neurologists actually want. Anonymous by design (no names or
   addresses; an ID, birth year and region only).

**Repeatable:** a new disease = one new file in `diseases/`. Nothing else changes.

## Who signs in
| Role | Gets | Verified by |
|---|---|---|
| Parent / caregiver | Follow diseases, log for their child, share with their doctor | Email |
| Researcher | Claim their profile and organization's programs, post updates, request data (later) | ORCID or institution email |
| Clinician / neurologist | Research view; see a patient's log when the parent shares it | NPI registry (US) |
| Organization (foundation, lab, company) | Claim the organization profile, post programs | Domain email + review |
| Admin | Approve claims and verifications | — |

## Architecture
```
diseases/*.json ──► engine (GitHub Actions, daily) ──► data/<disease>/*.json  (git history = audit trail)
                     Europe PMC · OpenAlex                    │
                     ClinicalTrials.gov · NIH RePORTER        ▼
                                                    Supabase Postgres ──► app (Expo: iOS, Android, web)
                                                    (research graph, accounts, claims, patient logs)
```
- **Engine:** TypeScript, Node 22. `engine/` — see [ENGINE.md](ENGINE.md).
- **Database:** Supabase (Postgres + auth + storage + row-level security). Schema in `supabase/migrations/`.
- **App:** Expo / React Native — real native apps for iOS and Android plus the web from one codebase. Not started.
- **Design:** one source of every style: `design/tokens.json`. Rules in [DESIGN.md](DESIGN.md).

## Phases
1. **Engine** — BPAN collectors, identity resolution, tagging, digest, manual runs. ← *now*
2. **Engine+** — Claude reads each new item (approach, stage, model, key finding), proposes research
   programs ("who is working on what"), semantic search. Daily schedule on.
3. **Hub v1** — app: disease page, people, organizations, programs, trials, digest; sign-in; claims.
4. **Parent log** — seizure/dose/symptom logging, media, sharing with a clinician, export.
5. **Research access** — consented, de-identified data for researchers. Needs IRB/ethics partner.
6. **Next diseases** — add profiles; NBIA family first.

## Decisions
- 2026-12-02 · Supabase over Firebase: the data is a graph of links (people ↔ institutions ↔ papers
  ↔ grants ↔ trials), which needs a relational database; built-in vector search; row-level security
  per role; plain Postgres, no lock-in.
- 2026-12-02 · Expo/React Native for the app (compiles to native, not a web wrapper).
- 2026-12-02 · The JSON dataset in git is the engine's source of truth; Postgres is the published copy.
  Every run is a commit, so we can always see what changed and when.
- 2026-12-02 · Patients are anonymous IDs: no name, address or exact birth date; birth year and
  country/state only; media in a private bucket. Ultra-rare + birth year + region can still identify
  a child, so research access will only ever be consented and de-identified. Legal review before launch.
- 2026-12-02 · Claude API key comes later; engine runs on rules until then. Runs are manual for now.
- 2026-12-02 · Repo made public (free Actions; no patient data ever lives in the repo).
- 2026-12-02 · Preview site on GitHub Pages (free) for reviewing work on phone and desktop: https://juurnsceo.github.io/rarehub/
- 2026-12-02 · Only items that name the disease (core) or its family are kept; Europe PMC searched on title/abstract/keywords only. "SENDA" dropped as a relevance term (also a Chilean agency acronym).
- 2026-12-02 · Ambiguous acronyms ("BPAN" also used in antibiotic research) count only with a context word nearby (relevance.ambiguous/context in the disease profile).
- 2026-12-02 · Family-level items (e.g. NBIA trials) are kept and marked `family` — they're often the
  trials a BPAN child can actually join.

## Status
- 2026-12-02 · Repo set up. Schema (research graph, accounts/claims, patient logs) applied and tested
  with RLS checks. Engine: 4 collectors, identity resolution, tagging, digest, JSON + Postgres stores,
  tests passing on fixtures. Manual GitHub Action ready. Design tokens + kit + style page.
- 2026-12-02 · First live run: 304 BPAN papers, 75 NBIA-family papers, 13 trials (5 open), 1 NIH grant,
  ~2,000 people, 19 organizations. OpenAlex returned 503 (retries next run). Preview site live.

## Open items
1. Review the preview site for misses and noise. OpenAlex 503 on first run — check next run; consider a free OPENALEX_API_KEY secret.
1b. NIH RePORTER returned only 1 grant — verify the search against reporter.nih.gov by hand.
1c. Approach tags are keyword rules and over-tag (e.g. "gene therapy" on mechanism papers) until Claude extraction lands.
2. Create the Supabase project; add `DATABASE_URL` as a GitHub secret; apply migrations.
3. Add `RAREHUB_CONTACT` secret (email for API politeness pools).
4. Anthropic API key → Claude extraction step (phase 2).
5. More sources: patents (Lens), conference abstracts, foundation news (RSS), ClinVar variants, EU trials (CTIS).
6. Name-only person matching can merge two people with the same surname + initial — add a review queue.
7. Pick a real product name.
