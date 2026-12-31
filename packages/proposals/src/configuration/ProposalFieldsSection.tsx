import { WarningIcon } from '@phosphor-icons/react';
import { FC, Fragment, useMemo } from 'react';
import { useFormState } from 'react-final-form';
import { getFieldErrorMessages } from 'waldur-auth-core';
import {
  EditFieldProvider,
  NumberEditField,
  SelectEditField,
  StringEditField,
  withEditField,
} from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import {
  ProposalFieldLabels,
  ProtectedCall,
  proposalProtectedCallsPartialUpdate,
} from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';
import { useManagedMutation } from 'waldur-shell';
import {
  Badge,
  HelpIcon,
  PropertyCard,
  PropertyItem,
  PropertyList,
  TagList,
} from 'waldur-ui';

import {
  ProposalFieldMetadata,
  ProposalFieldState,
  ProposalFieldUsage,
} from '../types';

import { getCallReadOnlyReason } from './callReadOnly';
import { DocumentFormat, formatDocumentFormats } from './documentFormats';
import { DocumentFormatsField } from './DocumentFormatsField';
import {
  FIELD_LABEL_MAX_LENGTH,
  getFieldLabel,
  getStateLabel,
  getUsageLabel,
  getUsageTooltip,
  isConsequential,
  LABELLED_FIELDS,
} from './proposalFieldCopy';

/** What the section reads of a call: the portal passes its whole call, the
 * Call designer app only these fields. */
export type ProposalFieldsCall = Pick<
  ProtectedCall,
  | 'uuid'
  | 'state'
  | 'has_proposals'
  | 'proposal_field_metadata'
  | 'proposal_field_config'
>;

interface ProposalFieldsSectionProps {
  call: ProposalFieldsCall;
  refetch: () => void;
  isReadOnly?: boolean;
}

/** A component, not a constant: translated when it renders, once the
 * language has loaded, rather than when the package is first imported. */
const Title = () => (
  <>
    {translate('Project details fields')}{' '}
    <HelpIcon
      label={translate(
        'Choose what this call asks applicants for. Name and project duration are always required. A field cannot be made required once the call has proposals.',
      )}
      size={20}
      className="mx-1.5"
    />
  </>
);

const LabelsTitle = () => (
  <>
    {translate('Labels')}{' '}
    <HelpIcon
      label={translate(
        "What this call calls each field and its panels, wherever they are named for its proposals: the application, the proposal and review pages, the call's proposal list, mails and exports. They can be changed at any time and are not translated.",
      )}
      size={20}
      className="mx-1.5"
    />
  </>
);

/** A consumer turns into a warning only once the field is not asked, which is
 * when it actually loses its input. */
const UsageBadge: FC<{
  usage: ProposalFieldUsage;
  state: ProposalFieldState;
}> = ({ usage, state }) => {
  const warn = state === 'hidden' && isConsequential(usage);
  return (
    <Badge variant={warn ? 'warning' : 'neutral'} tone="outline">
      {warn && <WarningIcon size={12} weight="bold" className="me-1" />}
      {getUsageLabel(usage)}
    </Badge>
  );
};

/** The consumers a field feeds, so the cost of switching it off is visible here
 * rather than only in the backend it silently affects. The first one shows
 * and the rest sit behind a focusable "+N" that names them, so they reach the
 * keyboard and screen readers when the call is read-only, unless `all` lists
 * every one, as the edit dialog does. */
const UsageList: FC<{
  usage: ProposalFieldUsage[];
  state: ProposalFieldState;
  all?: boolean;
}> = ({ usage, state, all }) => {
  const sorted = [
    ...usage.filter(isConsequential),
    ...usage.filter((item) => !isConsequential(item)),
  ];
  return (
    <TagList
      items={sorted.map((item) => ({
        key: item,
        label: getUsageLabel(item),
        text: getUsageLabel(item),
      }))}
      max={all ? sorted.length : 1}
      moreLabel={(count) => translate('+{count} more', { count })}
      // Named after the hidden usages: read-only, nothing else lists them.
      moreAriaLabel={(_count, hidden) => hidden}
      moreAs="badge"
      renderItem={(item) => (
        <UsageBadge usage={item.key as ProposalFieldUsage} state={state} />
      )}
      className="gap-1.5"
    />
  );
};

