// OpenAlex: the structured scholarly graph — authors, ORCIDs, institutions (ROR), countries.
// Docs: https://docs.openalex.org
import type { Collector, DiseaseProfile, Incoming, OrgKind } from '../types.ts';
import { normDoi, normOpenAlex, normOrcid, normRor } from '../ids.ts';

const BASE = 'https://api.openalex.org/works';
const MAX = 5000;
const SELECT = 'id,doi,ids,title,type,publication_date,primary_location,open_access,authorships,abstract_inverted_index';

export function openAlexSearch(p: DiseaseProfile): string {
  return p.search.core.map((t) => (t.includes(' ') || t.includes('-') ? `"${t}"` : t)).join(' OR ');
}

export const collectOpenAlex: Collector = async (profile, http) => {
  const out: Incoming[] = [];
  let cursor = '*';
  const mailto = (process.env.RAREHUB_CONTACT ? `&mailto=${encodeURIComponent(process.env.RAREHUB_CONTACT)}` : '')
    + (process.env.OPENALEX_API_KEY ? `&api_key=${encodeURIComponent(process.env.OPENALEX_API_KEY)}` : '');
  const from = `from_publication_date:${profile.search.startYear ?? 1990}-01-01`;
  while (out.length < MAX && cursor) {
    const url = `${BASE}?search=${encodeURIComponent(openAlexSearch(profile))}&filter=${from}&select=${SELECT}&per-page=200&cursor=${encodeURIComponent(cursor)}${mailto}`;
    const json = await http(url);
    const page = parseOpenAlex(json);
    out.push(...page);
    cursor = page.length ? json.meta?.next_cursor : null;
  }
  return out;
};

const KIND: Record<string, OrgKind> = {
  education: 'university', healthcare: 'hospital', company: 'company', government: 'government',
  nonprofit: 'nonprofit', facility: 'other', archive: 'other', other: 'other', funder: 'foundation',
};

export function parseOpenAlex(json: any): Incoming[] {
  return (json?.results ?? []).map((w: any): Incoming => {
    const type: string = w.type ?? 'article';
    return {
      type: 'work',
      source: 'openalex',
      sourceId: normOpenAlex(w.id)!,
      pubTypes: [type],
      authors: (w.authorships ?? []).map((a: any) => ({
        fullName: a.author?.display_name ?? a.raw_author_name ?? '',
        openalexId: normOpenAlex(a.author?.id),
        orcid: normOrcid(a.author?.orcid),
        orgs: (a.institutions ?? []).map((i: any) => ({
          name: i.display_name,
          rorId: normRor(i.ror),
          openalexId: normOpenAlex(i.id),
          country: i.country_code ?? undefined,
          kind: KIND[i.type] ?? 'other',
        })),
      })).filter((a: any) => a.fullName),
      data: {
        kind: type === 'preprint' ? 'preprint' : type === 'review' ? 'review' : 'article',
        title: (w.title ?? '(untitled)').replace(/<[^>]+>/g, ''),
        abstract: fromInvertedIndex(w.abstract_inverted_index),
        doi: normDoi(w.doi),
        pmid: w.ids?.pmid ? String(w.ids.pmid).replace('https://pubmed.ncbi.nlm.nih.gov/', '') : undefined,
        pmcid: w.ids?.pmcid ? String(w.ids.pmcid).replace(/.*\//, '') : undefined,
        openalexId: normOpenAlex(w.id),
        journal: w.primary_location?.source?.display_name ?? undefined,
        publishedOn: w.publication_date ?? undefined,
        url: w.doi ?? w.primary_location?.landing_page_url ?? w.id,
        openAccess: w.open_access?.is_oa ?? undefined,
      },
    };
  });
}

export function fromInvertedIndex(idx?: Record<string, number[]> | null): string | undefined {
  if (!idx) return undefined;
  const words: string[] = [];
  for (const [word, positions] of Object.entries(idx)) for (const p of positions) words[p] = word;
  return words.filter(Boolean).join(' ') || undefined;
}
