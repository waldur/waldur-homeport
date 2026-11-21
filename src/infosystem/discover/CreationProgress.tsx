import {
  CheckCircleIcon,
  CircleNotchIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react';
import { FC } from 'react';

import { formatErrorObject, getErrorBody } from '@/core/ErrorMessageFormatter';
import { translate } from '@/i18n';

import { ComponentResult } from './discovery';

const describeFailure = (result: ComponentResult) => {
  if (result.error) {
    const body = getErrorBody(result.error);
    return body
      ? formatErrorObject(body)
      : translate('The component could not be created.');
  }
  return translate('Not bound: {names}', { names: result.unbound.join(', ') });
};

/** How the creation of each chosen component went, as it goes. */
export const CreationProgress: FC<{ results: ComponentResult[] }> = ({
  results,
}) => (
  <ul className="mb-0 flex flex-col gap-2" data-testid="creation-progress">
    {results.map((result) => (
      <li key={result.key} className="flex items-start gap-2">
        {result.status === 'pending' ? (
          <CircleNotchIcon className="text-tertiary mt-0.5" weight="bold" />
        ) : result.status === 'done' ? (
          <CheckCircleIcon weight="fill" className="text-success mt-0.5" />
        ) : (
          <WarningCircleIcon weight="fill" className="text-danger mt-0.5" />
        )}
        <div>
          <span>{result.name}</span>
          {result.status === 'failed' && (
            <span className="block text-sm text-danger">
              {describeFailure(result)}
            </span>
          )}
        </div>
      </li>
    ))}
  </ul>
);
