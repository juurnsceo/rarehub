// RareHub preview — reads the engine's dataset (data/<disease>/*.json) and renders it.
// Plain JS, no build step, so it runs on any static host.
const DISEASE = new URLSearchParams(location.search).get('d') || 'bpan';
const $app = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const day = (d) => (d ? new Date(d.slice(0, 10) + 'T12:00:00') : null);
const fmtDate = (d) => (d ? day(d).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : '');
const fmtShort = (d) => (d ? day(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '');
const ago = (d) => {
  if (!d) return '';
  const n = Math.round((Date.now() - day(d)) / 864e5);
  return n <= 0 ? 'today' : n === 1 ? 'yesterday' : n < 7 ? `${n} days ago` : fmtShort(d);
};
const money = (n) => (!n ? '' : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}K` : `$${n}`);
const initials = (name) => name.replace(/[^A-Za-zÀ-ÿ\s-]/g, '').split(/[\s-]+/).filter(Boolean).map((w) => w[0]).filter((c, i, a) => i === 0 || i === a.length - 1).join('').toUpperCase();
const phases = (t) => t.phases.filter((x) => x !== 'NA').join(', ').replace(/PHASE/g, 'Phase ');
const status = (s) => (s ?? '').replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase());
const place = (t) => { const l = t.locations[0]; return l ? [l.city, l.country].filter(Boolean).join(', ') + (t.locations.length > 1 ? ` +${t.locations.length - 1}` : '') : ''; };

const APPROACH = {
  gene_replacement: 'Gene therapy', gene_editing: 'Gene editing', aso: 'Antisense (ASO)', small_molecule: 'Small molecules & repurposing',
  cell_therapy: 'Cell therapy', natural_history: 'Natural history & registries', biomarker: 'Biomarkers', diagnostic: 'Diagnosis', model_system: 'Disease models',
};
const KIND = { article: 'Paper', preprint: 'Preprint', review: 'Review', case_report: 'Case report', abstract: 'Abstract', other: 'Paper' };
const OPEN = /RECRUITING|ACTIVE|NOT_YET|ENROLLING/;

const ICON = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  paper: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
  trial: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.5 14h9"/>',
  people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',
  org: '<path d="M4 21V8l8-5 8 5v13M9 21v-6h6v6M4 21h16"/>',
  grant: '<circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6v12"/>',
  sweep: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/>',
};
const svg = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>`;
const tile = (k, lg) => `<span class="tile${lg ? ' tile-lg' : ''}">${svg(k)}</span>`;
const avatar = (name, lg) => `<span class="avatar${lg ? ' avatar-lg' : ''}">${esc(initials(name))}</span>`;

let D;
async function load() {
  const opt = { cache: 'no-cache' };
  const get = (f, fallback = []) => fetch(`data/${DISEASE}/${f}`, opt).then((r) => (r.ok ? r.json() : fallback)).catch(() => fallback);
  const [profile, works, trials, grants, people, orgs, changes, runsText] = await Promise.all([
    fetch(`diseases/${DISEASE}.json`, opt).then((r) => r.json()),
    get('works.json'), get('trials.json'), get('grants.json'), get('people.json'), get('organizations.json'), get('changes.json'),
    fetch(`data/${DISEASE}/runs.jsonl`, opt).then((r) => (r.ok ? r.text() : '')),
  ]);
  const by = (list) => Object.fromEntries(list.map((x) => [x.id, x]));
  D = { profile, works, trials, grants, changes, people: by(people), orgs: by(orgs), W: by(works), T: by(trials), G: by(grants) };
  D.runs = runsText.trim().split('\n').filter(Boolean).map(JSON.parse);
  D.lastRun = D.runs.at(-1);
  D.pW = {}; D.pT = {}; D.pG = {}; D.oP = {}; D.oT = {}; D.oG = {};
  const push = (m, k, v) => ((m[k] ??= []).push(v));
  for (const w of works) for (const a of w.authors) push(D.pW, a.personId, w);
  for (const t of trials) { for (const p of t.people) push(D.pT, p.personId, t); if (t.sponsorOrgId) push(D.oT, t.sponsorOrgId, t); }
  for (const g of grants) { for (const p of g.people) push(D.pG, p.personId, g); if (g.orgId) push(D.oG, g.orgId, g); }
  for (const p of people) for (const o of p.orgIds) push(D.oP, o, p);
  D.core = (pid) => (D.pW[pid] ?? []).filter((w) => w.relevance === 'core').length;
  D.score = (pid) => D.core(pid) + 3 * (D.pT[pid] ?? []).length + 3 * (D.pG[pid] ?? []).length;
  D.byDate = [...works].sort((a, b) => (b.publishedOn ?? '').localeCompare(a.publishedOn ?? ''));
  document.getElementById('disease').textContent = profile.shortName;
}

// ── Entity components: one look per type ─────────────────────
const authors = (w) => {
  const n = w.authors.map((a) => D.people[a.personId]?.fullName).filter(Boolean);
  return n.slice(0, 2).join(', ') + (n.length > 2 ? ' et al.' : '');
};
const tags = (x, extra = []) => {
  const m = [...extra];
  if (x.kind && x.kind !== 'article') m.push(`<span class="mark">${KIND[x.kind]}</span>`);
  for (const a of (x.approaches ?? []).slice(0, 2)) m.push(`<span class="mark">${APPROACH[a].split(' & ')[0]}</span>`);
  return m.length ? `<div style="display:flex;gap:var(--space-1);flex-wrap:wrap;margin-top:var(--space-1)">${m.join('')}</div>` : '';
};
const statusMark = (t) => t.status ? `<span class="mark ${OPEN.test(t.status) ? 'mark-done' : ''}">${OPEN.test(t.status) ? '<span class="dot"></span>' : ''}${esc(status(t.status))}</span>` : '';

const E = {
  work: (w, note) => `<a class="ent" href="#/paper/${w.id}">${tile('paper')}<div class="ent-body">
      <span class="eyebrow">${note ?? KIND[w.kind]}${w.journal ? ' · ' + esc(w.journal) : ''}</span>
      <span class="heading clamp-3">${esc(w.title)}</span>
      <span class="meta">${esc(authors(w))}${w.publishedOn ? ' · ' + w.publishedOn.slice(0, 4) : ''}</span>${note ? '' : tags(w)}</div></a>`,
  trial: (t, note) => `<a class="ent" href="#/trial/${t.id}">${tile('trial')}<div class="ent-body">
      <span class="eyebrow">${note ?? 'Trial'}${phases(t) ? ' · ' + phases(t) : ''}</span>
      <span class="heading clamp-3">${esc(t.title)}</span>
      <span class="meta">${esc(D.orgs[t.sponsorOrgId]?.name ?? '')}${place(t) ? ' · ' + esc(place(t)) : ''}</span>
      <div style="margin-top:var(--space-1)">${statusMark(t)}</div></div></a>`,
  person: (p) => {
    const n = D.core(p.id), tr = (D.pT[p.id] ?? []).length, gr = (D.pG[p.id] ?? []).length;
    return `<a class="ent" href="#/person/${p.id}" style="align-items:center">${avatar(p.fullName)}<div class="ent-body">
      <span class="heading">${esc(p.fullName)}</span><span class="meta clamp-2">${esc(D.orgs[p.orgIds[0]]?.name ?? 'Institution not known yet')}</span></div>
      <div class="ent-side"><span class="heading">${n}</span><span class="eyebrow">paper${n === 1 ? '' : 's'}${tr ? ` · ${tr} trial${tr > 1 ? 's' : ''}` : ''}${gr ? ' · funded' : ''}</span></div></a>`;
  },
  org: (o) => `<a class="ent" href="#/org/${o.id}" style="align-items:center">${tile('org')}<div class="ent-body">
      <span class="heading">${esc(o.name)}</span><span class="meta">${esc([o.kind !== 'other' ? o.kind[0].toUpperCase() + o.kind.slice(1) : '', o.city, o.country].filter(Boolean).join(' · '))}</span></div>
      <div class="ent-side"><span class="heading">${(D.oP[o.id] ?? []).length}</span><span class="eyebrow">people</span></div></a>`,
  grant: (g, note) => `<a class="ent" href="#/grant/${g.id}">${tile('grant')}<div class="ent-body">
      <span class="eyebrow">${note ?? 'NIH grant'}${g.agency ? ' · ' + esc(g.agency) : ''}</span>
      <span class="heading clamp-3">${esc(g.title)}</span><span class="meta">${esc(D.orgs[g.orgId]?.name ?? '')}</span></div>
      <div class="ent-side"><span class="heading">${money(g.amount)}</span><span class="eyebrow">FY${g.fiscalYear ?? '?'}</span></div></a>`,
};

function list(items, render, empty = 'Nothing here yet.', page = 30) {
  if (!items.length) return `<div class="card-flush"><div class="empty">${empty}</div></div>`;
  const id = 'l' + Math.random().toString(36).slice(2);
  queueMicrotask(() => {
    const el = document.getElementById(id);
    if (!el) return;
    let shown = 0;
    const more = () => {
      el.querySelector('.more')?.remove();
      el.insertAdjacentHTML('beforeend', items.slice(shown, shown + page).map((x) => render(x)).join(''));
      shown += page;
      if (shown < items.length) {
        el.insertAdjacentHTML('beforeend', `<div class="more"><button class="btn btn-ghost">Show more · ${items.length - shown} left</button></div>`);
        el.querySelector('.more button').onclick = more;
      }
    };
    more();
  });
  return `<div class="card-flush" id="${id}"></div>`;
}
const head = (label, link, linkText = 'See all') => `<div class="section-head"><p class="label">${label}</p>${link ? `<a href="${link}">${linkText}</a>` : ''}</div>`;
const rows = (pairs) => `<div class="rows">${pairs.filter(([, v]) => v).map(([k, v]) => `<div class="row"><span class="muted">${k}</span><span class="value">${v}</span></div>`).join('')}</div>`;
const back = (href, text) => `<a class="back" href="${href}">‹ ${text}</a>`;
const ext = (url, text) => `<a class="tap" href="${esc(url)}" target="_blank" rel="noopener">${esc(text)} ↗</a>`;
const debounce = (fn, ms) => { let t; return () => { clearTimeout(t); t = setTimeout(fn, ms); }; };

// ── Feed: what's new and what changed ─────────────────────────
function feedItem(c) {
  if (c.kind === 'sweep') {
    return `<div class="ent">${tile('sweep')}<div class="ent-body"><span class="eyebrow">${fmtShort(c.date)}</span>
      <span class="heading">First full sweep</span><span class="meta">${esc(c.detail?.[0] ?? '')} collected. From here on, new and changed items show up here.</span></div></div>`;
  }
  const x = c.kind === 'work' ? D.W[c.id] : c.kind === 'trial' ? D.T[c.id] : D.G[c.id];
  if (!x) return '';
  const label = c.change === 'new'
    ? `<span class="mark mark-attention">New</span> ${c.kind === 'work' ? KIND[x.kind] : c.kind === 'trial' ? 'Trial' : 'Grant'} · ${ago(c.date)}`
    : `<span class="mark mark-attention">Updated</span> ${esc(c.detail.join(' · '))} · ${ago(c.date)}`;
  return E[c.kind](x, label);
}

// ── Screens ───────────────────────────────────────────────────
const screens = {
  home() {
    const P = D.profile;
    const core = D.works.filter((w) => w.relevance === 'core');
    const open = D.trials.filter((t) => OPEN.test(t.status ?? '')).sort((a, b) => (a.relevance === 'core' ? -1 : 1) - (b.relevance === 'core' ? -1 : 1));
    const people = Object.values(D.people).filter((p) => D.score(p.id) > 0).sort((a, b) => D.score(b.id) - D.score(a.id));
    const feed = D.changes.filter((c) => c.kind === 'sweep' || D.W[c.id] || D.T[c.id] || D.G[c.id]);
    const onlySweep = feed.every((c) => c.kind === 'sweep');
    const lastDay = D.lastRun?.startedAt;
    const counts = {};
    for (const w of core) for (const a of w.approaches) counts[a] = (counts[a] ?? 0) + 1;
    const focus = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const max = focus[0]?.[1] ?? 1;
    const funded = D.grants.reduce((s, g) => s + (g.amount ?? 0), 0);

    return `<div class="overview">
      <header class="wide" style="display:grid;gap:var(--space-2)">
        <span class="eyebrow"><span class="dot"></span>&nbsp; ${lastDay ? `Checked ${ago(lastDay)} · checks daily` : 'Waiting for first check'}</span>
        <h1 class="hero">${esc(P.shortName)}</h1>
        <p class="muted" style="margin:0">${esc(P.name)} · ${esc(P.genes.join(', '))} gene</p>
      </header>

      <div class="card-flush pulse wide">
        <a href="#/papers"><span class="figure">${core.length}</span><span class="eyebrow">Papers</span></a>
        <a href="#/trials"><span class="figure">${open.length}</span><span class="eyebrow">Open trials</span></a>
        <a href="#/people"><span class="figure">${people.length}</span><span class="eyebrow">Researchers</span></a>
      </div>

      <section>
        ${head("What's new")}
        <div class="card-flush">${feed.slice(0, 8).map(feedItem).join('')}</div>
        ${onlySweep ? `<div style="margin-top:var(--space-6)">${head('Latest published', '#/papers', 'All papers')}${list(D.byDate.filter((w) => w.relevance === 'core').slice(0, 5), (w) => E.work(w))}</div>` : ''}
      </section>

      <div class="side">
        <section>
          ${head('Open trials', '#/trials')}
          <div class="hscroll wrap-desktop">${open.slice(0, 6).map((t) => `<a class="card trialcard" href="#/trial/${t.id}">
            <div style="display:flex;justify-content:space-between;align-items:center">${tile('trial')}${statusMark(t)}</div>
            <span class="heading clamp-3">${esc(t.title)}</span>
            <span class="eyebrow">${esc([phases(t), place(t)].filter(Boolean).join(' · ') || D.orgs[t.sponsorOrgId]?.name || '')}</span></a>`).join('')}</div>
        </section>

        <section>
          ${head("Who's working on it", '#/people')}
          <div class="hscroll">${people.slice(0, 10).map((p) => `<a class="card personchip" href="#/person/${p.id}">${avatar(p.fullName, true)}
            <span class="heading clamp-2" style="font-size:var(--size-sm)">${esc(p.fullName)}</span>
            <span class="eyebrow clamp-2">${esc(D.orgs[p.orgIds[0]]?.name ?? '')}</span></a>`).join('')}</div>
        </section>

        <section>
          ${head('Where research is focused', '#/papers')}
          <div class="card-flush">${focus.map(([a, n]) => `<a class="focus-row" href="#/papers?a=${a}">
            <span class="heading" style="font-size:var(--size-sm)">${APPROACH[a]}</span><span class="eyebrow">${n}</span>
            <div class="bar"><i style="width:${Math.max(4, (n / max) * 100)}%"></i></div></a>`).join('')}</div>
        </section>

        <section>
          ${head('Funding', '#/grants')}
          <a class="card" href="#/grants" style="display:flex;gap:var(--space-3);align-items:center;text-decoration:none">${tile('grant')}
            <div style="display:grid"><span class="figure" style="font-size:var(--size-xl)">${money(funded) || '—'}</span>
            <span class="eyebrow">${D.grants.length} NIH grant${D.grants.length === 1 ? '' : 's'} · foundation funding coming</span></div></a>
        </section>
      </div>
    </div>`;
  },

  papers(q) {
    const showAll = q.get('all') === '1', appr = q.get('a') || '', text = (q.get('q') || '').toLowerCase();
    const base = D.byDate.filter((w) => showAll || w.relevance === 'core');
    let items = base;
    if (appr) items = items.filter((w) => w.approaches.includes(appr) || w.kind === appr);
    if (text) items = items.filter((w) => (w.title + ' ' + (w.abstract ?? '') + ' ' + authors(w)).toLowerCase().includes(text));
    const counts = {};
    for (const w of base) for (const a of w.approaches) counts[a] = (counts[a] ?? 0) + 1;
    const chip = (v, l) => `<button class="chip" aria-pressed="${appr === v}" data-a="${v}">${l}</button>`;
    setTimeout(() => {
      document.querySelectorAll('.chip[data-a]').forEach((b) => (b.onclick = () => go('papers', { a: b.dataset.a === appr ? '' : b.dataset.a })));
      const s = document.getElementById('q'); s.oninput = debounce(() => go('papers', { q: s.value }, true), 250);
      document.getElementById('all').onclick = () => go('papers', { all: showAll ? '' : '1' });
    });
    return `<div class="stack"><div class="section-head" style="margin:0"><h1 class="title">Research</h1>
        <button class="btn btn-ghost" id="all">${showAll ? `Only ${esc(D.profile.shortName)}` : `+ ${esc(D.profile.family[1] ?? 'Related')}`}</button></div>
      <input class="search" id="q" type="search" placeholder="Search papers, authors, topics" value="${esc(q.get('q') || '')}">
      <div class="chips">${chip('', 'All')}${chip('review', 'Reviews')}${chip('preprint', 'Preprints')}${Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([a, n]) => chip(a, `${APPROACH[a].split(' & ')[0]} · ${n}`)).join('')}</div>
      <span class="eyebrow">${items.length} paper${items.length === 1 ? '' : 's'}, newest first</span>
      ${list(items, (w) => E.work(w), 'No papers match.')}</div>`;
  },

  paper(_, id) {
    const w = D.W[id]; if (!w) return notFound();
    return `<div class="stack">${back('#/papers', 'Research')}
      <div class="profile-head">${tile('paper', true)}<span class="eyebrow">${KIND[w.kind]}${w.journal ? ' · ' + esc(w.journal) : ''}</span></div>
      <h1 class="title" style="font-size:var(--size-xl)">${esc(w.title)}</h1>${tags(w)}
      ${rows([['Published', fmtDate(w.publishedOn)], ['Open access', w.openAccess ? 'Yes' : ''], ['Read', w.url ? ext(w.url, 'Source') : '']])}
      ${w.abstract ? `<section>${head('Abstract')}<div class="abstract">${esc(w.abstract)}</div></section>` : ''}
      <section>${head(`Authors (${w.authors.length})`)}${list(w.authors.map((a) => D.people[a.personId]).filter(Boolean), E.person)}</section></div>`;
  },

  trials() {
    const sort = (a, b) => Number(OPEN.test(b.status ?? '')) - Number(OPEN.test(a.status ?? '')) || (b.lastUpdate ?? '').localeCompare(a.lastUpdate ?? '');
    const core = D.trials.filter((t) => t.relevance === 'core').sort(sort);
    const fam = D.trials.filter((t) => t.relevance === 'family').sort(sort);
    return `<div class="stack"><h1 class="title">Trials</h1>
      <section>${head(`${esc(D.profile.shortName)} (${core.length})`)}${list(core, (t) => E.trial(t), `No trials name ${esc(D.profile.shortName)} yet.`)}</section>
      ${fam.length ? `<section>${head(`${esc(D.profile.family[1] ?? 'Related')} (${fam.length})`)}${list(fam, (t) => E.trial(t))}</section>` : ''}</div>`;
  },

  trial(_, id) {
    const t = D.T[id]; if (!t) return notFound();
    const sites = t.locations.map((l) => [l.facility, l.city, l.country].filter(Boolean).join(', '));
    return `<div class="stack">${back('#/trials', 'Trials')}
      <div class="profile-head">${tile('trial', true)}<div style="display:grid;gap:var(--space-1);justify-items:start">${statusMark(t)}<span class="eyebrow">${esc(phases(t))}</span></div></div>
      <h1 class="title" style="font-size:var(--size-xl)">${esc(t.title)}</h1>
      ${rows([['Sponsor', t.sponsorOrgId ? `<a class="tap" href="#/org/${t.sponsorOrgId}">${esc(D.orgs[t.sponsorOrgId]?.name)}</a>` : ''],
        ['Treatment', esc(t.interventions.map((i) => i.name).join(', '))], ['Started', fmtDate(t.startDate)], ['Last update', fmtDate(t.lastUpdate)],
        ['Registry', ext(t.url, t.nctId)]])}
      ${t.summary ? `<section>${head('Summary')}<div class="abstract">${esc(t.summary)}</div></section>` : ''}
      ${t.people.length ? `<section>${head('Investigators')}${list(t.people.map((p) => D.people[p.personId]).filter(Boolean), E.person)}</section>` : ''}
      ${sites.length ? `<section>${head(`Sites (${sites.length})`)}<div class="rows">${sites.map((s) => `<div class="row"><span>${esc(s)}</span></div>`).join('')}</div></section>` : ''}</div>`;
  },

  people(q) {
    const text = (q.get('q') || '').toLowerCase();
    let items = Object.values(D.people).sort((a, b) => D.score(b.id) - D.score(a.id) || a.fullName.localeCompare(b.fullName));
    if (text) items = items.filter((p) => (p.fullName + ' ' + (D.orgs[p.orgIds[0]]?.name ?? '')).toLowerCase().includes(text));
    setTimeout(() => { const s = document.getElementById('q'); s.oninput = debounce(() => go('people', { q: s.value }, true), 250); });
    return `<div class="stack"><h1 class="title">People</h1>
      <input class="search" id="q" type="search" placeholder="Search researchers or institutions" value="${esc(q.get('q') || '')}">
      <span class="eyebrow">Most active first</span>${list(items, E.person, 'No one matches.')}</div>`;
  },

  person(_, id) {
    const p = D.people[id]; if (!p) return notFound();
    const works = (D.pW[id] ?? []).sort((a, b) => (b.publishedOn ?? '').localeCompare(a.publishedOn ?? ''));
    return `<div class="stack">${back('#/people', 'People')}
      <div class="profile-head">${avatar(p.fullName, true)}<div style="display:grid;gap:2px">
        <h1 class="title" style="font-size:var(--size-xl)">${esc(p.fullName)}</h1>
        <span class="muted">${esc(D.orgs[p.orgIds[0]]?.name ?? '')}</span></div></div>
      <div style="display:flex;align-items:center;gap:var(--space-2)"><button class="btn btn-secondary" disabled>Claim this profile</button><span class="eyebrow">coming with sign-in</span></div>
      ${rows([['Institutions', p.orgIds.map((o) => `<a class="tap" href="#/org/${o}">${esc(D.orgs[o]?.name)}</a>`).join('<br>')],
        ['ORCID', p.orcid ? ext(`https://orcid.org/${p.orcid}`, p.orcid) : '']])}
      ${(D.pT[id] ?? []).length ? `<section>${head('Trials')}${list(D.pT[id], (t) => E.trial(t))}</section>` : ''}
      ${(D.pG[id] ?? []).length ? `<section>${head('Grants')}${list(D.pG[id], (g) => E.grant(g))}</section>` : ''}
      <section>${head(`Papers (${works.length})`)}${list(works, (w) => E.work(w))}</section></div>`;
  },

  orgs(q) {
    const text = (q.get('q') || '').toLowerCase();
    let items = Object.values(D.orgs).sort((a, b) => (D.oP[b.id] ?? []).length - (D.oP[a.id] ?? []).length);
    if (text) items = items.filter((o) => (o.name + ' ' + (o.country ?? '')).toLowerCase().includes(text));
    setTimeout(() => { const s = document.getElementById('q'); s.oninput = debounce(() => go('orgs', { q: s.value }, true), 250); });
    return `<div class="stack"><h1 class="title">Organizations</h1>
      <input class="search" id="q" type="search" placeholder="Search universities, hospitals, companies" value="${esc(q.get('q') || '')}">
      ${list(items, E.org, 'No organizations match.')}</div>`;
  },

  org(_, id) {
    const o = D.orgs[id]; if (!o) return notFound();
    const people = (D.oP[id] ?? []).sort((a, b) => D.score(b.id) - D.score(a.id));
    return `<div class="stack">${back('#/orgs', 'Organizations')}
      <div class="profile-head">${tile('org', true)}<div style="display:grid;gap:2px">
        <h1 class="title" style="font-size:var(--size-xl)">${esc(o.name)}</h1><span class="muted">${esc([o.city, o.country].filter(Boolean).join(', '))}</span></div></div>
      ${(D.oT[id] ?? []).length ? `<section>${head('Sponsored trials')}${list(D.oT[id], (t) => E.trial(t))}</section>` : ''}
      ${(D.oG[id] ?? []).length ? `<section>${head('Grants')}${list(D.oG[id], (g) => E.grant(g))}</section>` : ''}
      <section>${head(`People (${people.length})`)}${list(people, E.person)}</section></div>`;
  },

  grants() {
    const items = [...D.grants].sort((a, b) => (b.fiscalYear ?? 0) - (a.fiscalYear ?? 0));
    return `<div class="stack"><h1 class="title">Funding</h1>
      <section>${head('NIH grants')}${list(items, (g) => E.grant(g), 'No grants found yet.')}</section>
      <div class="card" style="display:flex;gap:var(--space-3);align-items:flex-start"><span class="mark mark-suggestion">✦</span>
        <span class="muted">Foundation grants and family fundraising will show here, so everyone can see where money goes and where it's missing.</span></div></div>`;
  },

  grant(_, id) {
    const g = D.G[id]; if (!g) return notFound();
    return `<div class="stack">${back('#/grants', 'Funding')}
      <div class="profile-head">${tile('grant', true)}<div style="display:grid"><span class="figure">${money(g.amount)}</span><span class="eyebrow">FY${g.fiscalYear ?? '?'} · ${esc(g.agency ?? '')}</span></div></div>
      <h1 class="title" style="font-size:var(--size-xl)">${esc(g.title)}</h1>
      ${rows([['Institution', g.orgId ? `<a class="tap" href="#/org/${g.orgId}">${esc(D.orgs[g.orgId]?.name)}</a>` : ''], ['Ends', fmtDate(g.endDate)],
        ['RePORTER', g.url ? ext(g.url, g.projectNum) : '']])}
      ${g.people.length ? `<section>${head('Investigators')}${list(g.people.map((p) => D.people[p.personId]).filter(Boolean), E.person)}</section>` : ''}
      ${g.abstract ? `<section>${head('Abstract')}<div class="abstract">${esc(g.abstract)}</div></section>` : ''}</div>`;
  },
};
const notFound = () => `<div class="card-flush"><div class="empty">Not found. <a class="back" href="#/">Go to overview</a></div></div>`;

// ── Router ────────────────────────────────────────────────────
function parse() {
  const [path, qs] = location.hash.replace(/^#\/?/, '').split('?');
  const [name, id] = path.split('/');
  return { name: name || 'home', id, q: new URLSearchParams(qs || '') };
}
function go(name, params, keepFocus) {
  const q = parse().q;
  for (const [k, v] of Object.entries(params)) v ? q.set(k, v) : q.delete(k);
  const hash = `#/${name}${q.toString() ? '?' + q : ''}`;
  if (keepFocus) { history.replaceState(null, '', hash); render(true); } else location.hash = hash;
}
const TAB = { home: 'home', papers: 'paper', paper: 'paper', trials: 'trial', trial: 'trial', people: 'people', person: 'people', orgs: 'org', org: 'org', grants: 'home', grant: 'home' };
function render(keepFocus) {
  const { name, id, q } = parse();
  const focused = keepFocus && document.activeElement?.id, caret = focused && document.activeElement.selectionStart;
  $app.innerHTML = (screens[name] ?? notFound)(q, id);
  if (focused) { const el = document.getElementById(focused); el?.focus(); el?.setSelectionRange?.(caret, caret); } else window.scrollTo(0, 0);
  document.getElementById('tabs').innerHTML = [['home', '', 'Overview'], ['paper', 'papers', 'Research'], ['trial', 'trials', 'Trials'], ['people', 'people', 'People'], ['org', 'orgs', 'Orgs']]
    .map(([k, path, l]) => `<a href="#/${path}" ${TAB[name] === k ? 'aria-current="page"' : ''}>${svg(k)}<span>${l}</span></a>`).join('');
}

await load();
window.addEventListener('hashchange', () => render());
render();
