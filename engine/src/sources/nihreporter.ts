// NIH RePORTER: who the NIH is paying to work on this, how much, and where.
// Docs: https://api.reporter.nih.gov
import type { Collector, DiseaseProfile, Incoming } from '../types.ts';
import { orQuery } from '../profile.ts';

const URL = 'https://api.reporter.nih.gov/v2/projects/search';

export function reporterBody(p: DiseaseProfile, offset: number) {
  return {
    criteria: {
      advanced_text_search: { operator: 'advanced', search_field: 'projecttitle,terms,abstracttext', search_text: orQuery(p.search.core) },
    },
    offset,
    limit: 500,
    sort_field: 'fiscal_year',
    sort_order: 'desc',
  };
}

export const collectNihReporter: Collector = async (profile, http) => {
  const out: Incoming[] = [];
  for (let offset = 0; offset < 5000; offset += 500) {
    const json = await http(URL, { method: 'POST', body: reporterBody(profile, offset) });
    const page = parseNihReporter(json);
    out.push(...page);
    if (page.length < 500) break;
    await new Promise((r) => setTimeout(r, 1000)); // RePORTER asks for ≤1 request/second
  }
  return out;
};

export function parseNihReporter(json: any): Incoming[] {
  return (json?.results ?? []).map((g: any): Incoming => {
    const org = g.organization ?? {};
    const num = g.core_project_num ?? g.project_num;
    return {
      type: 'grant',
      source: 'nihreporter',
      sourceId: num,
      org: org.org_name ? { name: titleCase(org.org_name), city: titleCase(org.org_city ?? ''), country: org.org_country ? titleCase(org.org_country) : 'United States', kind: 'university' } : undefined,
      people: (g.principal_investigators ?? []).map((pi: any) => ({
        fullName: titleCase(pi.full_name ?? `${pi.first_name} ${pi.last_name}`),
        first: titleCase(pi.first_name ?? ''),
        last: titleCase(pi.last_name ?? ''),
        nihProfileId: pi.profile_id ? String(pi.profile_id) : undefined,
        role: pi.is_contact_pi ? 'contact_pi' : 'pi',
        orgs: org.org_name ? [{ name: titleCase(org.org_name) }] : [],
      })),
      data: {
        projectNum: num,
        title: g.project_title,
        abstract: g.abstract_text?.trim(),
        agency: g.agency_ic_admin?.abbreviation ?? g.agency_code,
        fiscalYear: g.fiscal_year,
        amount: g.award_amount ?? undefined,
        startDate: g.project_start_date?.slice(0, 10),
        endDate: g.project_end_date?.slice(0, 10),
        url: g.project_detail_url ?? `https://reporter.nih.gov/project-details/${g.appl_id}`,
      },
    };
  });
}

const titleCase = (s: string) =>
  s.toLowerCase().replace(/\b([a-z])/g, (c) => c.toUpperCase()).replace(/\b(Of|And|The|For|At|In)\b/g, (w) => w.toLowerCase()).replace(/^./, (c) => c.toUpperCase());
