import { PlusCircleIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { OpenStackDnsZone } from 'waldur-js-client';

import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { validateState } from '@/resource/actions/base';
import { DialogActionButton } from '@/resource/actions/DialogActionButton';

const CreateRecordSetDialog = lazyComponent(() =>
  import('./CreateRecordSetDialog').then((module) => ({
    default: module.CreateRecordSetDialog,
  })),
);

const validators = [validateState('OK')];

export const CreateRecordSetAction: FC<{
  resource: OpenStackDnsZone;
  refetch?(): void;
}> = ({ resource, refetch }) => (
  <DialogActionButton
    title={translate('Add record')}
    iconNode={<PlusCircleIcon weight="bold" />}
    modalComponent={CreateRecordSetDialog}
    resource={resource}
    validators={validators}
    extraResolve={{ refetch }}
  />
);