/** In the edit dialog the badges follow the state being picked, so choosing
 * "Not asked" shows its cost before it is confirmed. */
const DialogUsageList: FC<{ usage: ProposalFieldUsage[] }> = ({ usage }) => {
  const { values } = useFormState<{ value: ProposalFieldState }>();
  return <UsageList usage={usage} state={values.value} all />;
};

const DocumentFormatsEditField = withEditField(DocumentFormatsField);

/** A change to the call's field config, as its update body expects it. */
type FieldConfigChange = Record<
  string,
  ProposalFieldState | DocumentFormat[] | ProposalFieldLabels | number | null
>;

/** Empty sets no limit; a limit is a whole number of pages, at least one. */
const pageLimit = (value: unknown): string | undefined => {
  if (value === null || value === undefined || value === '') return undefined;
  const pages = Number(value);
  return Number.isInteger(pages) && pages > 0
    ? undefined
    : translate('Enter a whole number of pages, at least 1.');
};

/** The backend takes no less than one document while they are required. */
const minimumDocuments = (value: unknown): string | undefined => {
  const count = Number(value);
  return Number.isInteger(count) && count > 0
    ? undefined
    : translate('Enter a whole number of documents, at least 1.');
};

export const ProposalFieldsSection: FC<ProposalFieldsSectionProps> = ({
  call,
  refetch,
  isReadOnly,
}) => {
  const metadata = useMemo(
    () => (call.proposal_field_metadata ?? []) as ProposalFieldMetadata[],
    [call],
  );

  // The states keyed as the update body expects them, for the edit fields.
  const scope = useMemo(
    () => ({
      ...Object.fromEntries(
        metadata.map((row) => [`field_${row.field}`, row.state]),
      ),
      supporting_documentation_types:
        call.proposal_field_config?.supporting_documentation_types ?? [],
      supporting_documents_max_pdf_pages:
        call.proposal_field_config?.supporting_documents_max_pdf_pages ?? null,
      minimum_supporting_documents:
        call.proposal_field_config?.minimum_supporting_documents ?? 1,
      labels: call.proposal_field_config?.labels ?? {},
    }),
    [metadata, call],
  );

  const { mutateAsync: update } = useManagedMutation({
    mutationFn: (body: FieldConfigChange) =>
      proposalProtectedCallsPartialUpdate({
        path: { uuid: call.uuid },
        body: { proposal_field_config: body },
      }),
    refetch,
    successMessage: translate('Project details fields have been updated.'),
    closeModal: false,
  });

  // A refusal names the field config it refused; its message reads on its
  // own, without the status and the field's name in front of it. It shows
  // under the field in the dialog too.
  const { showError, showErrorResponse } = useNotify();
  const save = (body: FieldConfigChange) =>
    update(body).catch((error) => {
      const messages = getFieldErrorMessages(error, 'proposal_field_config');
      if (!messages.length) {
        showErrorResponse(
          error,
          translate('Unable to update Project details fields.'),
        );
        throw error;
      }
      const message = messages.join(' ');
      showError(
        `${translate('Unable to update Project details fields.')} ${message}`,
      );
      throw { ...error, fieldError: message };
    });

  if (!metadata.length) {
    return null;
  }

  const readOnlyReason = isReadOnly ? getCallReadOnlyReason(call) : undefined;

  return (
    <>
      <PropertyCard bordered title={<Title />} className="mb-4">
        <PropertyList>
          {/* Always-on fields come first, so the list reads as the whole step
            rather than only the part that can be changed. */}
          <PropertyItem
            label={translate('Name')}
            description={translate(
              'Names the proposal. The awarded project is named after the call and the round start date, followed by this name.',
            )}
            value={
              <Badge variant="neutral" tone="outline">
                {getStateLabel('required')}
              </Badge>
            }
          />
          <PropertyItem
            label={translate('Project duration in days')}
            description={translate(
              'States the length of the award, so it cannot be switched off.',
            )}
            value={
              <Badge variant="neutral" tone="outline">
                {getStateLabel('required')}
              </Badge>
            }
          />
          <EditFieldProvider
            scope={scope}
            callback={save}
            readOnlyReason={readOnlyReason}
          >
            {metadata.map((row) => (
              <Fragment key={row.field}>
                <SelectEditField
                  name={`field_${row.field}`}
                  label={getFieldLabel(row.field)}
                  description={
                    <UsageList usage={row.usage} state={row.state} />
                  }
                  descriptionTooltip={false}
                  dialogDescription={<DialogUsageList usage={row.usage} />}
                  dialogSize="sm"
                  options={row.allowed_states.map((state) => ({
                    value: state,
                    label: getStateLabel(state),
                  }))}
                  simpleValue
                  isClearable={false}
                  isSearchable={false}
                  disabled={isReadOnly}
                  warnTooltip={row.locked_reason || undefined}
                  labelTooltip={row.usage.map(getUsageTooltip).find(Boolean)}
                  renderValue={(state: ProposalFieldState) => (
                    <Badge variant="neutral" tone="outline">
                      {getStateLabel(state)}
                    </Badge>
                  )}
                />
                {row.field === 'supporting_documentation' &&
                  row.state === 'required' && (
                    <NumberEditField
                      name="minimum_supporting_documents"
                      label={translate('Minimum number of documents')}
                      description={
                        call.has_proposals
                          ? translate(
                              'How many supporting documents a proposal needs before it can be submitted. It can be lowered but not raised, as the call has proposals.',
                            )
                          : translate(
                              'How many supporting documents a proposal needs before it can be submitted. It cannot be raised once the call has proposals.',
                            )
                      }
                      descriptionTooltip={false}
                      dialogSize="sm"
                      // No `min`, as for the page limit below.
                      step={1}
                      required
                      validate={minimumDocuments}
                      disabled={isReadOnly}
                    />
                  )}
              </Fragment>
            ))}
            <DocumentFormatsEditField
              name="supporting_documentation_types"
              label={translate('Supporting documentation formats')}
              // What none ticked means, and why some boxes cannot be
              // unticked, is said by the field itself, by the boxes.
              description={
                call.has_proposals
                  ? translate(
                      'The file formats applicants may upload supporting documents in.',
                    )
                  : translate(
                      'The file formats applicants may upload supporting documents in. They cannot be narrowed once the call has proposals.',
                    )
              }
              descriptionTooltip={false}
              dialogSize="sm"
              hasProposals={call.has_proposals}
              savedFormats={scope.supporting_documentation_types}
              // Unticking every format accepts every format.
              emptyValue={[]}
              disabled={isReadOnly}
              renderValue={(formats?: DocumentFormat[]) =>
                formats?.length
                  ? formatDocumentFormats(formats)
                  : translate('Every format')
              }
            />
            <NumberEditField
              name="supporting_documents_max_pdf_pages"
              label={translate('Maximum PDF pages')}
              // Unlike the formats, it can be lowered while applicants are
              // writing: say what becomes of the documents they already have.
              description={translate(
                'Most pages a supporting document in PDF may have, checked when it is uploaded and again when the proposal is submitted. It can be changed at any time: a draft holding a longer document is refused until the applicant replaces it. Leave empty for no limit.',
              )}
              descriptionTooltip={false}
              dialogSize="sm"
              // No `min`: the field would turn a 0 into 1 on leaving it, in
              // place of saying that 0 is no limit.
              step={1}
              validate={pageLimit}
              emptyValue={null}
              disabled={isReadOnly}
              renderValue={(pages?: number | null) =>
                pages ? String(pages) : translate('No limit')
              }
            />
          </EditFieldProvider>
        </PropertyList>
      </PropertyCard>
      <PropertyCard bordered title={<LabelsTitle />} className="mb-4">
        <PropertyList>
          <EditFieldProvider
            scope={scope}
            callback={save}
            readOnlyReason={readOnlyReason}
          >
            {LABELLED_FIELDS.map((field) => (
              <StringEditField
                key={field}
                name={`labels.${field}`}
                label={getFieldLabel(field)}
                dialogDescription={translate(
                  'Leave empty to use the default label, “{label}”.',
                  { label: getFieldLabel(field) },
                )}
                dialogSize="sm"
                maxLength={FIELD_LABEL_MAX_LENGTH}
                disabled={isReadOnly}
                renderValue={(label?: string) =>
                  label || (
                    <span className="text-quaternary">
                      {translate('Default')}
                    </span>
                  )
                }
              />
            ))}
          </EditFieldProvider>
        </PropertyList>
      </PropertyCard>
    </>
  );
};
