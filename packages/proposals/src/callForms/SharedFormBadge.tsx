import { translate } from 'waldur-i18n-runtime';
import { Badge, Tooltip } from 'waldur-ui';

/** The form is also used outside this call: only staff edit it. */
export const SharedFormBadge = () => {
  const label = translate('Also used by other calls or by the whole portal.');
  return (
    <Tooltip label={label}>
      <span className="inline-flex">
        <Badge variant="neutral" size="sm">
          {translate('Shared')}
        </Badge>
        <span className="sr-only">{label}</span>
      </span>
    </Tooltip>
  );
};
