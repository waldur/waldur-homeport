import { FC, useMemo } from 'react';
import { ProviderOfferingDetails } from 'waldur-js-client';

import { AlertItem, PropertyCard, PropertyList } from 'waldur-ui';

import {
  BooleanEditField,
  EditFieldProvider,
  SelectEditField,
} from '@/form/editFields';
import { translate } from '@/i18n';
import {
  getReleaseOptionLabel,
  getStabilityOptions,
  getUpgradePolicyOptions,
} from '@/marketplace/releases/utils';

import { useUpdateOfferingIntegration } from '../integration/utils';

import { ReleaseAdvisory } from './ReleaseAdvisory';

interface ReleaseSettingsCardProps {
  offering: ProviderOfferingDetails;
  refetch(): Promise<any>;
}

/**
 * The offering's release rules, kept in plugin_options. update_integration
 * merges plugin_options keys, so each field sends only its own. Releases are
 * turned on in Integration → Operations; what a release is called, and
 * whether an order must name one, belong to the offering's Release input.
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

  const hasReleaseInput = Boolean(getReleaseOptionLabel(offering.options));

  return (
    <PropertyCard
      bordered
      title={translate('Release settings')}
      className="mb-5.5"
    >
      <ReleaseAdvisory offering={offering} className="mb-4" />
      {hasReleaseInput ? null : (
        <AlertItem
          type="floating"
          variant="warning"
          className="mb-4"
          title={translate('Customers cannot pick a release yet')}
          body={translate(
            'Add an input of the Release type in User input. Its label is what customers see a release called, and making it required makes every order name one.',
          )}
        />
      )}
      <PropertyList>
        <EditFieldProvider scope={scope} callback={update}>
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
        </EditFieldProvider>
      </PropertyList>
    </PropertyCard>
  );
};
