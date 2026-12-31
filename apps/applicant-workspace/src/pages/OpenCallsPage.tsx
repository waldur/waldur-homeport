import { useMemo } from 'react';
import { createFetcher } from 'waldur-api-client';
import { translate } from 'waldur-i18n-runtime';
import { PublicCall, proposalPublicCallsList } from 'waldur-js-client';
import { Page, PageHeader } from 'waldur-layout';
import { CallCard } from 'waldur-proposals';
import { Table, useTable } from 'waldur-table';
import { AppLink, buttonVariants } from 'waldur-ui';

import { callUrl } from '../links';
import { StartProposalButton } from '../StartProposalButton';

const fetchCalls = createFetcher(proposalPublicCallsList);

const OpenCallCard = ({ row: call }: { row: PublicCall }) => (
  <CallCard
    call={call}
    onOpen={() => window.location.assign(callUrl(call.uuid))}
    actions={
      <>
        <StartProposalButton call={call} />
        <AppLink
          to={callUrl(call.uuid)}
          className={buttonVariants({ variant: 'text-primary', size: 'sm' })}
        >
          {translate('Details')}
        </AppLink>
      </>
    }
  />
);

/** The calls with a round open for proposals, or opening later. */
export const OpenCallsPage = () => {
  const filter = useMemo(() => ({ has_active_round: true }), []);
  const tableProps = useTable({
    table: 'applicant-open-calls',
    fetchData: fetchCalls,
    filter,
    queryField: 'name',
  });
  return (
    <Page>
      <PageHeader
        title={translate('Open calls')}
        description={translate('Pick a call and start a proposal in it.')}
      />
      <Table<PublicCall>
        {...tableProps}
        columns={[]}
        initialMode="grid"
        gridItem={OpenCallCard}
        // A card holds its cut-off and two actions in one line: no narrower.
        gridClassName="xl:grid-cols-2"
        hoverShadow={{ grid: false }}
        // The page header names the list; the bar holds the search.
        hideTitle
        hasQuery
        verboseName={translate('Open calls')}
        emptyMessage={translate('No call is open for proposals now.')}
      />
    </Page>
  );
};
