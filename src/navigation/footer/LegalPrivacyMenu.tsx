import { useAvailableUserAgreements } from '@/about/useAvailableUserAgreements';
import { lazyComponent } from '@/core/lazyComponent';
import { isFeatureVisible } from '@/features/connect';
import { DeploymentFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';

import { FooterDropdown } from './FooterDropdown';
import { FooterDropdownItem, FooterDropdownLink } from './FooterDropdownItems';

const CookieSettingsDialog = lazyComponent(() =>
  import('../cookies/CookieSettingsDialog').then((module) => ({
    default: module.CookieSettingsDialog,
  })),
);

export const LegalPrivacyMenu = () => {
  const { openDialog } = useModal();
  // A link to an agreement nobody has written leads to an empty page.
  const { hasPrivacyPolicy, hasTermsOfService } = useAvailableUserAgreements();

  const showCookieSettings = isFeatureVisible(
    DeploymentFeatures.enable_cookie_notice,
  );

  const openCookieSettings = () => {
    openDialog(CookieSettingsDialog);
  };

  if (!showCookieSettings && !hasPrivacyPolicy && !hasTermsOfService) {
    return null;
  }

  return (
    <FooterDropdown title={translate('Legal & Privacy')}>
      {showCookieSettings && (
        <FooterDropdownItem onSelect={openCookieSettings}>
          {translate('Cookie settings')}
        </FooterDropdownItem>
      )}
      {hasPrivacyPolicy && (
        <FooterDropdownLink
          label={translate('Privacy policy')}
          state="about.privacy"
        />
      )}
      {hasTermsOfService && (
        <FooterDropdownLink
          label={translate('Terms of service')}
          state="about.tos"
        />
      )}
    </FooterDropdown>
  );
};
