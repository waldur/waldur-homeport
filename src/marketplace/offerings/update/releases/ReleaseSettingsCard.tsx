import { FC, useMemo } from 'react';
import { ProviderOfferingDetails } from 'waldur-js-client';

import { PropertyCard, PropertyList } from 'waldur-ui';

import {
  BooleanEditField,
  EditFieldProvider,
  SelectEditField,
  StringEditField,
} from '@/form/editFields';
import { translate } from '@/i18n';
import {
  getStabilityOptions,
  getUpgradePolicyOptions,
} from '@/marketplace/releases/utils';

import { useUpdateOfferingIntegration } from '../integration/utils';

interface ReleaseSettingsCardProps {
  offering: ProviderOfferingDetails;
  refetch(): Promise<any>;
}

/**
 * The offering's release rules, kept in plugin_options. update_integration
 * merges plugin_options keys, so each field sends only its own.
 */
export const ReleaseSettingsCard: FC<ReleaseSettingsCardProps> = ({
  offering,
  refetch,
}) => {
  const { update } = useUpdateOfferingIntegration(offering, refetch);
  const pluginOptions = offering.plugin_options;
  // Unset options read as the backend applies them: any upgrade, stable only.
  const scope = useMemo(
    () => ({
      ...offering,
      plugin_options: {
        ...pluginOptions,
        release_upgrade_policy: pluginOptions?.release_upgrade_policy || 'any',
        release_minimum_stability:
          pluginOptions?.release_minimum_stability || 'stable',
      },
    }),
    [offering, pluginOptions],
  );
  const upgradePolicyOptions = useMemo(() => getUpgradePolicyOptions(), []);
  const stabilityOptions = useMemo(() => getStabilityOptions(), []);

  return (
    <PropertyCard
      bordered
      title={translate('Release settings')}
      className="mb-5.5"
    >
      <PropertyList>
        <EditFieldProvider scope={scope} callback={update}>
          <BooleanEditField
            name="plugin_options.releases_enabled"
            label={translate('Publish releases')}
            description={translate(
              'Lets orders name a release of this offering and resources move to another release under the rules below.',
            )}
          />
          {pluginOptions?.releases_enabled ? (
            <>
              <StringEditField
                name="plugin_options.release_label"
                label={translate('Release label')}
                description={translate(
                  'What customers see a release called, such as "Platform version". "Release" when empty.',
                )}
              />
              <BooleanEditField
                name="plugin_options.release_required"
                label={translate('Require a release when ordering')}
              />
              <SelectEditField
                name="plugin_options.release_upgrade_policy"
                label={translate('Release changes')}
                description={translate(
                  'Which releases a resource may move to after it is created.',
                )}
                options={upgradePolicyOptions}
                simpleValue
                renderValue={(value) =>
                  upgradePolicyOptions.find((o) => o.value === value)?.label
                }
              />
              <BooleanEditField
                name="plugin_options.release_allow_downgrade"
                label={translate('Allow moving to an earlier release')}
              />
              <SelectEditField
                name="plugin_options.release_minimum_stability"
                label={translate('Minimum stability')}
                description={translate(
                  'The least stable release that may be ordered or moved to.',
                )}
                options={stabilityOptions}
                simpleValue
                renderValue={(value) =>
                  stabilityOptions.find((o) => o.value === value)?.label
                }
              />
            </>
          ) : null}
        </EditFieldProvider>
      </PropertyList>
    </PropertyCard>
  );
};
