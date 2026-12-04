import { Resource } from 'waldur-js-client';
import { MicroAppSettingDeclaration, useMicroAppConfig } from 'waldur-shell';

import manifest from '../package.json';

/** What the operator may set for this app: declared in its package.json. */
const DECLARED = manifest.waldur.settings as MicroAppSettingDeclaration[];

export interface InfrastructureSettings {
  /** Tenants from these offerings only; every tenant when empty. */
  tenantOfferings: string[];
  showKubernetes: boolean;
  showObjectStorage: boolean;
  /** Object storage from these offerings; when empty, every offering that
   * turns on the S3 bucket browser. */
  objectStorageOfferings: string[];
}

export const useInfrastructureSettings = (): InfrastructureSettings => {
  const config = useMicroAppConfig('my-infrastructure', DECLARED);
  return {
    tenantOfferings: config.tenant_offerings as string[],
    showKubernetes: config.show_kubernetes as boolean,
    showObjectStorage: config.show_object_storage as boolean,
    objectStorageOfferings: config.object_storage_offerings as string[],
  };
};

/** Whether a resource is object storage, by the operator's offerings or,
 * without any, by its offering turning on the S3 bucket browser, as the
 * portal decides when to show a resource's Buckets tab. */
export const isObjectStorage = (
  resource: Pick<Resource, 'offering_uuid' | 'offering_plugin_options'>,
  settings: Pick<InfrastructureSettings, 'objectStorageOfferings'>,
) =>
  settings.objectStorageOfferings.length
    ? settings.objectStorageOfferings.includes(resource.offering_uuid)
    : Boolean(resource.offering_plugin_options?.enable_s3_browser);
