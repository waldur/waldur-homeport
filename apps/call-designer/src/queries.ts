import { keepPreviousData, QueryClient, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { getAllPages, MAX_PAGE_SIZE } from 'waldur-api-client';
import {
  CallManagingOrganisation,
  callManagingOrganisationsDaysOffRetrieve,
  callManagingOrganisationsList,
  callManagingOrganisationsRetrieve,
  CallTemplate,
  callTemplatesList,
  CallWorkflowStepNotificationRule,
  callWorkflowStepNotificationRulesList,
  OrganisationDaysOff,
  CallWorkflowStep,
  Checklist,
  checklistsAdminList,
  checklistsAdminQuestionDependenciesList,
  checklistsAdminQuestionsList,
  checklistsAdminRetrieve,
  ProtectedCall,
  proposalProtectedCallsList,
  proposalProtectedCallsRetrieve,
  proposalProtectedCallsWorkflowCheckRetrieve,
  proposalProtectedCallsWorkflowDescriptionRetrieve,
  proposalProtectedCallsWorkflowDiffRetrieve,
  rolesList,
  WorkflowCheck,
  WorkflowCheckFinding,
  WorkflowDescription,
  WorkflowDiff,
} from 'waldur-js-client';
import { isFeatureOn, PROJECT_FEATURES } from 'waldur-projects';
import {
  CALL_WORKFLOW_CHECK_KEY,
  CALL_WORKFLOW_STEPS_KEY,
  callRulesKey,
  callWorkflowCheckKey,
  callWorkflowDescriptionKey,
  callWorkflowHistoryKey,
  callWorkflowStepsKey,
  fetchCallWorkflowSteps,
  ProposalFieldsCall,
} from 'waldur-proposals';
import { fetchRuntimeConfig } from 'waldur-runtime-config';
import { useGrants } from 'waldur-shell';

import { canUpdateCall, maintainsTemplatesOf } from './permissions';

export const CALL_DESIGNER_QUERY_KEY = 'call-designer';

/**
 * A call's form, its questions and who may edit it are changed in the portal,
 * usually open in another tab: read them again on every return to this one.
 */
const REFRESH_ON_RETURN = { refetchOnWindowFocus: 'always' } as const;

/**
 * A query for a page to show: only a failed first load is an error. A reload,
 * as on every return to the tab, that fails keeps the loaded page and any
 * unsaved changes on it.
 */
const keepLoadedOnError = <Q extends { isLoadingError: boolean }>(
  query: Q,
) => ({
  ...query,
  isError: query.isLoadingError,
});

/** Staff change a form people have answered freely (waldur-mastermind#1586). */
export const useIsStaff = () =>
  Boolean(useGrants(REFRESH_ON_RETURN).data?.isStaff);

export type EditableCall = Pick<
  ProtectedCall,
  | 'uuid'
  | 'name'
  | 'slug'
  | 'manager_uuid'
  | 'customer_uuid'
  | 'customer_name'
  | 'compliance_checklist'
  | 'compliance_checklist_name'
  | 'compliance_checklist_shared'
  | 'state'
>;

/** An archived call is read-only for everyone, staff too. */
export const isArchived = (call: Pick<ProtectedCall, 'state'>) =>
  call.state === 'archived';

/**
 * The calls the user may update, archived ones included, which open
 * read-only. The list endpoint also returns calls the user only reads (a
 * reviewer's), so it is narrowed here.
 */
export const useEditableCalls = () => {
  const grants = useGrants(REFRESH_ON_RETURN);
  const calls = useQuery<EditableCall[]>({
    queryKey: [CALL_DESIGNER_QUERY_KEY, 'calls'],
    queryFn: () =>
      getAllPages((page) =>
        proposalProtectedCallsList({
          query: {
            field: [
              'uuid',
              'name',
              'slug',
              'manager_uuid',
              'customer_uuid',
              'customer_name',
              'compliance_checklist',
              'compliance_checklist_name',
              'compliance_checklist_shared',
              'state',
            ],
            o: ['name'],
            page,
            page_size: MAX_PAGE_SIZE,
          },
        }),
      ),
    ...REFRESH_ON_RETURN,
  });
  const data = useMemo(
    () => calls.data?.filter((call) => canUpdateCall(grants.data, call)),
    [calls.data, grants.data],
  );
  return {
    data,
    isLoading: calls.isLoading || grants.isLoading,
    // A failed refetch keeps the loaded page rather than replace it.
    isError: calls.isLoadingError || grants.isLoadingError,
    refetch: () => Promise.all([calls.refetch(), grants.refetch()]),
  };
};

/**
 * Whether the call has proposals, after which its form can no longer be
 * chosen. Asked for one call at a time: the list would count them per call.
 */
export const useHasProposals = (callUuid: string) =>
  useQuery({
    queryKey: [CALL_DESIGNER_QUERY_KEY, 'has-proposals', callUuid],
    queryFn: async () => {
      const { data } = await proposalProtectedCallsRetrieve({
        path: { uuid: callUuid },
        query: { field: ['has_proposals'] },
      });
      return Boolean(data?.has_proposals);
    },
    ...REFRESH_ON_RETURN,
  });

/**
 * What the Project details fields page edits: which fields the call asks
 * for and in which formats, and whether it has proposals, which limits both.
 */
export const useProjectDetailsFields = (callUuid: string) =>
  keepLoadedOnError(
    useQuery<ProposalFieldsCall>({
      queryKey: [CALL_DESIGNER_QUERY_KEY, 'project-details', callUuid],
      queryFn: async () => {
        const { data } = await proposalProtectedCallsRetrieve({
          path: { uuid: callUuid },
          query: {
            field: [
              'uuid',
              'state',
              'has_proposals',
              'proposal_field_metadata',
              'proposal_field_config',
            ],
          },
        });
        return data;
      },
      ...REFRESH_ON_RETURN,
    }),
  );

/** The role whoever starts an application gets on it. */
const APPLICANT_ROLE = 'PROPOSAL.MANAGER';

/** What the parts every application has are made of for a call. */
export interface ApplicationParts {
  call: Pick<
    ProtectedCall,
    | 'proposal_field_config'
    | 'allowed_duration_months'
    | 'offerings'
    | 'resource_templates'
    | 'resource_template_selection_mode'
  >;
  /** The deployment asks for science domains. */
  scienceDomains: boolean;
  /** What the deployment calls the role an applicant starts with. */
  applicantRole?: string;
}

export const useApplicationParts = (callUuid: string) =>
  keepLoadedOnError(
    useQuery<ApplicationParts>({
      queryKey: [CALL_DESIGNER_QUERY_KEY, 'application-parts', callUuid],
      queryFn: async () => {
        const [{ data }, config, roles] = await Promise.all([
          proposalProtectedCallsRetrieve({
            path: { uuid: callUuid },
            query: {
              field: [
                'proposal_field_config',
                'allowed_duration_months',
                'offerings',
                'resource_templates',
                'resource_template_selection_mode',
              ],
            },
          }),
          fetchRuntimeConfig(),
          // Only a label: the preview does without it.
          rolesList({ query: { name: APPLICANT_ROLE } }).then(
            (response) => response.data ?? [],
            () => [],
          ),
        ]);
        const role = roles.find(({ name }) => name === APPLICANT_ROLE);
        return {
          call: data,
          scienceDomains: isFeatureOn(config, PROJECT_FEATURES.scienceDomain),
          applicantRole: role?.description || role?.name,
        };
      },
      ...REFRESH_ON_RETURN,
    }),
  );

/** A workflow step as the step forms pages show it. */
export type CallStep = Pick<
  CallWorkflowStep,
  | 'uuid'
  | 'key'
  | 'name'
  | 'order'
  | 'is_enabled'
  | 'checklist'
  | 'checklist_name'
  | 'checklist_required'
  | 'checklist_shared'
  | 'checklist_locked'
  // What tells which earlier forms the step's form may read.
  | 'kind'
  | 'phase'
  | 'round_scoped'
  | 'parallel_with_previous'
  | 'input_steps'
  | 'contributor_source'
  | 'per_requested_offering'
  | 'contributors_lead_only'
  | 'max_contributions'
>;

/**
 * The call's workflow steps, in the order the workflow runs them. Under the
 * key the steps table refreshes after each change of a step, so the Step
 * forms page and its count follow the Steps page.
 */
export const useCallSteps = (callUuid: string) =>
  keepLoadedOnError(
    useQuery({
      queryKey: callWorkflowStepsKey(callUuid),
      queryFn: () => fetchCallWorkflowSteps(callUuid),
      select: sortSteps,
      ...REFRESH_ON_RETURN,
    }),
  );

const sortSteps = (steps: CallStep[]): CallStep[] =>
  [...steps].sort((a, b) => a.order - b.order);

/**
 * Reads again what a change of a call's forms may change: the app's lists,
 * the call's steps (a step's form) and the workflow check.
 */
export const callChanged = (queryClient: QueryClient) =>
  Promise.all(
    [
      [CALL_DESIGNER_QUERY_KEY],
      [CALL_WORKFLOW_STEPS_KEY],
      [CALL_WORKFLOW_CHECK_KEY],
    ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
  );

const FORM_TEMPLATES_KEY = [CALL_DESIGNER_QUERY_KEY, 'form-templates'];

/**
 * Reads the form checks again, after a change to a form's questions: saving
 * and moving a question call the API directly, so nothing else does. The
 * templates, whose list counts the questions, are read when next shown.
 */
export const questionsChanged = (queryClient: QueryClient) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: [CALL_WORKFLOW_CHECK_KEY] }),
    queryClient.invalidateQueries({
      queryKey: FORM_TEMPLATES_KEY,
      refetchType: 'none',
    }),
  ]);

