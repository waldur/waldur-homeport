import { ArrowLeftIcon, ArrowRightIcon } from '@phosphor-icons/react';
import { useCurrentStateAndParams, useRouter } from '@uirouter/react';
import { FC, useCallback, useEffect, useMemo, useState } from 'react';

import {
  Badge,
  BaseButton,
  IBreadcrumbItem,
  ProgressSteps,
  useBreadcrumbs,
} from 'waldur-ui';

import { translate } from '@/i18n';
import { usePresetBreadcrumbItems } from '@/navigation/header/breadcrumb/utils';
import { useTitle } from '@/navigation/title';
import { useNotify } from '@/store/notify';
import { useCustomer } from '@/workspace/hooks';

import { toDetectionReport } from '../topology/detection';

import { ComponentsStep } from './ComponentsStep';
import {
  buildComponents,
  emptyDraft,
  getChosenResources,
  getComponentNameErrors,
  getHeldMap,
  mergeDetected,
  WizardDraft,
} from './model';
import { SaveResult, saveInfosystemDraft } from './persist';
import {
  useDetectedConnections,
  useHeldResources,
  useOrganizations,
  useProjectResources,
  useProjects,
  useSuggestions,
} from './queries';
import { ReviewStep } from './ReviewStep';
import { ScopeStep } from './ScopeStep';
import { TopologyStep } from './TopologyStep';

const getStepLabels = () => [
  translate('Scope'),
  translate('Components and roles'),
  translate('Topology'),
  translate('Review'),
];

/** The components with their resources, as detection sees them. */
const componentsSignature = (draft: WizardDraft) =>
  JSON.stringify(
    draft.components.map((component) => [
      component.key,
      component.name.trim(),
      component.resources.map((resource) => resource.uuid),
    ]),
  );

/**
 * The full-page "Create infosystem" wizard: pick the project's resources,
 * group them into components, confirm the connections detected between them,
 * and review what will be created. "Save as draft" keeps what is filled in
 * so far as a draft infosystem.
 */
