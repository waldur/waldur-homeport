import { FC, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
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

import { useFormatPlanPrice } from '../planCurrency';
import { getPlanPeriodSuffix } from '../prices';
import { Component, PlanPeriod } from '../types';

import { MeasuredUnitInput } from './MeasuredUnitInput';

interface OwnProps {
  component: Component;
  period?: PlanPeriod;
}

export const EstimateUsageComponentDialog: FC<OwnProps> = ({
  component,
  period,
}) => {
  const [qty, setQty] = useState(component.amount);
  const formatPrice = useFormatPlanPrice();

  const perPeriod = getPlanPeriodSuffix(period);

  return (
    <ModalDialog
      title={translate('Estimate usage of {component}', {
        component: component.name,
      })}
      footer={<CloseDialogButton label={translate('Close')} />}
    >
      <Table scrollable={false} className="w-full">
        <TableBody>
          <TableRow divided={false}>
            <TableHead>
              {component.name}
              <HelpIcon label={component.type} className="mx-1" />
              <span className="font-normal italic">
                (
                {component.measured_unit
                  ? translate('{price} per {unit}', {
                      price: formatPrice(component.price),
                      unit: component.measured_unit,
                    })
                  : formatPrice(component.price)}
                )
              </span>
            </TableHead>
            <TableCell>X</TableCell>
            <TableCell>
              <MeasuredUnitInput
                component={component}
                input={{ value: qty, onChange: setQty }}
              />
            </TableCell>
            <TableCell className="text-center" width="20px">
              =
            </TableCell>
            <TableCell>
              {formatPrice(qty * component.price)}
              {perPeriod}
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </ModalDialog>
  );
};
