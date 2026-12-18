import { PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { getRoleOptions } from 'waldur-infosystem';
import { ComponentRoleEnum } from 'waldur-js-client';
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

import { SizedCategory } from '../categories';

import { DraftFunction, newFunction } from './draft';
import { useButtonSize } from './useButtonSize';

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
  /** Starts in the first function's name, when a button brought them up. */
  autoFocus?: boolean;
}> = ({ functions, categories, problems, onChange, autoFocus }) => {
  const buttonSize = useButtonSize();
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
    <DialogSection
      headingLevel={4}
      title={
        <>
          <span className="text-base">{translate('Functions')}</span>
          <HelpIcon
            label={translate(
              'Each is priced on the offerings of its category. Size and environments are applied on top.',
            )}
          />
        </>
      }
    >
      <Table density="compact" className="table-fixed min-w-176">
        <TableHeader>
          <TableRow divided={false}>
            <TableHead className="ps-0">{translate('Function')}</TableHead>
            <TableHead>{translate('Category')}</TableHead>
            <TableHead>{translate('Sizing of one')}</TableHead>
            <TableHead className="w-36">{translate('In production')}</TableHead>
            <TableHead className="w-11.5">
              <span className="sr-only">{translate('Actions')}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {functions.map((item, index) => {
            const category = categories.find(
              (option) => option.uuid === item.category,
            );
            const label = item.name || translate('the new function');
            return (
              <TableRow
                key={item.uuid}
                hoverable={false}
                divided={false}
                data-testid="calculator-function"
              >
                <TableCell className="ps-0 align-top">
                  <div className="flex flex-col gap-2">
                    <Input
                      aria-label={translate('Function name')}
                      autoFocus={autoFocus && index === 0}
                      value={item.name}
                      onChange={(event) =>
                        update(item.uuid, { name: event.target.value })
                      }
                    />
                    <NativeSelect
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
                  <div className="flex flex-col gap-2">
                    {(category?.components || []).map((component) => (
                      <NumberInput
                        key={component.type}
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
                </TableCell>
                <TableCell className="align-top">
                  <BaseButton
                    variant="text-danger"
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
          variant="text-primary"
          size={buttonSize}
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
    </DialogSection>
  );
};
