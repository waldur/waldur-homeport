import { FC } from 'react';
import {
  ScienceDomainPresetConflict,
  ScienceDomainPresetLoadedDomain,
} from 'waldur-js-client';

import { DialogSection } from 'waldur-ui';

import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { SimpleTable } from '@/table/SimpleTable';
import { Column } from '@/table/types';
import { renderFieldOrDash } from '@/table/utils';

interface ScienceDomainPresetConflictsDialogProps {
  resolve: {
    summary: string;
    alreadyLoaded: ScienceDomainPresetLoadedDomain[];
    conflicts: ScienceDomainPresetConflict[];
  };
}

const getLoadedColumns = (): Column<ScienceDomainPresetLoadedDomain>[] => [
  {
    title: translate('Code'),
    render: ({ row }) => <>{row.code}</>,
  },
  {
    title: translate('Domain'),
    render: ({ row }) => <>{row.name}</>,
  },
  {
    title: translate('Sub-domains already loaded'),
    headerClassName: 'whitespace-normal',
    render: ({ row }) => <>{row.loaded_subdomains_count}</>,
  },
];

const getConflictColumns = (
  hasSubdomains: boolean,
): Column<ScienceDomainPresetConflict>[] => [
  {
    title: translate('Code'),
    render: ({ row }) => <>{row.code}</>,
  },
  {
    title: translate('In the preset'),
    render: ({ row }) => <>{row.preset_name}</>,
  },
  {
    title: translate('In this portal'),
    render: ({ row }) => <>{row.existing_name}</>,
  },
  ...(hasSubdomains
    ? [
        {
          title: translate('Under domain'),
          render: ({ row }) =>
            renderFieldOrDash(
              row.existing_domain_name &&
                `${row.existing_domain_code} ${row.existing_domain_name}`,
            ),
        },
      ]
    : []),
];

export const ScienceDomainPresetConflictsDialog: FC<
  ScienceDomainPresetConflictsDialogProps
> = ({ resolve: { summary, alreadyLoaded, conflicts } }) => (
  <ModalDialog
    title={translate('Preset codes already in use')}
    subtitle={summary}
    footer={<CloseDialogButton label={translate('Close')} />}
  >
    <div className="flex flex-col gap-6">
      {alreadyLoaded.length > 0 && (
        <DialogSection
          title={translate('Already loaded')}
          count={alreadyLoaded.length}
          description={translate(
            'This portal already has these domains, with the same codes and names as in the preset.',
          )}
        >
          <SimpleTable
            columns={getLoadedColumns()}
            rows={alreadyLoaded}
            rowKey="code"
          />
        </DialogSection>
      )}
      <DialogSection
        title={translate('Conflicts')}
        count={conflicts.length}
        description={translate(
          'Something else in this portal already uses these codes, so the domains and sub-domains with the same codes in the preset were skipped. A domain is skipped with all its sub-domains.',
        )}
      >
        <SimpleTable
          columns={getConflictColumns(
            conflicts.some(
              (conflict) => conflict.existing_domain_name !== null,
            ),
          )}
          rows={conflicts}
          rowKey="code"
        />
      </DialogSection>
    </div>
  </ModalDialog>
);
