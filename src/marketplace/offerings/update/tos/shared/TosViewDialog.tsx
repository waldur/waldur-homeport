import { CheckIcon } from '@phosphor-icons/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { marketplaceUserOfferingConsentsCreate } from 'waldur-js-client';

import { BaseButton } from 'waldur-ui';

import { SafeMarkdown } from '@/core/SafeMarkdown';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { PENDING_TOS_OFFERINGS_QUERY_KEY } from '@/user/constants';

export const TosViewDialog = ({
  resolve: { tos, offering = undefined, refetch = undefined },
}) => {
  const [scrolledToBottom, setScrolledToBottom] = useState(false);
  const tosContentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = tosContentRef.current;
    // No scroll container (no markdown content) or content fits without scroll
    if (!el || el.scrollHeight <= el.clientHeight) {
      setScrolledToBottom(true);
    }
  }, []);

  const handleScroll = useCallback(
    (e: React.UIEvent<HTMLDivElement>) => {
      if (scrolledToBottom) return;
      const el = e.currentTarget;
      if (el.scrollHeight - el.scrollTop - el.clientHeight < 2) {
        setScrolledToBottom(true);
      }
    },
    [scrolledToBottom],
  );

  const acceptTosMutation = useManagedMutation<any, any, void>({
    mutationFn: () =>
      marketplaceUserOfferingConsentsCreate({
        body: { offering: offering.uuid },
      }),
    successMessage: translate(
      'Terms of Service has been accepted successfully.',
    ),
    errorMessage: translate('Unable to accept Terms of Service.'),
    refetch,
    invalidateQueries: [{ queryKey: PENDING_TOS_OFFERINGS_QUERY_KEY }],
  });

  return (
    <ModalDialog
      title={translate('View ToS {version}', { version: tos.version })}
      footer={
        <>
          <CloseDialogButton label={translate('Close')} />
          {offering && refetch && !tos.has_user_consent && (
            <BaseButton
              pending={acceptTosMutation.isPending}
              disabled={!scrolledToBottom}
              disabledReason={
                !scrolledToBottom
                  ? translate(
                      'Please read the Terms of Service before accepting.',
                    )
                  : undefined
              }
              label={translate('Accept')}
              iconNode={<CheckIcon weight="bold" />}
              onClick={() => acceptTosMutation.mutate()}
              variant="primary"
              size="lg"
            />
          )}
        </>
      }
    >
      {tos.terms_of_service && (
        <div className="mb-3">
          <h5 className="mb-2.5">{translate('Terms of service content')}</h5>
          <div
            ref={tosContentRef}
            className="border border-secondary rounded-lg bg-tertiary dark:bg-quaternary p-4 min-h-[300px] max-h-[500px] overflow-y-auto"
            onScroll={handleScroll}
          >
            <SafeMarkdown text={tos.terms_of_service} />
          </div>
        </div>
      )}
      {tos.terms_of_service_link && (
        <div className="mb-2.5">
          <strong>{translate('External link:')}</strong>
          <div className="mt-1.5">
            <a
              href={tos.terms_of_service_link}
              target="_blank"
              rel="noopener noreferrer"
              className="text-brand"
            >
              {tos.terms_of_service_link}
            </a>
          </div>
        </div>
      )}
    </ModalDialog>
  );
};
