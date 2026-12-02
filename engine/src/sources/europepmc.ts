// Europe PMC: all of PubMed + PMC full text + preprints (bioRxiv, medRxiv, Research Square ...).
// Docs: https://europepmc.org/RestfulWebService
import type { Collector, DiseaseProfile, Incoming, PersonDraft } from '../types.ts';
import { normDoi, normOrcid } from '../ids.ts';


const BASE = 'https://www.ebi.ac.uk/europepmc/webservices/rest/search';
const MAX = 5000;

/** Title, abstract and keywords only — full-text matches are mostly passing mentions. */
export function europePmcQuery(p: DiseaseProfile): string {
  const fields = p.search.core.flatMap((t) => [`TITLE:"${t}"`, `ABSTRACT:"${t}"`, `KW:"${t}"`]).join(' OR ');
  return `(${fields}) AND PUB_YEAR:[${p.search.startYear ?? 1990} TO 3000]`;
}

export const collectEuropePmc: Collector = async (profile, http) => {
  const out: Incoming[] = [];
  let cursor = '*';
  while (out.length < MAX) {
    const url = `${BASE}?query=${encodeURIComponent(europePmcQuery(profile))}&format=json&resultType=core&pageSize=1000&cursorMark=${encodeURIComponent(cursor)}`;
    const json = await http(url);
    const page = parseEuropePmc(json);
    out.push(...page);
    if (!json.nextCursorMark || json.nextCursorMark === cursor || page.length === 0) break;
    cursor = json.nextCursorMark;
  }
  return out;
};

export function parseEuropePmc(json: any): Incoming[] {
  return (json?.resultList?.result ?? []).map((r: any): Incoming => {
    const pubTypes: string[] = r.pubTypeList?.pubType ?? [];
    const authors: PersonDraft[] = (r.authorList?.author ?? [])
      .filter((a: any) => a.fullName || a.lastName)
      .map((a: any) => ({
        fullName: a.fullName ?? `${a.firstName ?? ''} ${a.lastName ?? ''}`.trim(),
        first: a.firstName,
        last: a.lastName,
        orcid: a.authorId?.type === 'ORCID' ? normOrcid(a.authorId.value) : undefined,
        orgs: [],   // Europe PMC affiliations are free text; OpenAlex supplies structured institutions
      }));
    const isPreprint = r.source === 'PPR';
    return {
      type: 'work',
      source: 'europepmc',
      sourceId: `${r.source}:${r.id}`,
      pubTypes,
      authors,
      data: {
        kind: isPreprint ? 'preprint' : 'article',
        title: cleanTitle(r.title),
        abstract: stripTags(r.abstractText),
        doi: normDoi(r.doi),
        pmid: r.pmid || undefined,
        pmcid: r.pmcid || undefined,
        journal: r.journalInfo?.journal?.title ?? r.bookOrReportDetails?.publisher ?? undefined,
        publishedOn: r.firstPublicationDate ?? (r.pubYear ? `${r.pubYear}-01-01` : undefined),
        url: r.doi ? `https://doi.org/${normDoi(r.doi)}` : `https://europepmc.org/article/${r.source}/${r.id}`,
        openAccess: r.isOpenAccess === 'Y',
      },
    };
  });
}

const decode = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');
const stripTags = (s?: string) => (s ? decode(decode(s)).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() : undefined);
const cleanTitle = (s?: string) => (stripTags(s) ?? '(untitled)').replace(/\.$/, '');
