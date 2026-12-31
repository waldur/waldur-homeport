import { useCurrentStateAndParams } from '@uirouter/react';
import { createContext, FC, useContext, useMemo, useState } from 'react';

import { MailCustomisePane } from 'waldur-proposals/src/notifications/MailCustomisePane';
import { AlertItem, IBreadcrumbItem, useBreadcrumbs } from 'waldur-ui';

import { Link } from '@/core/Link';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { Panel } from '@/core/Panel';
import { AccessDeniedPage } from '@/error/AccessDeniedPage';
import { InvalidRoutePage } from '@/error/InvalidRoutePage';
import { translate } from '@/i18n';
import { NoResult } from '@/navigation/header/search/NoResult';
import { useTitle } from '@/navigation/title';
import { Call } from '@/proposals/types';
import { useCallBreadcrumbItems } from '@/proposals/utils';
import { CALL_VALIDATION_STATE } from '@/proposals/workflow-check/WorkflowCheckPanel';
import { useUser } from '@/workspace/hooks';

import { canEditMailOf } from './canEditMail';
import { previewErrorText } from './errors';
import { mailTargetFromParams, mailTitle } from './mailPage';
import { PortalWordingLink } from './PortalWordingLink';
import { MailTarget, useCallForMail, useMailPreview } from './queries';

interface MailPageContextValue {
  call: Call;
  target: MailTarget;
  preview: ReturnType<typeof useMailPreview>;
}

const MailPageContext = createContext<MailPageContextValue>(null);

const WordingTab: FC = () => {
  const { call, target, preview } = useContext(MailPageContext);
  const [footer, setFooter] = useState<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<HTMLSpanElement | null>(null);
  return (
    <Panel
      cardBordered
      title={translate('Wording')}
      // Where the wording comes from, as the block's description; Save and
      // its companions in the block's header.
      subtitle={<span ref={setStatus} />}
      subtitleClassName="font-normal"
      actions={
        <div ref={setFooter} className="flex flex-wrap items-center gap-1.5" />
      }
    >
      {preview.data ? (
        <MailCustomisePane
          callUuid={call.uuid}
          mailKey={preview.data.key}
          target={target}
          footerSlot={footer}
          statusSlot={status}
          // As from the step's own notifications: the step alone, not the
          // mail of every other step too.
          defaultScope={target.step ? 'step' : 'call'}
          portalWordingLink={<PortalWordingLink />}
        />
      ) : preview.isLoading ? (
        <LoadingSpinner />
      ) : !target.step && !target.mailType ? (
        // Opened with no mail named: point to where mails are picked.
        <NoResult
          title={translate('No mail selected')}
          message={translate("Pick a mail on the call's Notifications tab.")}
          actions={
            <Link
              state={CALL_VALIDATION_STATE}
              params={{ call_uuid: call.uuid, tab: 'notifications' }}
              buttonVariant="tertiary"
              label={translate('Open notifications')}
            />
          }
        />
      ) : (
        <AlertItem variant="warning" title={previewErrorText(preview.error)} />
      )}
    </Panel>
  );
};

/**
 * The call's crumbs, then its notifications and this mail: as on the call's
 * other drill-down pages, the crumbs lead back, with no back button.
 */
const useMailBreadcrumbItems = (call: Call) => {
  const callItems = useCallBreadcrumbItems(call);
  return useMemo<IBreadcrumbItem[]>(
    () => [
      // Organisations and the organisation; no 'Calls for proposals' crumb,
      // as on the proposal pages, so the trail fits without folding.
      ...callItems.slice(0, 2),
      {
        key: 'call',
        text: call.name,
        to: CALL_VALIDATION_STATE,
        params: { call_uuid: call.uuid },
        maxLength: 28,
        ellipsis: 'xl',
      },
      {
        key: 'notifications',
        text: translate('Notifications'),
        to: CALL_VALIDATION_STATE,
        params: { call_uuid: call.uuid, tab: 'notifications' },
      },
      // Short: the page's title names the mail in full.
      { key: 'mail', text: translate('Mail'), active: true },
    ],
    [callItems, call],
  );
};

const Body: FC<{ call: Call; target: MailTarget }> = ({ call, target }) => {
  const preview = useMailPreview(call.uuid, target);
  const title = mailTitle(target, preview.data?.label);
  useBreadcrumbs(useMailBreadcrumbItems(call));
  useTitle(title);
  const context = useMemo(
    () => ({ call, target, preview }),
    [call, target, preview],
  );

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="mb-0 text-2xl">{title}</h1>
        {target.step && (
          // A step's mail is changed in the step's notifications, its rules
          // with it; an older link still words it here.
          <p className="text-quaternary text-sm mt-1.5 mb-0">
            {translate(
              "The rules of a step's mail are changed from the step's Notifications action, on the call's workflow steps.",
            )}
          </p>
        )}
      </div>
      <MailPageContext.Provider value={context}>
        <WordingTab />
      </MailPageContext.Provider>
    </div>
  );
};

/** One mail of a call: the call's wording of it. */
export const CallMailPage: FC = () => {
  const { params } = useCurrentStateAndParams();
  const user = useUser();
  const target = useMemo(() => mailTargetFromParams(params), [params]);
  // The call the mail dialog reads too, so it is fetched once.
  const { data: call, isLoading, error } = useCallForMail(params.call_uuid);

  return isLoading ? (
    <LoadingSpinner />
  ) : error ? (
    <h3>{translate('Unable to load call details.')}</h3>
  ) : call ? (
    canEditMailOf(user, call) ? (
      <Body call={call as Call} target={target} />
    ) : (
      <AccessDeniedPage />
    )
  ) : (
    <InvalidRoutePage />
  );
};
