import {
  CalculatorIcon,
  FilePdfIcon,
  PlusCircleIcon,
} from '@phosphor-icons/react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useCurrentStateAndParams, useRouter } from '@uirouter/react';
import classNames from 'classnames';
import { FC, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Form, useFormState } from 'react-final-form';
import {
  customersRetrieve,
  EnvironmentKindEnum,
  InfosystemEnvironment,
  InfosystemTemplate,
  infosystemTemplatesApply,
  infosystemTemplatesCostPlanPdf,
  infosystemTemplatesList,
  infosystemTemplatesQuote,
  Quote,
  QuoteComponent,
  TierEnum,
} from 'waldur-js-client';

import {
  AccordionCard,
  BaseButton,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  NativeSelect,
  NumberInput,
  saveFile,
  StatCardGrid,
  useDebouncedValue,
} from 'waldur-ui';

import { formatDate, formatISODate } from '@/core/dateUtils';
import { defaultCurrency } from '@/core/formatCurrency';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { required } from '@/core/validators';
import {
  AsyncSelectGroup,
  SelectGroup,
  StringGroup,
  SubmitButton,
} from '@/form';
import { translate } from '@/i18n';
import {
  organizationAutocomplete,
  projectAutocomplete,
} from '@/marketplace/common/autocompletes';
import { useModal } from '@/modal/actions';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { PAGE_CONTAINER_CLASSNAME } from '@/navigation/pageContainer';
import { useTitle } from '@/navigation/title';
import { useNotify } from '@/store/notify';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useRowsTable } from '@/table/useRowsTable';
import { renderFieldOrDash } from '@/table/utils';

import { getKindLabel } from '../environments';
import { getRoleLabel } from '../utils';

import {
  chosenOfferings,
  costPlanRows,
  fileSlug,
  Durations,
  Excluded,
  excludedByPhase,
  excludedKey,
  isIncluded,
  Phase,
  PhaseCell,
  phaseCell,
  phaseMonthly,
  PHASES,
  summarize,
  TIMED_PHASES,
  TimedPhase,
} from './costPlan';
import { TemplatePreview } from './TemplatePreview';
import { CategoryComponentRef, formatSizing, getTierOptions } from './utils';

interface NamedRef {
  uuid: string;
  name?: string;
}

interface Inputs {
  template?: string;
  customer?: NamedRef | null;
  project?: NamedRef | null;
  tier: TierEnum;
}

type Choices = Record<string, string>;

const money = (value?: string | number | null) =>
  value === null || value === undefined ? '—' : defaultCurrency(Number(value));

/** The difference to the cheapest offering of a function, if any. */
const difference = (monthly?: string | null, cheapest?: string | null) => {
  if (!monthly || !cheapest) return '';
  const delta = Number(monthly) - Number(cheapest);
  return delta > 0 ? ` (+${defaultCurrency(delta)})` : '';
};

const OfferingSelect: FC<{
  row: QuoteComponent;
  onChoose(offering: string): void;
}> = ({ row, onChoose }) => {
  if (!row.candidates.length) {
    return (
      <span className="text-sm text-tertiary">
        {translate('No offering in this category can be ordered.')}
      </span>
    );
  }
  return (
    <NativeSelect
      size="sm"
      aria-label={translate('Offering for {name}', { name: row.name })}
      value={row.chosen_offering_uuid || ''}
      onChange={(event) => onChoose(event.target.value)}
    >
      {!row.chosen_offering_uuid && (
        <option value="">{translate('No offering covers the sizing')}</option>
      )}
      {row.candidates.map((candidate) => (
        <option
          key={candidate.offering_uuid}
          value={candidate.offering_uuid}
          disabled={!candidate.fits}
        >
          {candidate.fits
            ? `${candidate.offering_name} · ${candidate.provider_name} · ${candidate.plan_name} · ${money(candidate.monthly)}${difference(candidate.monthly, row.cheapest_monthly)}`
            : `${candidate.offering_name} · ${candidate.provider_name} — ${candidate.problem}`}
        </option>
      ))}
    </NativeSelect>
  );
};

const NOT_AVAILABLE = () => translate('Not available');

