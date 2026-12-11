import { CheckIcon } from '@phosphor-icons/react';
import classNames from 'classnames';
import { FC } from 'react';

import { ButtonSize, Menu } from 'waldur-ui';

interface RoundPickerProps {
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  size?: ButtonSize;
}

const selectedIcon = (selected: boolean) =>
  selected ? <CheckIcon weight="bold" /> : <span />;

/** Picks one round of a call whose team is per round. */
export const RoundPicker: FC<RoundPickerProps> = ({
  options,
  value,
  onChange,
  size,
}) => (
  <Menu>
    <Menu.TriggerButton
      variant="tertiary"
      size={size}
      className="max-w-full"
      // The name may be cut off where the toolbar is narrow.
      title={options.find((option) => option.value === value)?.label}
    >
      {/* Every name stacked in one cell, the others invisible: the button
          keeps the width of the longest, so picking one moves nothing. */}
      <span className="grid min-w-0 text-start">
        {options.map((option) => (
          <span
            key={option.value}
            className={classNames(
              'col-start-1 row-start-1 truncate',
              option.value !== value && 'invisible',
            )}
          >
            {option.label}
          </span>
        ))}
      </span>
    </Menu.TriggerButton>
    <Menu.Content look="actions" side="bottom">
      {options.map((option) => (
        <Menu.Item
          key={option.value}
          icon={selectedIcon(option.value === value)}
          onSelect={() => onChange(option.value)}
        >
          {option.label}
        </Menu.Item>
      ))}
    </Menu.Content>
  </Menu>
);
