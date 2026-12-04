import { useRouter } from '@uirouter/react';
import { get } from 'es-toolkit/compat';
import { FORM_ERROR } from 'final-form';
import arrayMutators from 'final-form-arrays';
import { DateTime } from 'luxon';
import {
  FC,
  createRef,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Form, useForm } from 'react-final-form';
import { useSelector } from 'react-redux';
import {
  OrderDetails,
  PublicOfferingDetails,
  marketplaceOrdersCreate,
  marketplaceOrdersUpdateAttachment,
  Offering,
  ProviderPlanDetails as Plan,
} from 'waldur-js-client';

import { StepCard } from 'waldur-ui';

import { fileSerializer, formDataOptions } from '@/core/api';
import { parseDate } from '@/core/dateUtils';
import { getErrorBody } from '@/core/ErrorMessageFormatter';
import { getInitialValues, syncFiltersToURL } from '@/core/filters';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { getCustomer } from '@/customer/utils';
import { NavigationBlocker } from '@/form/NavigationBlocker';
import { SidebarLayout } from '@/form/SidebarLayout';
import { translate } from '@/i18n';
import { splitOptionErrors } from '@/marketplace/common/optionErrors';
import {
  getOptionGroupKeys,
  getOptionGroupLabel,
} from '@/marketplace/common/optionGroups';
import { getHiddenOptionKeys } from '@/marketplace/common/optionVisibility';
import { getDefaultSpendingLimits } from '@/marketplace/common/spendingLimits';
import { useModal } from '@/modal/actions';
import { INSTANCE_TYPE } from '@/openstack/constants';
import { calculateSystemVolumeSize } from '@/openstack/openstack-instance/utils';
import { PermissionEnum } from '@/permissions/enums';
import { hasPermissionOnAnyScope } from '@/permissions/hasPermission';
import { MARKETPLACE_RANCHER } from '@/rancher/cluster/create/constants';
import { useNotify } from '@/store/notify';
import { useCustomer, useProject, useUser } from '@/workspace/hooks';

import { getOrderFormComponent } from '../common/registry';
import { DeployFormData, Limits } from '../common/types';
import { formatOrderForCreate } from '../details/utils';
import { getMarketplaceFilters } from '../landing/filter/store/selectors';
import { scrollToSectionById } from '../offerings/utils';
import { isExperimentalUiComponentsVisible } from '../utils';

import {
  CLOUD_REGION_STEP_ID,
  getOfferingChoiceError,
  isAggregateOffering,
} from './aggregateOffering';
import { DeployPageActions } from './DeployPageActions';
import { DeployPageSidebar } from './DeployPageSidebar';
import { resolveCustomer, resolveProject } from './initUtils';
import { useOrderFormData } from './selectors';
import { isPartitionQosRequired } from './steps/FormQoSSelectionStep';
import { isOrderStartDateRequired } from './steps/useOrderStartDateBounds';
import { OfferingConfigurationFormStep } from './types';
import { useDefaultLimits } from './useDefaultLimits';
import { useDefaultPlan } from './useDefaultPlan';
import { useDerivedLimits } from './useDerivedLimits';
import { hasStepWithField, isMissingRequiredPlan } from './utils';

import './DeployPage.scss';

interface DeployPageProps {
  offering: Offering;
  limits?: Limits;
  previewMode?: boolean;
  initialLimits?: Limits;
  plan?: Plan;
}

interface BaseDeployPageProps extends DeployPageProps {
  order?: OrderDetails;
  selectedOffering: Offering;
  inputFormSteps: OfferingConfigurationFormStep[];
  initialLimits?: Limits;
  plan?: Plan;
  updateMode?: boolean;
}

