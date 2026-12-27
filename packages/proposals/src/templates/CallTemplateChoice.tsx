import { FC, ReactNode } from 'react';
import { useFormState } from 'react-final-form';
import { required, SelectGroup } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { CallTemplate } from 'waldur-js-client';
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  cn,
  EmptyState,
  HelpIcon,
} from 'waldur-ui';

import { originOwner } from './CallTemplateOrigin';
import { CallTemplateStepsPreview } from './CallTemplateStepsPreview';

/** Whose process a template models: "Organisation · process". */
const originText = ({ origin }: CallTemplate) =>
  origin
    ? originOwner(origin)
      ? `${originOwner(origin)} · ${origin.process}`
      : origin.process
    : undefined;

/**
 * One panel per template stacked in a single grid cell, only the chosen one
 * visible (or the hint, before a choice), so the cell takes the height of the
 * tallest and the dialog keeps its size whichever template is chosen.
 */
const PerTemplate: FC<{
  templates: CallTemplate[];
  hint?: ReactNode;
  render: (template: CallTemplate, chosen: boolean) => ReactNode;
}> = ({ templates, hint, render }) => {
  const { values } = useFormState<{ template?: string }>({
    subscription: { values: true },
  });
  return (
    <span className="grid grid-cols-1">
      <span
        className={cn(
          'col-start-1 row-start-1 grid',
          values.template && 'invisible',
        )}
      >
        {hint}
      </span>
      {templates.map((template) => {
        const chosen = template.uuid === values.template;
        return (
          <span
            key={template.uuid}
            className={cn(
              'col-start-1 row-start-1 min-w-0',
              !chosen && 'invisible',
            )}
          >
            {render(template, chosen)}
          </span>
        );
      })}
    </span>
  );
};

/** Picks a call template, as the form's `template`: its uuid. */
export const CallTemplateSelect: FC<{ templates: CallTemplate[] }> = ({
  templates,
}) => (
  <SelectGroup
    name="template"
    label={translate('Template')}
    required
    validate={required}
    simpleValue
    isClearable={false}
    placeholder={translate('Choose a template')}
    options={templates.map((template) => ({
      value: template.uuid,
      label: template.name,
      isPublished: template.is_published !== false,
      description: originText(template),
    }))}
    formatOptionLabel={(option, meta) => {
      const label = option.isPublished ? (
        option.label
      ) : (
        <>
          {option.label}{' '}
          <Badge variant="warning" tone="outline">
            {translate('Unpublished')}
          </Badge>
        </>
      );
      // As formatOptionWithDescription: the organisation and
      // process under each template in the list (#727).
      return meta.context === 'menu' && option.description ? (
        <div className="flex flex-col">
          <span>{label}</span>
          <small className="text-quaternary">{option.description}</small>
        </div>
      ) : (
        label
      );
    }}
    description={
      // Whose process the template models, so templates of
      // different programmes can be told apart.
      <PerTemplate
        templates={templates}
        render={(template, chosen) =>
          template.origin ? (
            <span data-testid={chosen ? 'call-template-origin' : undefined}>
              {originText(template)}
            </span>
          ) : null
        }
      />
    }
  />
);

/** The steps of the template the form has chosen. */
export const ChosenTemplateWorkflow: FC<{ templates: CallTemplate[] }> = ({
  templates,
}) => (
  <Card bordered size="sm">
    <CardHeader>
      <span className="flex items-center gap-1.5">
        {translate('Workflow')}
        <HelpIcon
          label={translate(
            'The enabled steps of the template, in the order proposals go through them.',
          )}
        />
      </span>
    </CardHeader>
    <CardContent>
      <PerTemplate
        templates={templates}
        hint={
          // Fills the area the tallest workflow keeps, so
          // the dialog does not change size.
          <EmptyState
            size="sm"
            message={translate('Choose a template to see its workflow.')}
          />
        }
        render={(template, chosen) => (
          <CallTemplateStepsPreview
            steps={template.steps}
            // Only the chosen template's step descriptions are
            // fetched.
            templateUuid={chosen ? template.uuid : undefined}
            bare
          />
        )}
      />
    </CardContent>
  </Card>
);