/** A phase's quote: the template priced at that environment's sizing. */
const usePhaseQuote = (request: QuoteRequest | null, kind: Phase) =>
  useQuery({
    queryKey: ['InfosystemTemplateQuote', kind, request],
    // React Query aborts the previous request when the key changes.
    queryFn: ({ signal }) =>
      infosystemTemplatesQuote({
        path: { uuid: request.template },
        body: {
          customer: request.customer,
          project: request.project,
          tier: request.tier,
          kind,
          choices: request.choices,
        },
        signal,
      }).then((response) => response.data),
    enabled: Boolean(request),
    placeholderData: keepPreviousData,
  });

interface QuoteRequest {
  template: string;
  customer: string;
  project: string | null;
  tier: TierEnum;
  choices: Choices;
}

const PhaseCellView: FC<{
  name: string;
  phase: Phase;
  cell: PhaseCell;
  included: boolean;
  onToggle(included: boolean): void;
}> = ({ name, phase, cell, included, onToggle }) => (
  <div className="flex items-start gap-2">
    <Checkbox
      checked={included}
      onCheckedChange={onToggle}
      aria-label={translate('Include {name} in {phase}', {
        name,
        phase: getKindLabel(phase),
      })}
    />
    {cell.monthly === null ? (
      <span className="text-sm text-danger" title={cell.problem || undefined}>
        {cell.problem
          ? translate('Not available: {reason}', { reason: cell.problem })
          : NOT_AVAILABLE()}
      </span>
    ) : (
      <span
        className={classNames(
          'text-sm',
          included ? 'text-primary' : 'text-quaternary line-through',
        )}
      >
        {translate('{price} / month', { price: money(cell.monthly) })}
      </span>
    )}
  </div>
);

/** Why no offering of a function's category can be ordered, if none can. */
const getBlockedReason = (row: QuoteComponent) =>
  row.candidates.some((candidate) => candidate.fits)
    ? null
    : row.candidates.find((candidate) => candidate.problem)?.problem ||
      translate('No offering in this category can be ordered.');

const ResourcesTable: FC<{
  quotes: Record<Phase, Quote | undefined>;
  chosen: Record<string, string>;
  excluded: Excluded;
  categoryComponents: Record<string, CategoryComponentRef[]>;
  onChoose(component: string, offering: string): void;
  onToggle(phase: Phase, component: string, included: boolean): void;
  /** The cost plan as the export writes it: a header, then its rows. */
  exportRows(): string[][];
  actions: ReactNode;
}> = ({
  quotes,
  chosen,
  excluded,
  categoryComponents,
  onChoose,
  onToggle,
  exportRows,
  actions,
}) => {
  const rows = quotes.production.components;
  // The page passes new handlers on every render; the columns read the
  // latest through a ref, so they are not rebuilt (and their cells
  // remounted, a select losing focus) each time.
  const handlers = useRef({ onChoose, onToggle, exportRows });
  handlers.current = { onChoose, onToggle, exportRows };
  // The table keeps its export options from its first render, so they read
  // the current choices through the ref too.
  const tableProps = useRowsTable<QuoteComponent>(
    'InfosystemCalculatorResources',
    rows,
    rows,
    {
      exportTitle: translate('Cost plan'),
      exportFields: () => handlers.current.exportRows()[0],
      exportData: () => handlers.current.exportRows().slice(1),
    },
  );
  // Rebuilt only when a choice or an exclusion changes, so a cell is not
  // remounted on every render of the page.
  const columns = useMemo<Column<QuoteComponent>[]>(
    () => [
      {
        title: translate('Function'),
        render: ({ row }) => (
          <div>
            <div className="font-medium">{row.name}</div>
            <div className="text-sm text-tertiary">
              {getRoleLabel(row.role)}
              {row.category_title ? ` · ${row.category_title}` : ''}
            </div>
          </div>
        ),
      },
      {
        title: translate('Sizing'),
        render: ({ row }) => (
          <div>
            <div>
              {formatSizing(
                row.sizing,
                categoryComponents[row.category_uuid || ''],
              )}
            </div>
            <div className="text-sm text-tertiary">
              {translate('{count} × in production', { count: row.count })}
            </div>
          </div>
        ),
      },
      {
        title: translate('Offering'),
        render: ({ row }) => {
          const reason = getBlockedReason(row);
          const chosenCandidate = row.candidates.find(
            (candidate) => candidate.offering_uuid === chosen[row.uuid],
          );
          return (
            <div>
              {reason ? (
                <span className="text-sm text-danger">
                  {translate('Not allowed: {reason}', { reason })}
                </span>
              ) : (
                <OfferingSelect
                  row={row}
                  onChoose={(offering) =>
                    handlers.current.onChoose(row.uuid, offering)
                  }
                />
              )}
              {chosenCandidate?.usage_components?.length ? (
                <div className="text-sm text-tertiary">
                  {translate('Plus usage: {components}', {
                    components: chosenCandidate.usage_components.join(', '),
                  })}
                </div>
              ) : null}
            </div>
          );
        },
      },
      ...PHASES.map((phase): Column<QuoteComponent> => ({
        title: getKindLabel(phase),
        render: ({ row }) =>
          getBlockedReason(row) ? (
            renderFieldOrDash(null)
          ) : (
            <PhaseCellView
              name={row.name}
              phase={phase}
              cell={phaseCell(
                quotes[phase]?.components.find(
                  (item) => item.uuid === row.uuid,
                ),
                chosen[row.uuid],
              )}
              included={isIncluded(excluded, phase, row.uuid)}
              onToggle={(included) =>
                handlers.current.onToggle(phase, row.uuid, included)
              }
            />
          ),
      })),
    ],
    [quotes, chosen, excluded, categoryComponents],
  );
  return (
    <Table<QuoteComponent>
      {...tableProps}
      columns={columns}
      rowKey="uuid"
      title={translate('Resources from the marketplace')}
      verboseName={translate('functions')}
      hasQuery={false}
      hasPagination={false}
      placeholderHasRetry={false}
      rowVariant={({ row }) => (getBlockedReason(row) ? 'danger' : undefined)}
      enableExport
      tableActions={actions}
    />
  );
};

