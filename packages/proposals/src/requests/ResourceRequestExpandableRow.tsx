import { translate } from 'waldur-i18n-runtime';
import { OptionField } from 'waldur-js-client';
import {
  formatComponentQuantity,
  formatOptionValue,
  OptionValue,
} from 'waldur-marketplace';
import {
  BooleanField,
  ExpandableContainer,
  renderFieldOrDash,
} from 'waldur-table';
import { PropertyItem, PropertyList } from 'waldur-ui';

import {
  AwardComparisonRow,
  isAwardComparable,
} from '../awards/awardComparison';
import { offeringRequestedTotals } from '../contributions/recommendedAmounts';
import { useProposalResourceRows } from '../useProposalResourceRows';

import { AmountsComparison } from './AmountsComparison';
import { asksRequestQuestions } from './requestAnswers';
import { RequestAnswers } from './RequestAnswersBlock';
import {
  getRequestableComponents,
  getRowLimits,
} from './requestedResourceCost';
import { useRequestPresentation } from './requestPresentation';
import { SlurmPlacementFields } from './SlurmPlacementFields';
import { ProposalResource } from './types';

/** Older answers may hold the choice picked, not just its value. */
const getPlainValue = (value: unknown) =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? ((value as any).name ?? (value as any).value ?? value)
    : value;

/** An offering option's answer, as the option's type is shown elsewhere. */
const renderOption = (
  option: OptionField | undefined,
  value: unknown,
  currency: string,
) => {
  if (typeof value === 'boolean') {
    return <BooleanField value={value} />;
  }
  if (option?.type === 'html_text' && typeof value === 'string' && value) {
    return <OptionValue option={option} value={value} />;
  }
  return renderFieldOrDash(
    formatOptionValue(
      option,
      option?.type === 'select_string' ? getPlainValue(value) : value,
      currency,
    ),
  );
};

/**
 * A request's details as key/value rows: where it is run, the answers to the
 * offering's options, the amount asked for each component, and the answers
 * to the questions the call offering asks of each request (read with the
 * proposal, `proposalUuid`). The costs are the table's own columns, so they
 * are not repeated.
 */
export const ResourceRequestExpandableRow = ({
  row,
  proposalUuid,
  award,
}: {
  row: ProposalResource;
  proposalUuid?: string;
  /** What became of the request in the award, for a viewer who may read it. */
  award?: AwardComparisonRow;
}) => {
  const { currency } = useRequestPresentation();
  const offering = row.requested_offering;
  const attributes = row.attributes ?? {};
  // Requested limits live on the resource itself; requests written before
  // limits moved to their own field still carry them in attributes.
  const limits = getRowLimits(row);
  const components = getRequestableComponents(offering);
  const options = offering.options;
  const awarded =
    award && isAwardComparable(award)
      ? award.awarded
        ? getRowLimits(award.awarded)
        : {}
      : null;
  const compares = Boolean(row.recommended_limits || awarded);
  // The recommendation is for the whole offering: read the proposal's other
  // requests of it (the query the requests table shares) to set it against.
  const { data: proposalRows } = useProposalResourceRows(
    row.recommended_limits && proposalUuid ? proposalUuid : '',
  );

  return (
    <ExpandableContainer>
      <PropertyList
        as="div"
        variant="summary"
        hideIfEmpty={false}
        className="flex flex-col gap-6"
      >
        <PropertyList.Section>
          <PropertyItem
            label={translate('Provider')}
            value={offering.provider_name}
          />
          <PropertyItem
            label={translate('Category')}
            value={offering.category_name}
          />
          <SlurmPlacementFields attributes={attributes} />
          {options?.order?.map((key) => (
            <PropertyItem
              key={key}
              label={options.options[key]?.label ?? key}
              value={renderOption(
                options.options[key],
                attributes[key],
                currency,
              )}
            />
          ))}
        </PropertyList.Section>
        {components.length > 0 && compares ? (
          <AmountsComparison
            id={`request-${row.uuid}`}
            components={components}
            requested={limits}
            recommended={row.recommended_limits}
            awarded={awarded}
            offeringRequested={
              proposalRows
                ? offeringRequestedTotals(proposalRows, offering.uuid)
                : null
            }
          />
        ) : components.length > 0 ? (
          <div>
            <h6 className="mb-2.5">{translate('Requested amounts')}</h6>
            <PropertyList.Section>
              {components.map((component) => (
                <PropertyItem
                  key={component.type}
                  label={component.name}
                  value={
                    formatComponentQuantity(
                      limits[component.type],
                      component,
                    ) || translate('Not requested')
                  }
                />
              ))}
            </PropertyList.Section>
          </div>
        ) : null}
        {proposalUuid && asksRequestQuestions(row) ? (
          <RequestAnswers proposalUuid={proposalUuid} requestUuid={row.uuid} />
        ) : null}
      </PropertyList>
    </ExpandableContainer>
  );
};

/**
 * The expandable row of a proposal's requests table, bound to the proposal
 * the answers are read with. Built once per proposal: a new component on
 * every render would remount each expanded row.
 */
export const requestExpandableRowFor = (
  proposalUuid: string,
  awardRows?: AwardComparisonRow[],
) =>
  function ProposalResourceRequestRow({ row }: { row: ProposalResource }) {
    return (
      <ResourceRequestExpandableRow
        row={row}
        proposalUuid={proposalUuid}
        award={awardRows?.find((award) => award.requested?.uuid === row.uuid)}
      />
    );
  };