/** A finding of the workflow check about a question or a whole form. */
export type FormFinding = WorkflowCheckFinding & { form: string };

export const isFormFinding = (
  finding: WorkflowCheckFinding,
): finding is FormFinding => Boolean(finding.form);

/**
 * The call's workflow check (waldur-mastermind#1608): what it finds in the
 * forms, the steps and the call's settings. Under the key the steps table
 * refreshes after each change of a step, so the Checks page and its count
 * follow it.
 */
export const useWorkflowCheck = (callUuid: string) =>
  keepLoadedOnError(
    useQuery<WorkflowCheck>({
      queryKey: callWorkflowCheckKey(callUuid),
      queryFn: async () => {
        const { data } = await proposalProtectedCallsWorkflowCheckRetrieve({
          path: { uuid: callUuid },
        });
        return data;
      },
      ...REFRESH_ON_RETURN,
    }),
  );

/**
 * The rules of the mail the call's steps send, every step's: a call of many
 * steps has more than one page of them. Under the key a change of a rule
 * refreshes, and read again whenever the page opens: a new step, a call
 * template or an evaluator role changes them too.
 */
export const useNotificationRules = (callUuid: string) =>
  keepLoadedOnError(
    useQuery<CallWorkflowStepNotificationRule[]>({
      queryKey: callRulesKey(callUuid),
      queryFn: () =>
        getAllPages((page) =>
          callWorkflowStepNotificationRulesList({
            query: { call_uuid: callUuid, page, page_size: MAX_PAGE_SIZE },
          }),
        ),
      refetchOnMount: 'always',
      ...REFRESH_ON_RETURN,
    }),
  );

