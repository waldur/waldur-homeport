import { QuestionIcon } from '@phosphor-icons/react';
import { FC, lazy, Suspense } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { BaseButton, LoadingSpinner } from 'waldur-ui';
import { useModal } from 'waldur-ui';

import type { AnalysisData } from './availability';

const LazyHowItWorksDialog = lazy(() =>
  import('./AvailabilityHowItWorksDialog').then((m) => ({
    default: m.AvailabilityHowItWorksDialog,
  })),
);

// Loaded on first use; the dialog shows a spinner until its code arrives.
const AvailabilityHowItWorksDialog: FC<any> = (props) => (
  <Suspense fallback={<LoadingSpinner />}>
    <LazyHowItWorksDialog {...props} />
  </Suspense>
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
      size="lg"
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
