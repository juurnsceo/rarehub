# The engine

## What a run does
1. Loads the disease profile (`diseases/<id>.json`) and the existing dataset (`data/<id>/*.json`).
2. Runs each collector. A failing source is logged and skipped; the others still run.
   | Source | Brings |
   |---|---|
   | Europe PMC | All of PubMed, PMC full text, and preprints (bioRxiv, medRxiv, Research Square) |
   | OpenAlex | Structured authors, ORCIDs, institutions (ROR), countries |
   | ClinicalTrials.gov | Trials for the disease **and its family** (e.g. NBIA), status, sponsors, investigators, sites |
   | NIH RePORTER | NIH grants: who is funded, where, how much |
3. **Merges.** The same paper from two sources becomes one record (matched on DOI, PMID, PMCID or OpenAlex id).
   The same person (ORCID → OpenAlex id → NIH id → surname + first initial) and institution (ROR → OpenAlex → name)
   become one profile, linked to their papers, trials and grants. These are the profiles people later claim.
4. **Tags** every item, every run (so better rules apply to old items too):
   - relevance: `core` (names the disease/gene), `family` (e.g. NBIA only), `mention` (search hit, not named)
   - approaches: gene therapy, gene editing, ASO, small molecule, cell therapy, natural history, biomarker, diagnosis, disease models
   - topics: seizures, iron, autophagy, MRI, sleep, movement, development
5. Saves the dataset, a run log (`runs.jsonl`) and a digest of what's new (`LATEST.md`, `digests/<date>.md`).
6. With `--publish`, upserts everything into Postgres (Supabase).

It always re-reads the full result set (BPAN is a few hundred items), so late-indexed papers are never missed.
"New" means "never seen before", tracked by `firstSeenAt`.

## Run it
- **GitHub:** Actions → *Engine run* → Run workflow. Results are committed to `data/`; the digest shows in the run summary.
- **Locally:** `npm ci && npm run engine -- --disease bpan` (add `--sources europepmc,clinicaltrials` for a subset,
  `--publish` with `DATABASE_URL` set to push to Supabase).
- **Make it daily:** uncomment the `schedule` in `.github/workflows/engine.yml`.

## Add a disease
Copy `diseases/bpan.json` to `diseases/<id>.json` and edit:
- `search.core` — terms sent to every source (gene, names, acronyms, old names)
- `relevance.mustMention` — an item is `core` only if its title/abstract names one of these
- `family` — broader groups whose trials and papers matter too
Then run with `--disease <id>` (or `all`).

## Tests
- `npm test` — collectors parse real response shapes, dedupe across sources, person/org merging, incremental runs, digest.
- `npm run test:schema` — applies all migrations to a throwaway Postgres, checks row-level security
  (a parent sees only their own child), and publishes a fixture dataset twice to prove it's idempotent.

## Next (phase 2)
- **Claude extraction** per new item: modality, stage (discovery → trial), model system, key finding, and
  whether it signals a research program. Proposed programs land as `programs.status = 'proposed'` for review.
- Embeddings → semantic search ("who is testing autophagy enhancers in neurons?").
- More sources: patents, conference abstracts, foundation news, ClinVar, EU trials.
