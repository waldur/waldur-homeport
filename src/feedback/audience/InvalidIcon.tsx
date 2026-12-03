import { WarningCircleIcon } from '@phosphor-icons/react';

/**
 * The invalid input's icon, so an error here does not rest on colour alone.
 * 16px with 2px above: centred on the first line of 20px-high text.
 */
export const InvalidIcon = () => (
  <WarningCircleIcon
    aria-hidden
    size={16}
    weight="bold"
    className="mt-0.5 shrink-0 text-[var(--input-invalid-icon)]"
  />
);
