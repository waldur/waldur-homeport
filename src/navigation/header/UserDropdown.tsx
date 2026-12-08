import { forwardRef, FunctionComponent } from 'react';

import { Avatar, Badge, LanguageMenu, Menu, MenuDisclosure } from 'waldur-ui';

import { ENV } from '@/core/config';
import { ImagePlaceholder } from '@/core/ImagePlaceholder';
import { Link } from '@/core/Link';
import { SendFeedbackMenuItem } from '@/feedback/widget/SendFeedbackMenuItem';
import { translate } from '@/i18n';
import { useLanguageSelector } from '@/i18n/useLanguageSelector';
import { NavMenuLink } from '@/navigation/NavMenu';
import { ThemeSwitcher } from '@/theme/ThemeSwitcher';
import { useUser } from '@/workspace/hooks';

import { LogoutMenuItem } from './LogoutMenuItem';
import { UserDropdownMenuItems } from './UserDropdownMenuItems';
import { UserIpAddress } from './UserIpAddress';
import { WebShellMenuItem } from './WebShellMenuItem';

/**
 * forwardRef so this composes under MenuDisclosure.Trigger's `asChild` —
 * see ActionsDropdown.tsx's TableDropdownToggle for the general requirement.
 */
const UserMenuToggle = forwardRef<HTMLButtonElement>((props, ref) => {
  const user = useUser();
  return (
    // Not a BaseButton: the trigger's content is an avatar image plus a
    // two-line name/role block (and a conditional Staff badge), none of
    // which fits BaseButton's single iconNode + label slots. Reset is
    // applied directly via inline Tailwind classes.
    <button
      ref={ref}
      type="button"
      className="cursor-pointer border-0 bg-transparent flex items-center gap-[0.924rem] py-[0.5rem] px-[0.5rem]"
      aria-label={translate('User menu')}
      {...props}
    >
      <div className="relative flex shrink-0 cursor-pointer items-center justify-center">
        {!user ? (
          <ImagePlaceholder width="40px" height="40px" circle />
        ) : (
          <Avatar src={user.image} name={user.full_name} size={40} />
        )}
      </div>
      <div className="hidden md:flex flex-col items-start justify-center">
        {!user?.is_staff && (
          <span className="text-quaternary text-xs leading-none mb-[0.5rem]">
            {translate('Hello')}
          </span>
        )}
        <span className="text-primary text-base font-medium leading-none">
          {user ? user.first_name : translate('Guest')}
        </span>
        {user?.is_staff && (
          <Badge
            variant="purple"
            size="sm"
            shape="pill"
            tone="outline"
            className="items-end mt-[0.25rem]"
          >
            {translate('Staff')}
          </Badge>
        )}
      </div>
    </button>
  );
});
UserMenuToggle.displayName = 'UserMenuToggle';

/** The user menu's header: the avatar, the name and the email. */
const UserMenuHeader = ({ user }: { user: ReturnType<typeof useUser> }) => (
  <>
    <div className="me-[1.25rem] shrink-0">
      {!user ? (
        <ImagePlaceholder width="40px" height="40px" circle />
      ) : (
        <Avatar src={user.image} name={user.full_name} size={40} />
      )}
    </div>
    <div className="flex flex-col">
      <div className="font-semibold flex items-center text-base">
        {user ? user.full_name : translate('Guest')}
      </div>
      {user ? (
        <span className="font-medium text-brand-secondary text-xs">
          {user.email}
        </span>
      ) : (
        <span className="font-medium text-quaternary text-xs">
          {translate('Not signed in')}
        </span>
      )}
    </div>
  </>
);

/**
 * The user menu: a list of links (the profile pages, Log out, Sign in for
 * guests) and a few buttons (language, dark theme, copy the IP address), so
 * a disclosure the keyboard Tabs through, not an application menu. The
 * token is on the API token page.
 */
export const UserDropdownMenu: FunctionComponent = () => {
  const user = useUser();
  const { currentLanguage, languageChoices, setLanguage } =
    useLanguageSelector();
  return (
    <MenuDisclosure>
      <MenuDisclosure.Trigger asChild>
        <UserMenuToggle />
      </MenuDisclosure.Trigger>
      <MenuDisclosure.Content
        align="end"
        className="font-medium py-[0.924rem] text-sm w-[275px]"
      >
        {/* The header: a row that links to the profile, so the keyboard
            reaches it like any other row. */}
        {user ? (
          <Menu.Item asChild className="px-[16.25px] py-[8px]">
            <Link state="profile.details">
              <UserMenuHeader user={user} />
            </Link>
          </Menu.Item>
        ) : (
          <div className="flex items-center px-[16.25px] py-[8px]">
            <UserMenuHeader user={user} />
          </div>
        )}

        {user ? (
          <UserDropdownMenuItems />
        ) : (
          <NavMenuLink state="login" label={translate('Sign in')} />
        )}

        <Menu.Separator />

        {currentLanguage && (
          <LanguageMenu
            currentLanguage={currentLanguage}
            languageChoices={languageChoices}
            onLanguageChange={setLanguage}
          />
        )}

        <SendFeedbackMenuItem />

        <WebShellMenuItem />

        {user && <LogoutMenuItem />}

        {!ENV.plugins.WALDUR_CORE.DISABLE_DARK_THEME && (
          <>
            <Menu.Separator />
            <ThemeSwitcher />
          </>
        )}

        {/* Not with the token on the API token page: that page is hidden
            when the token is concealed, and the IP address is no secret. */}
        {user && (
          <>
            <Menu.Separator />
            <UserIpAddress ip={user.ip_address} />
          </>
        )}
      </MenuDisclosure.Content>
    </MenuDisclosure>
  );
};
