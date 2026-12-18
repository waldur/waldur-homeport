import { EyeSlashIcon } from '@phosphor-icons/react';
import { FC } from 'react';

import { getDetailsHiddenLabel } from '../utils';

/**
 * Stands in for what a component connects to when the user may not see it:
 * its resources lie, or its selector reaches, outside their projects.
 */
export const DetailsHiddenNote: FC = () => (
  <span className="inline-flex items-center gap-1 text-sm text-tertiary">
    <EyeSlashIcon weight="bold" aria-hidden />
    {getDetailsHiddenLabel()}
  </span>
);
