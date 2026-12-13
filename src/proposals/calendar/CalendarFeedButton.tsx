import { CalendarDotsIcon } from '@phosphor-icons/react';
import { FC } from 'react';

import { BaseButton } from 'waldur-ui';

import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';

const CalendarFeedDialog = lazyComponent(() =>
  import('./CalendarFeedDialog').then((module) => ({
    default: module.CalendarFeedDialog,
  })),
);

/** Opens the person's calendar feed: one per person, across their calls. */
export const CalendarFeedButton: FC = () => {
  const { openDialog } = useModal();
  return (
    <BaseButton
      size="sm"
      variant="tertiary"
      label={translate('Calendar feed')}
      iconNode={<CalendarDotsIcon weight="bold" />}
      onClick={() => openDialog(CalendarFeedDialog, { size: 'lg' })}
    />
  );
};
