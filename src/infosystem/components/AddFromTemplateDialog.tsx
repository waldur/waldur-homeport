import { StackPlusIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import { Form, useForm, useFormState } from 'react-final-form';
import {
  infosystemComponentsList,
  InfosystemEnvironment,
  infosystemTemplatesExtend,
  infosystemTemplatesList,
  infosystemTemplatesQuote,
  TemplateExtendResult,
  TierEnum,
} from 'waldur-js-client';

import {
  Checkbox,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from 'waldur-ui';

import { defaultCurrency } from '@/core/formatCurrency';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { required } from '@/core/validators';
import { SelectGroup, SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';

import { formatSizing, getTierOptions } from '../templates/utils';

interface Values {
  template?: string;
  tier: TierEnum;
  /** Template component uuids left out. */
  skipped: string[];
}

const money = (value?: string | null) =>
  value === null || value === undefined ? '—' : defaultCurrency(Number(value));

/**
 * The template's functions as they would join the environment: priced for
 * its kind on the cheapest offering that covers them. A function the
 * environment already has a component of that name for is not added; the
 * template's connections attach to that component.
 */
const Preview: FC<{ environment: InfosystemEnvironment }> = ({
  environment,
}) => {
  const form = useForm<Values>();
  const { values } = useFormState<Values>({ subscription: { values: true } });
  const quote = useQuery({
    queryKey: [
      'InfosystemTemplateQuote',
      values.template,
      environment.uuid,
      values.tier,
    ],
    queryFn: ({ signal }) =>
      infosystemTemplatesQuote({
        path: { uuid: values.template },
        body: {
          customer: environment.customer,
          project: environment.project || null,
          tier: values.tier,
          kind: environment.kind,
        },
        signal,
      }).then((response) => response.data),
    enabled: Boolean(values.template),
  });
  const template = useQuery({
    queryKey: ['InfosystemTemplatesPublished'],
    queryFn: () =>
      infosystemTemplatesList({ query: { page_size: 100 } }).then(
        (response) => response.data,
      ),
  });
  const categoryComponents =
    template.data?.find((item) => item.uuid === values.template)
      ?.category_components || {};
  const { data: present } = useQuery({
    queryKey: ['InfosystemComponentNames', environment.uuid],
    queryFn: () =>
      infosystemComponentsList({
        query: { environment_uuid: environment.uuid, page_size: 200 },
      }).then(
        (response) => new Set(response.data.map((component) => component.name)),
      ),
  });
  if (!values.template) {
    return null;
  }
  if (quote.isLoading || !quote.data) {
    return <LoadingSpinner />;
  }
  const skipped = new Set(values.skipped);
  return (
    <Table density="compact">
      <TableHeader>
        <TableRow>
          <TableHead>{translate('Function')}</TableHead>
          <TableHead>{translate('Offering')}</TableHead>
          <TableHead className="text-end">{translate('Per month')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {quote.data.components.map((row) => {
          const exists = present?.has(row.name);
          const chosen = row.candidates.find(
            (candidate) => candidate.offering_uuid === row.chosen_offering_uuid,
          );
          return (
            <TableRow key={row.uuid}>
              <TableCell>
                <Checkbox
                  label={row.name}
                  description={
                    exists
                      ? translate(
                          'Already a component: its connections attach to it.',
                        )
                      : formatSizing(
                          row.sizing,
                          categoryComponents[row.category_uuid || ''],
                        )
                  }
                  checked={!exists && !skipped.has(row.uuid)}
                  disabled={exists}
                  onCheckedChange={(checked) =>
                    form.change(
                      'skipped',
                      checked
                        ? values.skipped.filter((uuid) => uuid !== row.uuid)
                        : [...values.skipped, row.uuid],
                    )
                  }
                />
              </TableCell>
              <TableCell>
                {chosen ? (
                  <>
                    {chosen.offering_name}
                    <div className="text-xs text-tertiary">
                      {chosen.provider_name} · {chosen.plan_name}
                    </div>
                  </>
                ) : (
                  <span className="text-danger">
                    {translate('No offering covers it')}
                  </span>
                )}
              </TableCell>
              <TableCell className="text-end">{money(row.monthly)}</TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
};

export const AddFromTemplateDialog: FC<{
  resolve: { infosystem: InfosystemEnvironment; refetch?(): void };
}> = ({ resolve: { infosystem, refetch } }) => {
  const templates = useQuery({
    queryKey: ['InfosystemTemplatesPublished'],
    queryFn: () =>
      infosystemTemplatesList({ query: { page_size: 100 } }).then(
        (response) => response.data,
      ),
  });
  const options = useMemo(
    () =>
      (templates.data || []).map((template) => ({
        value: template.uuid,
        label: template.name,
      })),
    [templates.data],
  );
  const mutation = useManagedMutation<TemplateExtendResult, unknown, Values>({
    mutationFn: (values) => {
      const all =
        templates.data
          ?.find((item) => item.uuid === values.template)
          ?.components.map((component) => component.uuid) || [];
      const components = values.skipped.length
        ? all.filter((uuid) => !values.skipped.includes(uuid))
        : undefined;
      return infosystemTemplatesExtend({
        path: { uuid: values.template },
        body: { environment: infosystem.uuid, tier: values.tier, components },
      }).then((response) => response.data);
    },
    successMessage: translate('The components have been added.'),
    errorMessage: translate('Unable to add the components.'),
    refetch,
  });
  return (
    <Form<Values>
      onSubmit={async (values) => {
        try {
          await mutation.mutateAsync(values);
        } catch {
          // Reported by useManagedMutation.
        }
      }}
      initialValues={{ tier: 'medium', skipped: [] }}
      render={({ handleSubmit, submitting, invalid }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Add components from a template')}
            subtitle={translate(
              'Planned components, sized for this environment, on the cheapest offering that covers each. Change the offering later on the component.',
            )}
            iconNode={<StackPlusIcon weight="bold" />}
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  submitting={submitting}
                  disabled={invalid}
                  label={translate('Add')}
                />
              </>
            }
          >
            <SelectGroup
              name="template"
              label={translate('Template')}
              options={options}
              isLoading={templates.isLoading}
              simpleValue
              required
              validate={required}
            />
            <SelectGroup
              name="tier"
              label={translate('Size')}
              options={getTierOptions()}
              simpleValue
              isClearable={false}
            />
            <Preview environment={infosystem} />
          </ModalDialog>
        </form>
      )}
    />
  );
};
