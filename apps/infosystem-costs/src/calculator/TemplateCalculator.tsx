import {
  CalculatorIcon,
  FilePdfIcon,
  PencilSimpleIcon,
  PlusCircleIcon,
} from '@phosphor-icons/react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { FC, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Form, useForm, useFormState } from 'react-final-form';
import {
  AsyncSelectGroup,
  required,
  SelectGroup,
  StringGroup,
  SubmitButton,
} from 'waldur-form';
import { formatDate, formatISODate, translate } from 'waldur-i18n-runtime';
import {
  CategoryComponentRef,
  formatSizing,
  getEnvironmentKindLabel as getKindLabel,
  getRoleLabel,
  getTierOptions,
  LoadingErred,
  TemplatePreview,
} from 'waldur-infosystem';
import {
  customersRetrieve,
  DraftComponentRequest,
  EnvironmentKindEnum,
  InfosystemEnvironment,
  InfosystemTemplate,
  infosystemTemplatesApply,
  infosystemTemplatesCostPlanPdf,
  infosystemTemplatesDraftApply,
  infosystemTemplatesDraftCostPlanPdf,
  infosystemTemplatesDraftQuote,
  infosystemTemplatesList,
  infosystemTemplatesQuote,
  Quote,
  QuoteComponent,
  TierEnum,
} from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';
import { useManagedMutation } from 'waldur-shell';
import { Column, renderFieldOrDash, Table, useRowsTable } from 'waldur-table';
import {
  AccordionCard,
  BaseButton,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  CloseDialogButton,
  cn,
  LoadingSpinner,
  ModalDialog,
  NativeSelect,
  saveFile,
  StatCardGrid,
  useDebouncedValue,
  useModal,
} from 'waldur-ui';

import { SizedCategory, useSizedCategories } from '../categories';
import { environmentUrl } from '../links';
import { useRoute } from '../router';
import { defaultCurrency } from '../runtime';

import { organizationAutocomplete, projectAutocomplete } from './autocompletes';
import {
  chosenOfferings,
  costPlanRows,
  fileSlug,
  Excluded,
  excludedByPhase,
  excludedKey,
  isIncluded,
  Phase,
  PhaseCell,
  phaseCell,
  phaseMonthly,
  PHASES,
  TIMED_PHASES,
  TimedPhase,
} from './costPlan';
import {
  CUSTOM,
  DraftFunction,
  draftFromTemplate,
  draftRequest,
  getFunctionProblem,
  newFunction,
} from './draft';
import { FunctionsEditor } from './FunctionsEditor';
import { TemplateGallery } from './TemplateGallery';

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
    queryFn: ({ signal }) => {
      const body = {
        customer: request.customer,
        project: request.project,
        tier: request.tier,
        kind,
        choices: request.choices,
      };
      return (
        request.components
          ? infosystemTemplatesDraftQuote({
              body: { ...body, components: request.components },
              signal,
            })
          : infosystemTemplatesQuote({
              path: { uuid: request.template },
              body,
              signal,
            })
      ).then((response) => response.data);
    },
    enabled: Boolean(request),
    placeholderData: keepPreviousData,
  });

