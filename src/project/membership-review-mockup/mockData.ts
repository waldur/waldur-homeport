// Sample data for the #892 membership review mockups. Every name is made up.

export type Decision = 'keep' | 'remove' | undefined;

export interface MockMember {
  uuid: string;
  full_name: string;
  email: string;
  role: string;
  joined: string;
  /** Needs new data: the team list does not carry the user's last sign-in. */
  last_sign_in: string | null;
  expires: string | null;
  /** The reviewer's own row. */
  is_self?: boolean;
  /** Holds a role the reviewer may not remove, e.g. the PI or an owner. */
  locked_reason?: string;
}

const FIRST = [
  'Aino',
  'Bruno',
  'Cleo',
  'Dario',
  'Elin',
  'Fynn',
  'Greta',
  'Hugo',
  'Ida',
  'Jonas',
  'Kaia',
  'Lauri',
  'Mira',
  'Nils',
  'Oona',
  'Pavel',
  'Rhea',
  'Sami',
  'Tilde',
  'Uno',
];
const LAST = [
  'Example',
  'Sample',
  'Testsson',
  'Mockford',
  'Demo',
  'Placeholder',
  'Fixture',
  'Stubbe',
  'Dummy',
  'Specimen',
  'Prototyp',
];

const TODAY = new Date('2026-12-24T09:00:00Z');
const daysAgo = (days: number) =>
  new Date(TODAY.getTime() - days * 86400000).toISOString();
const daysAhead = (days: number) => daysAgo(-days);

const REVIEWER = {
  uuid: 'self',
  full_name: 'Alex Reviewer',
  email: 'alex.reviewer@example.org',
};

export const buildMembers = (count: number): MockMember[] => {
  const members: MockMember[] = [
    {
      uuid: 'pi',
      full_name: 'Petra Principal',
      email: 'petra.principal@example.org',
      role: 'PI',
      joined: daysAgo(900),
      last_sign_in: daysAgo(2),
      expires: null,
      locked_reason: 'Only an organization owner may remove the PI.',
    },
    {
      ...REVIEWER,
      role: 'Deputy PI',
      joined: daysAgo(400),
      last_sign_in: daysAgo(0),
      expires: null,
      is_self: true,
    },
  ];
  for (let i = 0; members.length < count; i++) {
    const first = FIRST[i % FIRST.length];
    const last = LAST[Math.floor(i / FIRST.length) % LAST.length];
    // Every seventh member has not signed in for most of a year, every
    // eleventh one's role runs out soon: the cases the hints are for.
    const stale = i % 7 === 3;
    members.push({
      uuid: `m${i}`,
      full_name: `${first} ${last}`,
      email: `${first}.${last}${i}@example.org`.toLowerCase(),
      role: i % 5 === 0 ? 'Project manager' : 'Project member',
      joined: daysAgo(30 + ((i * 37) % 700)),
      last_sign_in: stale
        ? daysAgo(240 + i)
        : i % 13 === 4
          ? null
          : daysAgo(i % 40),
      expires: i % 11 === 2 ? daysAhead(9 + (i % 5)) : null,
    });
  }
  return members.slice(0, count);
};

const STALE_DAYS = 180;

export const isStale = (member: MockMember) =>
  !member.last_sign_in ||
  TODAY.getTime() - new Date(member.last_sign_in).getTime() >
    STALE_DAYS * 86400000;

export const daysUntil = (iso: string) =>
  Math.round((new Date(iso).getTime() - TODAY.getTime()) / 86400000);

export type ReviewState = 'not_due' | 'due' | 'overdue' | 'completed_by_other';

export const REVIEW_DATES = {
  lastCompleted: daysAgo(80),
  due: daysAgo(-10),
  dueNow: daysAgo(3),
  overdueSince: daysAgo(41),
  coManagerCompleted: daysAgo(0),
};

export interface MockDueReview {
  uuid: string;
  project: string;
  organization: string;
  members: number;
  due: string;
  overdue: boolean;
}

const PROJECTS = [
  'Glacier melt models',
  'Protein folding pilot',
  'Urban noise maps',
  'Seismic archive',
  'Coastal erosion',
  'Language corpus 2026',
  'Exoplanet survey',
  'Soil microbiome',
  'Traffic simulation',
  'Medieval manuscripts',
];

export const DUE_REVIEWS: MockDueReview[] = PROJECTS.map((project, i) => ({
  uuid: `r${i}`,
  project,
  organization: i < 6 ? 'Example University' : 'Sample Research Institute',
  members: [3, 12, 30, 7, 18, 200, 5, 9, 41, 4][i],
  due: i < 3 ? daysAgo(35 + i * 4) : daysAgo(i - 3),
  overdue: i < 3,
}));

export interface MockHistoryEntry {
  uuid: string;
  completed: string;
  reviewer: string;
  confirmed: string[];
  removed: string[];
}

export const HISTORY: MockHistoryEntry[] = [
  {
    uuid: 'h1',
    completed: daysAgo(80),
    reviewer: 'Petra Principal',
    confirmed: [
      'Aino Example',
      'Bruno Example',
      'Cleo Example',
      'Alex Reviewer',
    ],
    removed: ['Dario Example', 'Elin Example'],
  },
  {
    uuid: 'h2',
    completed: daysAgo(172),
    reviewer: 'Alex Reviewer',
    confirmed: [
      'Aino Example',
      'Bruno Example',
      'Dario Example',
      'Petra Principal',
    ],
    removed: [],
  },
  {
    uuid: 'h3',
    completed: daysAgo(266),
    reviewer: 'Olivia Owner (organization owner)',
    confirmed: ['Aino Example', 'Petra Principal'],
    removed: ['Fynn Sample'],
  },
];
