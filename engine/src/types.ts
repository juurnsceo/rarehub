// Core data model of the engine. Mirrors supabase/migrations (camelCase here).

export interface DiseaseProfile {
  id: string;
  name: string;
  shortName: string;
  genes: string[];
  aliases: string[];
  omimId?: string;
  orphanetId?: string;
  family: string[];                      // broader groups, e.g. NBIA
  search: { core: string[]; exclude?: string[]; startYear?: number };
  relevance: {
    mustMention: string[];
    /** Acronyms that also mean other things; they only count when a context word is present too. */
    ambiguous?: string[];
    context?: string[];
  };
}

export type SourceName = 'europepmc' | 'openalex' | 'clinicaltrials' | 'nihreporter';
export type Relevance = 'core' | 'family' | 'mention';
export type Approach =
  | 'gene_replacement' | 'gene_editing' | 'aso' | 'small_molecule' | 'cell_therapy'
  | 'natural_history' | 'biomarker' | 'diagnostic' | 'model_system';

export type OrgKind = 'university' | 'hospital' | 'company' | 'foundation' | 'government' | 'nonprofit' | 'other';

export interface Org {
  id: string;
  name: string;
  kind: OrgKind;
  country?: string;
  city?: string;
  rorId?: string;
  openalexId?: string;
}

export interface Person {
  id: string;
  fullName: string;
  orcid?: string;
  openalexId?: string;
  nihProfileId?: string;
  orgIds: string[];
  roles: string[];                        // researcher, clinician, investigator
}

export interface Authorship { personId: string; position: number; orgIds: string[] }

interface Tagged {
  relevance: Relevance;
  approaches: Approach[];
  tags: string[];
  sources: SourceName[];
  firstSeenAt: string;                    // ISO date the engine first saw it
  lastChangedAt?: string;                 // last time a watched field changed (status, amount ...)
}

export type WorkKind = 'article' | 'preprint' | 'review' | 'case_report' | 'abstract' | 'other';

export interface Work extends Tagged {
  id: string;
  kind: WorkKind;
  title: string;
  abstract?: string;
  doi?: string;
  pmid?: string;
  pmcid?: string;
  openalexId?: string;
  journal?: string;
  publishedOn?: string;
  url?: string;
  openAccess?: boolean;
  authors: Authorship[];
}

export interface Trial extends Tagged {
  id: string;
  nctId: string;
  title: string;
  summary?: string;
  status?: string;
  phases: string[];
  sponsorOrgId?: string;
  conditions: string[];
  interventions: { type?: string; name: string }[];
  locations: { facility?: string; city?: string; country?: string }[];
  people: { personId: string; role?: string }[];
  startDate?: string;
  completionDate?: string;
  lastUpdate?: string;
  url: string;
}

export interface Grant extends Tagged {
  id: string;
  projectNum: string;
  title: string;
  abstract?: string;
  agency?: string;
  orgId?: string;
  fiscalYear?: number;
  amount?: number;
  startDate?: string;
  endDate?: string;
  url?: string;
  people: { personId: string; role?: string }[];
}

/** A collector fetches one source for one disease and returns normalized records (no ids yet). */
export type Collector = (profile: DiseaseProfile, http: Http) => Promise<Incoming[]>;
export type Http = (url: string, init?: { method?: string; body?: unknown }) => Promise<any>;

/** People and orgs are referenced by "draft" so the merger can resolve identity. */
export interface PersonDraft { fullName: string; first?: string; last?: string; orcid?: string; openalexId?: string; nihProfileId?: string; role?: string; orgs: OrgDraft[] }
export interface OrgDraft { name: string; kind?: OrgKind; country?: string; city?: string; rorId?: string; openalexId?: string }

export type Incoming =
  | { type: 'work'; source: SourceName; sourceId: string; data: Omit<Work, 'id' | 'relevance' | 'approaches' | 'tags' | 'firstSeenAt' | 'authors' | 'sources'>; authors: PersonDraft[]; pubTypes?: string[] }
  | { type: 'trial'; source: SourceName; sourceId: string; data: Omit<Trial, 'id' | 'relevance' | 'approaches' | 'tags' | 'firstSeenAt' | 'people' | 'sponsorOrgId' | 'sources'>; sponsor?: OrgDraft; people: PersonDraft[] }
  | { type: 'grant'; source: SourceName; sourceId: string; data: Omit<Grant, 'id' | 'relevance' | 'approaches' | 'tags' | 'firstSeenAt' | 'people' | 'orgId' | 'sources'>; org?: OrgDraft; people: PersonDraft[] };

export interface Dataset {
  works: Record<string, Work>;
  trials: Record<string, Trial>;
  grants: Record<string, Grant>;
  people: Record<string, Person>;
  organizations: Record<string, Org>;
}

export interface SourceStats { found: number; kept?: number; added: number; updated: number; error?: string }
export interface RunResult {
  disease: string;
  startedAt: string;
  finishedAt: string;
  stats: Partial<Record<SourceName, SourceStats>>;
  added: { works: string[]; trials: string[]; grants: string[] };
  changed: Change[];
  totals: Record<keyof Dataset, number>;
}

/** One line in the "what's new" feed (data/<disease>/changes.json). */
export interface Change {
  date: string;
  kind: 'work' | 'trial' | 'grant' | 'sweep';
  id?: string;
  change: 'new' | 'updated' | 'sweep';
  detail?: string[];
}
