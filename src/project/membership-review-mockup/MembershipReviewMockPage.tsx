import { FC, useMemo, useState } from 'react';

import {
  AlertItem,
  Badge,
  BaseButton,
  NativeSelect,
  NoResult,
  PropertyCard,
  SegmentedControl,
  Tabs,
} from 'waldur-ui';

import { formatDate } from '@/core/dateUtils';
import { translate } from '@/i18n';
import { LayoutWarningBar } from '@/navigation/LayoutWarningBar';
import { LayoutSlot } from '@/navigation/slots';
import { SimpleTable } from '@/table/SimpleTable';

import { MembershipReviewHistoryMock } from './MembershipReviewHistoryMock';
import { MembershipReviewPanel } from './MembershipReviewPanel';
import { MembershipReviewQuestionsMock } from './MembershipReviewQuestionsMock';
import { ProjectMembershipReviewSettingsMock } from './MembershipReviewSettingsMock';
import {
  buildMembers,
  DUE_REVIEWS,
  MockDueReview,
  REVIEW_DATES,
  ReviewState,
} from './mockData';

const STATE_OPTIONS = () => [
  { value: 'not_due', label: translate('Not due') },
  { value: 'due', label: translate('Due') },
  { value: 'overdue', label: translate('Overdue') },
  {
    value: 'completed_by_other',
    label: translate('Completed by a co-manager'),
  },
];

/** The bar on every page of the project while a review waits for this user. */
const ReviewDueBar: FC<{ state: ReviewState }> = ({ state }) =>
  state === 'due' || state === 'overdue' ? (
    <LayoutSlot name="announcements">
      <LayoutWarningBar
        variant={state === 'overdue' ? 'danger' : 'warning'}
        title={
          state === 'overdue'
            ? `${translate('Membership review overdue')}:`
            : `${translate('Membership review due')}:`
        }
        actions={
          <BaseButton
            size="sm"
            variant="secondary"
            label={translate('Start review')}
          />
        }
      >
        {state === 'overdue'
          ? translate(
              'Due since {date}. The organization’s owners can now see that it is overdue.',
              { date: formatDate(REVIEW_DATES.overdueSince) },
            )
          : translate('Confirm who still belongs to this project by {date}.', {
              date: formatDate(REVIEW_DATES.due),
            })}
      </LayoutWarningBar>
    </LayoutSlot>
  ) : null;

const ReviewTab: FC<{ state: ReviewState }> = ({ state }) => {
  const [count, setCount] = useState(30);
  const members = useMemo(() => buildMembers(count), [count]);

  if (state === 'not_due') {
    return (
      <NoResult
        noAction
        title={translate('No membership review due')}
        message={translate(
          'Last completed on {last}. The next review opens on {next}.',
          {
            last: formatDate(REVIEW_DATES.lastCompleted),
            next: formatDate(REVIEW_DATES.due),
          },
        )}
      />
    );
  }

  return (
    <>
      {state === 'completed_by_other' && (
        <AlertItem
          variant="info"
          className="mb-4"
          title={translate('Petra Principal completed this review just now')}
          body={translate(
            'Your choices were not saved. Nothing more is needed from you until the next review on {next}.',
            { next: formatDate(REVIEW_DATES.due) },
          )}
        />
      )}
      <div className="mb-4 flex items-center gap-3">
        <span className="text-sm text-tertiary">{translate('Team size')}</span>
        <SegmentedControl
          size="sm"
          aria-label={translate('Team size')}
          options={[
            { value: '3', label: '3' },
            { value: '30', label: '30' },
            { value: '200', label: '200' },
          ]}
          value={String(count)}
          onValueChange={(value) => setCount(Number(value))}
        />
      </div>
      <MembershipReviewPanel
        key={count}
        members={members}
        completedByOther={state === 'completed_by_other'}
      />
    </>
  );
};

const BeingAskedTab: FC = () => (
  <div className="flex flex-col gap-4">
    <PropertyCard
      bordered
      title={translate('Pending tasks')}
      description={translate(
        'The reviewer finds every due review here, without opening any project. An overdue one also appears here for the organization’s owners after a month.',
      )}
    >
      <SimpleTable<MockDueReview>
        rows={DUE_REVIEWS.slice(0, 4)}
        columns={[
          {
            title: translate('Membership review'),
            render: ({ row }) => (
              <span className="text-primary">{row.project}</span>
            ),
          },
          {
            title: translate('Due'),
            render: ({ row }) => (
              <span className="flex items-center gap-2">
                {formatDate(row.due)}
                {row.overdue && (
                  <Badge variant="danger" shape="pill">
                    {translate('Overdue')}
                  </Badge>
                )}
              </span>
            ),
          },
          {
            title: translate('Members'),
            render: ({ row }) => <>{row.members}</>,
          },
        ]}
      />
    </PropertyCard>
    <PropertyCard
      bordered
      title={translate('On the project')}
      description={translate(
        'While a review is due, a bar sits at the top of every page of the project, as it does now on this page when the state above is Due or Overdue. It replaces the pop-up: it does not block the page, and it stays until the review is done.',
      )}
    />
    <PropertyCard
      bordered
      title={translate('By email, only where the organization switched it on')}
      description={translate(
        'Subject: Membership review due for Glacier melt models. Body: the due date, the number of members, and a link to the review. A second email goes out when it is overdue.',
      )}
    />
  </div>
);

export const MembershipReviewMockPage: FC = () => {
  const [state, setState] = useState<ReviewState>('due');

  return (
    <>
      <ReviewDueBar state={state} />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Badge variant="warning" shape="pill">
          {translate('Sample data')}
        </Badge>
        <span className="text-sm text-tertiary">{translate('State')}</span>
        <NativeSelect
          size="sm"
          fit
          aria-label={translate('State')}
          value={state}
          onChange={(event) => setState(event.target.value as ReviewState)}
        >
          {STATE_OPTIONS().map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </NativeSelect>
      </div>
      <Tabs
        defaultValue="review"
        items={[
          {
            value: 'review',
            title: translate('Review'),
            content: <ReviewTab state={state} />,
          },
          {
            value: 'asked',
            title: translate('Being asked'),
            content: <BeingAskedTab />,
          },
          {
            value: 'history',
            title: translate('History'),
            content: <MembershipReviewHistoryMock />,
          },
          {
            value: 'settings',
            title: translate('Project setting'),
            content: <ProjectMembershipReviewSettingsMock />,
          },
          {
            value: 'questions',
            title: translate('Open questions'),
            content: <MembershipReviewQuestionsMock />,
          },
        ]}
        panelsClassName="pt-5"
      />
    </>
  );
};
