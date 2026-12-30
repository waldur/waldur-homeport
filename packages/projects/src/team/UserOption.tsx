import { KeyIcon, ProhibitIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { OptionProps } from 'react-select';
import { translate } from 'waldur-i18n-runtime';
import { Avatar, SelectOption, Tooltip } from 'waldur-ui';

type UserOptionProps = OptionProps<{
  full_name: string;
  email: string;
  is_active: boolean;
  registration_method: string;
  username: string;
  image?: string;
}>;

/** A person in a search for users: their name, username and email, and whether
 * the account is inactive. */
export const UserOption: FC<UserOptionProps> = (props) => (
  <SelectOption {...props}>
    <div className="flex items-center gap-2.5">
      {props.data.image ? (
        <Avatar
          src={props.data.image}
          size={32}
          isContain
          fallbackClassName="bg-transparent"
        />
      ) : (
        <div className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-tertiary text-sm font-medium text-quaternary">
          {props.data.full_name[0]}
        </div>
      )}

      <div className="flex-1 flex flex-col">
        <span>
          {props.data.full_name}{' '}
          <span className="text-quaternary">@{props.data.username}</span>
        </span>
        {props.data.email && (
          <small className="text-quaternary">{props.data.email}</small>
        )}
      </div>

      <div className="flex items-center gap-[5px]">
        {props.data.is_active === false && (
          <Tooltip label={translate('Inactive')}>
            <span role="img" aria-label={translate('Inactive')}>
              <ProhibitIcon weight="bold" aria-hidden="true" />
            </span>
          </Tooltip>
        )}
        {props.data.registration_method && (
          <Tooltip label={props.data.registration_method}>
            <span
              role="img"
              aria-label={translate('Registration method: {method}', {
                method: props.data.registration_method,
              })}
            >
              <KeyIcon weight="bold" aria-hidden="true" />
            </span>
          </Tooltip>
        )}
      </div>
    </div>
  </SelectOption>
);