/**
 * The call's workflow in words. Read again on every return, as the portal
 * words the mail it names.
 */
export const useWorkflowDescription = (callUuid: string) =>
  keepLoadedOnError(
    useQuery<WorkflowDescription>({
      queryKey: callWorkflowDescriptionKey(callUuid),
      queryFn: async () => {
        const { data } =
          await proposalProtectedCallsWorkflowDescriptionRetrieve({
            path: { uuid: callUuid },
          });
        return data;
      },
      ...REFRESH_ON_RETURN,
    }),
  );

/**
 * The whole call, as the steps table and a step's dialog need it. Read
 * again on every return, as the call's settings change in the portal.
 */
export const useCall = (callUuid: string) =>
  keepLoadedOnError(
    useQuery<ProtectedCall>({
      queryKey: [CALL_DESIGNER_QUERY_KEY, 'call', callUuid],
      queryFn: async () => {
        const { data } = await proposalProtectedCallsRetrieve({
          path: { uuid: callUuid },
        });
        return data;
      },
      ...REFRESH_ON_RETURN,
    }),
  );

/**
 * What the call changed from its template. Read again whenever the page
 * opens: the forms, roles and settings changed on other pages count too.
 */
export const useTemplateDiff = (callUuid: string, enabled: boolean) =>
  keepLoadedOnError(
    useQuery<WorkflowDiff>({
      queryKey: [
        ...callWorkflowHistoryKey(callUuid),
        'diff',
        'template',
        'current',
      ],
      queryFn: async () => {
        const { data } = await proposalProtectedCallsWorkflowDiffRetrieve({
          path: { uuid: callUuid },
          query: { from: 'template', to: 'current' },
        });
        return data;
      },
      enabled,
      refetchOnMount: 'always',
      ...REFRESH_ON_RETURN,
    }),
  );

