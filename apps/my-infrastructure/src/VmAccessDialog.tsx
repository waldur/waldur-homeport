import { translate } from 'waldur-i18n-runtime';
import { OpenStackInstance } from 'waldur-js-client';
import {
  CloseDialogButton,
  Code,
  CopyButton,
  ModalDialog,
  ModalShell,
  PropertyItem,
  PropertyList,
} from 'waldur-ui';

import { portalSshKeysUrl } from './links';
import { loginName } from './vm';

/**
 * How to reach a VM, from what the API knows about it: its addresses, the
 * SSH key it was created with and a command to copy, with the login name its
 * image suggests. A brokered (identity-aware proxy) route is not modelled in
 * Waldur yet, so it is not offered. Shown in the access dialog, which the VM
 * list's "How to access" and the VM page's Connect button both open.
 */
const VmConnectDetails = ({ vm }: { vm: OpenStackInstance }) => {
  const address = vm.external_ips?.[0] ?? vm.internal_ips?.[0];
  const user = loginName(vm.image_name);
  const command = address ? `ssh ${user ?? '<user>'}@${address}` : undefined;
  return (
    <div className="flex flex-col gap-4">
      <PropertyList variant="summary">
        <PropertyItem
          label={translate('Public address')}
          value={vm.external_ips}
          copyable
        />
        <PropertyItem
          label={translate('Private address')}
          value={vm.internal_ips}
          copyable
        />
        <PropertyItem
          label={translate('SSH key')}
          value={vm.key_name}
          placeholder={translate('None')}
        />
      </PropertyList>
      {command ? (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-secondary bg-secondary px-4 py-3">
          <Code className="truncate">{command}</Code>
          <CopyButton
            value={command}
            name={translate('SSH command')}
            label={translate('Copy')}
            copiedLabel={translate('Copied')}
            iconOnly
          />
        </div>
      ) : null}
      <p className="text-xs text-tertiary">
        {!vm.external_ips?.length ? (
          <>
            {translate(
              'It has no public address: connect from inside the project network.',
            )}{' '}
          </>
        ) : null}
        {user
          ? translate(
              'The login name comes from the operating system: {user} for {image}.',
              { user, image: vm.image_name },
            )
          : translate(
              'The login name depends on the operating system, for example ubuntu or rocky.',
            )}{' '}
        {!vm.key_name ? (
          <a className="text-brand hover:underline" href={portalSshKeysUrl()}>
            {translate('Add an SSH key for your next VM')}
          </a>
        ) : null}
      </p>
    </div>
  );
};

/** The VM list's "How to access": the connection details in a dialog. */
export const VmAccessDialog = ({
  vm,
  projectName,
  onClose,
}: {
  vm: OpenStackInstance | null;
  projectName?: string;
  onClose: () => void;
}) => (
  <ModalShell open={!!vm} onHide={onClose} size="md">
    {vm ? (
      <ModalDialog
        title={translate('How to access {name}', { name: vm.name })}
        subtitle={projectName}
        footer={<CloseDialogButton label={translate('Done')} />}
      >
        <VmConnectDetails vm={vm} />
      </ModalDialog>
    ) : null}
  </ModalShell>
);
