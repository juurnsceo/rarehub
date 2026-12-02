// ClinicalTrials.gov API v2. Docs: https://clinicaltrials.gov/data-api/api
// Searches the disease AND its family (e.g. NBIA) — family trials are often the ones BPAN kids can join.
import type { Collector, DiseaseProfile, Incoming, PersonDraft } from '../types.ts';
import { orQuery } from '../profile.ts';

const BASE = 'https://clinicaltrials.gov/api/v2/studies';

export function trialsQuery(p: DiseaseProfile): string {
  return orQuery([...p.search.core, ...p.family]);
}

export const collectClinicalTrials: Collector = async (profile, http) => {
  const out: Incoming[] = [];
  let token: string | undefined;
  do {
    const url = `${BASE}?query.term=${encodeURIComponent(trialsQuery(profile))}&pageSize=100&format=json${token ? `&pageToken=${token}` : ''}`;
    const json = await http(url);
    out.push(...parseClinicalTrials(json));
    token = json.nextPageToken;
  } while (token && out.length < 2000);
  return out;
};

export function parseClinicalTrials(json: any): Incoming[] {
  return (json?.studies ?? []).map((s: any): Incoming => {
    const p = s.protocolSection ?? {};
    const id = p.identificationModule ?? {};
    const st = p.statusModule ?? {};
    const sponsor = p.sponsorCollaboratorsModule?.leadSponsor;
    const officials: PersonDraft[] = (p.contactsLocationsModule?.overallOfficials ?? [])
      .filter((o: any) => o.name)
      .map((o: any) => ({
        fullName: cleanName(o.name),
        role: (o.role ?? 'investigator').toLowerCase(),
        orgs: o.affiliation ? [{ name: o.affiliation }] : [],
      }));
    return {
      type: 'trial',
      source: 'clinicaltrials',
      sourceId: id.nctId,
      sponsor: sponsor?.name ? { name: sponsor.name, kind: sponsor.class === 'INDUSTRY' ? 'company' : sponsor.class === 'NIH' || sponsor.class === 'FED' ? 'government' : undefined } : undefined,
      people: officials,
      data: {
        nctId: id.nctId,
        title: id.officialTitle ?? id.briefTitle ?? id.nctId,
        summary: p.descriptionModule?.briefSummary,
        status: st.overallStatus,
        phases: p.designModule?.phases ?? [],
        conditions: p.conditionsModule?.conditions ?? [],
        interventions: (p.armsInterventionsModule?.interventions ?? []).map((i: any) => ({ type: i.type, name: i.name })),
        locations: (p.contactsLocationsModule?.locations ?? []).map((l: any) => ({ facility: l.facility, city: l.city, country: l.country })),
        startDate: fixDate(st.startDateStruct?.date),
        completionDate: fixDate(st.completionDateStruct?.date),
        lastUpdate: fixDate(st.lastUpdatePostDateStruct?.date),
        url: `https://clinicaltrials.gov/study/${id.nctId}`,
      },
    };
  });
}

/** "2024-03" → "2024-03-01" */
const fixDate = (d?: string) => (d ? (d.length === 7 ? `${d}-01` : d.length === 4 ? `${d}-01-01` : d) : undefined);
/** "Jane Doe, MD, PhD" → "Jane Doe" */
const cleanName = (n: string) => n.split(',')[0].replace(/^(dr\.?|prof\.?)\s+/i, '').trim();
