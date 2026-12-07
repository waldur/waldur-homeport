import { PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { getRoleOptions } from 'waldur-infosystem';
import { ComponentRoleEnum } from 'waldur-js-client';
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

import { SizedCategory } from '../categories';

import { DraftFunction, newFunction } from './draft';

/**
 * The functions of a template put together in the calculator, edited in
 * place: a name and role, the category it is ordered from, its sizing in
 * that category's components, and how many of it run in production.
 */
export const FunctionsEditor: FC<{
  functions: DraftFunction[];
  categories: SizedCategory[];
  /** Why a function is not priced yet, by its uuid; empty when it is. */
  problems: Record<string, string>;
  onChange(functions: DraftFunction[]): void;
}> = ({ functions, categories, problems, onChange }) => {
  const update = (uuid: string, change: Partial<DraftFunction>) =>
    onChange(
      functions.map((item) =>
        item.uuid === uuid ? { ...item, ...change } : item,
      ),
    );
  const defaultCategory =
    categories.find((category) => category.default_vm_category)?.uuid ||
    categories[0]?.uuid ||
    '';
  return (
    <div className="flex flex-col gap-3">
      <Table density="compact">
        <TableHeader>
          <TableRow>
            <TableHead>{translate('Function')}</TableHead>
            <TableHead>{translate('Category')}</TableHead>
            <TableHead>{translate('Sizing of one')}</TableHead>
            <TableHead>{translate('In production')}</TableHead>
            <TableHead>
              <span className="sr-only">{translate('Actions')}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {functions.map((item) => {
            const category = categories.find(
              (option) => option.uuid === item.category,
            );
            const label = item.name || translate('the new function');
            return (
              <TableRow
                key={item.uuid}
                hoverable={false}
                data-testid="calculator-function"
              >
                <TableCell className="align-top">
                  <div className="flex flex-col gap-1 min-w-40">
                    <Input
                      aria-label={translate('Function name')}
                      value={item.name}
                      onChange={(event) =>
                        update(item.uuid, { name: event.target.value })
                      }
                    />
                    <NativeSelect
                      size="sm"
                      aria-label={translate('Role of {name}', { name: label })}
                      value={item.role}
                      onChange={(event) =>
                        update(item.uuid, {
                          role: event.target.value as ComponentRoleEnum,
                        })
                      }
                    >
                      {getRoleOptions().map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </NativeSelect>
                    {problems[item.uuid] ? (
                      <span className="text-xs text-danger">
                        {problems[item.uuid]}
                      </span>
                    ) : null}
                  </div>
                </TableCell>
                <TableCell className="align-top">
                  <NativeSelect
                    aria-label={translate('Category of {name}', {
                      name: label,
                    })}
                    value={item.category}
                    onChange={(event) =>
                      // Another category is sized in components of its own.
                      update(item.uuid, {
                        category: event.target.value,
                        offering_type: '',
                        sizing: {},
                      })
                    }
                  >
                    {!item.category && (
                      <option value="">{translate('Choose a category')}</option>
                    )}
                    {categories.map((option) => (
                      <option key={option.uuid} value={option.uuid}>
                        {option.title}
                      </option>
                    ))}
                  </NativeSelect>
                </TableCell>
                <TableCell className="align-top">
                  <div className="flex flex-col gap-1 min-w-32">
                    {(category?.components || []).map((component) => (
                      <NumberInput
                        key={component.type}
                        size="sm"
                        aria-label={translate('{component} of {name}', {
                          component: component.name,
                          name: label,
                        })}
                        min={0}
                        value={item.sizing[component.type] ?? 0}
                        unit={component.measured_unit || component.name}
                        onValueChange={(value) =>
                          update(item.uuid, {
                            sizing: {
                              ...item.sizing,
                              [component.type]: Math.max(
                                Math.round(Number(value) || 0),
                                0,
                              ),
                            },
                          })
                        }
                      />
                    ))}
                  </div>
                </TableCell>
                <TableCell className="align-top">
                  <div className="min-w-24">
                    <NumberInput
                      aria-label={translate('How many of {name}', {
                        name: label,
                      })}
                      min={1}
                      max={100}
                      value={item.count}
                      onValueChange={(value) =>
                        // Empty while it is typed over; priced as one.
                        update(item.uuid, {
                          count: Math.min(
                            Math.max(Math.round(Number(value) || 0), 0),
                            100,
                          ),
                        })
                      }
                    />
                  </div>
                </TableCell>
                <TableCell className="align-top">
                  <BaseButton
                    variant="tertiary"
                    size="sm"
                    iconNode={<TrashIcon weight="bold" />}
                    aria-label={translate('Remove {name}', { name: label })}
                    tooltip={
                      functions.length === 1
                        ? translate(
                            'An infosystem needs at least one function.',
                          )
                        : undefined
                    }
                    disabled={functions.length === 1}
                    onClick={() =>
                      onChange(
                        functions.filter((other) => other.uuid !== item.uuid),
                      )
                    }
                  />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <div>
        <BaseButton
          variant="tertiary"
          label={translate('Add function')}
          iconNode={<PlusIcon weight="bold" />}
          onClick={() =>
            onChange([
              ...functions,
              newFunction(
                translate('Function {number}', {
                  number: functions.length + 1,
                }),
                defaultCategory,
              ),
            ])
          }
        />
      </div>
    </div>
  );
};
