import { PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { getEnvironmentKindLabel as getKindLabel } from 'waldur-infosystem';
import { EnvironmentKindEnum } from 'waldur-js-client';
import {
  BaseButton,
  DialogSection,
  HelpIcon,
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
import { useButtonSize } from './useButtonSize';

/** The kinds an environment besides production may be created as. */
const KINDS: EnvironmentKindEnum[] = ['development', 'test', 'staging'];

/**
 * The environments the calculator prices, edited in place. Production runs
 * the template as it is and chooses the offerings; every other environment
 * runs the same functions on those offerings, smaller or fewer.
 */
export const EnvironmentsEditor: FC<{
  environments: PlanEnvironment[];
  onChange(environments: PlanEnvironment[]): void;
}> = ({ environments, onChange }) => {
  const buttonSize = useButtonSize();
  const update = (key: string, change: Partial<PlanEnvironment>) =>
    onChange(
      environments.map((item) =>
        item.key === key ? { ...item, ...change } : item,
      ),
    );
  const full = environments.length >= MAX_ENVIRONMENTS;
  return (
    <DialogSection
      headingLevel={4}
      title={
        <>
          <span className="text-base">{translate('Environments')}</span>
          <HelpIcon
            label={translate(
              "The others run production's functions at a share of its sizing.",
            )}
          />
        </>
      }
    >
      <Table density="compact" className="table-fixed min-w-176">
        <TableHeader>
          <TableRow divided={false}>
            <TableHead className="ps-0">{translate('Environment')}</TableHead>
            <TableHead>{translate('Kind')}</TableHead>
            <TableHead>{translate('Size of production')}</TableHead>
            <TableHead className="w-1/3">{translate('Functions')}</TableHead>
            <TableHead className="w-11.5">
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
                divided={false}
                data-testid="calculator-environment"
              >
                <TableCell className="ps-0">
                  <Input
                    aria-label={translate('Name of {name}', { name: label })}
                    value={environment.name}
                    onChange={(event) =>
                      update(environment.key, { name: event.target.value })
                    }
                  />
                </TableCell>
                <TableCell>
                  {reference ? (
                    <Input
                      aria-label={translate('Kind of {name}', { name: label })}
                      value={getKindLabel('production')}
                      disabled
                    />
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
                <TableCell>
                  {reference ? (
                    <Input
                      aria-label={translate('Size of {name}', { name: label })}
                      value={formatScale(1)}
                      disabled
                    />
                  ) : (
                    <NumberInput
                      aria-label={translate('Size of {name}', { name: label })}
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
                  )}
                </TableCell>
                <TableCell>
                  {reference ? (
                    <Input
                      aria-label={translate('Functions of {name}', {
                        name: label,
                      })}
                      value={translate('As the template names')}
                      disabled
                    />
                  ) : (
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
                  )}
                </TableCell>
                <TableCell>
                  {!reference && (
                    <BaseButton
                      variant="text-danger"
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
          variant="text-primary"
          size={buttonSize}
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
    </DialogSection>
  );
};
