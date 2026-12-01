import { ArrowCircleUpIcon } from '@phosphor-icons/react';
import classNames from 'classnames';
import { FunctionComponent, useEffect, useState } from 'react';
import { Version, versionRetrieve } from 'waldur-js-client';

import { Tooltip } from 'waldur-ui';

import { getVersionsBehindLabel } from '@/changelog/labels';
import { SecurityAlertBanner } from '@/changelog/SecurityAlertBanner';
import { ChangelogSummary } from '@/changelog/types';
import { ENV } from '@/core/config';
import { format } from '@/core/ErrorMessageFormatter';
import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { BackendHealthStatusIndicator } from '@/navigation/footer/BackendHealthStatusIndicator';
import { PAGE_CONTAINER_CLASSNAME } from '@/navigation/pageContainer';
import { LayoutSlot } from '@/navigation/slots';
import { useNotify } from '@/store/notify';
import { useUser } from '@/workspace/hooks';

import { DisclaimerArea } from './DisclaimerArea';
import { FooterLinks } from './FooterLinks';

const ChangelogSummaryDialog = lazyComponent(() =>
  import('@/changelog/ChangelogSummaryDialog').then((module) => ({
    default: module.ChangelogSummaryDialog,
  })),
);

const UpgradeNotificationDialog = lazyComponent(() =>
  import('./UpgradeNotificationDialog').then((module) => ({
    default: module.UpgradeNotificationDialog,
  })),
);

const isNonReleaseBuild = (buildId: string) =>
  buildId === 'develop' || buildId === 'latest';

// Colour tokens (packages/design-tokens) as text colours; the icon inherits
// them through currentColor.
const getBadgeColorClass = (summary?: ChangelogSummary) => {
  if (
    summary?.security_alert?.max_urgency === 'critical' ||
    summary?.has_breaking_changes
  )
    return 'text-danger';
  if (summary?.security_alert?.max_urgency === 'high') return 'text-warning';
  return 'text-success';
};

export const AppFooter: FunctionComponent = () => {
  const { showError } = useNotify();

  const { openDialog } = useModal();

  const user = useUser();

  const isUserStaffOrSupport = user?.is_staff || user?.is_support;
  const [versionInfo, setVersionInfo] = useState<Version>(null);

  useEffect(() => {
    const checkVersion = async () => {
      if (isUserStaffOrSupport && !isNonReleaseBuild(ENV.buildId)) {
        try {
          const response = await versionRetrieve();
          setVersionInfo(response.data);
        } catch (error) {
          // API can return html error in case of 404 which is not handled by ErrorMessageFormatter
          if (typeof error === 'string' && error.includes('<!doctype html>')) {
            showError(translate('Version check endpoint is not available.'));
          } else {
            const errorMessage = format(error);
            showError(
              translate('Unable to check version update: {error}', {
                error: errorMessage,
              }),
            );
          }
        }
      }
    };
    checkVersion();
  }, [isUserStaffOrSupport]);

  // The backend serializes changelog_summary as a plain DictField, so the
  // schema (and the SDK) only know it as a free-form object.
  const summary = versionInfo?.changelog_summary as unknown as
    ChangelogSummary | undefined;
  const securityAlert = summary?.security_alert;
  // The changelog summary is computed for the backend's version, which is the
  // one to show and compare against - not the frontend build.
  const backendVersion = versionInfo?.version;

  const showUpgradeAvailable =
    versionInfo?.latest_version &&
    backendVersion !== versionInfo.latest_version &&
    !isNonReleaseBuild(ENV.buildId);
  const badgeColorClass = getBadgeColorClass(summary);

  const openUpgradeDialog = () => {
    if (summary) {
      openDialog(ChangelogSummaryDialog, {
        resolve: {
          summary,
          currentVersion: backendVersion,
          latestVersion: versionInfo.latest_version,
        },
      });
    } else {
      openDialog(UpgradeNotificationDialog, {
        resolve: { version: versionInfo.latest_version },
      });
    }
  };

  const badgeLabel = summary
    ? getVersionsBehindLabel(summary.versions_behind)
    : translate('Update available');

  return (
    <div
      // The waldur-integration-testing suite selects the footer by this
      // (docs/e2e-locators.md).
      data-testid="app-footer"
      data-slot="app-footer"
      // Room for the floating feedback button above the footer.
      className="flex flex-col bg-primary border-t border-t-secondary print:hidden [body[data-feedback-launcher]_&]:mt-16"
    >
      {/* The security alert shows at the top of the page, with the
          announcements. */}
      {securityAlert && (
        <LayoutSlot name="announcements">
          <SecurityAlertBanner
            alert={securityAlert}
            currentVersion={backendVersion}
          />
        </LayoutSlot>
      )}
      <div className="py-3 flex lg:flex-col">
        <div
          className={classNames(
            PAGE_CONTAINER_CLASSNAME,
            'flex flex-col md:flex-row items-center justify-between text-sm',
          )}
        >
          <div className="text-primary font-medium order-2 md:order-1 [&_svg]:-mt-0.75">
            {user && (
              <>
                {translate('Version')}: {ENV.buildId}
              </>
            )}
            <BackendHealthStatusIndicator />
            {showUpgradeAvailable && (
              <Tooltip label={badgeLabel}>
                <button
                  type="button"
                  aria-label={badgeLabel}
                  onClick={openUpgradeDialog}
                  className={`ms-2 inline-flex cursor-pointer border-0 bg-transparent p-0 align-middle ${badgeColorClass}`}
                >
                  <ArrowCircleUpIcon size={20} weight="bold" />
                </button>
              </Tooltip>
            )}
          </div>
          <FooterLinks />
        </div>
      </div>
      <DisclaimerArea />
    </div>
  );
};
