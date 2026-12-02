// Small API responses shaped like the real ones (fields trimmed to what we read).
export const europePmcPage = {
  hitCount: 3,
  nextCursorMark: 'END',
  resultList: {
    result: [
      {
        id: '30000001', source: 'MED', pmid: '30000001', pmcid: 'PMC7000001', doi: '10.1000/bpan.gt.2024',
        title: 'AAV9-mediated <i>WDR45</i> gene replacement rescues autophagy in a BPAN mouse model.',
        abstractText: 'Beta-propeller protein-associated neurodegeneration (BPAN) is caused by WDR45 variants. We delivered AAV9 in knockout mice and observed restored autophagy and fewer seizures.',
        authorList: { author: [
          { fullName: 'Hayflick SJ', firstName: 'Susan J', lastName: 'Hayflick', authorId: { type: 'ORCID', value: '0000-0001-0000-0001' } },
          { fullName: 'Rivera A', firstName: 'Ana', lastName: 'Rivera' },
        ] },
        journalInfo: { journal: { title: 'Molecular Therapy' } },
        firstPublicationDate: '2024-05-02', isOpenAccess: 'Y', pubTypeList: { pubType: ['Journal Article'] },
      },
      {
        id: 'PPR900001', source: 'PPR', doi: '10.1101/2026.10.01.600001',
        title: 'Natural history of BPAN: a longitudinal registry of 120 patients',
        abstractText: 'We report a longitudinal natural history registry of BPAN with epilepsy onset and sleep data.',
        authorList: { author: [{ fullName: 'Gregory A', firstName: 'Allison', lastName: 'Gregory' }] },
        bookOrReportDetails: { publisher: 'medRxiv' },
        firstPublicationDate: '2026-10-01', isOpenAccess: 'Y', pubTypeList: { pubType: ['Preprint'] },
      },
      {
        id: '30000003', source: 'MED', pmid: '30000003', doi: '10.1000/other',
        title: 'Iron chelation in NBIA disorders: a review',
        abstractText: 'Deferiprone in neurodegeneration with brain iron accumulation. Our senda forward is unclear.',
        authorList: { author: [{ fullName: 'Klopstock T', firstName: 'Thomas', lastName: 'Klopstock' }] },
        journalInfo: { journal: { title: 'Brain' } }, firstPublicationDate: '2023-02-10', pubTypeList: { pubType: ['Review', 'Journal Article'] },
      },
    ],
  },
};

export const openAlexPage = {
  meta: { next_cursor: null },
  results: [
    {
      id: 'https://openalex.org/W111', doi: 'https://doi.org/10.1000/BPAN.GT.2024',
      ids: { pmid: 'https://pubmed.ncbi.nlm.nih.gov/30000001' },
      title: 'AAV9-mediated WDR45 gene replacement rescues autophagy in a BPAN mouse model', type: 'article',
      publication_date: '2024-05-02', primary_location: { source: { display_name: 'Molecular Therapy' } }, open_access: { is_oa: true },
      abstract_inverted_index: { WDR45: [0], gene: [1], therapy: [2] },
      authorships: [
        { author: { id: 'https://openalex.org/A1', display_name: 'Susan J. Hayflick', orcid: 'https://orcid.org/0000-0001-0000-0001' },
          institutions: [{ id: 'https://openalex.org/I1', display_name: 'Oregon Health & Science University', ror: 'https://ror.org/009avj582', country_code: 'US', type: 'education' }] },
        { author: { id: 'https://openalex.org/A2', display_name: 'Ana Rivera', orcid: null },
          institutions: [{ id: 'https://openalex.org/I2', display_name: "Boston Children's Hospital", ror: 'https://ror.org/00dvg7y05', country_code: 'US', type: 'healthcare' }] },
      ],
    },
  ],
};

export const trialsPage = {
  studies: [
    {
      protocolSection: {
        identificationModule: { nctId: 'NCT09000001', briefTitle: 'Trehalose in BPAN', officialTitle: 'A Phase 1/2 Study of Oral Trehalose in Beta-propeller Protein-associated Neurodegeneration' },
        statusModule: { overallStatus: 'RECRUITING', startDateStruct: { date: '2026-01' }, lastUpdatePostDateStruct: { date: '2026-11-15' } },
        sponsorCollaboratorsModule: { leadSponsor: { name: 'Example Therapeutics Inc', class: 'INDUSTRY' } },
        conditionsModule: { conditions: ['BPAN', 'WDR45'] },
        designModule: { phases: ['PHASE1', 'PHASE2'] },
        armsInterventionsModule: { interventions: [{ type: 'DRUG', name: 'Trehalose' }] },
        contactsLocationsModule: {
          overallOfficials: [{ name: 'Susan Hayflick, MD', affiliation: 'Oregon Health & Science University', role: 'PRINCIPAL_INVESTIGATOR' }],
          locations: [{ facility: 'OHSU', city: 'Portland', country: 'United States' }],
        },
        descriptionModule: { briefSummary: 'Safety of trehalose, an autophagy inducer.' },
      },
    },
  ],
};

export const reporterPage = {
  results: [
    {
      appl_id: 11000001, project_num: '5R01NS000001-03', core_project_num: 'R01NS000001',
      project_title: 'Mechanisms of WDR45 loss in BPAN', abstract_text: 'We study autophagy defects in iPSC-derived neurons from BPAN patients.',
      fiscal_year: 2026, award_amount: 512345, project_start_date: '2024-07-01T00:00:00', project_end_date: '2029-06-30T00:00:00',
      organization: { org_name: 'OREGON HEALTH & SCIENCE UNIVERSITY', org_city: 'PORTLAND', org_country: 'UNITED STATES' },
      principal_investigators: [{ profile_id: 777, first_name: 'SUSAN', last_name: 'HAYFLICK', full_name: 'SUSAN J HAYFLICK', is_contact_pi: true }],
      agency_ic_admin: { abbreviation: 'NINDS' },
    },
  ],
};
