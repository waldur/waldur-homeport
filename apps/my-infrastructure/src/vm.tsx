import { translate } from 'waldur-i18n-runtime';
import {
  OpenStackInstance,
  OrderState,
  openstackInstancesRestart,
  openstackInstancesStart,
  openstackInstancesStop,
} from 'waldur-js-client';
import { useManagedMutation } from 'waldur-shell';
import { Badge, BadgeVariant } from 'waldur-ui';

type VmLike = Pick<OpenStackInstance, 'state' | 'runtime_state'> &
  Partial<Pick<OpenStackInstance, 'action'>>;

/** What a VM being updated is doing, in words, from the backend's action. */
const ACTION_LABELS: Record<string, () => string> = {
  start: () => translate('Starting'),
  stop: () => translate('Stopping'),
  restart: () => translate('Restarting'),
  change_flavor: () => translate('Resizing'),
};

/** A VM's state in plain words: the runtime state once it exists. */
export const vmStatus = (vm: VmLike): [string, BadgeVariant] => {
  if (vm.state === 'CREATING' || vm.state === 'CREATION_SCHEDULED') {
    return [translate('Provisioning'), 'info'];
  }
  if (vm.state === 'ERRED') {
    return [translate('Error'), 'danger'];
  }
  if (vm.state === 'DELETING' || vm.state === 'DELETION_SCHEDULED') {
    return [translate('Deleting'), 'neutral'];
  }
  if (vm.state === 'UPDATING' || vm.state === 'UPDATE_SCHEDULED') {
    // "Updating" says nothing; the action the backend runs says what.
    const action = ACTION_LABELS[vm.action?.toLowerCase().replace(' ', '_')];
    return [action ? action() : translate('Updating'), 'info'];
  }
  if (vm.runtime_state === 'REBOOT' || vm.runtime_state === 'HARD_REBOOT') {
    return [translate('Restarting'), 'info'];
  }
  if (vm.runtime_state === 'ACTIVE') {
    return [translate('Running'), 'success'];
  }
  if (vm.runtime_state === 'SHUTOFF') {
    return [translate('Stopped'), 'neutral'];
  }
  return [vm.runtime_state || vm.state, 'neutral'];
};

/**
 * The VM's state; `pendingLabel` ("Stopping…") stands in right after an
 * action, until the backend reports the change.
 */
export const VmStatusBadge = ({
  vm,
  pendingLabel,
}: {
  vm: VmLike;
  pendingLabel?: string;
}) => {
  const [stateLabel, stateVariant] = vmStatus(vm);
  const label = pendingLabel ?? stateLabel;
  const variant: BadgeVariant = pendingLabel ? 'info' : stateVariant;
  return (
    <Badge
      variant={variant}
      shape="pill"
      hasBullet
      className="shrink-0 whitespace-nowrap"
    >
      {label}
    </Badge>
  );
};

/** Runtime states a VM rests in; any other is on its way somewhere. */
const SETTLED_RUNTIME = ['ACTIVE', 'SHUTOFF', 'ERROR', 'PAUSED', 'SUSPENDED'];

/** Whether the VM is between states, so its page should check again soon. */
export const isTransitional = (vm: VmLike) =>
  (vm.state !== 'OK' && vm.state !== 'ERRED') ||
  (!!vm.runtime_state && !SETTLED_RUNTIME.includes(vm.runtime_state));

/**
 * What is wrong with a VM, if anything: the cloud's own message where it
 * gave one. Undefined for a healthy VM.
 */
export const vmProblem = (
  vm: VmLike & Pick<OpenStackInstance, 'error_message'>,
) =>
  vm.state === 'ERRED' || vm.runtime_state === 'ERROR'
    ? vm.error_message?.trim() ||
      translate('The cloud reported an error but gave no details.')
    : undefined;

