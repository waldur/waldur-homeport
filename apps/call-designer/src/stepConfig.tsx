import { QueryClient, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { CallWorkflowStep } from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';
import { coreSetting, isFeatureOn } from 'waldur-projects';
import {
  callWorkflowCheckKey,
  callWorkflowDescriptionKey,
  callWorkflowHistoryKey,
  callWorkflowStepsKey,
  fetchCallWorkflowSteps,
  setMatrixChatCheck,
  StepFormPage,
  WorkflowStepConfigDialog,
} from 'waldur-proposals';
import { fetchRuntimeConfig } from 'waldur-runtime-config';
import { useModal } from 'waldur-ui';

import {
  CALL_DESIGNER_QUERY_KEY,
  EditableCall,
  isArchived,
  useCall,
} from './queries';

/**
 * Reads again what a change of a step changes: the app's lists of the steps
 * and the call, and the workflow's description and check.
 */
const stepsChanged = (queryClient: QueryClient, callUuid: string) =>
  Promise.all(
    [
      [CALL_DESIGNER_QUERY_KEY, 'call', callUuid],
      callWorkflowStepsKey(callUuid),
      callWorkflowCheckKey(callUuid),
      callWorkflowDescriptionKey(callUuid),
      callWorkflowHistoryKey(callUuid),
    ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
  );

/** Which step to open: by its uuid, or by its key as a finding names it. */
export type StepRef = { uuid: string } | { key: string };

/**
 * Opens a step's Configure dialog where the user is, on one of its pages and
 * at one of its fields if given. Undefined until the call has loaded, and
 * for an archived call, whose steps are read-only.
 */
export const useConfigureStep = (
  call: Pick<EditableCall, 'uuid' | 'state'>,
) => {
  const full = useCall(call.uuid);
  const queryClient = useQueryClient();
  const { openDialog } = useModal();
  const { showError, showErrorResponse } = useNotify();
  const open = useCallback(
    async (ref: StepRef, page?: StepFormPage, field?: string) => {
      let steps: CallWorkflowStep[];
      try {
        // The steps as they are now: the list on the page may be older.
        steps = await queryClient.fetchQuery({
          queryKey: callWorkflowStepsKey(call.uuid),
          queryFn: () => fetchCallWorkflowSteps(call.uuid),
          staleTime: 0,
        });
      } catch (error) {
        showErrorResponse(error, translate('Could not open the step.'));
        return;
      }
      const step = steps.find((item) =>
        'uuid' in ref ? item.uuid === ref.uuid : item.key === ref.key,
      );
      if (!step) {
        // Removed since the page was read: show the steps as they are.
        showError(
          translate(
            'This step no longer exists. The page shows the steps as they are now.',
          ),
        );
        void stepsChanged(queryClient, call.uuid);
        return;
      }
      if (!full.data) {
        return;
      }
      openDialog(WorkflowStepConfigDialog, {
        resolve: {
          call: full.data,
          step,
          refetch: () => stepsChanged(queryClient, call.uuid),
          initialPage: page,
          initialField: field,
        },
        size: 'lg',
      });
    },
    [
      call.uuid,
      full.data,
      openDialog,
      queryClient,
      showError,
      showErrorResponse,
    ],
  );
  return full.data && !isArchived(call) ? open : undefined;
};

const MATRIX_CHAT_FEATURE = 'project.show_matrix_chat';

/**
 * Tells the step settings whether Matrix chat is usable, as the portal does:
 * the deployment's feature flag and the backend's switch both on. Until the
 * configuration has loaded, the chat settings stay hidden.
 */
export const useMatrixChatCheck = () => {
  const config = useQuery({
    queryKey: [CALL_DESIGNER_QUERY_KEY, 'runtime-config'],
    queryFn: fetchRuntimeConfig,
    staleTime: Infinity,
  });
  useEffect(() => {
    if (config.data) {
      const enabled =
        isFeatureOn(config.data, MATRIX_CHAT_FEATURE) &&
        Boolean(coreSetting(config.data, 'MATRIX_ENABLED'));
      setMatrixChatCheck(() => enabled);
    }
  }, [config.data]);
};
