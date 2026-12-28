import { CubeIcon, PlusCircleIcon } from '@phosphor-icons/react';
import { ReactNode, useId, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { CallResourceTemplate } from 'waldur-js-client';
import {
  asksForDuration,
  getFieldStates,
  getMinimumDocuments,
  getRequiredFields,
  getTrackedFields,
  isProposalFieldFilled,
  ProjectDetailsFields,
  StepHeaderContent,
} from 'waldur-proposals';
import { SimpleTable } from 'waldur-table';
import {
  AccordionCard,
  Badge,
  BaseButton,
  Checkbox,
  HelpIcon,
  Radio,
} from 'waldur-ui';

import { ApplicationParts } from '../queries';

// The parts every application has beside the call's form, laid out as the
// applicant's page lays them out. Their fields can be tried; what needs an
// application of its own to act on (adding a resource or a member) is off.

interface PartProps {
  parts: ApplicationParts;
}

/** What the applicant's page has and the preview cannot do. */
const InactiveButton = ({ label }: { label: string }) => (
  <BaseButton
    variant="tertiary"
    label={label}
    iconNode={<PlusCircleIcon weight="bold" />}
    disabled
    disabledReason={translate('Not available in the preview')}
  />
);

const PartCard = ({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle: string;
  actions?: ReactNode;
  children: ReactNode;
}) => {
  const [isOpen, setIsOpen] = useState(true);
  return (
    <AccordionCard
      title={title}
      subtitle={subtitle}
      isOpen={isOpen}
      onToggle={setIsOpen}
      actions={actions}
    >
      {children}
    </AccordionCard>
  );
};

export const ProjectDetailsCard = ({
  parts: { call, scienceDomains },
  values,
  errors,
}: PartProps & {
  values: Record<string, unknown>;
  errors: Record<string, unknown>;
}) => {
  // The editor behind the preview has a field named description too.
  const idPrefix = useId();
  const states = getFieldStates(call.proposal_field_config, scienceDomains);
  const asksDuration = asksForDuration(call);
  const tracked = getTrackedFields(states, asksDuration);
  const isFilled = (field: string) =>
    isProposalFieldFilled(
      field,
      values,
      undefined,
      getMinimumDocuments(call.proposal_field_config),
    );
  return (
    <PartCard
      title={translate('Project details')}
      subtitle={translate('Basic information about your research project.')}
      actions={
        <StepHeaderContent
          isCompleted={getRequiredFields(states, asksDuration).every(
            (field) => isFilled(field) && !errors?.[field],
          )}
          metadata={translate('{filled}/{total} fields filled', {
            filled: tracked.filter(isFilled).length,
            total: tracked.length,
          })}
        />
      }
    >
      <ProjectDetailsFields idPrefix={idPrefix} call={call} states={states} />
    </PartCard>
  );
};

/** The call's templates to choose from: one of them, or any number. */
const ResourceTemplates = ({
  templates,
  single,
  chosen,
  onChange,
}: {
  templates: CallResourceTemplate[];
  single: boolean;
  chosen: string[];
  onChange(uuids: string[]): void;
}) => (
  <div className="flex flex-col gap-4">
    <div>
      <Badge
        variant="info"
        size="lg"
        leftIcon={<CubeIcon weight="bold" />}
        rightIcon={
          <HelpIcon
            label={
              single
                ? translate(
                    'This call uses predefined resource templates. Choose one of the templates below. Custom resource configurations are not allowed.',
                  )
                : translate(
                    'This call uses predefined resource templates. You can only select from the available templates below. Custom resource configurations are not allowed.',
                  )
            }
            tooltipProps={{
              autoWidth: true,
              contentClassName: 'max-w-[350px]',
            }}
            className="text-current"
          />
        }
        shape="pill"
        tone="outline"
      >
        {translate('Template based')}
      </Badge>
    </div>
    <SimpleTable<CallResourceTemplate>
      rows={templates}
      columns={[
        {
          title: '',
          className: 'w-[40px]',
          render: ({ row }) =>
            single ? (
              <Radio
                name="preview-resource-template"
                aria-label={row.name}
                checked={chosen.includes(row.uuid)}
                onChange={() => onChange([row.uuid])}
              />
            ) : (
              <Checkbox
                aria-label={row.name}
                checked={chosen.includes(row.uuid)}
                onCheckedChange={(checked) =>
                  onChange(
                    checked
                      ? [...chosen, row.uuid]
                      : chosen.filter((uuid) => uuid !== row.uuid),
                  )
                }
              />
            ),
        },
        {
          title: translate('Template name'),
          render: ({ row }) => <span className="text-primary">{row.name}</span>,
        },
        {
          title: translate('Offering'),
          render: ({ row }) => <>{row.requested_offering_name}</>,
        },
      ]}
    />
  </div>
);

/** What applicants may request: the call's templates where it has any, as
 * on their form, else its offerings. */
export const ResourceRequestsCard = ({ parts: { call } }: PartProps) => {
  const [chosen, setChosen] = useState<string[]>([]);
  const templates = call.resource_templates ?? [];
  const offerings = call.offerings ?? [];
  return (
    <PartCard
      title={translate('Resource requests')}
      subtitle={translate('Resources requested for your project.')}
      actions={
        <div className="flex items-center gap-3">
          {!templates.length && (
            <InactiveButton label={translate('Add resource')} />
          )}
          <StepHeaderContent
            isCompleted={chosen.length > 0}
            metadata={
              chosen.length === 0
                ? undefined
                : chosen.length === 1
                  ? translate('{count} resource', { count: chosen.length })
                  : translate('{count} resources', { count: chosen.length })
            }
          />
        </div>
      }
    >
      {templates.length ? (
        <ResourceTemplates
          templates={templates}
          single={call.resource_template_selection_mode === 'single'}
          chosen={chosen}
          onChange={setChosen}
        />
      ) : offerings.length ? (
        <>
          <p className="mb-3 text-tertiary">
            {translate('Applicants can add resources from these offerings:')}
          </p>
          <SimpleTable
            rows={offerings}
            columns={[
              {
                title: translate('Offering'),
                render: ({ row }) => <>{row.offering_name}</>,
              },
              {
                title: translate('Provider'),
                render: ({ row }) => <>{row.provider_name}</>,
              },
            ]}
          />
        </>
      ) : (
        <p className="text-tertiary">
          {translate(
            'The call has no accepted offerings yet, so applicants cannot request any resources.',
          )}
        </p>
      )}
    </PartCard>
  );
};

/** The team a new application has: whoever started it. */
export const ProjectTeamCard = ({ parts: { applicantRole } }: PartProps) => (
  <PartCard
    title={translate('Project team')}
    subtitle={translate('Team members and their roles in the project.')}
    actions={
      <div className="flex items-center gap-3">
        <InactiveButton label={translate('Add')} />
        <StepHeaderContent
          isCompleted
          metadata={translate('{count} member', { count: 1 })}
        />
      </div>
    }
  >
    <SimpleTable
      rows={[{ uuid: 'applicant' }]}
      columns={[
        {
          title: translate('Member'),
          render: () => <>{translate('The applicant')}</>,
        },
        {
          title: translate('Role'),
          render: () =>
            applicantRole ? (
              <Badge variant="primary" shape="pill" tone="outline">
                {applicantRole}
              </Badge>
            ) : null,
        },
      ]}
    />
  </PartCard>
);
