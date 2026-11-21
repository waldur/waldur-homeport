import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowSquareOutIcon,
} from '@phosphor-icons/react';
import { useRouter } from '@uirouter/react';
import { FC, useCallback, useEffect, useRef, useState } from 'react';
import { useForm, useFormState } from 'react-final-form';
import {
  Customer,
  HeldResource,
  Infosystem,
  infosystemsCreate,
} from 'waldur-js-client';

import {
  AlertItem,
  BaseButton,
  ProgressStep,
  PropertyItem,
  PropertyList,
} from 'waldur-ui';
import {
  Wizard,
  WizardFooterRenderProps,
  WizardModal,
  WizardStepProps,
} from 'waldur-wizard';

import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { useNotify } from '@/store/notify';

import {
  InfosystemFormFields,
  InfosystemFormValues,
  toInfosystemBody,
  toInfosystemFormValues,
} from '../InfosystemFormFields';
import { getRoleLabel } from '../utils';

import { CreationProgress } from './CreationProgress';
import {
  ComponentResult,
  createSuggestedComponents,
  describeSuggestionSelector,
  getSelectedRows,
  SuggestionRow,
  toSuggestionRows,
} from './discovery';
import { SuggestionsPicker } from './SuggestionsPicker';
import { useNewInfosystemDiscovery } from './useDiscovery';

export interface CreateWizardValues extends InfosystemFormValues {
  suggestions?: SuggestionRow[];
  held?: HeldResource[];
  /** The organization and project the suggestions were found for. */
  discoveredFor?: string;
}

interface WizardData {
  customerUuid?: string;
  created?: Infosystem;
  results?: ComponentResult[];
}

const steps: ProgressStep[] = [
  { key: 'basics', label: translate('Basics'), completed: false },
  { key: 'discover', label: translate('Discover'), completed: false },
  { key: 'review', label: translate('Review & create'), completed: false },
];

const scopeOf = (values: CreateWizardValues, customerUuid?: string) =>
  `${customerUuid || values.customer?.uuid || ''}/${values.project?.uuid || ''}`;

const BasicsStep: FC<WizardStepProps> = (props) => (
  <WizardModal {...props}>
    <InfosystemFormFields customerUuid={props.data.customerUuid} autoFocus />
  </WizardModal>
);

const DiscoverStep: FC<WizardStepProps> = (props) => {
  const form = useForm<CreateWizardValues>();
  const { values } = useFormState<CreateWizardValues>();
  const customerUuid = props.data.customerUuid || values.customer?.uuid;
  const scope = scopeOf(values, props.data.customerUuid);
  const { data, isLoading, isError, refetch } = useNewInfosystemDiscovery(
    customerUuid,
    values.project?.uuid,
  );
  // Found again only when the organization or project changed, so names and
  // roles edited here survive going back and forth between the steps.
  useEffect(() => {
    if (data && values.discoveredFor !== scope) {
      form.batch(() => {
        form.change('suggestions', toSuggestionRows(data));
        form.change('held', data.held);
        form.change('discoveredFor', scope);
      });
    }
  }, [data, scope, values.discoveredFor, form]);

  return (
    <WizardModal {...props}>
      <p className="text-sm text-tertiary">
        {translate(
          'Resources of the organization that no infosystem holds yet, grouped by offering and name. Choose the ones that make up this infosystem.',
        )}
      </p>
      {isLoading || (data && values.discoveredFor !== scope) ? (
        <LoadingSpinner />
      ) : isError ? (
        <LoadingErred
          loadData={refetch}
          message={translate('Unable to discover resources.')}
        />
      ) : (
        <SuggestionsPicker
          rows={values.suggestions || []}
          held={values.held || []}
          onChange={(rows) => form.change('suggestions', rows)}
        />
      )}
    </WizardModal>
  );
};

