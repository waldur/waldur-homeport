import { ArrowSquareOutIcon, CopyIcon } from '@phosphor-icons/react';
import { FC, useMemo } from 'react';

import { BaseButton, ButtonCaret, Menu, Tooltip } from 'waldur-ui';

import { translate } from '@/i18n';
import { useNotify } from '@/store/notify';
import { ActionsMenu } from '@/table/ActionsDropdown';

import {
  endpointHref,
  getResourceAccessEndpoints,
  getUnlinkedEndpointReason,
  isSshFormat,
} from './utils';

interface Endpoint {
  name?: string;
  url?: string;
}
interface ResourceAccessButtonProps {
  resource: {
    endpoints?: Endpoint[];
    username?: string;
  };
  offering: {
    endpoints?: Endpoint[];
  };
}

export const ResourceAccessButton: FC<ResourceAccessButtonProps> = ({
  resource,
  offering,
}) => {
  const { showSuccess } = useNotify();

  const extendURLWithUsername = (url) => {
    const [protocol, restUrl] = url.split('://');
    const [hostname, port] = restUrl.split(':');
    return `${protocol}://${resource.username}${resource.username ? '@' : ''}${
      hostname
    }${port ? `:${port}` : ''}`;
  };

  // An SSH endpoint copies as the command that opens it.
  const getCopyValue = (url: string) => {
    if (isSshFormat(url) && resource.username) {
      const [hostname, port] = url.split('://')[1].split(':');
      return `ssh ${resource.username}@${hostname}${port ? ` -p ${port}` : ''}`;
    }
    return url;
  };

  const endpoints = useMemo(
    () => getResourceAccessEndpoints(resource, offering),
    [resource, offering],
  );

  if (endpoints.length === 0) {
    return null;
  }
  return (
    <ActionsMenu
      side="bottom"
      toggle={
        <BaseButton
          variant="primary"
          size="sm"
          className="group/toggle"
          label={translate('Access resource')}
          iconNode={<ButtonCaret size="sm" />}
          iconRight
        />
      }
      align="end"
    >
      {endpoints.map((endpoint, index) => {
        const shownUrl =
          isSshFormat(endpoint.url) && resource.username
            ? extendURLWithUsername(endpoint.url)
            : endpoint.url;
        const href = endpointHref(endpoint.url);
        return (
          // Two menu items side by side, the link and its copy action, so
          // the copy control is not nested inside the link (axe
          // nested-interactive) and arrow keys reach both.
          <div key={index} className="flex items-stretch">
            {href ? (
              <Menu.Item asChild className="flex-1 px-4 py-2.5">
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  // On the link, not the row: Radix Slot joins row and link classes.
                  className="text-brand hover:underline"
                >
                  <span className="flex items-center">
                    <ArrowSquareOutIcon
                      size={20}
                      weight="bold"
                      className="text-brand me-[12px] shrink-0"
                    />
                    {endpoint.name}
                  </span>
                </a>
              </Menu.Item>
            ) : (
              // Not a link: the URL could run script or open another host.
              <Tooltip label={getUnlinkedEndpointReason()}>
                <span
                  className="flex-1 px-4 py-2.5 text-tertiary"
                  data-testid="endpoint-not-linked"
                >
                  {endpoint.name}
                  <span className="sr-only">{getUnlinkedEndpointReason()}</span>
                </span>
              </Tooltip>
            )}
            <Menu.CopyItem
              value={getCopyValue(endpoint.url)}
              onCopied={() => showSuccess(translate('Text has been copied'))}
              className="px-2.5"
            >
              <Tooltip label={shownUrl}>
                <span className="inline-flex text-[var(--btn-text-primary-color)]">
                  <CopyIcon weight="bold" aria-hidden="true" />
                </span>
              </Tooltip>
              <span className="sr-only">
                {translate('Copy {value}', { value: shownUrl })}
              </span>
            </Menu.CopyItem>
          </div>
        );
      })}
    </ActionsMenu>
  );
};
