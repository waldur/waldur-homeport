import { FunnelSimpleIcon } from '@phosphor-icons/react';
import { translate } from 'waldur-i18n-runtime';
import { Badge, BaseButton, type ButtonSize } from 'waldur-ui';

interface TableFilterButtonProps {
  onClick: (event: React.MouseEvent) => void;
  hasFilter?: boolean;
  filterCount?: number;
  size?: ButtonSize;
}

export const TableFilterButton = ({
  onClick,
  hasFilter = false,
  filterCount = 0,
  size = 'lg',
}: TableFilterButtonProps) => {
  const count = hasFilter ? filterCount : 0;
  return (
    // The wrapper is always mounted, only the badge comes and goes: wrapping
    // the button only while there is a count changed the tree shape at this
    // position, so React remounted the button (losing focus and tooltip state)
    // whenever the count crossed zero.
    <div className="inline-flex relative">
      <BaseButton
        variant="tertiary"
        size={size}
        tooltip={translate('Set filters')}
        iconNode={<FunnelSimpleIcon weight="bold" />}
        onClick={onClick}
      />
      {count > 0 && (
        <Badge
          variant="primary"
          size="sm"
          shape="pill"
          tone="outline"
          className="absolute top-0 start-full -translate-1/2 text-xs"
        >
          {count > 9 ? '9+' : count}
        </Badge>
      )}
    </div>
  );
};
