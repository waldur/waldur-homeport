import { MicroAppSettingDeclaration, useMicroAppConfig } from 'waldur-shell';

import manifest from '../package.json';

/** What the operator may set for this app: declared in its package.json. */
const DECLARED = manifest.waldur.settings as MicroAppSettingDeclaration[];

export interface InferenceSettings {
  /** The offering types an inference service is ordered from. */
  offeringTypes: string[];
  /** Only these offerings; every one of the types when empty. */
  offerings: string[];
  /** An offering counts when one of these plugin options is on; every one
   * of the types when empty. */
  pluginOptions: string[];
}

export const useInferenceSettings = (): InferenceSettings => {
  const config = useMicroAppConfig('ai-inference', DECLARED);
  return {
    offeringTypes: config.offering_types as string[],
    offerings: config.offerings as string[],
    pluginOptions: config.plugin_options as string[],
  };
};
