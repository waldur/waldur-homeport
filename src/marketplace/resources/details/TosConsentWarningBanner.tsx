import { FC, useState } from 'react';
import { useDispatch } from 'react-redux';
import {
  marketplaceOfferingTermsOfServiceList,
  OfferingState,
} from 'waldur-js-client';

import { BaseButton } from 'waldur-ui';

import { isStateVisible } from '@/core/stateVisibility';
import { translate } from '@/i18n';
import { TosViewDialog } from '@/marketplace/offerings/update/tos/shared/TosViewDialog';
import { useModal } from '@/modal/actions';
import { router } from '@/router';
import { useNotify } from '@/store/notify';
import { setFilterQuery } from '@/table/actions';
import {
  USER_TOS_MANAGEMENT_STATE,
  USER_TOS_MANAGEMENT_TABLE_ID,
} from '@/user/constants';

import { ResourceWarningBar } from './ResourceWarningBar';

interface TosConsentWarningBannerProps {
  offering: {
    uuid?: string;
    name?: string;
    state?: OfferingState;
  };
  // The resource's user_requires_reconsent. The server decides, on the rule
  // of the dashboard prompt: consent is enforced, the user is on the
  // resource's project team, the offering's access waits on consent (it
  // creates accounts only after consent, or it is remote and pushes only
  // users who consented), and the user has not accepted its current terms,
  // also while a re-consent grace period runs. Organization roles, the
  // provider, staff and support are never asked.
  requiresConsent?: boolean;
  refetch?: () => void;
}

export const TosConsentWarningBanner: FC<TosConsentWarningBannerProps> = ({
  offering,
  requiresConsent,
  refetch,
}) => {
  const dispatch = useDispatch();
  const { openDialog } = useModal();
  const { showError, showErrorResponse } = useNotify();
  const [opening, setOpening] = useState(false);
  // The profile page and the dashboard widget stay behind
  // marketplace.display_user_tos, which is off unless a deployment turns it
  // on. The banner is not behind that flag, so its button must not send the
  // user to the feature-disabled page.
  const tosPageVisible = isStateVisible(USER_TOS_MANAGEMENT_STATE);

  const openTerms = async () => {
    if (!offering.uuid) return;
    setOpening(true);
    try {
      const response = await marketplaceOfferingTermsOfServiceList({
        query: { offering_uuid: offering.uuid, is_active: true },
      });
      const tos = response.data?.[0];
      if (!tos) {
        showError(
          translate('No active Terms of Service found for this offering.'),
        );
        return;
      }
      openDialog(TosViewDialog, {
        resolve: { tos, offering, refetch },
        size: 'lg',
      });
    } catch (error) {
      showErrorResponse(
        error,
        translate('Unable to load the Terms of Service.'),
      );
    } finally {
      setOpening(false);
    }
  };

  const handleReview = () => {
    if (!tosPageVisible) {
      openTerms();
      return;
    }
    router.stateService.go(USER_TOS_MANAGEMENT_STATE).then(() => {
      setTimeout(() => {
        dispatch(setFilterQuery(USER_TOS_MANAGEMENT_TABLE_ID, offering.name));
      }, 100);
    });
  };

  if (!requiresConsent) {
    return null;
  }

  return (
    <ResourceWarningBar
      className={offering.state === 'Unavailable' ? 'disabled-view' : undefined}
      actions={
        <BaseButton
          variant="warning"
          size="sm"
          className="text-orange-600 dark:text-orange-400 px-3 py-1.5 ms-2.5"
          pending={opening}
          onClick={handleReview}
          label={
            tosPageVisible
              ? translate('Review in profile')
              : translate('Review terms')
          }
        />
      }
    >
      <p className="mb-0">
        <strong>{translate('Terms of Service not accepted.')}</strong>{' '}
        <span>
          {translate(
            "Accept the Terms of Service of this resource's offering to get or keep access to it.",
          )}
        </span>
      </p>
    </ResourceWarningBar>
  );
};
