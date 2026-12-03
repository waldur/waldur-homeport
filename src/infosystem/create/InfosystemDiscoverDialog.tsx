import {
  CaretLeftIcon,
  CaretRightIcon,
  PencilSimpleIcon,
} from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FC, useCallback, useEffect, useMemo, useState } from 'react';
import {
  InfosystemEnvironment,
  infosystemComponentsList,
} from 'waldur-js-client';

import { BaseButton, ProgressStep } from 'waldur-ui';
import {
  WIZARD_BODY_CLASSNAME,
  WIZARD_CONTENT_CLASSNAME,
  WizardStepIndicator,
} from 'waldur-wizard';

import { getAllPages, MAX_PAGE_SIZE } from '@/core/api';
import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useNotify } from '@/store/notify';

import { toDetectionReport } from '../topology/detection';
import { DEPENDENCIES_QUERY_KEY } from '../topology/queries';

const ComponentWizardDialog = lazyComponent(() =>
  import('../components/ComponentWizardDialog').then((module) => ({
    default: module.ComponentWizardDialog,
  })),
);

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
  useScopeResources,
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
      getAllPages((page) =>
        infosystemComponentsList({
          query: {
            environment_uuid: infosystemUuid,
            page,
            page_size: MAX_PAGE_SIZE,
          },
        }),
      ).then((data) => data.map((component) => component.name)),
    staleTime: 0,
  });

/**
 * The "Discover components" wizard of an infosystem, in a dialog: pick
 * resources, group them into components, confirm the connections detected
 * between them, and review what will be added.
 */
export const InfosystemDiscoverDialog: FC<{
  resolve: { infosystem: InfosystemEnvironment; refetch?(): void };
}> = ({ resolve: { infosystem, refetch } }) => {
  const { closeDialog, openDialog } = useModal();
  const { showSuccess } = useNotify();
  const queryClient = useQueryClient();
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

  const resources = useScopeResources(draft.customerUuid, draft.projectUuid);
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
        // Shared ones are chosen apart from the resources.
        components: draft.components.filter((component) => component.reference),
        containers: [],
        componentsFor: chosenKey,
      });
      return;
    }
    if (suggestions.data) {
      setDraft({
        ...draft,
        components: [
          // Saved in the draft already, or shared from another
          // infosystem: kept as they are.
          ...draft.components.filter(
            (component) => component.uuid || component.reference,
          ),
          ...buildComponents(suggestions.data, auto, resources.data || [], [
            ...(draft.takenNames || []),
            ...draft.components
              .filter((component) => component.reference)
              .map((component) => component.name),
          ]),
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
      ? !componentNames.data
        ? translate("Loading the infosystem's components.")
        : undefined
      : step === 1 && !namesValid
        ? translate('Every component needs a name of its own.')
        : undefined;

  const save = async () => {
    setSaving(true);
    const outcome = await saveDiscoveredComponents(draft, setResults);
    setDraftState(outcome.draft);
    setSaving(false);
    // Connections may have been added even when something else failed.
    queryClient.invalidateQueries({
      queryKey: [DEPENDENCIES_QUERY_KEY, infosystem.uuid],
    });
    if (!outcome.ok) {
      // Shown on the review step, next to what failed.
      setStep(3);
      return;
    }
    showSuccess(translate('Components have been added.'));
    refetch?.();
    closeDialog();
  };

  const addReason = !draft.components.length
    ? translate('Choose resources to make components of.')
    : !namesValid
      ? translate('Every component needs a name of its own.')
      : undefined;

  const steps: ProgressStep[] = labels.map((label, index) => ({
    key: String(index),
    label,
    completed: index < step,
  }));

  return (
    <ModalDialog
      title={translate('Discover components')}
      subtitle={
        infosystem.project_name
          ? translate('For {name}, in project {project}', {
              name: infosystem.name,
              project: infosystem.project_name,
            })
          : translate('For {name}', { name: infosystem.name })
      }
      headerClassName="pb-4"
      bodyClassName="p-0"
      footer={
        <>
          {step > 0 ? (
            <BaseButton
              variant="tertiary"
              className="min-w-dialog-action me-auto"
              iconNode={<CaretLeftIcon weight="bold" />}
              label={translate('Back')}
              disabled={saving}
              disabledReason={translate('Adding the components.')}
              onClick={() => setStep(step - 1)}
              size="lg"
            />
          ) : (
            // For a component none of the resources makes: a planned one,
            // or an external service.
            <BaseButton
              variant="tertiary"
              className="me-auto"
              iconNode={<PencilSimpleIcon weight="bold" />}
              label={translate('Add manually')}
              onClick={() =>
                openDialog(ComponentWizardDialog, {
                  resolve: { infosystem, refetch },
                  size: 'lg',
                })
              }
              size="lg"
            />
          )}
          <CloseDialogButton />
          {step < labels.length - 1 ? (
            <BaseButton
              variant="primary"
              className="min-w-dialog-action"
              iconNode={<CaretRightIcon weight="bold" />}
              iconRight
              label={translate('Continue')}
              disabled={Boolean(blocker)}
              disabledReason={blocker}
              onClick={() => setStep(step + 1)}
              size="lg"
            />
          ) : (
            <BaseButton
              variant="primary"
              className="min-w-dialog-action"
              label={translate('Add components')}
              pending={saving}
              disabled={Boolean(addReason)}
              disabledReason={addReason}
              onClick={save}
              size="lg"
            />
          )}
        </>
      }
    >
      <div className={WIZARD_BODY_CLASSNAME} data-testid="infosystem-discover">
        <WizardStepIndicator
          steps={steps}
          value={steps[step]}
          // Earlier steps can be opened again; later ones are reached in order.
          onClick={(_, index) => index < step && setStep(index)}
        />
        <div className={WIZARD_CONTENT_CLASSNAME}>
          {step === 0 && (
            <ScopeStep
              draft={draft}
              onChange={setDraft}
              wholeOrganization={!infosystem.project}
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
              loading={
                draft.componentsFor !== chosenKey && !suggestions.isError
              }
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
        </div>
      </div>
    </ModalDialog>
  );
};