export const BaseDeployPage = ({
  inputFormSteps,
  selectedOffering,
  ...props
}: BaseDeployPageProps) => {
  const form = useForm();
  const formData = useOrderFormData();
  const showExperimentalUiComponents = isExperimentalUiComponentsVisible();

  const isEdit = useMemo(() => Boolean(props.order), [props]);

  const user = useUser();
  const { customer, project } = formData;

  const isProjectInactive = useMemo(() => {
    if (project?.end_date) {
      const endDate = parseDate(project?.end_date);
      const now = DateTime.now();
      return endDate.hasSame(now, 'day') || endDate < now;
    }
    return false;
  }, [project]);

  const noOrganizationOrProject = !customer || !project;
  const canCreateOrder = hasPermissionOnAnyScope(
    user,
    PermissionEnum.CREATE_ORDER,
  );
  // New orders only: an edit carries the plan the order was placed with, and an
  // offering that has since lost its last orderable plan must not lock the form.
  // Not for the entry an order form was opened from: the order goes to the
  // tenant's own offering chosen in it, which is checked once chosen. The
  // entry shows its cloud's plans, and a cloud whose plans the user cannot see
  // must not lock the picker for tenants the user can order into.
  const hasNoOrderablePlan = useMemo(
    () =>
      !isEdit &&
      !isAggregateOffering(selectedOffering) &&
      isMissingRequiredPlan(selectedOffering),
    [isEdit, selectedOffering],
  );

  // Why every step but the first is closed, in reporting order. One answer for
  // the three places that render a closed step: they were spelled out at each
  // of them and had drifted -- the preview site had no tooltip at all.
  const blockedReason = useMemo(() => {
    if (noOrganizationOrProject) {
      return translate('Select an organization and project to proceed.');
    }
    if (isProjectInactive) {
      return translate('Project has reached its end date.');
    }
    if (!canCreateOrder) {
      return translate('You are not allowed to create orders in this project.');
    }
    if (hasNoOrderablePlan) {
      // Without it the form is a dead end: FormPlanStep renders nothing when
      // there is no plan to show, nothing stops the submit, and the order comes
      // back refused for a plan the user was never offered.
      return translate(
        'No plan of this offering is available to you, so it cannot be ordered.',
      );
    }
    return null;
  }, [
    noOrganizationOrProject,
    isProjectInactive,
    canCreateOrder,
    hasNoOrderablePlan,
  ]);

  // Inputs hidden by their `visible_if` rules, as a stable key: a group whose
  // inputs are all hidden gets no step.
  const hiddenOptionKey = useMemo(
    () =>
      [
        ...getHiddenOptionKeys(
          selectedOffering?.options?.options,
          formData?.attributes,
        ),
      ]
        .sort()
        .join('\n'),
    [selectedOffering?.options?.options, formData?.attributes],
  );

  const formSteps = useMemo(
    () =>
      inputFormSteps
        .filter((step) =>
          step.isActiveForEntry
            ? step.isActiveForEntry(props.offering ?? selectedOffering)
            : ((step.isActive && step.isActive(selectedOffering)) ?? true),
        )
        .flatMap((step) => {
          // The offering's inputs: a step for each group that holds some,
          // in the groups' order, each with its inputs' fields.
          if (
            step.id === 'step-additional-configuration' &&
            selectedOffering.options?.order?.length
          ) {
            const hidden = new Set(hiddenOptionKey.split('\n'));
            const groups = getOptionGroupKeys(selectedOffering.options).filter(
              ({ keys }) =>
                keys.some(
                  (key) =>
                    selectedOffering.options.options?.[key] && !hidden.has(key),
                ),
            );
            // Inputs all in Main: the one step offerings always had.
            if (groups.length === 1 && groups[0].group === 'main') {
              return [
                {
                  ...step,
                  fields: groups[0].keys.map((key) => `attributes.${key}`),
                },
              ];
            }
            return groups.map(({ group, keys }) => ({
              ...step,
              // Main keeps the step's id however many groups are shown, so
              // that showing another group does not remount the step in use.
              id: group === 'main' ? step.id : `step-options-${group}`,
              label: getOptionGroupLabel(group),
              params: { ...(step.params || {}), group },
              fields: keys.map((key) => `attributes.${key}`),
            }));
          }
          // A required start date is shown with the prepaid duration in the
          // plan step when there are prepaid components, and in the final
          // configuration step otherwise; that step is complete only once
          // the date is set.
          if (isOrderStartDateRequired(selectedOffering)) {
            const startDateStepId = selectedOffering.components?.some(
              (c) => c.is_prepaid,
            )
              ? 'step-plan'
              : 'step-final-configuration';
            if (step.id === startDateStepId) {
              return {
                ...step,
                requiredFields: [...(step.requiredFields ?? []), 'start_date'],
              };
            }
          }
          // QoS requiredness depends on the selected partition's allow-list.
          if (step.id === 'step-qos-selection') {
            const qosRequired = isPartitionQosRequired(
              selectedOffering,
              formData?.attributes?.partition,
            );
            return {
              ...step,
              required: qosRequired,
              requiredFields: qosRequired ? ['attributes.qos'] : [],
            };
          }
          return step;
        }),
    [
      selectedOffering,
      props.offering,
      formData?.attributes?.partition,
      hiddenOptionKey,
    ],
  );

  const stepRefs = useRef([]);
  stepRefs.current = formSteps.map(
    (_, i) => stepRefs.current[i] ?? createRef(),
  );

  // Seed the offering's attribute defaults.
  useEffect(() => {
    if (isEdit) return;
    if (selectedOffering) {
      if (hasStepWithField(formSteps, 'attributes.subnet_cidr')) {
        form.change('attributes.subnet_cidr', '192.168.42.0/24');
      }
      if (selectedOffering.type === MARKETPLACE_RANCHER) {
        form.change('attributes.nodes', []);
      }
      if (selectedOffering.type === INSTANCE_TYPE) {
        form.change(
          'attributes.config_drive',
          Boolean(
            (selectedOffering as unknown as PublicOfferingDetails)
              .config_drive_default,
          ),
        );
      }
    }
  }, [selectedOffering]);

  useDefaultLimits({
    offering: selectedOffering,
    fallbackLimits: props.limits,
    skip: isEdit,
  });

  useDerivedLimits(selectedOffering);

  // Follows the offering: FormCloudStep can switch it without remounting the
  // form, leaving behind a plan that belongs to the offering switched away from.
  useDefaultPlan({
    offering: selectedOffering,
    plan: props.plan,
    skip: isEdit || !hasStepWithField(formSteps, 'plan'),
  });

  // A hidden input keeps no value. Its group's step clears it while shown;
  // this covers a step that went away with its last visible input.
  const hiddenWithValues = hiddenOptionKey
    .split('\n')
    .filter((key) => key && formData?.attributes?.[key] !== undefined)
    .join('\n');
  useEffect(() => {
    if (!hiddenWithValues) {
      return;
    }
    form.batch(() => {
      hiddenWithValues.split('\n').forEach((key) => {
        form.change(`attributes.${key}`, undefined);
      });
    });
  }, [form, hiddenWithValues]);

  const [lastY, setLastY] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<boolean[]>(
    formSteps.map(() => false),
  );
  // Completion is kept by step position: another offering can bring other
  // input groups, and so other steps.
  const stepIds = formSteps.map((step) => step.id).join('\n');
  const previousStepIds = useRef(stepIds);
  useEffect(() => {
    if (previousStepIds.current !== stepIds) {
      previousStepIds.current = stepIds;
      setCompletedSteps(formSteps.map(() => false));
    }
  }, [stepIds]);

  // An aggregate stands for every tenant of a cloud and cannot be ordered:
  // until the Cloud region step has chosen one tenant's offering, the steps
  // after it would ask that tenant's flavors, images and networks of nobody.
  const choiceReason = useMemo(
    () => getOfferingChoiceError(selectedOffering) ?? null,
    [selectedOffering],
  );

  const getStepDisabledReason = useCallback(
    (stepId: string) => {
      if (stepId === 'step-general') return null;
      if (blockedReason) return blockedReason;
      if (stepId === CLOUD_REGION_STEP_ID) return null;
      return choiceReason;
    },
    [blockedReason, choiceReason],
  );

  // Until a tenant is chosen there is no tenant to ask for flavors, images,
  // networks or security groups: a step would list every tenant's, unfiltered
  // (FlavorTable did). Such a step is drawn as its locked card alone, and
  // its content -- and its requests -- wait for the tenant.
  const isWaitingForChoice = useCallback(
    (stepId: string) =>
      Boolean(choiceReason) &&
      stepId !== 'step-general' &&
      stepId !== CLOUD_REGION_STEP_ID,
    [choiceReason],
  );

  const disabledSteps = useMemo(
    () => formSteps.map((step) => Boolean(getStepDisabledReason(step.id))),
    [formSteps, getStepDisabledReason],
  );

  const setScroll = useCallback(() => {
    if (window.scrollY > lastY) setLastY(window.scrollY);
  }, [lastY, setLastY]);

  useEffect(() => {
    window.addEventListener('scroll', setScroll);
    return () => {
      window.removeEventListener('scroll', setScroll);
    };
  }, [setScroll]);

  /**
   * If step contains mandatory field, we set completed if field is valid, i.e. filled.
   * If step contains only optional form elements, we set completed if user has seen this field.
   */
  useEffect(() => {
    stepRefs.current.forEach((el, i) => {
      if (completedSteps[i] && !formSteps[i].required) return;
      let completed = false;
      if (formSteps[i].required && formSteps[i].requiredFields?.length) {
        completed = formSteps[i].requiredFields.every((fieldName) =>
          // The entry an order form was opened from holds the offering
          // field, but is not a choice until a tenant replaces it.
          fieldName === 'offering'
            ? Boolean(formData?.offering) &&
              !getOfferingChoiceError(formData.offering)
            : Boolean(get(formData, fieldName)),
        );
      } else if (
        lastY >=
        el.current?.offsetTop - 120 - window.innerHeight / 2
      ) {
        completed = true;
      }
      if (completed !== completedSteps[i]) {
        setCompletedSteps((value) => {
          const next = [...value];
          next[i] = completed;
          return next;
        });
        // Just for a force re-render
        setLastY(lastY + 1);
      }
    });
  }, [
    completedSteps,
    formData,
    lastY,
    setCompletedSteps,
    stepRefs.current,
    formSteps,
    form,
  ]);

  useEffect(() => {
    if (formData?.attributes?.flavor || formData?.attributes?.image) {
      const data = {
        image: formData?.attributes?.image,
        flavor: formData?.attributes?.flavor,
        system_volume_size: formData?.attributes?.system_volume_size,
      };
      form.change(
        'attributes.system_volume_size',
        calculateSystemVolumeSize(data),
      );
    }
  }, [formData?.attributes?.flavor, formData?.attributes?.image, form]);

  // Sync organization and project UUIDs to URL parameters
  useEffect(() => {
    const urlValues: any = {};
    if (customer?.uuid) {
      urlValues.organization_uuid = customer.uuid;
    }
    if (project?.uuid) {
      urlValues.project_uuid = project.uuid;
    }
    if (Object.keys(urlValues).length > 0) {
      syncFiltersToURL(urlValues);
    }
  }, [customer, project]);

  // To check if a customer has display_billing_info_in_projects to hide prices
  // When the customer is not selected from the selector, we may not have this field.
  const fetchCustomerBillingFlag = useCallback(async (customer) => {
    try {
      const _customer = await getCustomer(customer.uuid, [
        'display_billing_info_in_projects',
      ]);
      form.change('customer', { ...customer, ..._customer });
    } catch {
      return;
    }
  }, []);

  useEffect(() => {
    if (!customer) return;
    if ('display_billing_info_in_projects' in customer) return;
    fetchCustomerBillingFlag(customer);
  }, [customer]);

  if (props.previewMode) {
    return (
      <form>
        <div className="flex flex-col lg:flex-auto lg:min-w-0 gap-4 lg:gap-5.5">
          {formSteps.map((step, i) => (
            <div ref={stepRefs.current[i]} key={step.id}>
              {isWaitingForChoice(step.id) ? (
                <StepCard
                  id={step.id}
                  title={step.label}
                  disabled
                  disabledReason={getStepDisabledReason(step.id)}
                />
              ) : (
                <step.component
                  id={step.id}
                  title={step.label}
                  offering={selectedOffering}
                  params={step.params}
                  disabled={Boolean(getStepDisabledReason(step.id))}
                  disabledReason={getStepDisabledReason(step.id)}
                  previewMode
                />
              )}
            </div>
          ))}
        </div>
      </form>
    );
  }

  return (
    <>
      <SidebarLayout.Header>
        <div className="flex justify-between items-center w-full">
          <h1 className="mb-0 grow">
            {isEdit ? translate('Edit') : translate('Add')}{' '}
            {selectedOffering.name}
          </h1>
          {showExperimentalUiComponents && <DeployPageActions />}
        </div>
      </SidebarLayout.Header>
      <SidebarLayout.Container>
        <SidebarLayout.Body>
          {formSteps.map((step, i) => (
            <div ref={stepRefs.current[i]} key={step.id}>
              {isWaitingForChoice(step.id) ? (
                <StepCard
                  id={step.id}
                  title={step.label}
                  disabled
                  disabledReason={getStepDisabledReason(step.id)}
                />
              ) : (
                <step.component
                  id={step.id}
                  title={step.label}
                  offering={selectedOffering}
                  params={step.params}
                  disabled={Boolean(getStepDisabledReason(step.id))}
                  disabledReason={getStepDisabledReason(step.id)}
                />
              )}
            </div>
          ))}
        </SidebarLayout.Body>

        <SidebarLayout.Sidebar>
          <DeployPageSidebar
            steps={formSteps}
            offering={selectedOffering}
            completedSteps={completedSteps}
            disabledSteps={disabledSteps}
            updateMode={props.updateMode}
            order={props.order}
          />
        </SidebarLayout.Sidebar>
      </SidebarLayout.Container>
    </>
  );
};

