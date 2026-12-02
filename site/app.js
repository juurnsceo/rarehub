// RareHub preview — reads the engine's dataset (data/<disease>/*.json) and renders it.
// Plain JS, no build step, so it runs on any static host.
const DISEASE = new URLSearchParams(location.search).get('d') || 'bpan';
const $app = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = (d) => (d ? new Date(d + (d.length === 10 ? 'T12:00:00' : '')).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : '');
const money = (n) => (n ? '$' + Math.round(n).toLocaleString('en-US') : '');

const APPROACH = {
  gene_replacement: 'Gene therapy', gene_editing: 'Gene editing', aso: 'Antisense (ASO)', small_molecule: 'Small molecule',
  cell_therapy: 'Cell therapy', natural_history: 'Natural history', biomarker: 'Biomarkers', diagnostic: 'Diagnosis', model_system: 'Disease models',
};
const KIND = { article: 'Paper', preprint: 'Preprint', review: 'Review', case_report: 'Case report', abstract: 'Abstract', other: 'Other' };
const STATUS_OPEN = /RECRUITING|ACTIVE|NOT_YET|ENROLLING/;

const ICON = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  papers: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
  trials: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/>',
  people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',
  orgs: '<path d="M4 21V8l8-5 8 5v13M9 21v-6h6v6M4 21h16"/>',
};
const svg = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>`;

let D; // dataset + indexes
async function load() {
  const get = (f) => fetch(`data/${DISEASE}/${f}`, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : []));
  const [profile, works, trials, grants, people, orgs, runs] = await Promise.all([
    fetch(`diseases/${DISEASE}.json`, { cache: 'no-cache' }).then((r) => r.json()),
    get('works.json'), get('trials.json'), get('grants.json'), get('people.json'), get('organizations.json'),
    fetch(`data/${DISEASE}/runs.jsonl`, { cache: 'no-cache' }).then((r) => (r.ok ? r.text() : '')).then((t) => t.trim().split('\n').filter(Boolean).map(JSON.parse)),
  ]);
  const by = (list) => Object.fromEntries(list.map((x) => [x.id, x]));
  D = { profile, works, trials, grants, people: by(people), orgs: by(orgs), worksById: by(works), trialsById: by(trials), grantsById: by(grants), runs };
  // Reverse links: person → works/trials/grants, org → people/trials/grants
  D.personWorks = {}; D.personTrials = {}; D.personGrants = {}; D.orgPeople = {}; D.orgTrials = {}; D.orgGrants = {};
  const push = (m, k, v) => ((m[k] ??= []).push(v));
  for (const w of works) for (const a of w.authors) push(D.personWorks, a.personId, w);
  for (const t of trials) { for (const p of t.people) push(D.personTrials, p.personId, t); if (t.sponsorOrgId) push(D.orgTrials, t.sponsorOrgId, t); }
  for (const g of grants) { for (const p of g.people) push(D.personGrants, p.personId, g); if (g.orgId) push(D.orgGrants, g.orgId, g); }
  for (const p of people) for (const o of p.orgIds) push(D.orgPeople, o, p);
  D.coreCount = (pid) => (D.personWorks[pid] ?? []).filter((w) => w.relevance === 'core').length;
  D.lastRun = runs.at(-1);
}

// ── Building blocks ────────────────────────────────────────────
const marks = (x) => {
  const m = [];
  if (x.kind && x.kind !== 'article') m.push(`<span class="mark">${KIND[x.kind]}</span>`);
  if (x.relevance === 'family') m.push(`<span class="mark">${esc(D.profile.family[0] ?? 'Related')}</span>`);
  for (const a of x.approaches ?? []) m.push(`<span class="mark">${APPROACH[a]}</span>`);
  if (x.status) m.push(`<span class="mark ${STATUS_OPEN.test(x.status) ? 'mark-done' : ''}">${esc(x.status.replace(/_/g, ' ').toLowerCase())}</span>`);
  if (D.lastRun && x.firstSeenAt === D.lastRun.startedAt.slice(0, 10) && D.runs.length > 1) m.push('<span class="mark mark-attention">New</span>');
  return m.length ? `<div class="marks">${m.join('')}</div>` : '';
};
const authorsLine = (w) => {
  const names = w.authors.slice(0, 3).map((a) => D.people[a.personId]?.fullName).filter(Boolean);
  return names.join(', ') + (w.authors.length > 3 ? ' et al.' : '');
};
const workItem = (w) => `<a class="item" href="#/paper/${w.id}"><div class="heading">${esc(w.title)}</div>
  <div class="meta">${esc(authorsLine(w))}${w.journal ? ' · ' + esc(w.journal) : ''}${w.publishedOn ? ' · ' + w.publishedOn.slice(0, 4) : ''}</div>${marks(w)}</a>`;
const trialItem = (t) => `<a class="item" href="#/trial/${t.id}"><div class="heading">${esc(t.title)}</div>
  <div class="meta">${esc(D.orgs[t.sponsorOrgId]?.name ?? '')}${t.phases.filter((x) => x !== 'NA').length ? ' · ' + t.phases.filter((x) => x !== 'NA').join(', ').replace(/PHASE/g, 'Phase ') : ''}</div>${marks(t)}</a>`;
const personItem = (p) => {
  const n = D.coreCount(p.id);
  return `<a class="item" href="#/person/${p.id}"><div class="heading">${esc(p.fullName)}</div>
  <div class="meta">${esc(D.orgs[p.orgIds[0]]?.name ?? '')}${n ? ` · ${n} ${D.profile.shortName} paper${n > 1 ? 's' : ''}` : ''}${(D.personTrials[p.id] ?? []).length ? ' · trials' : ''}${(D.personGrants[p.id] ?? []).length ? ' · NIH funded' : ''}</div></a>`;
};
const orgItem = (o) => `<a class="item" href="#/org/${o.id}"><div class="heading">${esc(o.name)}</div>
  <div class="meta">${[o.kind !== 'other' ? o.kind : '', o.city, o.country].filter(Boolean).map(esc).join(' · ')} · ${(D.orgPeople[o.id] ?? []).length} people</div></a>`;
const grantItem = (g) => `<a class="item" href="#/grant/${g.id}"><div class="heading">${esc(g.title)}</div>
  <div class="meta">${esc(D.orgs[g.orgId]?.name ?? '')} · FY${g.fiscalYear ?? '?'}${g.amount ? ' · ' + money(g.amount) : ''}</div></a>`;

function list(items, render, emptyText = 'Nothing here yet.', page = 40) {
  if (!items.length) return `<div class="empty">${emptyText}</div>`;
  const id = 'l' + Math.random().toString(36).slice(2);
  queueMicrotask(() => {
    const el = document.getElementById(id);
    if (!el) return;
    let shown = 0;
    const more = () => {
      el.querySelector('.more')?.remove();
      el.insertAdjacentHTML('beforeend', items.slice(shown, shown + page).map(render).join(''));
      shown += page;
      if (shown < items.length) {
        el.insertAdjacentHTML('beforeend', `<div class="item more"><button class="btn btn-ghost more">Show ${Math.min(page, items.length - shown)} more of ${items.length - shown}</button></div>`);
        el.querySelector('button.more').onclick = more;
      }
    };
    more();
  });
  return `<div class="list" id="${id}"></div>`;
}
const rows = (pairs) => `<div class="rows">${pairs.filter(([, v]) => v).map(([k, v]) => `<div class="row"><span class="muted">${k}</span><span class="value">${v}</span></div>`).join('')}</div>`;
const section = (label, html) => `<section style="display:grid;gap:var(--space-3)"><p class="label">${label}</p>${html}</section>`;
const back = (href, text) => `<a class="back" href="${href}">‹ ${text}</a>`;

// ── Screens ────────────────────────────────────────────────────
const screens = {
  home() {
    const core = D.works.filter((w) => w.relevance === 'core');
    const open = D.trials.filter((t) => STATUS_OPEN.test(t.status ?? ''));
    const people = Object.values(D.people).filter((p) => D.coreCount(p.id) > 0).sort((a, b) => D.coreCount(b.id) - D.coreCount(a.id));
    const lastDay = D.lastRun?.startedAt.slice(0, 10);
    const fresh = D.runs.length > 1 ? core.filter((w) => w.firstSeenAt === lastDay) : core.slice(0, 5);
    return `<header style="display:grid;gap:var(--space-2)"><p class="label">${esc(D.profile.shortName)} · ${esc(D.profile.genes.join(', '))}</p>
      <h1 class="title">${esc(D.profile.name)}</h1>
      <p class="muted">${D.lastRun ? `Updated ${fmtDate(lastDay)} from Europe PMC, OpenAlex, ClinicalTrials.gov and NIH RePORTER.` : 'Waiting for the first engine run.'}</p></header>
      <div class="stats">
        <a class="stat" href="#/papers"><div class="figure">${core.length}</div><div class="muted">Papers & preprints</div></a>
        <a class="stat" href="#/trials"><div class="figure">${open.length}</div><div class="muted">Open trials</div></a>
        <a class="stat" href="#/people"><div class="figure">${people.length}</div><div class="muted">Researchers</div></a>
        <a class="stat" href="#/grants"><div class="figure">${D.grants.filter((g) => g.relevance === 'core').length}</div><div class="muted">NIH grants</div></a>
      </div>
      ${section(D.runs.length > 1 ? 'New since last run' : 'Latest papers', list(fresh, workItem, 'Nothing new since the last run.', 5))}
      ${open.length ? section('Open trials', list(open, trialItem, '', 5)) : ''}
      ${section('Most active researchers', list(people.slice(0, 8), personItem, '', 8))}`;
  },

  papers(q) {
    const showAll = q.get('all') === '1';
    const appr = q.get('a') || '';
    const text = (q.get('q') || '').toLowerCase();
    let items = D.works.filter((w) => (showAll ? true : w.relevance === 'core'));
    if (appr) items = items.filter((w) => w.approaches.includes(appr) || w.kind === appr);
    if (text) items = items.filter((w) => (w.title + ' ' + (w.abstract ?? '') + ' ' + authorsLine(w)).toLowerCase().includes(text));
    const counts = {};
    for (const w of D.works.filter((w) => (showAll ? true : w.relevance === 'core'))) for (const a of w.approaches) counts[a] = (counts[a] ?? 0) + 1;
    const chip = (val, label) => `<button class="chip" aria-pressed="${appr === val}" data-a="${val}">${label}</button>`;
    setTimeout(() => {
      document.querySelectorAll('.chip[data-a]').forEach((b) => (b.onclick = () => go('papers', { a: b.dataset.a === appr ? '' : b.dataset.a })));
      const s = document.getElementById('q');
      s.oninput = debounce(() => go('papers', { q: s.value }, true), 250);
      document.getElementById('all').onclick = () => go('papers', { all: showAll ? '' : '1' });
    });
    return `<div class="top"><h1 class="title">Research</h1><button class="btn btn-ghost" id="all">${showAll ? `Only ${esc(D.profile.shortName)}` : 'Include related'}</button></div>
      <input class="search" id="q" type="search" placeholder="Search titles, abstracts, authors" value="${esc(q.get('q') || '')}">
      <div class="chips">${chip('', 'All')}${chip('review', 'Reviews')}${chip('preprint', 'Preprints')}${Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([a, n]) => chip(a, `${APPROACH[a]} ${n}`)).join('')}</div>
      <p class="muted" style="margin:0">${items.length} result${items.length === 1 ? '' : 's'}</p>
      ${list(items, workItem, 'No papers match.')}`;
  },

  paper(_, id) {
    const w = D.worksById[id];
    if (!w) return notFound();
    return `${back('#/papers', 'Research')}<h1 class="title" style="font-size:var(--size-xl)">${esc(w.title)}</h1>${marks(w)}
      ${rows([['Published', fmtDate(w.publishedOn)], ['Journal', esc(w.journal)], ['Type', KIND[w.kind]], ['Open access', w.openAccess ? 'Yes' : ''],
        ['Read', w.url ? `<a href="${esc(w.url)}" target="_blank" rel="noopener" style="color:var(--color-action)">Open source ↗</a>` : '']])}
      ${w.abstract ? section('Abstract', `<div class="abstract">${esc(w.abstract)}</div>`) : ''}
      ${section('Authors', list(w.authors.map((a) => D.people[a.personId]).filter(Boolean), personItem))}`;
  },

  trials() {
    const sorted = [...D.trials].sort((a, b) => Number(STATUS_OPEN.test(b.status ?? '')) - Number(STATUS_OPEN.test(a.status ?? '')) || (b.lastUpdate ?? '').localeCompare(a.lastUpdate ?? ''));
    const core = sorted.filter((t) => t.relevance === 'core');
    const fam = sorted.filter((t) => t.relevance === 'family');
    return `<h1 class="title">Trials</h1>
      ${section(`${esc(D.profile.shortName)} trials`, list(core, trialItem, `No trials name ${esc(D.profile.shortName)} yet.`))}
      ${fam.length ? section(`${esc(D.profile.family[0] ?? 'Related')} trials`, list(fam, trialItem)) : ''}`;
  },

  trial(_, id) {
    const t = D.trialsById[id];
    if (!t) return notFound();
    const sites = t.locations.map((l) => [l.facility, l.city, l.country].filter(Boolean).join(', '));
    return `${back('#/trials', 'Trials')}<h1 class="title" style="font-size:var(--size-xl)">${esc(t.title)}</h1>${marks(t)}
      ${rows([['Status', esc(t.status?.replace(/_/g, ' ').toLowerCase())], ['Phase', esc(t.phases.filter((x) => x !== 'NA').join(', ').replace(/PHASE/g, 'Phase '))],
        ['Sponsor', t.sponsorOrgId ? `<a href="#/org/${t.sponsorOrgId}" style="color:var(--color-action)">${esc(D.orgs[t.sponsorOrgId]?.name)}</a>` : ''],
        ['Treatment', esc(t.interventions.map((i) => i.name).join(', '))], ['Started', fmtDate(t.startDate)], ['Updated', fmtDate(t.lastUpdate)],
        ['Registry', `<a href="${esc(t.url)}" target="_blank" rel="noopener" style="color:var(--color-action)">${esc(t.nctId)} ↗</a>`]])}
      ${t.summary ? section('Summary', `<div class="abstract">${esc(t.summary)}</div>`) : ''}
      ${t.people.length ? section('Investigators', list(t.people.map((p) => D.people[p.personId]).filter(Boolean), personItem)) : ''}
      ${sites.length ? section(`Sites (${sites.length})`, `<div class="rows">${sites.map((s) => `<div class="row"><span>${esc(s)}</span></div>`).join('')}</div>`) : ''}`;
  },

  people(q) {
    const text = (q.get('q') || '').toLowerCase();
    let items = Object.values(D.people).sort((a, b) => D.coreCount(b.id) - D.coreCount(a.id) || a.fullName.localeCompare(b.fullName));
    if (text) items = items.filter((p) => (p.fullName + ' ' + (D.orgs[p.orgIds[0]]?.name ?? '')).toLowerCase().includes(text));
    setTimeout(() => { const s = document.getElementById('q'); s.oninput = debounce(() => go('people', { q: s.value }, true), 250); });
    return `<h1 class="title">People</h1><input class="search" id="q" type="search" placeholder="Search people or institutions" value="${esc(q.get('q') || '')}">
      ${list(items, personItem, 'No one matches.')}`;
  },

  person(_, id) {
    const p = D.people[id];
    if (!p) return notFound();
    const works = (D.personWorks[id] ?? []).sort((a, b) => (b.publishedOn ?? '').localeCompare(a.publishedOn ?? ''));
    return `${back('#/people', 'People')}
      <div class="top"><h1 class="title">${esc(p.fullName)}</h1><button class="btn btn-secondary" disabled title="Coming with sign-in">Claim profile</button></div>
      ${rows([['Institution', p.orgIds.map((o) => `<a href="#/org/${o}" style="color:var(--color-action)">${esc(D.orgs[o]?.name)}</a>`).join('<br>')],
        ['Role', esc(p.roles.join(', '))], ['ORCID', p.orcid ? `<a href="https://orcid.org/${esc(p.orcid)}" target="_blank" rel="noopener" style="color:var(--color-action)">${esc(p.orcid)} ↗</a>` : '']])}
      ${(D.personTrials[id] ?? []).length ? section('Trials', list(D.personTrials[id], trialItem)) : ''}
      ${(D.personGrants[id] ?? []).length ? section('NIH grants', list(D.personGrants[id], grantItem)) : ''}
      ${section(`Papers (${works.length})`, list(works, workItem))}`;
  },

  orgs(q) {
    const text = (q.get('q') || '').toLowerCase();
    let items = Object.values(D.orgs).sort((a, b) => (D.orgPeople[b.id] ?? []).length - (D.orgPeople[a.id] ?? []).length);
    if (text) items = items.filter((o) => (o.name + ' ' + (o.country ?? '')).toLowerCase().includes(text));
    setTimeout(() => { const s = document.getElementById('q'); s.oninput = debounce(() => go('orgs', { q: s.value }, true), 250); });
    return `<h1 class="title">Organizations</h1><input class="search" id="q" type="search" placeholder="Search universities, hospitals, companies" value="${esc(q.get('q') || '')}">
      ${list(items, orgItem, 'No organizations match.')}`;
  },

  org(_, id) {
    const o = D.orgs[id];
    if (!o) return notFound();
    const people = (D.orgPeople[id] ?? []).sort((a, b) => D.coreCount(b.id) - D.coreCount(a.id));
    return `${back('#/orgs', 'Organizations')}
      <div class="top"><h1 class="title">${esc(o.name)}</h1><button class="btn btn-secondary" disabled title="Coming with sign-in">Claim</button></div>
      ${rows([['Type', esc(o.kind)], ['Location', esc([o.city, o.country].filter(Boolean).join(', '))],
        ['ROR', o.rorId ? `<a href="https://ror.org/${esc(o.rorId)}" target="_blank" rel="noopener" style="color:var(--color-action)">${esc(o.rorId)} ↗</a>` : '']])}
      ${(D.orgTrials[id] ?? []).length ? section('Sponsored trials', list(D.orgTrials[id], trialItem)) : ''}
      ${(D.orgGrants[id] ?? []).length ? section('NIH grants', list(D.orgGrants[id], grantItem)) : ''}
      ${section(`People (${people.length})`, list(people, personItem))}`;
  },

  grants() {
    const items = [...D.grants].sort((a, b) => (b.fiscalYear ?? 0) - (a.fiscalYear ?? 0));
    return `<h1 class="title">NIH grants</h1>${list(items, grantItem, 'No grants found yet.')}`;
  },

  grant(_, id) {
    const g = D.grantsById[id];
    if (!g) return notFound();
    return `${back('#/grants', 'Grants')}<h1 class="title" style="font-size:var(--size-xl)">${esc(g.title)}</h1>${marks(g)}
      ${rows([['Institution', g.orgId ? `<a href="#/org/${g.orgId}" style="color:var(--color-action)">${esc(D.orgs[g.orgId]?.name)}</a>` : ''],
        ['Agency', esc(g.agency)], ['Fiscal year', g.fiscalYear], ['Amount', money(g.amount)], ['Ends', fmtDate(g.endDate)],
        ['RePORTER', g.url ? `<a href="${esc(g.url)}" target="_blank" rel="noopener" style="color:var(--color-action)">${esc(g.projectNum)} ↗</a>` : '']])}
      ${g.people.length ? section('Investigators', list(g.people.map((p) => D.people[p.personId]).filter(Boolean), personItem)) : ''}
      ${g.abstract ? section('Abstract', `<div class="abstract">${esc(g.abstract)}</div>`) : ''}`;
  },
};

const notFound = () => `<div class="empty">Not found. <a class="back" href="#/">Go home</a></div>`;
const debounce = (fn, ms) => { let t; return () => { clearTimeout(t); t = setTimeout(fn, ms); }; };

// ── Router ─────────────────────────────────────────────────────
function parse() {
  const [path, qs] = location.hash.replace(/^#\/?/, '').split('?');
  const [name, id] = path.split('/');
  return { name: name || 'home', id, q: new URLSearchParams(qs || '') };
}
function go(name, params, keepFocus) {
  const q = parse().q;
  for (const [k, v] of Object.entries(params)) v ? q.set(k, v) : q.delete(k);
  const s = q.toString();
  const hash = `#/${name}${s ? '?' + s : ''}`;
  if (keepFocus) { history.replaceState(null, '', hash); render(true); } else location.hash = hash;
}
const TAB_OF = { home: 'home', papers: 'papers', paper: 'papers', trials: 'trials', trial: 'trials', people: 'people', person: 'people', orgs: 'orgs', org: 'orgs', grants: 'home', grant: 'home' };
function render(keepFocus) {
  const { name, id, q } = parse();
  const screen = screens[name] ?? notFound;
  const focused = keepFocus && document.activeElement?.id;
  const caret = focused && document.activeElement.selectionStart;
  $app.innerHTML = screen(q, id);
  if (focused) { const el = document.getElementById(focused); el?.focus(); el?.setSelectionRange?.(caret, caret); }
  else window.scrollTo(0, 0);
  const tab = TAB_OF[name];
  document.getElementById('tabs').innerHTML = [['home', 'Overview'], ['papers', 'Research'], ['trials', 'Trials'], ['people', 'People'], ['orgs', 'Orgs']]
    .map(([k, l]) => `<a href="#/${k === 'home' ? '' : k}" ${tab === k ? 'aria-current="page"' : ''}>${svg(k)}${l}</a>`).join('');
}

await load();
window.addEventListener('hashchange', () => render());
render();