const PhaseCards: FC<{
  monthly: Record<Phase, number>;
  durations: Durations;
  onDuration(phase: TimedPhase, months: number): void;
}> = ({ monthly, durations, onDuration }) => (
  <div className="flex flex-col gap-3">
    <h3 className="mb-0 text-lg font-semibold">
      {translate('Duration and cost per phase')}
    </h3>
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {PHASES.map((phase) => (
        <Card key={phase}>
          <CardHeader>
            <CardTitle>{getKindLabel(phase)}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div>
              <div className="text-2xl font-semibold">
                {money(monthly[phase])}
              </div>
              <div className="text-sm text-tertiary">
                {translate('per month')}
              </div>
            </div>
            {phase === 'production' ? (
              <p className="mb-0 text-sm text-tertiary">
                {translate('Runs for good after go-live.')}
              </p>
            ) : (
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-tertiary">
                  {translate('Duration (months)')}
                </span>
                <NumberInput
                  size="sm"
                  min={0}
                  step={1}
                  value={durations[phase]}
                  onValueChange={(value) =>
                    onDuration(phase, Math.max(0, Number(value) || 0))
                  }
                />
              </label>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  </div>
);

interface CreateValues {
  name: string;
}

const CreateFromQuoteDialog: FC<{
  resolve: {
    inputs: Inputs;
    choices: Choices;
    templateName: string;
    phases: TimedPhase[];
  };
}> = ({ resolve: { inputs, choices, templateName, phases } }) => {
  const router = useRouter();
  const { showErrorResponse } = useNotify();
  const apply = (kind: EnvironmentKindEnum, extra: object) =>
    infosystemTemplatesApply({
      path: { uuid: inputs.template },
      body: {
        project: inputs.project?.uuid || null,
        tier: inputs.tier,
        kind,
        choices,
        ...extra,
      },
    }).then((response) => response.data);
  const mutation = useManagedMutation<
    InfosystemEnvironment,
    unknown,
    CreateValues
  >({
    mutationFn: async (values) => {
      const production = await apply('production', {
        customer: inputs.customer.uuid,
        name: values.name,
      });
      // The earlier phases join the new infosystem as environments of
      // their own; one that fails does not undo the others.
      for (const phase of phases) {
        try {
          await apply(phase, { infosystem: production.infosystem });
        } catch (error) {
          showErrorResponse(
            error,
            translate('Unable to add the {phase} environment.', {
              phase: getKindLabel(phase),
            }),
          );
        }
      }
      return production;
    },
    successMessage: translate('The infosystem has been created.'),
    errorMessage: translate('Unable to create the infosystem.'),
    onSuccess: (created) => {
      if (created?.uuid) {
        router.stateService.go('infosystem.dashboard', {
          infosystem_uuid: created.uuid,
        });
      }
    },
  });
  return (
    <Form<CreateValues>
      onSubmit={async (values) => {
        try {
          await mutation.mutateAsync(values);
        } catch {
          // Reported by useManagedMutation.
        }
      }}
      initialValues={{ name: templateName }}
      render={({ handleSubmit, submitting, invalid }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Create infosystem')}
            iconNode={<PlusCircleIcon weight="bold" />}
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  submitting={submitting}
                  disabled={invalid}
                  label={translate('Create')}
                />
              </>
            }
          >
            <p className="text-sm text-tertiary">
              {translate(
                'Its functions become planned components on the offerings chosen, with their connections. Nothing is ordered.',
              )}
            </p>
            <p className="text-sm text-tertiary">
              {translate('Environments: {environments}.', {
                environments: [...phases, 'production']
                  .map((phase) => getKindLabel(phase))
                  .join(', '),
              })}
            </p>
            <StringGroup
              name="name"
              label={translate('Name')}
              required
              validate={required}
              autoFocus
              spaceless
            />
          </ModalDialog>
        </form>
      )}
    />
  );
};

const QuotePanel: FC<{ templates: { uuid: string; name: string }[] }> = ({
  templates,
}) => {
  const { values } = useFormState<Inputs>({ subscription: { values: true } });
  const { showErrorResponse } = useNotify();
  const [exporting, setExporting] = useState(false);
  const { openDialog } = useModal();
  const [choices, setChoices] = useState<Choices>({});
  const [excluded, setExcluded] = useState<Excluded>({});
  const [durations, setDurations] = useState<Durations>({
    test: 2,
    staging: 2,
  });
  // A choice belongs to the template's components: another template starts
  // from the cheapest offerings again, with every function in every phase.
  useEffect(() => {
    setChoices({});
    setExcluded({});
  }, [values.template]);

  const request = useMemo<QuoteRequest | null>(
    () =>
      values.template && values.customer?.uuid
        ? {
            template: values.template,
            customer: values.customer.uuid,
            project: values.project?.uuid || null,
            tier: values.tier,
            choices,
          }
        : null,
    [
      values.template,
      values.customer?.uuid,
      values.project?.uuid,
      values.tier,
      choices,
    ],
  );
  const debounced = useDebouncedValue(request, 300);
  const test = usePhaseQuote(debounced, 'test');
  const staging = usePhaseQuote(debounced, 'staging');
  const production = usePhaseQuote(debounced, 'production');
  const template = useQuery({
    queryKey: ['InfosystemTemplate', values.template],
    queryFn: () =>
      infosystemTemplatesList({
        query: { page_size: 100 },
      }).then((response) =>
        response.data.find((item) => item.uuid === values.template),
      ),
    enabled: Boolean(values.template),
  });

  const quotes = useMemo<Record<Phase, Quote | undefined>>(
    () => ({
      test: test.data,
      staging: staging.data,
      production: production.data,
    }),
    [test.data, staging.data, production.data],
  );
  const chosen = useMemo(
    () => chosenOfferings(production.data),
    [production.data],
  );
  const monthly = useMemo(
    () =>
      Object.fromEntries(
        PHASES.map((phase) => [
          phase,
          phaseMonthly(phase, quotes[phase], chosen, excluded),
        ]),
      ) as Record<Phase, number>,
    [quotes, chosen, excluded],
  );
  const summary = useMemo(
    () => summarize(monthly, durations),
    [monthly, durations],
  );

  if (!request) {
    return (
      <p className="text-tertiary">
        {translate('Choose a template and an organization to see the price.')}
      </p>
    );
  }
  if (production.isLoading) {
    return <LoadingSpinner />;
  }
  if (production.error || !production.data) {
    return <LoadingErred loadData={production.refetch} />;
  }
  const templateName =
    templates.find((item) => item.uuid === values.template)?.name || '';
  const categoryComponents = template.data?.category_components || {};
  const sizingText = (row: QuoteComponent) =>
    formatSizing(row.sizing, categoryComponents[row.category_uuid || '']);
  const exportRows = () =>
    costPlanRows({
      production: production.data,
      quotes,
      excluded,
      durations,
      sizingText,
      phaseLabel: getKindLabel,
      labels: {
        function: translate('Function'),
        sizing: translate('Sizing'),
        offering: translate('Offering'),
        provider: translate('Provider'),
        plan: translate('Plan'),
        included: translate('included'),
        monthly: translate('per month'),
        notAvailable: NOT_AVAILABLE(),
        phaseTotal: translate('per month'),
        months: translate('months'),
        toGoLive: translate('Total to go-live'),
        productionMonthly: translate('Production running cost per month'),
        productionYearly: translate('Production running cost per year'),
      },
    });
  const exportPdf = async () => {
    setExporting(true);
    try {
      const response = await infosystemTemplatesCostPlanPdf({
        path: { uuid: request.template },
        body: {
          customer: request.customer,
          project: request.project,
          tier: request.tier,
          choices: request.choices,
          test_months: durations.test,
          staging_months: durations.staging,
          excluded: excludedByPhase(excluded),
        },
        parseAs: 'blob',
      });
      saveFile(
        response.data as Blob,
        `${fileSlug(templateName)}-cost-plan-${formatISODate(new Date())}.pdf`,
      );
    } catch (error) {
      showErrorResponse(error, translate('Unable to export the cost plan.'));
    } finally {
      setExporting(false);
    }
  };
  const extraPhases = TIMED_PHASES.filter((phase) =>
    production.data.components.some((row) =>
      isIncluded(excluded, phase, row.uuid),
    ),
  );
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <StatCardGrid
          stats={[
            {
              label: translate('Total to go-live'),
              value: money(summary.toGoLive),
              footer: translate('Test and staging, {months} months', {
                months: summary.months,
              }),
            },
            {
              label: translate('Production running cost'),
              value: translate('{price} / month', {
                price: money(summary.productionMonthly),
              }),
              footer: translate('{price} per year', {
                price: money(summary.productionYearly),
              }),
            },
          ]}
        />
        <p className="mb-0 text-sm text-tertiary">
          {translate(
            'Prices from the marketplace as of {date}, net (excluding VAT).',
            { date: formatDate(new Date()) },
          )}
        </p>
      </div>
      {!production.data.complete && (
        <p className="text-warning">
          {translate(
            'No offering covers some functions: the totals leave them out.',
          )}
        </p>
      )}
      <ResourcesTable
        quotes={quotes}
        chosen={chosen}
        excluded={excluded}
        categoryComponents={categoryComponents}
        onChoose={(component, offering) =>
          setChoices((current) => ({ ...current, [component]: offering }))
        }
        onToggle={(phase, component, included) =>
          setExcluded((current) => ({
            ...current,
            [excludedKey(phase, component)]: !included,
          }))
        }
        exportRows={exportRows}
        actions={
          <div className="flex flex-wrap gap-2">
            <BaseButton
              variant="tertiary"
              label={translate('Cost plan PDF')}
              iconNode={<FilePdfIcon weight="bold" />}
              onClick={exportPdf}
              pending={exporting}
            />
          </div>
        }
      />
      <PhaseCards
        monthly={monthly}
        durations={durations}
        onDuration={(phase, months) =>
          setDurations((current) => ({ ...current, [phase]: months }))
        }
      />
      <div className="flex justify-end">
        <BaseButton
          variant="primary"
          label={translate('Create infosystem')}
          iconNode={<PlusCircleIcon weight="bold" />}
          onClick={() =>
            openDialog(CreateFromQuoteDialog, {
              resolve: {
                inputs: values,
                choices: chosen,
                templateName,
                phases: extraPhases,
              },
            })
          }
        />
      </div>
    </div>
  );
};

const InputFields: FC<{ templates: { uuid: string; name: string }[] }> = ({
  templates,
}) => {
  const { values } = useFormState<Inputs>({ subscription: { values: true } });
  const loadOrganizations = useMemo(() => organizationAutocomplete(), []);
  const loadProjects = useMemo(
    () => projectAutocomplete(values.customer?.uuid),
    [values.customer?.uuid],
  );
  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-x-5">
      <SelectGroup
        name="template"
        label={translate('Template')}
        options={templates.map((item) => ({
          value: item.uuid,
          label: item.name,
        }))}
        simpleValue
        isClearable={false}
      />
      <AsyncSelectGroup
        name="customer"
        label={translate('Organization')}
        loadOptions={loadOrganizations}
        defaultOptions
        getOptionValue={(option) => option.uuid}
        getOptionLabel={(option) => option.name || option.uuid}
        isClearable={false}
      />
      <AsyncSelectGroup
        name="project"
        label={translate('Project')}
        placeholder={translate('Any project')}
        loadOptions={loadProjects}
        cacheUniqs={[values.customer?.uuid]}
        defaultOptions={Boolean(values.customer?.uuid)}
        getOptionValue={(option) => option.uuid}
        getOptionLabel={(option) => option.name || option.uuid}
        isClearable
        isDisabled={!values.customer?.uuid}
      />
      <SelectGroup
        name="tier"
        label={translate('Size')}
        options={getTierOptions()}
        simpleValue
        isClearable={false}
      />
    </div>
  );
};

/** The chosen template's functions and connections, folded until asked for. */
const TemplateContents: FC<{ templates: InfosystemTemplate[] }> = ({
  templates,
}) => {
  const { values } = useFormState<Inputs>({ subscription: { values: true } });
  const template = templates.find((item) => item.uuid === values.template);
  if (!template) return null;
  return (
    <AccordionCard
      title={translate('What the template contains')}
      count={template.components?.length || 0}
      size="sm"
    >
      <TemplatePreview template={template} />
    </AccordionCard>
  );
};

/**
 * Plans what a typical infosystem costs for an organization, phase by phase:
 * each function on the offerings that can provide it, one chosen per
 * function, priced in test, staging and production, with the total until
 * go-live and the running cost after it. An infosystem starts from the
 * result.
 */
export const TemplateCalculator: FC = () => {
  useTitle(translate('Price calculator'), '', 'browser');
  const { params } = useCurrentStateAndParams();
  const templates = useQuery({
    queryKey: ['InfosystemTemplatesPublished'],
    queryFn: () =>
      infosystemTemplatesList({ query: { page_size: 100 } }).then(
        (response) => response.data,
      ),
  });
  const customer = useQuery({
    queryKey: ['CalculatorCustomer', params.customer],
    queryFn: () =>
      customersRetrieve({
        path: { uuid: params.customer },
        query: { field: ['uuid', 'name'] },
      }).then((response) => response.data),
    enabled: Boolean(params.customer),
  });
  const initialValues = useMemo<Inputs>(
    () => ({
      template: params.template || templates.data?.[0]?.uuid,
      customer: customer.data
        ? { uuid: customer.data.uuid, name: customer.data.name }
        : null,
      tier: 'medium',
    }),
    [params.template, templates.data, customer.data],
  );
  if (templates.isLoading || (params.customer && customer.isLoading)) {
    return <LoadingSpinner />;
  }
  if (templates.error) {
    return <LoadingErred loadData={templates.refetch} />;
  }
  return (
    <div className={classNames(PAGE_CONTAINER_CLASSNAME, 'my-5')}>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalculatorIcon weight="bold" />
            {translate('Price calculator')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {templates.data?.length ? (
            <Form<Inputs>
              onSubmit={() => undefined}
              initialValues={initialValues}
              render={() => (
                <div className="flex flex-col gap-5">
                  <InputFields templates={templates.data} />
                  <TemplateContents templates={templates.data} />
                  <QuotePanel templates={templates.data} />
                </div>
              )}
            />
          ) : (
            <p className="text-tertiary">
              {translate('No templates have been published yet.')}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
