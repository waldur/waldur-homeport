import { EnvironmentKindEnum } from 'waldur-js-client';

/** At most this many environments in one cost plan, as the backend allows. */
export const MAX_ENVIRONMENTS = 10;

/**
 * An environment the calculator prices: its kind, which it is created as,
 * and how it runs the functions next to production: at a share of
 * production's sizing, and either one of each function or as many as
 * production runs.
 */
export interface PlanEnvironment {
  key: string;
  name: string;
  kind: EnvironmentKindEnum;
  /** Production's sizing times this; 1 is the same. */
  scale: number;
  oneOfEach: boolean;
}

export const PRODUCTION_KEY = 'production';

export const defaultEnvironments = (
  label: (kind: EnvironmentKindEnum) => string,
): PlanEnvironment[] => [
  {
    key: 'test',
    name: label('test'),
    kind: 'test',
    scale: 0.5,
    oneOfEach: true,
  },
  {
    key: 'staging',
    name: label('staging'),
    kind: 'staging',
    scale: 0.5,
    oneOfEach: false,
  },
  {
    key: PRODUCTION_KEY,
    name: label('production'),
    kind: 'production',
    scale: 1,
    oneOfEach: false,
  },
];

/** A new environment, keyed apart from those there are. */
export const newEnvironment = (
  environments: PlanEnvironment[],
  name: string,
): PlanEnvironment => {
  let number = environments.length + 1;
  while (environments.some((item) => item.key === `env-${number}`)) {
    number += 1;
  }
  return {
    key: `env-${number}`,
    name,
    kind: 'development',
    scale: 0.5,
    oneOfEach: true,
  };
};

/** The environment whose offerings the others use: production. */
export const isReference = (environment: PlanEnvironment) =>
  environment.key === PRODUCTION_KEY;

/** How an environment is asked for: its sizing and count, as the backend takes them. */
const MIN_SCALE = 0.05;

export const environmentRequest = (environment: PlanEnvironment) => ({
  scale: Math.max(environment.scale, MIN_SCALE).toFixed(2),
  one_of_each: environment.oneOfEach,
});

/** The share of production's sizing, as a whole percentage. */
export const formatScale = (scale: number) =>
  `${Math.round(Math.max(scale, MIN_SCALE) * 100)}%`;
