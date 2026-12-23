import { useCallback } from 'react';

import { AddButton } from '@/core/AddButton';
import { lazyComponent } from '@/core/lazyComponent';
import { useModal } from '@/modal/actions';

import { CostPolicyProject, CostPolicyType } from './types';

const CostPolicyFormDialog = lazyComponent(() =>
  import('./CostPolicyFormDialog').then((module) => ({
    default: module.CostPolicyFormDialog,
  })),
);

interface CostPolicyCreateButtonProps {
  refetch(): void;
  type: CostPolicyType;
  /** The project a new policy starts with, e.g. inside that project. */
  project?: CostPolicyProject;
}

export const CostPolicyCreateButton = ({
  refetch,
  type,
  project,
}: CostPolicyCreateButtonProps) => {
  const { openDialog } = useModal();
  const openCostPolicyFormDialog = useCallback(
    () =>
      openDialog(CostPolicyFormDialog, {
        resolve: { type, refetch, project },
      }),
    [type, refetch, project, openDialog],
  );

  return <AddButton action={openCostPolicyFormDialog} />;
};
