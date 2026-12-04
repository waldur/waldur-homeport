/**
 * The lab's analysis as the calculating backend gives it: web and app with
 * two VMs each, the database with one, all in one cloud site; the bastion is
 * operator access. VMs promise 99.9%, the cloud 99.95%. The site counts once
 * for the service: 0.9995 × 0.999999 × 0.999999 × 0.999 = 0.99850.
 */
const SITE = 0.9995;
const VM = 0.999;

const vm = (name: string) => ({ name, offering: 'VM', value: VM });

const component = (name: string, role: string, copies: number) => {
  const pool = 1 - (1 - VM) ** copies;
  return {
    name,
    role,
    on_path: role !== 'access',
    value: SITE * pool,
    pool_value: pool,
    required_count: 1,
    sites: [
      {
        site: 'lab-cloud',
        site_value: SITE,
        resources: Array.from({ length: copies }, (_, index) =>
          vm(`${name}-${index + 1}`),
        ),
        pool_value: pool,
        value: SITE * pool,
      },
    ],
    exclusion_reason: role === 'access' ? 'operator-access' : null,
  };
};

const WEB = component('is-web', 'web', 2);
const APP = component('is-app', 'application', 2);
const DB = component('is-db', 'database', 1);
const BASTION = component('is-bastion', 'access', 1);

const LAB_VALUE = SITE * WEB.pool_value * APP.pool_value * DB.pool_value;

export const LAB_AVAILABILITY = {
  status: 'known',
  value: LAB_VALUE,
  at_most: null,
  target: 0.999,
  meets_target: false,
  downtime: {
    year_minutes: (1 - LAB_VALUE) * 525600,
    month_minutes: (1 - LAB_VALUE) * 43800,
  },
  entry_points: ['is-web'],
  entry_points_derived: true,
  limiting_component: 'is-db',
  components: [WEB, APP, DB, BASTION],
  path: ['is-web', 'is-app', 'is-db'],
  excluded: [{ name: 'is-bastion', reason: 'operator-access' }],
  operator_access: { value: BASTION.value, components: ['is-bastion'] },
  missing_promises: [],
  sites: [{ site: 'lab-cloud', value: SITE }],
  method: 'exact',
  limiting_site: null,
};

/**
 * The same lab as a backend that multiplied each component's site in on its
 * own gave it: no site factors, no pools, the components' figures multiplied.
 */
const withoutPool = (component: typeof WEB) => {
  const rest: Partial<typeof WEB> = { ...component };
  delete rest.pool_value;
  return rest;
};
const PRE_SITE_VALUE = WEB.value * APP.value * DB.value;
export const PRE_SITE_AVAILABILITY = {
  ...LAB_AVAILABILITY,
  sites: undefined,
  method: undefined,
  limiting_site: undefined,
  value: PRE_SITE_VALUE,
  components: [WEB, APP, DB, BASTION].map(withoutPool),
  downtime: {
    year_minutes: (1 - PRE_SITE_VALUE) * 525600,
    month_minutes: (1 - PRE_SITE_VALUE) * 43800,
  },
};

export const LAB_ANALYSIS = {
  components: [],
  broken_references: [],
  sites: ['lab-cloud'],
  components_without_site: [],
  single_points_of_failure: [
    { name: 'is-db', reason: 'single-copy' },
    { name: 'is-web', reason: 'single-site' },
  ],
  single_site: 'lab-cloud',
  availability: LAB_AVAILABILITY,
};