/** The call templates the user may give a call: the published ones, every
 * one for staff. */
export const useCallTemplates = () =>
  keepLoadedOnError(
    useQuery<CallTemplate[]>({
      queryKey: [CALL_DESIGNER_QUERY_KEY, 'call-templates'],
      queryFn: () =>
        getAllPages((page) =>
          callTemplatesList({
            query: { o: ['name'], page, page_size: MAX_PAGE_SIZE },
          }),
        ),
    }),
  );

/** The form as the page edits it. */
export type EditableForm = Pick<
  Checklist,
  'uuid' | 'url' | 'name' | 'checklist_type' | 'answered_completions_count'
>;

/**
 * Whether the user may edit the form: staff may edit every form, anyone else
 * only the forms their calls own (waldur-mastermind#1585). The checklist
 * administration also serves call managers the shared forms their call uses,
 * with `can_edit` false (waldur-mastermind#1586); those, and forms it does not
 * serve them at all (then without `form`), are read-only.
 */
export const useFormAccess = (
  formUuid: string,
  options?: { refetchOnMount: false },
) =>
  keepLoadedOnError(
    useQuery({
      queryKey: [CALL_DESIGNER_QUERY_KEY, 'access', formUuid],
      queryFn: async (): Promise<
        | { access: 'edit'; form: EditableForm }
        | { access: 'read-only'; form?: EditableForm }
      > => {
        try {
          const { data } = await checklistsAdminRetrieve({
            path: { uuid: formUuid },
          });
          return data.can_edit === false
            ? { access: 'read-only', form: data }
            : { access: 'edit', form: data };
        } catch (error) {
          if ([403, 404].includes(error?.response?.status)) {
            return { access: 'read-only' };
          }
          throw error;
        }
      },
      ...REFRESH_ON_RETURN,
      ...options,
    }),
  );

/**
 * The form's questions. The question editor reads and refreshes them under
 * the same key, so the outline follows every save.
 */
/** Every list of the form's conditions, whatever its questions. */
export const formConditionsKey = (formUuid: string) => [
  CALL_DESIGNER_QUERY_KEY,
  'conditions',
  formUuid,
];

export const formQuestionsKey = (formUuid: string) => [
  'ChecklistQuestions',
  formUuid,
];

export const useFormQuestions = (formUuid: string, enabled: boolean) =>
  keepLoadedOnError(
    useQuery({
      queryKey: formQuestionsKey(formUuid),
      queryFn: () =>
        getAllPages((page) =>
          checklistsAdminQuestionsList({
            query: { checklist_uuid: formUuid, page, page_size: MAX_PAGE_SIZE },
          }),
        ),
      enabled,
      ...REFRESH_ON_RETURN,
    }),
  );

/**
 * The conditions of the form's questions: what shows each question. They
 * cannot be listed by form, so all the user may read are listed and kept to
 * the form's questions.
 */
export const useFormConditions = (
  formUuid: string,
  questionUrls: string[] | undefined,
) =>
  useQuery({
    queryKey: [...formConditionsKey(formUuid), questionUrls],
    queryFn: async () => {
      const conditions = await getAllPages((page) =>
        checklistsAdminQuestionDependenciesList({
          query: { page, page_size: MAX_PAGE_SIZE },
        }),
      );
      const ofForm = new Set(questionUrls);
      // By URL: a condition names its question by URL alone.
      return conditions.filter((condition) => ofForm.has(condition.question));
    },
    enabled: Boolean(questionUrls),
    // A question added or removed changes the key: the previews keep the
    // conditions they have, and the answers tried in them, until the new
    // ones come.
    placeholderData: keepPreviousData,
    ...REFRESH_ON_RETURN,
  });

