// Human-readable "what's new" for each run. Written to data/<disease>/LATEST.md.
import type { Dataset, DiseaseProfile, RunResult, Work } from './types.ts';

const LABEL: Record<string, string> = {
  gene_replacement: 'Gene therapy', gene_editing: 'Gene editing', aso: 'Antisense (ASO)', small_molecule: 'Small molecule',
  cell_therapy: 'Cell therapy', natural_history: 'Natural history', biomarker: 'Biomarkers', diagnostic: 'Diagnosis', model_system: 'Disease models',
};

export function buildDigest(p: DiseaseProfile, ds: Dataset, run: RunResult, firstRun: boolean): string {
  const works = run.added.works.map((id) => ds.works[id]).filter((w) => w.relevance === 'core');
  const trials = run.added.trials.map((id) => ds.trials[id]).filter((t) => t.relevance !== 'mention');
  const grants = run.added.grants.map((id) => ds.grants[id]).filter((g) => g.relevance === 'core');
  const L: string[] = [];
  L.push(`# ${p.shortName} · ${run.startedAt.slice(0, 10)}`, '');
  if (firstRun) {
    L.push(`First full sweep. ${count(ds.works, 'core')} ${p.shortName} papers, ${count(ds.trials)} trials (incl. ${p.family[0] ?? 'related'} trials), ${count(ds.grants, 'core')} grants, ${Object.keys(ds.people).length} people, ${Object.keys(ds.organizations).length} organizations.`, '');
    L.push(...overview(ds));
    return L.join('\n') + '\n';
  }
  if (run.changed.length) {
    L.push(`## Updated (${run.changed.length})`, '');
    for (const c of run.changed) {
      const x = c.kind === 'trial' ? ds.trials[c.id!] : ds.grants[c.id!];
      if (x) L.push(`- **${x.title}** — ${c.detail!.join('; ')}`);
    }
    L.push('');
  }
  if (!works.length && !trials.length && !grants.length && !run.changed.length) {
    L.push('Nothing new since the last run.', '');
  }
  if (trials.length) {
    L.push(`## Trials (${trials.length} new)`, '');
    for (const t of trials) L.push(`- **${t.title}** — ${t.status ?? 'status unknown'}${t.phases.length ? ' · ' + t.phases.join(', ') : ''} · [${t.nctId}](${t.url})`);
    L.push('');
  }
  if (works.length) {
    L.push(`## Papers & preprints (${works.length} new)`, '');
    for (const w of works) L.push(workLine(w, ds));
    L.push('');
  }
  if (grants.length) {
    L.push(`## Grants (${grants.length} new)`, '');
    for (const g of grants) L.push(`- **${g.title}** — ${g.orgId ? ds.organizations[g.orgId]?.name : ''} · FY${g.fiscalYear ?? '?'}${g.amount ? ` · $${Math.round(g.amount).toLocaleString('en-US')}` : ''} · [${g.projectNum}](${g.url})`);
    L.push('');
  }
  L.push('## Sources', '');
  for (const [s, st] of Object.entries(run.stats)) L.push(`- ${s}: ${st!.error ? `error: ${st!.error}` : `${st!.found} found, ${st!.kept ?? st!.found} relevant, ${st!.added} new, ${st!.updated} updated`}`);
  return L.join('\n') + '\n';
}

function workLine(w: Work, ds: Dataset) {
  const first = w.authors[0] ? ds.people[w.authors[0].personId]?.fullName : undefined;
  const tags = [w.kind !== 'article' ? w.kind.replace('_', ' ') : '', ...w.approaches.map((a) => LABEL[a])].filter(Boolean).join(', ');
  return `- **${w.title}**${first ? ` — ${first}${w.authors.length > 1 ? ' et al.' : ''}` : ''}${w.journal ? `, *${w.journal}*` : ''}${tags ? ` · ${tags}` : ''} · [link](${w.url})`;
}

function overview(ds: Dataset): string[] {
  const core = Object.values(ds.works).filter((w) => w.relevance === 'core');
  const by = new Map<string, number>();
  for (const w of core) for (const a of w.approaches) by.set(a, (by.get(a) ?? 0) + 1);
  const out = ['## Papers by approach', ''];
  for (const [a, n] of [...by].sort((x, y) => y[1] - x[1])) out.push(`- ${LABEL[a]}: ${n}`);
  out.push('', '## Active trials', '');
  for (const t of Object.values(ds.trials).filter((t) => /RECRUITING|ACTIVE|NOT_YET|ENROLLING/.test(t.status ?? ''))) {
    out.push(`- **${t.title}** — ${t.status} · [${t.nctId}](${t.url})`);
  }
  out.push('', '## Most active researchers (by core papers)', '');
  const n = new Map<string, number>();
  for (const w of core) for (const a of w.authors) n.set(a.personId, (n.get(a.personId) ?? 0) + 1);
  for (const [pid, c] of [...n].sort((a, b) => b[1] - a[1]).slice(0, 15)) {
    const p = ds.people[pid];
    out.push(`- ${p.fullName}${p.orgIds[0] ? ` — ${ds.organizations[p.orgIds[0]]?.name}` : ''} (${c})`);
  }
  return [...out, ''];
}

const count = (o: Record<string, { relevance: string }>, rel?: string) => Object.values(o).filter((x) => !rel || x.relevance === rel).length;