export const InfosystemCreatePage: FC = () => {
  const router = useRouter();
  const { state, params } = useCurrentStateAndParams();
  const workspaceCustomer = useCustomer();
  // Under an organization its workspace names it; the global page takes
  // ?customer= or asks.
  const fixedCustomer =
    state.name === 'organization-infosystem-create'
      ? workspaceCustomer
      : undefined;
  useTitle(translate('Create infosystem'));
  const { showSuccess } = useNotify();

  // A full page of its own: the trail is the way back.
  const { getOrganizationsBreadcrumbItem, getOrganizationBreadcrumbItem } =
    usePresetBreadcrumbItems();
  const breadcrumbItems = useMemo<IBreadcrumbItem[]>(
    () => [
      ...(fixedCustomer
        ? [
            getOrganizationsBreadcrumbItem(),
            getOrganizationBreadcrumbItem(fixedCustomer),
            {
              key: 'organization-infosystems',
              text: translate('Infosystems'),
              to: 'organization-infosystems',
              params: { uuid: fixedCustomer.uuid },
            },
          ]
        : [
            {
              key: 'infosystems',
              text: translate('Infosystems'),
              to: 'infosystems',
            },
          ]),
      {
        key: 'infosystem-create',
        text: translate('Create infosystem'),
        active: true,
      },
    ],
    [fixedCustomer],
  );
  useBreadcrumbs(breadcrumbItems);

  const [draft, setDraftState] = useState<WizardDraft>(() =>
    emptyDraft(
      fixedCustomer?.uuid || params.customer || undefined,
      fixedCustomer?.name,
    ),
  );
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [results, setResults] = useState<SaveResult[]>();

  // Connections never outlive their components.
  const setDraft = useCallback(
    (next: WizardDraft) =>
      setDraftState(() => {
        const keys = new Set(next.components.map((component) => component.key));
        return {
          ...next,
          connections: next.connections.filter(
            (c) => keys.has(c.from) && keys.has(c.to),
          ),
        };
      }),
    [],
  );

  // The workspace may name its organization after the first render.
  const fixedUuid = fixedCustomer?.uuid;
  const fixedName = fixedCustomer?.name;
  useEffect(() => {
    if (fixedUuid) {
      setDraftState((current) =>
        current.customerUuid === fixedUuid
          ? current
          : { ...current, customerUuid: fixedUuid, customerName: fixedName },
      );
    }
  }, [fixedUuid, fixedName]);

  const organizations = useOrganizations(!fixedCustomer);
  const projects = useProjects(draft.customerUuid);
  const resources = useProjectResources(draft.projectUuid);
  const heldQuery = useHeldResources(draft.customerUuid, draft.projectUuid);
  const held = useMemo(
    () => getHeldMap(heldQuery.data?.held),
    [heldQuery.data],
  );
  const heldUuids = useMemo(() => new Set(held.keys()), [held]);
  const { manual, auto } = useMemo(
    () => getChosenResources(draft, resources.data || [], heldUuids),
    [draft, resources.data, heldUuids],
  );
  const chosenUuids = useMemo(
    () => [...manual, ...auto].map((resource) => resource.uuid).sort(),
    [manual, auto],
  );
  const chosenKey = chosenUuids.join(',');

  const suggestions = useSuggestions(
    draft.customerUuid,
    draft.projectUuid,
    chosenUuids,
    step >= 1 && draft.componentsFor !== chosenKey && chosenUuids.length > 0,
  );
  // Suggested again only when the selection changed, so that names, roles,
  // merges and splits survive going back and forth.
  useEffect(() => {
    if (step < 1 || draft.componentsFor === chosenKey) return;
    if (!chosenUuids.length) {
      setDraft({
        ...draft,
        components: [],
        containers: [],
        componentsFor: chosenKey,
      });
      return;
    }
    if (suggestions.data) {
      setDraft({
        ...draft,
        components: [
          // Saved in the draft already: kept as they are.
          ...draft.components.filter((component) => component.uuid),
          ...buildComponents(suggestions.data, auto, resources.data || []),
        ],
        containers: suggestions.data.containers || [],
        componentsFor: chosenKey,
      });
    }
  }, [
    step,
    chosenKey,
    chosenUuids.length,
    suggestions.data,
    draft,
    auto,
    resources.data,
    setDraft,
  ]);

  const signature = componentsSignature(draft);
  const nameErrors = getComponentNameErrors(draft.components);
  const namesValid = Object.keys(nameErrors).length === 0;
  const detection = useDetectedConnections(
    draft.customerUuid,
    draft.projectUuid,
    draft.components,
    signature,
    step >= 2 &&
      draft.connectionsFor !== signature &&
      draft.components.length > 1 &&
      namesValid,
  );
  useEffect(() => {
    if (step < 2 || draft.connectionsFor === signature) return;
    if (draft.components.length < 2) {
      setDraft({
        ...draft,
        detection: undefined,
        connectionsFor: signature,
      });
      return;
    }
    if (detection.data) {
      const keyOfName = new Map(
        draft.components.map((component) => [
          component.name.trim(),
          component.key,
        ]),
      );
      setDraft({
        ...draft,
        connections: mergeDetected(
          detection.data.dependencies || [],
          keyOfName,
          draft.connections,
          new Set(draft.components.map((component) => component.key)),
        ),
        detection: toDetectionReport(detection.data),
        connectionsFor: signature,
      });
    }
  }, [step, signature, detection.data, draft, setDraft]);

  const labels = getStepLabels();
  const blocker =
    step === 0
      ? !draft.name.trim()
        ? translate('Give the infosystem a name.')
        : !draft.projectUuid
          ? translate('Choose a project.')
          : undefined
      : step === 1 && !namesValid
        ? translate('Every component needs a name of its own.')
        : undefined;

  const leave = () =>
    fixedCustomer
      ? router.stateService.go('organization-infosystems', {
          uuid: fixedCustomer.uuid,
        })
      : router.stateService.go('infosystems');

  const save = async (activate: boolean) => {
    setSaving(true);
    const outcome = await saveInfosystemDraft(draft, activate, setResults);
    setDraftState(outcome.draft);
    setSaving(false);
    if (!outcome.ok) {
      // Shown on the review step, next to what failed.
      setStep(3);
      return;
    }
    if (activate) {
      showSuccess(translate('Infosystem has been created.'));
      router.stateService.go('infosystem.components', {
        infosystem_uuid: outcome.draft.infosystemUuid,
      });
    } else {
      showSuccess(translate('The draft has been saved.'));
    }
  };

  const draftReason = !draft.name.trim()
    ? translate('Give the infosystem a name.')
    : !draft.customerUuid
      ? translate('Choose an organization.')
      : !namesValid
        ? translate('Every component needs a name of its own.')
        : undefined;

  return (
    <div className="flex flex-col gap-5 pb-24" data-testid="infosystem-create">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="mb-0 text-2xl font-semibold">
          {translate('Create infosystem')}
        </h1>
        <Badge variant="neutral">{translate('Draft')}</Badge>
        <BaseButton
          variant="tertiary"
          className="ms-auto"
          label={translate('Cancel')}
          onClick={leave}
        />
      </header>

      <ProgressSteps
        className="rounded-lg py-4"
        activeIndex={step}
        steps={labels.map((label, index) => ({
          key: String(index),
          label,
          completed: index < step,
        }))}
        // Earlier steps can be opened again; later ones are reached in order.
        onClick={(_, index) => index < step && setStep(index)}
      />

      <main>
        {step === 0 && (
          <ScopeStep
            draft={draft}
            onChange={setDraft}
            organizations={
              fixedCustomer
                ? undefined
                : (organizations.data || []).map(({ uuid, name }) => ({
                    uuid,
                    name,
                  }))
            }
            projects={projects.data?.map(({ uuid, name }) => ({ uuid, name }))}
            resources={resources.data}
            resourcesLoading={resources.isLoading || heldQuery.isLoading}
            resourcesErred={resources.isError || heldQuery.isError}
            reloadResources={() => {
              resources.refetch();
              heldQuery.refetch();
            }}
            held={held}
            containers={heldQuery.data?.containers}
            manual={manual}
            auto={auto}
          />
        )}
        {step === 1 && (
          <ComponentsStep
            draft={draft}
            onChange={setDraft}
            resources={resources.data}
            containers={heldQuery.data?.containers}
            loading={draft.componentsFor !== chosenKey && !suggestions.isError}
            erred={suggestions.isError}
            reload={() => suggestions.refetch()}
          />
        )}
        {step === 2 && (
          <TopologyStep
            draft={draft}
            onChange={setDraft}
            loading={draft.connectionsFor !== signature && !detection.isError}
            erred={detection.isError}
            reload={() => detection.refetch()}
          />
        )}
        {step === 3 && (
          <ReviewStep
            draft={draft}
            chosenCount={manual.length + auto.length}
            autoCount={auto.length}
            results={results}
            onEdit={setStep}
          />
        )}
      </main>

      <footer className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 border-t border-secondary bg-page py-4">
        <BaseButton
          variant="tertiary"
          iconNode={<ArrowLeftIcon weight="bold" />}
          label={translate('Back')}
          disabled={step === 0 || saving}
          disabledReason={translate('This is the first step.')}
          onClick={() => setStep(step - 1)}
        />
        <span className="text-sm text-tertiary" data-testid="step-indicator">
          {translate('Step {n} of {m} — {label}', {
            n: step + 1,
            m: labels.length,
            label: labels[step],
          })}
        </span>
        <BaseButton
          variant="secondary"
          className="ms-auto"
          label={translate('Save as draft')}
          pending={saving}
          disabled={Boolean(draftReason)}
          disabledReason={draftReason}
          onClick={() => save(false)}
        />
        {step < labels.length - 1 ? (
          <BaseButton
            variant="primary"
            iconNode={<ArrowRightIcon weight="bold" />}
            iconRight
            label={translate('Continue')}
            disabled={Boolean(blocker)}
            disabledReason={blocker}
            onClick={() => setStep(step + 1)}
          />
        ) : (
          <BaseButton
            variant="primary"
            label={translate('Create infosystem')}
            pending={saving}
            onClick={() => save(true)}
          />
        )}
      </footer>
    </div>
  );
};
