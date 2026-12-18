import { CalculatorIcon } from '@phosphor-icons/react';
import { useRouter } from '@uirouter/react';
import { FC } from 'react';

import { BaseButton } from 'waldur-ui';

import { isFeatureVisible } from '@/features/connect';
import { InfosystemFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';

import { isCostsAppOffered } from './appAccess';

/** Opens the price calculator: a template priced on the offerings, from which an infosystem can start. */
export const StartFromTemplateButton: FC<{ customerUuid?: string }> = ({
  customerUuid,
}) => {
  const router = useRouter();
  if (
    !isFeatureVisible(InfosystemFeatures.cost_estimation) ||
    !isCostsAppOffered()
  ) {
    return null;
  }
  return (
    <BaseButton
      variant="tertiary"
      size="lg"
      label={translate('Price calculator')}
      iconNode={<CalculatorIcon weight="bold" />}
      onClick={() =>
        router.stateService.go('infosystems-calculator', {
          customer: customerUuid,
        })
      }
    />
  );
};
