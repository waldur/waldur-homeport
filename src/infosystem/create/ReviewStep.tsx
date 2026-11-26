import {
  CheckCircleIcon,
  MinusCircleIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react';
import { FC } from 'react';

import {
  AlertItem,
  BaseButton,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from 'waldur-ui';

import { CodeBlock } from '@/core/CodeBlock';
import { formatErrorObject, getErrorBody } from '@/core/ErrorMessageFormatter';
import { translate } from '@/i18n';

import { formatComponentCount, formatResourceCount } from '../plural';

import { countConnections, toManifestYaml, WizardDraft } from './model';
import { SaveResult } from './persist';

const describeFailure = (result: SaveResult) => {
  if (result.status === 'skipped')
    return translate('Not saved: one of its components is missing.');
  if (result.unbound?.length)
    return translate('Not bound: {names}', {
      names: result.unbound.join(', '),
    });
  const body = result.error ? getErrorBody(result.error) : undefined;
  return body ? formatErrorObject(body) : translate('Could not be saved.');
};

const PART_LABELS = () => ({
  component: translate('Component'),
  dependency: translate('Dependency'),
});

const SaveResults: FC<{ results: SaveResult[] }> = ({ results }) => {
  const labels = PART_LABELS();
  return (
    <ul className="mb-0 flex flex-col gap-2" data-testid="save-results">
      {results.map((result) => (
        <li key={result.key} className="flex items-start gap-2">
          {result.status === 'done' ? (
            <CheckCircleIcon weight="fill" className="text-success mt-0.5" />
          ) : result.status === 'skipped' ? (
            <MinusCircleIcon weight="fill" className="text-tertiary mt-0.5" />
          ) : (
            <WarningCircleIcon weight="fill" className="text-danger mt-0.5" />
          )}
          <div>
            <span>
              {labels[result.part]}: {result.label}
            </span>
            {result.status !== 'done' && (
              <span className="block text-sm text-danger">
                {describeFailure(result)}
              </span>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
};

export const ReviewStep: FC<{
  draft: WizardDraft;
  chosenCount: number;
  autoCount: number;
  results?: SaveResult[];
  onEdit(step: number): void;
}> = ({ draft, chosenCount, autoCount, results, onEdit }) => {
  const counts = countConnections(draft.connections);
  const shared = draft.components.filter(
    (component) => component.reference,
  ).length;
  const lines = [
    {
      step: 0,
      title: translate('Scope'),
      text: [
        translate('{name} in {project}: {resources}', {
          name: draft.name,
          project: draft.projectName,
          resources: formatResourceCount(chosenCount),
        }),
        autoCount === 1
          ? translate('1 of them added automatically')
          : autoCount
            ? translate('{count} of them added automatically', {
                count: autoCount,
              })
            : '',
        shared === 1
          ? translate('1 component shared from another infosystem')
          : shared
            ? translate('{count} components shared from other infosystems', {
                count: shared,
              })
            : '',
      ]
        .filter(Boolean)
        .join(', '),
    },
    {
      step: 1,
      title: translate('Components and roles'),
      text: draft.components.length
        ? translate('{components}: {names}', {
            components: formatComponentCount(draft.components.length),
            names: draft.components
              .map((c) =>
                c.reference
                  ? translate('{name} (shared)', { name: c.name })
                  : c.name,
              )
              .join(', '),
          })
        : translate('None: they can be added later'),
    },
    {
      step: 2,
      title: translate('Topology'),
      text: [
        counts.confirmed === 1
          ? translate('1 confirmed dependency')
          : translate('{count} confirmed dependencies', {
              count: counts.confirmed,
            }),
        translate('{count} dismissed', { count: counts.dismissed }),
        translate('{count} not reviewed', { count: counts.pending }),
      ].join(', '),
    },
  ];
  const failed = results?.some((result) => result.status !== 'done');
  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
      <div className="md:col-span-5 flex flex-col gap-4">
        <ul className="mb-0 flex flex-col gap-3" data-testid="review-summary">
          {lines.map((line) => (
            <Card key={line.step} bordered asChild>
              <li className="p-3 flex-row items-start justify-between gap-3">
                <div>
                  <div className="font-semibold">{line.title}</div>
                  <div className="text-sm text-tertiary">{line.text}</div>
                </div>
                <BaseButton
                  variant="text-primary"
                  size="sm"
                  label={translate('Edit')}
                  aria-label={translate('Edit {section}', {
                    section: line.title,
                  })}
                  onClick={() => onEdit(line.step)}
                />
              </li>
            </Card>
          ))}
        </ul>
        {results && (
          <Card bordered>
            <CardHeader>
              <CardTitle>{translate('Added so far')}</CardTitle>
            </CardHeader>
            <CardContent>
              {failed && (
                <AlertItem
                  variant="warning"
                  iconSize="sm"
                  className="mb-3"
                  title={translate(
                    'Some parts were not added: fix what failed and try again.',
                  )}
                />
              )}
              <SaveResults results={results} />
            </CardContent>
          </Card>
        )}
      </div>
      <div className="md:col-span-7" data-testid="manifest">
        <h5 className="mb-2">{translate('What will be added')}</h5>
        <CodeBlock copyable>{toManifestYaml(draft).trimEnd()}</CodeBlock>
      </div>
    </div>
  );
};