const ReviewStep: FC<WizardStepProps> = (props) => {
  const { values } = useFormState<CreateWizardValues>();
  const selected = getSelectedRows(values.suggestions);
  const { created, results } = props.data as WizardData;
  return (
    <WizardModal {...props}>
      <PropertyList variant="summary">
        <PropertyItem label={translate('Name')} value={values.name} />
        {values.customer && (
          <PropertyItem
            label={translate('Organization')}
            value={values.customer.name}
          />
        )}
        <PropertyItem
          label={translate('Project')}
          value={values.project?.name || translate('Whole organization')}
        />
        <PropertyItem
          label={translate('External reference')}
          value={values.external_ref}
        />
        <PropertyItem
          label={translate('Description')}
          value={values.description}
        />
      </PropertyList>
      <h5 className="mt-4 mb-2">{translate('Components')}</h5>
      {results ? (
        <CreationProgress results={results} />
      ) : selected.length ? (
        <ul className="mb-0 ps-4 list-disc">
          {selected.map((row) => (
            <li key={row.key}>
              <span className="font-medium">{row.name}</span>
              {' · '}
              {getRoleLabel(row.role)}
              <span className="block text-sm text-tertiary">
                {describeSuggestionSelector(row.suggestion)}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-tertiary mb-0">
          {translate('None for now: components can be added later.')}
        </p>
      )}
      {created && results?.some((result) => result.status === 'failed') && (
        <AlertItem
          variant="warning"
          className="mt-4"
          title={translate(
            'The infosystem was created, but some components were not added.',
          )}
          body={translate(
            'Open the infosystem to add them by hand or discover components again.',
          )}
        />
      )}
    </WizardModal>
  );
};

const wizardForms = [BasicsStep, DiscoverStep, ReviewStep];

const INITIAL_VALUES = toInfosystemFormValues();

/**
 * Adds an infosystem in three steps: what it is, which resources make it up
 * (discovered among those no infosystem holds yet), and a review. Creating
 * it creates the chosen components one by one; the infosystem stays even
 * when some of them fail.
 */
export const InfosystemCreateWizard: FC<{
  resolve: { customer?: Pick<Customer, 'uuid'>; refetch?(): void };
}> = ({ resolve: { customer, refetch } }) => {
  const router = useRouter();
  const { closeDialog } = useModal();
  const { showSuccess, showErrorResponse } = useNotify();
  const created = useRef<Infosystem>(undefined);
  const [results, setResults] = useState<ComponentResult[]>();

  const openInfosystem = useCallback(
    (infosystem: Infosystem) => {
      closeDialog();
      router.stateService.go('infosystem.components', {
        infosystem_uuid: infosystem.uuid,
      });
    },
    [closeDialog, router],
  );

  const onSubmit = async (values: CreateWizardValues) => {
    // A second press after a partial failure must not create it again.
    if (created.current) {
      openInfosystem(created.current);
      return;
    }
    let infosystem: Infosystem;
    try {
      infosystem = (
        await infosystemsCreate({
          body: {
            ...toInfosystemBody(values),
            customer: customer?.uuid || values.customer?.uuid,
          },
        })
      ).data;
    } catch (error) {
      showErrorResponse(error, translate('Unable to create infosystem.'));
      return;
    }
    created.current = infosystem;
    refetch?.();
    const outcome = await createSuggestedComponents(
      infosystem.uuid,
      getSelectedRows(values.suggestions),
      setResults,
    );
    if (outcome.every((result) => result.status === 'done')) {
      showSuccess(translate('Infosystem has been created.'));
      openInfosystem(infosystem);
    }
  };

  const renderFooter = (props: WizardFooterRenderProps<CreateWizardValues>) => {
    const back = props.step > 0 && !created.current && (
      <BaseButton
        onClick={props.onPrev}
        variant="tertiary"
        className="me-auto"
        iconNode={<ArrowLeftIcon weight="bold" />}
        label={translate('Back')}
        size="lg"
      />
    );
    if (props.step === 1) {
      return (
        <>
          {back}
          <CloseDialogButton />
          <BaseButton
            variant="secondary"
            label={translate('Skip — add components later')}
            size="lg"
            onClick={() => {
              props.form.change(
                'suggestions',
                (props.values.suggestions || []).map((row) => ({
                  ...row,
                  selected: false,
                })),
              );
              props.handleSubmit();
            }}
          />
          <SubmitButton
            submitting={props.submitting}
            disabled={props.invalid}
            label={translate('Next')}
            iconNode={<ArrowRightIcon weight="bold" />}
          />
        </>
      );
    }
    if (props.step === 2 && created.current) {
      return (
        <>
          <CloseDialogButton />
          <BaseButton
            variant="primary"
            label={translate('Open infosystem')}
            iconNode={<ArrowSquareOutIcon weight="bold" />}
            size="lg"
            onClick={() => openInfosystem(created.current)}
          />
        </>
      );
    }
    return (
      <>
        {back}
        <CloseDialogButton />
        <SubmitButton
          submitting={props.submitting}
          disabled={props.invalid}
          label={props.step === 2 ? translate('Create') : translate('Next')}
          iconNode={
            props.step === 2 ? undefined : <ArrowRightIcon weight="bold" />
          }
        />
      </>
    );
  };

  return (
    <Wizard<CreateWizardValues>
      title={translate('Add infosystem')}
      steps={steps}
      wizardForms={wizardForms}
      initialValues={INITIAL_VALUES}
      onSubmit={onSubmit}
      renderFooter={renderFooter}
      data={
        {
          customerUuid: customer?.uuid,
          created: created.current,
          results,
        } as WizardData
      }
    />
  );
};
