import { FieldValidator } from 'final-form';
import { ReactNode, useMemo } from 'react';
import { Field, useField } from 'react-final-form';
import {
  CharacterCount,
  FormGroup,
  SelectGroup,
  StringGroup,
  TextGroup,
} from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { PublicCall } from 'waldur-js-client';
import {
  composeValidators,
  validateEmails,
  validateMaxLength,
} from 'waldur-projects';

import {
  asksForDuration,
  DURATION_FIELD,
  formatPrepaidMonths,
  getMinimumDocuments,
  isFieldRequired,
  isFieldVisible,
  PROPOSAL_FIELD_MAX_LENGTH,
} from '../configuration/projectDetailsFields';
import {
  getFieldLabel,
  LabelledField,
} from '../configuration/proposalFieldCopy';
import { ProposalFieldName, ProposalFieldState } from '../types';

import { DocumentsInput, DocumentsUpload } from './DocumentsUpload';
import { ScienceFieldsField } from './ScienceFieldsField';

// Module-level so each field keeps one validator across renders: a new
// function each render re-registers the field and re-validates.
//
// The summary mirrors the backend's grandfather rule: a value stored over the
// limit before it existed is accepted as long as it is left as it was loaded,
// and its counter stays grey. Only an edited value has to fit.
//
// The textareas take no native `maxLength`, which would cut a long paste
// silently instead of showing why it is refused.
const validateSummary: FieldValidator<string> = (value, _allValues, meta) =>
  meta?.initial !== undefined && value === meta.initial
    ? undefined
    : validateMaxLength(PROPOSAL_FIELD_MAX_LENGTH.project_summary)(value);
const validateDescription = validateMaxLength(
  PROPOSAL_FIELD_MAX_LENGTH.description,
);
// Checked, not capped with the native `maxLength`, which would cut a pasted
// list short and could leave a wrong address that still reads as one.
const validateContactEmails = composeValidators(
  validateEmails,
  validateMaxLength(PROPOSAL_FIELD_MAX_LENGTH.contact_emails),
);

/**
 * A field's character count, on its label's row: under the control it took a
 * line of its own and pushed the next field away.
 */
const LabelCounter = ({
  name,
  id,
  max,
}: {
  name: string;
  id: string;
  max?: number;
}) => {
  const { input, meta } = useField(name, {
    subscription: { value: true, pristine: true },
  });
  return (
    <CharacterCount
      id={id}
      value={input.value}
      max={max}
      pristine={meta.pristine}
      className="mt-0 mb-1.5"
    />
  );
};

interface ProjectDetailsFieldsProps {
  call?: Partial<
    Pick<PublicCall, 'proposal_field_config' | 'allowed_duration_months'>
  >;
  /** Starts the fields' ids, where the page may hold others of the same name. */
  idPrefix?: string;
  /** What the call asks for (see getFieldStates). */
  states: Record<ProposalFieldName, ProposalFieldState>;
  isLocked?(field: string): boolean;
  /** What follows a field: the reviewers' comments on it. */
  renderAfter?(field: string): ReactNode;
  /** The upload, where the proposal holds documents already; null for none. */
  renderDocuments?: ((input: DocumentsInput) => ReactNode) | null;
}