/** Whether a VM can be started, stopped or restarted now, and why not. */
export const powerState = (vm: VmLike) => {
  const stable = vm.state === 'OK';
  if (vm.state === 'ERRED') {
    // Waiting does not help an erred VM: say what is in the way.
    const reason = translate('Not available while it has a problem.');
    return {
      canStart: false,
      canStop: false,
      startReason: reason,
      stopReason: reason,
    };
  }
  return {
    canStart: stable && vm.runtime_state === 'SHUTOFF',
    canStop: stable && vm.runtime_state === 'ACTIVE',
    startReason: stable
      ? translate('Only a stopped VM can be started.')
      : translate('Wait until it is ready.'),
    stopReason: stable
      ? translate('Only a running VM can be stopped.')
      : translate('Wait until it is ready.'),
  };
};

// No invalidateQueries on these: the query client refetches this app's
// queries after every change (main.tsx), and waiting for all of them held
// back the "Stopping…" label for seconds.

/** Start, stop and restart, each asking first where it interrupts work. */
export const useVmPower = (
  vm: Pick<OpenStackInstance, 'uuid' | 'name'>,
  /** Called with "Starting…" and the like once the backend accepted it. */
  onAccepted?: (pendingLabel: string) => void,
) => {
  const start = useManagedMutation({
    mutationFn: () => openstackInstancesStart({ path: { uuid: vm.uuid } }),
    closeModal: false,
    successMessage: translate('{name} is starting.', { name: vm.name }),
    onSuccess: () => onAccepted?.(translate('Starting…')),
    errorMessage: translate('Could not start {name}.', { name: vm.name }),
  });
  const stop = useManagedMutation({
    mutationFn: () => openstackInstancesStop({ path: { uuid: vm.uuid } }),
    confirmation: {
      title: translate('Stop {name}?', { name: vm.name }),
      body: translate(
        'Programs running on it stop too. You can start it again later.',
      ),
      options: { type: 'warning', positiveButton: translate('Stop') },
    },
    closeModal: false,
    successMessage: translate('{name} is stopping.', { name: vm.name }),
    onSuccess: () => onAccepted?.(translate('Stopping…')),
    errorMessage: translate('Could not stop {name}.', { name: vm.name }),
  });
  const restart = useManagedMutation({
    mutationFn: () => openstackInstancesRestart({ path: { uuid: vm.uuid } }),
    confirmation: {
      title: translate('Restart {name}?', { name: vm.name }),
      body: translate(
        'It is unreachable for a minute or two while it starts again.',
      ),
      options: { type: 'warning', positiveButton: translate('Restart') },
    },
    closeModal: false,
    successMessage: translate('{name} is restarting.', { name: vm.name }),
    onSuccess: () => onAccepted?.(translate('Restarting…')),
    errorMessage: translate('Could not restart {name}.', { name: vm.name }),
  });
  return { start, stop, restart };
};

/**
 * The login name official cloud images of a distribution use, read from the
 * image name; undefined when the image says nothing we recognise. The API
 * does not report it, so this is a hint, never a promise.
 */
const CLOUD_USERS: [RegExp, string][] = [
  [/ubuntu/i, 'ubuntu'],
  [/debian/i, 'debian'],
  [/rocky/i, 'rocky'],
  [/alma/i, 'almalinux'],
  [/centos/i, 'centos'],
  [/fedora/i, 'fedora'],
  [/cirros/i, 'cirros'],
];

export const loginName = (imageName?: string | null) =>
  CLOUD_USERS.find(([pattern]) => pattern.test(imageName ?? ''))?.[1];

/** Who a VM request is waiting for, in the words of the person who made it. */
export const waitingFor = (state?: OrderState): string => {
  switch (state) {
    case 'pending-consumer':
    case 'pending-project':
      return translate('Waiting for approval');
    case 'pending-provider':
      return translate('Waiting for the service provider');
    case 'pending-start-date':
      return translate('Scheduled for later');
    case 'executing':
      return translate('Being set up');
    default:
      return translate('Waiting');
  }
};