interface QuoteRequest {
  /** The published template priced; unused for a draft. */
  template: string;
  /** The functions of a draft, priced instead of a template's. */
  components: DraftComponentRequest[] | null;
  /** Null for list prices: no organization's discounts or plans. */
  customer: string | null;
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
        className={cn(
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

interface CreateValues {
  name: string;
}

const CreateFromQuoteDialog: FC<{
  resolve: {
    inputs: Inputs;
    choices: Choices;
    templateName: string;
    phases: TimedPhase[];
    components: DraftComponentRequest[] | null;
  };
}> = ({ resolve: { inputs, choices, templateName, phases, components } }) => {
  const { showErrorResponse } = useNotify();
  const apply = (kind: EnvironmentKindEnum, extra: object) => {
    const body = {
      project: inputs.project?.uuid || null,
      tier: inputs.tier,
      kind,
      choices,
      ...extra,
    };
    return (
      components
        ? infosystemTemplatesDraftApply({ body: { ...body, components } })
        : infosystemTemplatesApply({ path: { uuid: inputs.template }, body })
    ).then((response) => response.data);
  };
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
      // The new infosystem is managed in the portal.
      if (created?.uuid) {
        window.location.href = environmentUrl(created.uuid);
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
              {components
                ? translate(
                    'Its functions become planned components on the offerings chosen. Nothing is ordered.',
                  )
                : translate(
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

const QuotePanel: FC<{
  templates: InfosystemTemplate[];
  categories: SizedCategory[];
  /** The draft's functions that can be priced; null for a template. */
  components: DraftComponentRequest[] | null;
}> = ({ templates, categories, components }) => {
  const { values } = useFormState<Inputs>({ subscription: { values: true } });
  const { showErrorResponse } = useNotify();
  const [exporting, setExporting] = useState(false);
  const { openDialog } = useModal();
  const [choices, setChoices] = useState<Choices>({});
  const [excluded, setExcluded] = useState<Excluded>({});
  const isDraft = values.template === CUSTOM;
  // A choice belongs to the template's components: another template starts
  // from the cheapest offerings again, with every function in every phase.
  // A draft made from a template keeps its functions' uuids, and with them
  // its choices.
  useEffect(() => {
    if (values.template !== CUSTOM) {
      setChoices({});
      setExcluded({});
    }
  }, [values.template]);

  const request = useMemo<QuoteRequest | null>(
    () =>
      values.template && (!isDraft || components?.length)
        ? {
            template: values.template,
            components: isDraft ? components : null,
            customer: values.customer?.uuid || null,
            // A project is priced only with its organization.
            project: (values.customer?.uuid && values.project?.uuid) || null,
            tier: values.tier,
            choices,
          }
        : null,
    [
      values.template,
      isDraft,
      components,
      values.customer?.uuid,
      values.project?.uuid,
      values.tier,
      choices,
    ],
  );
  // A draft changes with every keystroke in its editor: it waits longer.
  const debounced = useDebouncedValue(request, isDraft ? 600 : 300);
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
    enabled: Boolean(values.template) && !isDraft,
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

  if (!request) {
    return (
      <p className="text-tertiary">
        {isDraft
          ? translate(
              'Name a function and choose its category to see the price.',
            )
          : translate('Choose a template to see the price.')}
      </p>
    );
  }
  if (production.isLoading) {
    return <LoadingSpinner />;
  }
  if (production.error || !production.data) {
    return <LoadingErred loadData={production.refetch} />;
  }
  const templateName = isDraft
    ? translate('Custom')
    : templates.find((item) => item.uuid === values.template)?.name || '';
  const categoryComponents = isDraft
    ? Object.fromEntries(
        categories.map((category) => [
          category.uuid,
          category.components.map((component) => ({
            type: component.type,
            name: component.name,
            measured_unit: component.measured_unit || '',
          })),
        ]),
      )
    : template.data?.category_components || {};
  // The prices on screen are for other inputs while new ones are asked for.
  const updating =
    debounced !== request ||
    production.isPlaceholderData ||
    test.isPlaceholderData ||
    staging.isPlaceholderData;
  const sizingText = (row: QuoteComponent) =>
    formatSizing(row.sizing, categoryComponents[row.category_uuid || '']);
  const exportRows = () =>
    costPlanRows({
      production: production.data,
      quotes,
      excluded,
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
        productionYearly: translate('Production running cost per year'),
      },
    });
  const exportPdf = async () => {
    setExporting(true);
    try {
      const body = {
        customer: request.customer,
        project: request.project,
        tier: request.tier,
        choices: request.choices,
        excluded: excludedByPhase(excluded),
      };
      const response = await (request.components
        ? infosystemTemplatesDraftCostPlanPdf({
            body: { ...body, components: request.components },
            parseAs: 'blob',
          })
        : infosystemTemplatesCostPlanPdf({
            path: { uuid: request.template },
            body,
            parseAs: 'blob',
          }));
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
    <div
      aria-busy={updating}
      className={cn('flex flex-col gap-5', updating && 'opacity-60')}
    >
      {updating && (
        <p className="mb-0 text-sm text-tertiary" role="status">
          {translate('Updating prices…')}
        </p>
      )}
      <div className="flex flex-col gap-2">
        <StatCardGrid
          stats={PHASES.map((phase) => ({
            label: getKindLabel(phase),
            value: translate('{price} / month', {
              price: money(monthly[phase]),
            }),
            footer:
              phase === 'production'
                ? translate('{price} per year', {
                    price: money(monthly.production * 12),
                  })
                : undefined,
          }))}
        />
        <p className="mb-0 text-sm text-tertiary">
          {request.customer
            ? translate(
                "The plans' prices as of {date}, net (excluding VAT) and before the organization's discounts and credit.",
                { date: formatDate(new Date()) },
              )
            : translate('List prices as of {date}, net (excluding VAT).', {
                date: formatDate(new Date()),
              })}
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
      <div className="flex justify-end">
        <BaseButton
          variant="primary"
          label={translate('Create infosystem')}
          iconNode={<PlusCircleIcon weight="bold" />}
          disabled={!values.customer?.uuid}
          tooltip={
            values.customer?.uuid
              ? undefined
              : translate('Choose the organization to create it in.')
          }
          onClick={() =>
            openDialog(CreateFromQuoteDialog, {
              resolve: {
                inputs: values,
                choices: chosen,
                templateName: isDraft ? '' : templateName,
                phases: extraPhases,
                components: request.components,
              },
            })
          }
        />
      </div>
    </div>
  );
};

const InputFields: FC = () => {
  const { values } = useFormState<Inputs>({ subscription: { values: true } });
  const loadOrganizations = useMemo(() => organizationAutocomplete(), []);
  const loadProjects = useMemo(
    () => projectAutocomplete(values.customer?.uuid),
    [values.customer?.uuid],
  );
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-x-5">
      <AsyncSelectGroup
        name="customer"
        label={translate('Organization')}
        description={translate(
          'Its own prices and the plans it may order; list prices if empty.',
        )}
        placeholder={translate('List prices')}
        loadOptions={loadOrganizations}
        defaultOptions
        getOptionValue={(option) => option.uuid}
        getOptionLabel={(option) => option.name || option.uuid}
        isClearable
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

/** What the template costs in production for the inputs above, as is. */
const TemplatePrice: FC<{ template: string }> = ({ template }) => {
  const { values } = useFormState<Inputs>({ subscription: { values: true } });
  const request = useMemo<QuoteRequest>(
    () => ({
      template,
      components: null,
      customer: values.customer?.uuid || null,
      project: (values.customer?.uuid && values.project?.uuid) || null,
      tier: values.tier,
      choices: {},
    }),
    [template, values.customer?.uuid, values.project?.uuid, values.tier],
  );
  const { data, error, isPlaceholderData } = usePhaseQuote(
    request,
    'production',
  );
  if (error) {
    return (
      <span className="text-tertiary">{translate('Unable to price it.')}</span>
    );
  }
  if (!data) {
    return <span className="text-tertiary">{translate('Pricing…')}</span>;
  }
  return (
    <span className={cn('flex flex-col', isPlaceholderData && 'opacity-60')}>
      <span className="text-tertiary">
        {translate('Production from')}{' '}
        <span className="font-semibold text-primary">
          {translate('{price} / month', { price: money(Number(data.monthly)) })}
        </span>
      </span>
      {!data.complete && (
        <span className="text-xs text-warning">
          {translate('No offering covers some functions.')}
        </span>
      )}
    </span>
  );
};

/** The chosen template's functions and connections, folded until asked for. */
const TemplateContents: FC<{
  templates: InfosystemTemplate[];
  onCustomize(template: InfosystemTemplate): void;
}> = ({ templates, onCustomize }) => {
  const { values } = useFormState<Inputs>({ subscription: { values: true } });
  const template = templates.find((item) => item.uuid === values.template);
  if (!template) return null;
  return (
    <div className="flex flex-col gap-2">
      <AccordionCard
        title={translate('What the template contains')}
        count={template.components?.length || 0}
        size="sm"
      >
        <TemplatePreview template={template} />
      </AccordionCard>
      <div>
        <BaseButton
          variant="tertiary"
          size="sm"
          label={translate('Change its functions')}
          iconNode={<PencilSimpleIcon weight="bold" />}
          onClick={() => onCustomize(template)}
        />
      </div>
    </div>
  );
};

/**
 * The calculator under its inputs: a template's contents or the functions
 * of the user's own, and their price. The draft is kept while other
 * templates are looked at, and comes back with "Your own functions".
 */
const CalculatorBody: FC<{
  templates: InfosystemTemplate[];
  categories: SizedCategory[];
}> = ({ templates, categories }) => {
  const form = useForm<Inputs>();
  const { values } = useFormState<Inputs>({ subscription: { values: true } });
  const isDraft = values.template === CUSTOM;
  const defaultCategory =
    categories.find((category) => category.default_vm_category)?.uuid ||
    categories[0]?.uuid ||
    '';
  const [functions, setFunctions] = useState<DraftFunction[]>([]);
  useEffect(() => {
    if (isDraft && !functions.length) {
      setFunctions([newFunction(translate('Function 1'), defaultCategory)]);
    }
  }, [isDraft, functions.length, defaultCategory]);
  const problems = useMemo(
    () =>
      Object.fromEntries(
        functions.map((item) => [
          item.uuid,
          getFunctionProblem(item, functions, {
            name: translate('Name the function.'),
            category: translate('Choose its category.'),
            duplicate: translate('Another function has this name.'),
          }),
        ]),
      ),
    [functions],
  );
  const components = useMemo(
    () =>
      isDraft ? draftRequest(functions, (item) => !problems[item.uuid]) : null,
    [isDraft, functions, problems],
  );
  return (
    <div className="flex flex-col gap-5">
      <InputFields />
      <TemplateGallery
        templates={templates}
        value={values.template}
        onChange={(value) => form.change('template', value)}
        renderPrice={(template) => <TemplatePrice template={template.uuid} />}
      />
      {isDraft ? (
        <section className="flex flex-col gap-2">
          <h5 className="mb-0">{translate('Functions')}</h5>
          <p className="mb-0 text-sm text-tertiary">
            {translate(
              'Each function is priced on the offerings of its category that can provide it. Size is applied on top, and test and staging run smaller copies.',
            )}
          </p>
          <FunctionsEditor
            functions={functions}
            categories={categories}
            problems={problems}
            onChange={setFunctions}
          />
        </section>
      ) : (
        <TemplateContents
          templates={templates}
          onCustomize={(template) => {
            setFunctions(draftFromTemplate(template.components));
            form.change('template', CUSTOM);
          }}
        />
      )}
      <QuotePanel
        templates={templates}
        categories={categories}
        components={components}
      />
    </div>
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
  const { params: search } = useRoute();
  const params = {
    template: search.get('template') ?? undefined,
    customer: search.get('customer') ?? undefined,
  };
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
  const categories = useSizedCategories();
  const initialValues = useMemo<Inputs>(
    () => ({
      template: params.template || templates.data?.[0]?.uuid || CUSTOM,
      customer: customer.data
        ? { uuid: customer.data.uuid, name: customer.data.name }
        : null,
      tier: 'medium',
    }),
    [params.template, templates.data, customer.data],
  );
  if (
    templates.isLoading ||
    categories.isLoading ||
    (params.customer && customer.isLoading)
  ) {
    return <LoadingSpinner />;
  }
  if (templates.error) {
    return <LoadingErred loadData={templates.refetch} />;
  }
  if (categories.error) {
    return <LoadingErred loadData={categories.refetch} />;
  }
  return (
    <div>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalculatorIcon weight="bold" />
            {translate('Price calculator')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Form<Inputs>
            onSubmit={() => undefined}
            initialValues={initialValues}
            render={() => (
              <CalculatorBody
                templates={templates.data || []}
                categories={categories.data || []}
              />
            )}
          />
        </CardContent>
      </Card>
    </div>
  );
};
