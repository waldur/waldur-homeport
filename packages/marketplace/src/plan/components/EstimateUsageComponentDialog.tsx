import { FC, useState } from 'react';
import { formatAmount, translate } from 'waldur-i18n-runtime';
import {
  CloseDialogButton,
  HelpIcon,
  ModalDialog,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
} from 'waldur-ui';

import { getPlanPeriodSuffix } from '../prices';
import { Component, PlanPeriod } from '../types';

import { MeasuredUnitInput } from './MeasuredUnitInput';

interface OwnProps {
  resolve: {
    component: Component;
    period?: PlanPeriod;
    hidePrices?: boolean;
    /** The dialog opens outside the plan's own tree, so it is told. */
    currency: string;
  };
}

export const EstimateUsageComponentDialog: FC<OwnProps> = (props) => {
  const [qty, setQty] = useState(props.resolve.component.amount);

  const formatPrice = (value: number) =>
    formatAmount(value, props.resolve.currency);

  const perPeriod = getPlanPeriodSuffix(props.resolve.period);

  return (
    <ModalDialog
      title={translate('Estimate usage of {component}', {
        component: props.resolve.component.name,
      })}
      footer={<CloseDialogButton label={translate('Close')} />}
    >
      <Table scrollable={false} className="w-full">
        <TableBody>
          <TableRow divided={false}>
            <TableHead>
              {props.resolve.component.name}
              <HelpIcon label={props.resolve.component.type} className="mx-1" />
              <span className="font-normal italic">
                (
                {props.resolve.component.measured_unit
                  ? translate('{price} per {unit}', {
                      price: formatPrice(props.resolve.component.price),
                      unit: props.resolve.component.measured_unit,
                    })
                  : formatPrice(props.resolve.component.price)}
                )
              </span>
            </TableHead>
            <TableCell>X</TableCell>
            <TableCell>
              <MeasuredUnitInput
                component={props.resolve.component}
                input={{ value: qty, onChange: setQty }}
              />
            </TableCell>
            <TableCell className="text-center" width="20px">
              =
            </TableCell>
            {!props.resolve.hidePrices ? (
              <TableCell>
                {formatPrice(qty * props.resolve.component.price)}
                {perPeriod}
              </TableCell>
            ) : null}
          </TableRow>
        </TableBody>
      </Table>
    </ModalDialog>
  );
};