/** The fields of an application's Project details, as the call sets them. */
export const ProjectDetailsFields = ({
  call,
  idPrefix,
  states,
  isLocked = () => false,
  renderAfter = () => null,
  renderDocuments,
}: ProjectDetailsFieldsProps) => {
  const config = call?.proposal_field_config;
  const labels = config?.labels;
  // The hints name the default fields, so a renamed one goes without.
  const hint = (field: LabelledField, text: string) =>
    labels?.[field] ? undefined : text;
  const allowedDurations = call?.allowed_duration_months;
  const durationOptions = useMemo(
    () =>
      (allowedDurations ?? []).map((months) => ({
        value: months,
        label: formatPrepaidMonths(months),
      })),
    [allowedDurations],
  );
  // Otherwise a field's id is its name.
  const controlId = (field: string) =>
    idPrefix ? `${idPrefix}-${field}` : undefined;
  const counterId = (field: string) =>
    `${controlId(field) ?? field}-character-count`;
  return (
    <>
      <StringGroup
        name="name"
        controlId={controlId('name')}
        placeholder={hint('name', translate('Enter a name...'))}
        label={getFieldLabel('name', labels)}
        maxLength={PROPOSAL_FIELD_MAX_LENGTH.name}
        quickAction={
          <LabelCounter
            name="name"
            id={counterId('name')}
            max={PROPOSAL_FIELD_MAX_LENGTH.name}
          />
        }
        aria-describedby={counterId('name')}
        required
        space={4}
        disabled={isLocked('name')}
      />
      {renderAfter('name')}
      {isFieldVisible(states, 'project_summary') && (
        <>
          <TextGroup
            name="project_summary"
            controlId={controlId('project_summary')}
            placeholder={hint(
              'project_summary',
              translate('Enter a summary...'),
            )}
            quickAction={
              <LabelCounter
                name="project_summary"
                id={counterId('project_summary')}
                max={PROPOSAL_FIELD_MAX_LENGTH.project_summary}
              />
            }
            aria-describedby={counterId('project_summary')}
            validate={validateSummary}
            label={getFieldLabel('project_summary', labels)}
            space={4}
            required={isFieldRequired(states, 'project_summary')}
            disabled={isLocked('project_summary')}
          />
          {renderAfter('project_summary')}
        </>
      )}
      {isFieldVisible(states, 'description') && (
        <>
          <TextGroup
            name="description"
            controlId={controlId('description')}
            placeholder={hint(
              'description',
              translate('Enter a description...'),
            )}
            quickAction={
              <LabelCounter
                name="description"
                id={counterId('description')}
                max={PROPOSAL_FIELD_MAX_LENGTH.description}
              />
            }
            aria-describedby={counterId('description')}
            validate={validateDescription}
            label={getFieldLabel('description', labels)}
            space={4}
            required={isFieldRequired(states, 'description')}
            disabled={isLocked('description')}
          />
          {renderAfter('description')}
        </>
      )}
      {/* getFieldStates already weighed the project feature against the
          call: science fields the call requires are shown regardless. */}
      {isFieldVisible(states, 'science_fields') && (
        <ScienceFieldsField
          name="science_fields"
          label={labels?.science_fields}
          required={isFieldRequired(states, 'science_fields')}
          disabled={isLocked('science_fields')}
        />
      )}
      {asksForDuration(call) && (
        <SelectGroup
          name={DURATION_FIELD}
          controlId={controlId(DURATION_FIELD)}
          label={translate('Project duration')}
          space={4}
          description={translate(
            'How long the project should run. The call offers these lengths; no subscription requested may run longer.',
          )}
          options={durationOptions}
          simpleValue
          isClearable={false}
          placeholder={translate('Select a duration...')}
          required
          isDisabled={isLocked(DURATION_FIELD)}
        />
      )}
      {isFieldVisible(states, 'supporting_documentation') &&
        renderDocuments !== null && (
          <>
            <FormGroup
              label={getFieldLabel(
                'supporting_documentation',
                labels,
                translate('Upload supporting documentation'),
              )}
              space={4}
              required={isFieldRequired(states, 'supporting_documentation')}
            >
              <Field
                name="supporting_documentation"
                render={({ input }) =>
                  renderDocuments ? (
                    renderDocuments(input)
                  ) : (
                    <DocumentsUpload
                      input={input}
                      formats={config?.supporting_documentation_types}
                      maxPdfPages={config?.supporting_documents_max_pdf_pages}
                      minimum={getMinimumDocuments(config)}
                    />
                  )
                }
              />
            </FormGroup>
            {renderAfter('supporting_documentation')}
          </>
        )}
      {isFieldVisible(states, 'contact_emails') && (
        <>
          <StringGroup
            name="contact_emails"
            controlId={controlId('contact_emails')}
            label={getFieldLabel('contact_emails', labels)}
            placeholder={translate('Enter email addresses separated by commas')}
            description={translate(
              'Comma-separated addresses that receive a copy of every mail sent to the applicant about this proposal.',
            )}
            space={4}
            quickAction={
              <LabelCounter
                name="contact_emails"
                id={counterId('contact_emails')}
              />
            }
            aria-describedby={counterId('contact_emails')}
            validate={validateContactEmails}
            required={isFieldRequired(states, 'contact_emails')}
            disabled={isLocked('contact_emails')}
          />
          {renderAfter('contact_emails')}
        </>
      )}
    </>
  );
};
