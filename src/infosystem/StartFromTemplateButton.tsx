import { CalculatorIcon } from '@phosphor-icons/react';
import { useRouter } from '@uirouter/react';
import { FC } from 'react';

import { BaseButton } from 'waldur-ui';

import { isFeatureVisible } from '@/features/connect';
import { InfosystemFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';

/** Opens the price calculator, where an infosystem starts from a template. */
export const StartFromTemplateButton: FC<{ customerUuid?: string }> = ({
  customerUuid,
}) => {
  const router = useRouter();
  if (!isFeatureVisible(InfosystemFeatures.cost_estimation)) {
    return null;
  }
  return (
    <BaseButton
      variant="tertiary"
      size="lg"
      label={translate('Start from template')}
      iconNode={<CalculatorIcon weight="bold" />}
      onClick={() =>
        router.stateService.go('infosystems-calculator', {
          customer: customerUuid,
        })
      }
    />
  );
};