/** The kinds of form a template is for: a call's application form, or a
 * workflow step's. */
export const TEMPLATE_TYPES = ['proposal_compliance', 'workflow_step'] as const;

export type TemplateType = (typeof TEMPLATE_TYPES)[number];

/** A form template as the templates pages show it. */
export type FormTemplate = Pick<
  Checklist,
  | 'uuid'
  | 'name'
  | 'description'
  | 'questions_count'
  | 'customer'
  | 'customer_name'
  | 'can_edit'
> & { checklist_type: TemplateType };

/**
 * The form templates the user reads: application and step forms no call
 * owns. Staff read all of them; anyone else those of the organizations they
 * edit or may create calls in, and the ones the whole portal shares.
 */
export const useFormTemplates = () =>
  keepLoadedOnError(
    useQuery<FormTemplate[]>({
      queryKey: FORM_TEMPLATES_KEY,
      queryFn: async () => {
        const templates = await getAllPages((page) =>
          checklistsAdminList({
            query: {
              is_form_template: true,
              checklist_type__in: [...TEMPLATE_TYPES],
              page,
              page_size: MAX_PAGE_SIZE,
            },
          }),
        );
        return (templates as FormTemplate[]).sort((a, b) =>
          a.name.localeCompare(b.name),
        );
      },
      ...REFRESH_ON_RETURN,
    }),
  );

/** An organization whose form templates the user keeps. */
export interface TemplateOwner {
  /** The call managing organization. */
  uuid: string;
  customer_uuid: string;
  customer_name: string;
}

/**
 * The organizations the user keeps form templates for: those they may
 * create calls in, every call managing organization for staff.
 */
export const useTemplateOwners = () => {
  const grants = useGrants(REFRESH_ON_RETURN);
  const organizations = useQuery<TemplateOwner[]>({
    queryKey: [CALL_DESIGNER_QUERY_KEY, 'template-owners'],
    queryFn: async () => {
      const all = await getAllPages((page) =>
        callManagingOrganisationsList({
          query: { page, page_size: MAX_PAGE_SIZE },
        }),
      );
      return all
        .map(({ uuid, customer_uuid, customer_name }) => ({
          uuid,
          customer_uuid,
          customer_name,
        }))
        .sort((a, b) => a.customer_name.localeCompare(b.customer_name));
    },
    ...REFRESH_ON_RETURN,
  });
  const data = useMemo(
    () =>
      organizations.data?.filter((organization) =>
        maintainsTemplatesOf(grants.data, organization),
      ),
    [organizations.data, grants.data],
  );
  return {
    data,
    isStaff: Boolean(grants.data?.isStaff),
    isLoading: organizations.isLoading || grants.isLoading,
    isError: organizations.isLoadingError || grants.isLoadingError,
    refetch: () => Promise.all([organizations.refetch(), grants.refetch()]),
  };
};

/**
 * The working calendar of the organization that manages a call: its
 * weekends, public holidays and closures, which every call of it shares.
 */
export const useManagingOrganisation = (managerUuid: string | undefined) =>
  useQuery<CallManagingOrganisation>({
    queryKey: [CALL_DESIGNER_QUERY_KEY, 'managing-organisation', managerUuid],
    queryFn: async () => {
      const { data } = await callManagingOrganisationsRetrieve({
        path: { uuid: managerUuid },
      });
      return data;
    },
    enabled: Boolean(managerUuid),
    refetchOnWindowFocus: false,
    retry: false,
  });

/** The organization's days off in the coming year, besides the weekends. */
export const useOrganisationDaysOff = (managerUuid: string | undefined) =>
  useQuery<OrganisationDaysOff>({
    queryKey: [CALL_DESIGNER_QUERY_KEY, 'days-off', managerUuid],
    queryFn: async () => {
      const { data } = await callManagingOrganisationsDaysOffRetrieve({
        path: { uuid: managerUuid },
      });
      return data;
    },
    enabled: Boolean(managerUuid),
    refetchOnWindowFocus: false,
    retry: false,
  });
