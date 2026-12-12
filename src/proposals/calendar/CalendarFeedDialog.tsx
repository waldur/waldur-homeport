import { useQuery } from '@tanstack/react-query';
import { FC, useState } from 'react';
import {
  CalendarFeedCreated,
  proposalCalendarFeedCreate,
  proposalCalendarFeedRetrieve,
  proposalCalendarFeedRevoke,
} from 'waldur-js-client';

import {
  AlertItem,
  BaseButton,
  CopyButton,
  FormText,
  Input,
  PropertyItem,
  PropertyList,
} from 'waldur-ui';

import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { propVal } from '@/property/propertyFields';

export const CALENDAR_FEED_KEY = ['calendar-feed'];

/** The link, shown the once it is made: only its hash is kept. */
const NewLink: FC<{ created: CalendarFeedCreated }> = ({ created }) => (
  <div className="flex flex-col gap-3" data-testid="calendar-feed-link">
    <AlertItem
      variant="warning"
      title={translate('Copy the link now')}
      body={translate(
        'It is shown only this once. Anyone who has it sees the dates of your calls, so keep it to yourself.',
      )}
    />
    <div className="flex items-center gap-2">
      <Input
        readOnly
        value={created.url}
        aria-label={translate('Calendar link')}
        onFocus={(event) => event.target.select()}
      />
      <CopyButton
        value={created.url}
        label={translate('Copy link')}
        copiedLabel={translate('Copied')}
      />
    </div>
    <FormText as="p">
      {translate(
        'In your calendar app, add a calendar from a URL (subscribe) and paste the link. The app reads it again every few hours.',
      )}
    </FormText>
  </div>
);

export const CalendarFeedDialog: FC = () => {
  const [created, setCreated] = useState<CalendarFeedCreated | null>(null);
  const {
    data: feed,
    error,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: CALENDAR_FEED_KEY,
    queryFn: () => proposalCalendarFeedRetrieve().then((r) => r.data),
  });

  const showCreated = async (data: CalendarFeedCreated) => {
    setCreated(data);
    await refetch();
  };
  const makeLink = () => proposalCalendarFeedCreate().then((r) => r.data);
  const { mutate: create, isPending: creating } = useManagedMutation({
    mutationFn: makeLink,
    errorMessage: translate('Unable to make a calendar link.'),
    closeModal: false,
    onSuccess: showCreated,
  });
  const { mutate: replace, isPending: replacing } = useManagedMutation({
    mutationFn: makeLink,
    confirmation: {
      title: translate('Replace the link?'),
      body: translate(
        'The link you have now stops working. Calendar apps subscribed to it need the new one.',
      ),
    },
    errorMessage: translate('Unable to make a calendar link.'),
    closeModal: false,
    onSuccess: showCreated,
  });

  const { mutate: revoke, isPending: revoking } = useManagedMutation({
    mutationFn: () => proposalCalendarFeedRevoke(),
    confirmation: {
      title: translate('Revoke the link?'),
      body: translate(
        'Calendar apps subscribed to it stop receiving your calls’ dates.',
      ),
    },
    successMessage: translate('The calendar link has been revoked.'),
    errorMessage: translate('Unable to revoke the calendar link.'),
    closeModal: false,
    onSuccess: async () => {
      setCreated(null);
      await refetch();
    },
  });

  const busy = creating || replacing || revoking;

  return (
    <ModalDialog
      title={translate('Calendar feed')}
      subtitle={translate(
        'Your deadlines, panel meetings, cut-offs and decision dates, in the calendar app you use: for the calls you manage, and the steps you take part in elsewhere. Nothing of any proposal.',
      )}
      footer={<CloseDialogButton label={translate('Done')} />}
    >
      <div className="flex flex-col gap-4">
        {/* Outside the loading and error states: the link is shown once,
            and a failed reload after making it must not take it away. */}
        {created ? <NewLink created={created} /> : null}
        {isLoading ? (
          <LoadingSpinner />
        ) : error ? (
          <LoadingErred loadData={refetch} />
        ) : (
          <>
            {feed?.active ? (
              <PropertyList variant="summary">
                <PropertyItem
                  label={translate('Link made')}
                  value={propVal.date(feed.created, { precision: 'datetime' })}
                />
                <PropertyItem
                  label={translate('Last read by a calendar app')}
                  value={propVal.date(feed.last_used_at, {
                    precision: 'datetime',
                  })}
                />
              </PropertyList>
            ) : !created ? (
              <FormText as="p">
                {translate('You have no calendar link.')}
              </FormText>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <BaseButton
                variant={feed?.active ? 'tertiary' : 'primary'}
                label={
                  feed?.active
                    ? translate('Replace link')
                    : translate('Make a link')
                }
                // Replacing asks first; making the first link does not.
                onClick={() =>
                  feed?.active ? replace(undefined) : create(undefined)
                }
                disabled={busy}
                disabledReason={translate(
                  'Waiting for the last change to finish.',
                )}
              />
              {feed?.active ? (
                <BaseButton
                  variant="danger"
                  label={translate('Revoke')}
                  onClick={() => revoke(undefined)}
                  disabled={busy}
                  disabledReason={translate(
                    'Waiting for the last change to finish.',
                  )}
                />
              ) : null}
            </div>
          </>
        )}
      </div>
    </ModalDialog>
  );
};
