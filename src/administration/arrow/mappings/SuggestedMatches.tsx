import { LinkSimpleIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import {
  adminArrowCustomerMappingsLinkResource,
  LicenseSuggestion,
} from 'waldur-js-client';

import { Badge, Card, CardContent, CardHeader } from 'waldur-ui';

import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import { SimpleTable } from '@/table/SimpleTable';

import { arrowQueryKeys } from '../api';

interface SuggestedMatchesProps {
  mappingUuid: string;
  suggestions: LicenseSuggestion[];
}

interface LinkResourceVariables {
  resourceUuid: string;
  licenseReference: string;
}

export const SuggestedMatches: FC<SuggestedMatchesProps> = ({
  mappingUuid,
  suggestions,
}) => {
  const linkResourceMutation = useManagedMutation<
    any,
    any,
    LinkResourceVariables
  >({
    mutationFn: (variables) =>
      adminArrowCustomerMappingsLinkResource({
        path: { uuid: mappingUuid },
        body: {
          resource_uuid: variables.resourceUuid,
          license_reference: variables.licenseReference,
        },
      }),
    successMessage: translate('Resource linked to Arrow license'),
    errorMessage: translate('Failed to link resource'),
    invalidateQueries: [
      {
        queryKey: [
          ...arrowQueryKeys.customerBillingSummary(mappingUuid),
          'discover',
        ],
      },
      {
        queryKey: [
          ...arrowQueryKeys.customerBillingSummary(mappingUuid),
          'arrow',
        ],
      },
    ],
    closeModal: false,
  });

  if (!suggestions || suggestions.length === 0) {
    return null;
  }

  return (
    <Card variant="table" bordered>
      <CardHeader>
        <h5 className="mb-0">
          {translate('Suggested Matches')}
          <Badge variant="neutral" tone="outline" className="ms-1.5">
            {suggestions.length}
          </Badge>
        </h5>
      </CardHeader>
      <CardContent>
        <SimpleTable<LicenseSuggestion>
          columns={[
            {
              title: translate('Waldur Resource'),
              render: ({ row }) => <>{row.resource_name}</>,
            },
            {
              title: translate('Arrow License'),
              render: ({ row }) => (
                <>
                  {row.license_reference}
                  {row.license_name && (
                    <div className="text-quaternary small">
                      {row.license_name}
                    </div>
                  )}
                </>
              ),
            },
            {
              title: translate('Confidence'),
              render: ({ row }) => (
                <Badge
                  variant={
                    row.confidence >= 0.8
                      ? 'success'
                      : row.confidence >= 0.5
                        ? 'warning'
                        : 'secondary'
                  }
                >
                  {Math.round(row.confidence * 100)}%
                </Badge>
              ),
            },
            {
              title: '',
              className: 'text-end',
              render: ({ row }) => (
                <ActionsDropdown row={row}>
                  <ActionItem
                    title={translate('Link')}
                    iconNode={<LinkSimpleIcon weight="bold" />}
                    disabled={linkResourceMutation.isPending}
                    action={() =>
                      linkResourceMutation.mutate({
                        resourceUuid: row.resource_uuid,
                        licenseReference: row.license_reference,
                      })
                    }
                  />
                </ActionsDropdown>
              ),
            },
          ]}
          rows={suggestions}
          rowKey="license_reference"
        />
      </CardContent>
    </Card>
  );
};