const validateDeployForm = (values: DeployFormData) => {
  const offering = getOfferingChoiceError(values?.offering);
  return offering ? { offering } : undefined;
};

export const DeployPage: FC<DeployPageProps> = (props) => {
  const { confirm } = useModal();
  const { showErrorResponse, showSuccess } = useNotify();
  const router = useRouter();

  const marketplaceFilters = useSelector(getMarketplaceFilters);
  const user = useUser();
  const currentCustomer = useCustomer();
  const currentProject = useProject();

  const [initialValues, setInitialValues] = useState<DeployFormData | null>(
    null,
  );

  useEffect(() => {
    const initializeFormValues = async () => {
      const values: DeployFormData = {};
      const urlParams = getInitialValues();

      const context = {
        urlParams,
        marketplaceFilters,
        currentProject,
        currentCustomer,
        selectedOffering: props.offering,
        user,
      };

      // Initialize project
      const resolved = await resolveProject(context);
      if (resolved.project) {
        values.project = resolved.project;
      }
      if (resolved.customer) {
        values.customer = resolved.customer;
      }

      // Initialize customer (organization) if not already set
      if (!values.customer) {
        const customer = await resolveCustomer(context);
        if (customer) {
          values.customer = customer;
        }
      }

      values.offering = props.offering;

      if (props.initialLimits || props.limits) {
        values.limits = props.initialLimits || props.limits;
      }
      if (props.plan) {
        values.plan = props.plan;
      }
      // The order form starts from the provider's spending limit defaults.
      const spendingLimits = getDefaultSpendingLimits(
        props.offering?.components || [],
      );
      if (Object.keys(spendingLimits).length > 0) {
        values.spending_limits = spendingLimits;
      }

      setInitialValues(values);
    };

    initializeFormValues();
  }, [
    props.offering,
    marketplaceFilters,
    currentCustomer,
    currentProject,
    user,
  ]);

  const handleMutate = useCallback(
    async (values: DeployFormData) => {
      await confirm(
        translate('Confirmation'),
        translate('Are you sure you want to submit the order?'),
      );
      try {
        const order = await marketplaceOrdersCreate({
          // The Cloud region step may have switched the offering: the order
          // goes to the one chosen in the form, not the one it was opened for.
          body: formatOrderForCreate(values.offering || props.offering, values),
        });
        if (values.attachment instanceof File) {
          await marketplaceOrdersUpdateAttachment({
            path: { uuid: order.data.uuid },
            body: {
              attachment: fileSerializer(values.attachment),
            },
            ...formDataOptions,
          });
        }
        showSuccess(translate('Order has been submitted.'));
        router.stateService.go('marketplace-resource-details', {
          resource_uuid: order.data.marketplace_resource_uuid,
        });
      } catch (error) {
        const errorMessage = translate('Unable to submit order.');
        showErrorResponse(error, errorMessage);
        const errorData = {};
        // The SDK throws the response body itself, with the envelope spread on
        // top -- there is no `data`. Reading `response.data` therefore always
        // came up empty, so no field error ever reached the form and the
        // sidebar and submit button had nothing to show.
        // The options of the offering ordered, which the Cloud region step
        // may have switched to.
        const orderedOffering = values.offering || props.offering;
        const { attributes: optionErrors, rest: _errorData } =
          splitOptionErrors(getErrorBody(error), [
            ...Object.keys(orderedOffering?.options?.options || {}),
            ...Object.keys(orderedOffering?.resource_options?.options || {}),
          ]);
        if (Object.keys(optionErrors).length > 0) {
          Object.assign(errorData, { attributes: optionErrors });
        }
        for (const key of Object.keys(_errorData)) {
          if (key === 'non_field_errors') {
            Object.assign(errorData, { plan_entries: _errorData[key] });
            // Scroll to plan step
            scrollToSectionById('step-plan');
          } else {
            Object.assign(errorData, { [key]: _errorData[key] });
          }
        }
        return {
          [FORM_ERROR]: errorMessage,
          ...errorData,
        };
      }
    },
    [props.offering, confirm, showErrorResponse, showSuccess, router],
  );

  if (!initialValues) {
    return <LoadingSpinner />;
  }

  return (
    <Form
      key={props.offering?.uuid}
      mutators={{ ...arrayMutators }}
      onSubmit={handleMutate}
      validate={validateDeployForm}
      initialValues={initialValues}
      // Choosing the project re-runs initializeFormValues (it depends on
      // currentProject) and hands the form new initial values. Without this,
      // the reinitialisation drops everything written since -- the plan, the
      // limits, whatever the user typed.
      keepDirtyOnReinitialize
      subscription={{ values: true }}
      render={({ values, handleSubmit }) => {
        const selectedOffering = values.offering || props.offering;
        const OrderFormComponent = getOrderFormComponent(selectedOffering.type);

        if (!OrderFormComponent) {
          return null;
        }

        return (
          <>
            <NavigationBlocker exiting="marketplace-offering-public" />
            <form onSubmit={handleSubmit}>
              <OrderFormComponent
                selectedOffering={selectedOffering}
                {...props}
              />
            </form>
          </>
        );
      }}
    />
  );
};
