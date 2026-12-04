import { translate } from 'waldur-i18n-runtime';
import { Resource } from 'waldur-js-client';
import { Badge, BadgeVariant } from 'waldur-ui';

/** A marketplace resource's state in the words the overview cards use. */
export const resourceState = (
  state?: Resource['state'],
): [string, BadgeVariant] => {
  switch (state) {
    case 'OK':
      return [translate('Active'), 'success'];
    case 'Erred':
      return [translate('Needs attention'), 'danger'];
    case 'Creating':
      return [translate('Being set up'), 'info'];
    case 'Updating':
      return [translate('Being changed'), 'info'];
    case 'Terminating':
      return [translate('Being removed'), 'neutral'];
    default:
      return [state ?? translate('Unknown'), 'neutral'];
  }
};

/**
 * The state of several resources at once, as one card shows them: the
 * worst of them, so a failed one is never hidden behind healthy ones.
 */
export const worstState = (
  resources: Pick<Resource, 'state'>[],
): Resource['state'] | undefined =>
  (['Erred', 'Creating', 'Updating', 'Terminating', 'OK'] as const).find(
    (state) => resources.some((resource) => resource.state === state),
  ) ?? resources[0]?.state;

export const ResourceStateBadge = ({
  state,
}: {
  state?: Resource['state'];
}) => {
  const [label, variant] = resourceState(state);
  return (
    <Badge
      variant={variant}
      shape="pill"
      className="shrink-0 whitespace-nowrap"
    >
      {label}
    </Badge>
  );
};
