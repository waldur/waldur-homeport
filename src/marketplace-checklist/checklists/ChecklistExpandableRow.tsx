import { FC } from 'react';
import {
  Checklist,
  checklistsAdminChecklistQuestions,
  QuestionAdmin,
} from 'waldur-js-client';

import { getQuestionTypeOptions } from 'waldur-projects';

import { translate } from '@/i18n';
import { createFetcher } from '@/table/api';
import { ExpandableContainer } from '@/table/ExpandableContainer';
import Table from '@/table/Table';
import { useTable } from '@/table/useTable';

import { QuestionRowActions } from './questions/QuestionRowActions';

export const ChecklistExpandableRow: FC<{
  row: Checklist;
}> = ({ row: checklist }) => {
  const tableProps = useTable({
    table: 'ChecklistQuestions-' + checklist.uuid,
    fetchData: createFetcher(checklistsAdminChecklistQuestions, {
      path: { uuid: checklist.uuid },
    }),
  });

  return (
    <ExpandableContainer asTable>
      <Table<QuestionAdmin>
        {...tableProps}
        columns={[
          {
            title: translate('Questions'),
            render: ({ row }) => row.description,
          },
          {
            title: translate('Question type'),
            render: ({ row }) =>
              getQuestionTypeOptions().find(
                (q) => q.value === row.question_type,
              )?.label || row.question_type,
          },
          {
            title: translate('Display order'),
            render: ({ row }) => row.order,
          },
        ]}
        verboseName={translate('Questions')}
        hasActionBar={false}
        minHeight="auto"
        rowActions={QuestionRowActions}
        initialPageSize={5}
        showPageSizeSelector={true}
      />
    </ExpandableContainer>
  );
};
