import { createContext, ReactNode, useContext } from 'react';
import { Customer, QuestionAdmin } from 'waldur-js-client';

/**
 * The parts of the deployment's configuration the wizard reads: the same
 * shape as the runtime configuration (`/api/configuration/`), so the portal
 * passes its `ENV` and a micro-app what `fetchRuntimeConfig` returns.
 */
export interface ProjectCreateConfig {
  FEATURES?: Record<string, Record<string, boolean>>;
  // An object rather than a record, so the portal's typed CoreConfiguration
  // fits.
  plugins?: { WALDUR_CORE?: object };
}

export interface ProjectCreateOptions {
  config: ProjectCreateConfig;
  /** Staff see the slug and every affiliation. */
  isStaff?: boolean;
  /** An amount in the deployment's currency, for the credit field. */
  formatMoney?: (amount: number | string) => string | null | undefined;
  /** The field for one metadata question; the shared QuestionAnswerField
   * without it. */
  renderQuestion?: (question: QuestionAdmin, name: string) => ReactNode;
  /** The project image field, named `image`; without it there is none. */
  renderImageField?: () => ReactNode;
}

const ProjectCreateContext = createContext<ProjectCreateOptions>({
  config: {},
});

export const ProjectCreateProvider = ProjectCreateContext.Provider;

export const useProjectCreateOptions = () => useContext(ProjectCreateContext);

/** Whether the `section.key` feature is on, as the portal's
 * `isFeatureVisible` reads it. */
export const isFeatureOn = (config: ProjectCreateConfig, feature: string) => {
  const [section, key] = feature.split('.');
  return Boolean(config.FEATURES?.[section]?.[key]);
};

/** A WALDUR_CORE setting. */
export const coreSetting = <T = unknown,>(
  config: ProjectCreateConfig,
  key: string,
) =>
  (config.plugins?.WALDUR_CORE as Record<string, unknown> | undefined)?.[
    key
  ] as T | undefined;

/** The feature flags the wizard reads, as the portal's ProjectFeatures
 * names them. */
export const PROJECT_FEATURES = {
  showDescription: 'project.show_description_in_create_dialog',
  showIndustry: 'project.show_industry_flag',
  oecdCode: 'project.oecd_fos_2007_code',
  scienceDomain: 'project.science_domain',
  showKind: 'project.show_kind_in_create_dialog',
  showType: 'project.show_type_in_create_dialog',
  showStartDate: 'project.show_start_date_in_create_dialog',
  mandatoryStartDate: 'project.mandatory_start_date',
  showEndDate: 'project.show_end_date_in_create_dialog',
  showCredit: 'project.show_credit_in_create_dialog',
  showImage: 'project.show_image_in_create_dialog',
  experimentalUi: 'marketplace.show_experimental_ui_components',
} as const;

/** The organisation the wizard creates a project in. */
export type ProjectCustomer = Pick<Customer, 'uuid' | 'url' | 'name'> &
  Partial<
    Pick<
      Customer,
      | 'project_metadata_checklist'
      | 'customer_unallocated_credit'
      | 'default_affiliations'
      | 'project_slug_template'
    >
  > & { projects?: unknown[] };
