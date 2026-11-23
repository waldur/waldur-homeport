import { ArrowLeftIcon, ArrowRightIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from '@uirouter/react';
import { FC, useCallback, useEffect, useMemo, useState } from 'react';
import { Infosystem, infosystemComponentsList } from 'waldur-js-client';

import { BaseButton, ProgressSteps } from 'waldur-ui';

import { translate } from '@/i18n';
import { useTitle } from '@/navigation/title';
import { useNotify } from '@/store/notify';

import { toDetectionReport } from '../topology/detection';
import { useCurrentInfosystem } from '../workspace/useCurrentInfosystem';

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
import { SaveResult, saveDiscoveredComponents } from './persist';
import {
  useDetectedConnections,
  useHeldResources,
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

/** The names of the infosystem's components, which new ones may not take. */
const useComponentNames = (infosystemUuid: string) =>
  useQuery({
    queryKey: ['infosystem-component-names', infosystemUuid],
    queryFn: () =>
      infosystemComponentsList({
        query: { infosystem_uuid: infosystemUuid, page_size: 300 },
      }).then(({ data }) => data.map((component) => component.name)),
    staleTime: 0,
  });

/**
 * The full-page "Discover components" flow of an infosystem: pick resources,
 * group them into components, confirm the connections detected between
 * them, and review what will be added.
 */
const DiscoverView: FC<{ infosystem: Infosystem }> = ({ infosystem }) => {
  const router = useRouter();
  useTitle(translate('Discover components'));
  const { showSuccess } = useNotify();
  const componentNames = useComponentNames(infosystem.uuid);

  const [draft, setDraftState] = useState<WizardDraft>(() => ({
    ...emptyDraft(infosystem.customer, infosystem.customer_name),
    name: infosystem.name,
    infosystemUuid: infosystem.uuid,
    projectUuid: infosystem.project || undefined,
    projectName: infosystem.project_name || undefined,
  }));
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

  const takenNames = componentNames.data;
  useEffect(() => {
    if (takenNames) {
      setDraftState((current) => ({ ...current, takenNames }));
    }
  }, [takenNames]);

  // An infosystem of the whole organization picks its resources one
  // project at a time.
  const projects = useProjects(
    infosystem.project ? undefined : draft.customerUuid,
  );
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
          ...buildComponents(
            suggestions.data,
            auto,
            resources.data || [],
            draft.takenNames,
          ),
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
  const nameErrors = getComponentNameErrors(draft.components, draft.takenNames);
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
      ? !draft.projectUuid
        ? translate('Choose a project.')
        : !componentNames.data
          ? translate("Loading the infosystem's components.")
          : undefined
      : step === 1 && !namesValid
        ? translate('Every component needs a name of its own.')
        : undefined;

  const leave = () =>
    router.stateService.go('infosystem.components', {
      infosystem_uuid: infosystem.uuid,
    });

  const save = async () => {
    setSaving(true);
    const outcome = await saveDiscoveredComponents(draft, setResults);
    setDraftState(outcome.draft);
    setSaving(false);
    if (!outcome.ok) {
      // Shown on the review step, next to what failed.
      setStep(3);
      return;
    }
    showSuccess(translate('Components have been added.'));
    leave();
  };

  const addReason = !draft.components.length
    ? translate('Choose resources to make components of.')
    : !namesValid
      ? translate('Every component needs a name of its own.')
      : undefined;

  return (
    <div
      className="flex flex-col gap-5 pb-24"
      data-testid="infosystem-discover"
    >
      <header className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="mb-0 text-2xl font-semibold">
            {translate('Discover components')}
          </h1>
          <p className="mb-0 text-sm text-tertiary">
            {infosystem.project_name
              ? translate('For {name}, in project {project}', {
                  name: infosystem.name,
                  project: infosystem.project_name,
                })
              : translate('For {name}', { name: infosystem.name })}
          </p>
        </div>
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
            projects={
              infosystem.project
                ? undefined
                : (projects.data || []).map(({ uuid, name }) => ({
                    uuid,
                    name,
                  }))
            }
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
        {step < labels.length - 1 ? (
          <BaseButton
            variant="primary"
            className="ms-auto"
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
            className="ms-auto"
            label={translate('Add components')}
            pending={saving}
            disabled={Boolean(addReason)}
            disabledReason={addReason}
            onClick={save}
          />
        )}
      </footer>
    </div>
  );
};

export const InfosystemDiscoverPage: FC = () => {
  const { data: infosystem } = useCurrentInfosystem();
  return infosystem ? <DiscoverView infosystem={infosystem} /> : null;
};
