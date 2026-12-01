import { ExplainerButton } from 'waldur-ui';

import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';

const ArrowHowItWorksDialog = lazyComponent(() =>
  import('./ArrowHowItWorksDialog').then((m) => ({
    default: m.ArrowHowItWorksDialog,
  })),
);

export const ArrowHowItWorksButton = () => {
  const { openDialog } = useModal();
  return (
    <ExplainerButton
      onClick={() =>
        openDialog(ArrowHowItWorksDialog, {
          size: 'xl',
        })
      }
      label={translate('How it works')}
      size="lg"
    />
  );
};
