import { QuestionIcon } from '@phosphor-icons/react';
import { FC } from 'react';

import { BaseButton } from 'waldur-ui';

import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';

import type { AnalysisData } from './availability';

const AvailabilityHowItWorksDialog = lazyComponent(() =>
  import('./AvailabilityHowItWorksDialog').then((m) => ({
    default: m.AvailabilityHowItWorksDialog,
  })),
);

const useOpenHowItWorks = (analysis: AnalysisData) => {
  const { openDialog } = useModal();
  return () =>
    openDialog(AvailabilityHowItWorksDialog, {
      size: 'xl',
      resolve: { analysis },
    });
};

/** How the resilience figures are worked out, with this infosystem's numbers. */
export const HowItWorksButton: FC<{ analysis: AnalysisData }> = ({
  analysis,
}) => {
  const open = useOpenHowItWorks(analysis);
  return (
    <BaseButton
      onClick={open}
      label={translate('How it works')}
      iconNode={<QuestionIcon weight="bold" />}
      variant="tertiary"
    />
  );
};

/** The same dialog, from the Availability tile's footer. */
export const HowItWorksLink: FC<{ analysis: AnalysisData }> = ({
  analysis,
}) => {
  const open = useOpenHowItWorks(analysis);
  return (
    <BaseButton
      onClick={open}
      label={translate('How is this calculated?')}
      variant="text-primary"
      size="sm"
      className="px-0"
    />
  );
};
