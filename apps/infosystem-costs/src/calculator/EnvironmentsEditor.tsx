import { PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { getEnvironmentKindLabel as getKindLabel } from 'waldur-infosystem';
import { EnvironmentKindEnum } from 'waldur-js-client';
import {
  BaseButton,
  Input,
  NativeSelect,
  NumberInput,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from 'waldur-ui';

import {
  formatScale,
  isReference,
  MAX_ENVIRONMENTS,
  newEnvironment,
  PlanEnvironment,
} from './environments';

/** The kinds an environment besides production may be created as. */
const KINDS: EnvironmentKindEnum[] = ['development', 'test', 'staging'];

/** What an environment runs, in words: why its price is what it is. */
export const describeEnvironment = (environment: PlanEnvironment) =>
  isReference(environment)
    ? translate(
        "The template's functions at their own sizing, as many of each as it names.",
      )
    : environment.oneOfEach
      ? translate(
          "Each function at {scale} of production's sizing, one of each.",
          { scale: formatScale(environment.scale) },
        )
      : translate(
          "Each function at {scale} of production's sizing, as many as production runs.",
          { scale: formatScale(environment.scale) },
        );

/**
 * The environments the calculator prices, edited in place. Production runs
 * the template as it is and chooses the offerings; every other environment
 * runs the same functions on those offerings, smaller or fewer.
 */
export const EnvironmentsEditor: FC<{
  environments: PlanEnvironment[];
  onChange(environments: PlanEnvironment[]): void;
}> = ({ environments, onChange }) => {
  const update = (key: string, change: Partial<PlanEnvironment>) =>
    onChange(
      environments.map((item) =>
        item.key === key ? { ...item, ...change } : item,
      ),
    );
  const full = environments.length >= MAX_ENVIRONMENTS;
  return (
    <section className="flex flex-col gap-2">
      <h5 className="mb-0">{translate('Environments')}</h5>
      <p className="mb-0 text-sm text-tertiary">
        {translate(
          "Production runs the template as it is and sets the offerings. The other environments run the same functions on those offerings, at a share of production's sizing.",
        )}
      </p>
      <Table density="compact">
        <TableHeader>
          <TableRow>
            <TableHead>{translate('Environment')}</TableHead>
            <TableHead>{translate('Kind')}</TableHead>
            <TableHead>{translate('Size of production')}</TableHead>
            <TableHead>{translate('Functions')}</TableHead>
            <TableHead>{translate('What it runs')}</TableHead>
            <TableHead>
              <span className="sr-only">{translate('Actions')}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {environments.map((environment) => {
            const reference = isReference(environment);
            const label = environment.name || translate('the environment');
            return (
              <TableRow
                key={environment.key}
                hoverable={false}
                data-testid="calculator-environment"
              >
                <TableCell className="align-top">
                  <div className="min-w-36">
                    <Input
                      aria-label={translate('Name of {name}', { name: label })}
                      value={environment.name}
                      onChange={(event) =>
                        update(environment.key, { name: event.target.value })
                      }
                    />
                  </div>
                </TableCell>
                <TableCell className="align-top">
                  {reference ? (
                    <span className="text-sm">
                      {getKindLabel('production')}
                    </span>
                  ) : (
                    <NativeSelect
                      aria-label={translate('Kind of {name}', { name: label })}
                      value={environment.kind}
                      onChange={(event) =>
                        update(environment.key, {
                          kind: event.target.value as EnvironmentKindEnum,
                        })
                      }
                    >
                      {KINDS.map((kind) => (
                        <option key={kind} value={kind}>
                          {getKindLabel(kind)}
                        </option>
                      ))}
                    </NativeSelect>
                  )}
                </TableCell>
                <TableCell className="align-top">
                  {reference ? (
                    <span className="text-sm">{formatScale(1)}</span>
                  ) : (
                    <div className="min-w-28">
                      <NumberInput
                        aria-label={translate('Size of {name}', {
                          name: label,
                        })}
                        min={5}
                        max={400}
                        step={5}
                        unit="%"
                        value={Math.round(environment.scale * 100)}
                        onValueChange={(value) =>
                          update(environment.key, {
                            // Empty while it is typed over; asked for at 5% at least.
                            scale:
                              Math.min(
                                Math.max(Math.round(Number(value) || 0), 0),
                                400,
                              ) / 100,
                          })
                        }
                      />
                    </div>
                  )}
                </TableCell>
                <TableCell className="align-top">
                  {reference ? (
                    <span className="text-sm">
                      {translate('As the template names')}
                    </span>
                  ) : (
                    <div className="min-w-52">
                      <NativeSelect
                        aria-label={translate('Functions of {name}', {
                          name: label,
                        })}
                        value={environment.oneOfEach ? 'one' : 'all'}
                        onChange={(event) =>
                          update(environment.key, {
                            oneOfEach: event.target.value === 'one',
                          })
                        }
                      >
                        <option value="one">{translate('One of each')}</option>
                        <option value="all">
                          {translate('As many as production')}
                        </option>
                      </NativeSelect>
                    </div>
                  )}
                </TableCell>
                <TableCell className="align-top">
                  <span className="text-sm text-tertiary">
                    {describeEnvironment(environment)}
                  </span>
                </TableCell>
                <TableCell className="align-top">
                  {!reference && (
                    <BaseButton
                      variant="tertiary"
                      size="sm"
                      iconNode={<TrashIcon weight="bold" />}
                      aria-label={translate('Remove {name}', { name: label })}
                      onClick={() =>
                        onChange(
                          environments.filter(
                            (other) => other.key !== environment.key,
                          ),
                        )
                      }
                    />
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <div>
        <BaseButton
          variant="tertiary"
          label={translate('Add environment')}
          iconNode={<PlusIcon weight="bold" />}
          disabled={full}
          tooltip={
            full
              ? translate('At most {count} environments can be priced.', {
                  count: MAX_ENVIRONMENTS,
                })
              : undefined
          }
          onClick={() =>
            onChange([
              // Production stays last, where the go-live leads.
              ...environments.filter((item) => !isReference(item)),
              newEnvironment(environments, getKindLabel('development')),
              ...environments.filter(isReference),
            ])
          }
        />
      </div>
    </section>
  );
};
