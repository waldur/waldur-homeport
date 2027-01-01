import { useQueryClient } from '@tanstack/react-query';
import {
  RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { getErrorBody } from 'waldur-auth-core';
import {
  Proposal,
  proposalProposalsSubmitAnswers,
  proposalProposalsUpdateProjectDetails,
} from 'waldur-js-client';

import { getFieldStates } from '../configuration/projectDetailsFields';

import {
  complianceErrorsByField,
  proposalChecklistKey,
  withoutRefusedPhoneNumbers,
} from './formAnswers';
import { isRefusal } from './saveDraft';
import { useProposalDraft } from './useProposalDraft';
import {
  agrees,
  collectChanges,
  conflictsOf,
  FieldConflict,
  FieldVersion,
  FieldVersions,
  followVersions,
  savedInOtherWords,
  savedVersions,
  VersionedChanges,
  versionsOfAnswers,
  withAnswerVersions,
  withDetailVersions,
} from './versionedSave';

interface SendOptions {
  /** Fields not to send now. Those in conflict never are. */
  isHeldBack?(field: string): boolean;
  /** Send what the server suggested and nobody touched, too. */
  withSuggestions?: boolean;
}

export interface VersionedOutcome {
  /** The fields saved. */
  saved: string[];
  /** The fields sent that were not saved, in conflict ones apart. */
  failed: string[];
  detailsError?: unknown;
  answersError?: unknown;
  /** The refusal per answer, when the backend named those it refused. */
  answerErrors?: Record<string, string[]>;
}

/**
 * Saving a proposal's form without replacing what someone else saved
 * meanwhile: only the changed fields are sent, each with the version it was
 * changed from. Where that is no longer the saved one, the field is in
 * conflict and stays so until the user picks one (`keepMine`, `takeTheirs`);
 * the rest is saved.
 *
 * What is saved is written to the queries the form starts from,
 * `['Proposal', uuid]` and the checklist's, so it no longer counts as unsaved.
 */
export const useVersionedSave = ({
  enabled,
  proposal,
  draft: { initialValues, checklistData },
  fieldStates,
  formRef,
}: {
  enabled: boolean;
  proposal: Proposal;
  draft: Pick<
    ReturnType<typeof useProposalDraft>,
    'initialValues' | 'checklistData'
  >;
  fieldStates: ReturnType<typeof getFieldStates>;
  formRef: RefObject<any>;
}) => {
  const queryClient = useQueryClient();
  const uuid = proposal.uuid;
  const questions = checklistData?.questions as any[] | undefined;
  const latest = useRef({ proposal, questions, fieldStates });
  latest.current = { proposal, questions, fieldStates };

  const versions = useRef<FieldVersions | undefined>(undefined);
  // Runs after the form, drawn inside, has taken the same starting values.
  useEffect(() => {
    const form = formRef.current;
    if (!enabled || !form) return;
    const state = form.getState();
    versions.current = followVersions(
      versions.current,
      savedVersions(initialValues, questions),
      state.values,
      state.initialValues,
      questions,
    );
    const settled = savedInOtherWords(
      state.values,
      state.initialValues,
      versions.current,
      questions,
    );
    form.batch(() =>
      settled.forEach((field) =>
        form.change(field, state.initialValues[field]),
      ),
    );
  }, [enabled, formRef, initialValues, questions]);

  const held = useRef<FieldConflict[]>([]);
  const [conflicts, setConflicts] = useState<FieldConflict[]>([]);
  const holdConflicts = useCallback((next: FieldConflict[]) => {
    held.current = next;
    setConflicts(next);
  }, []);
  const release = useCallback(
    (fields: string[]) =>
      holdConflicts(
        held.current.filter(({ field }) => !fields.includes(field)),
      ),
    [holdConflicts],
  );

  /** What the server now holds, as what the form starts from. */
  const adopt = useCallback(
    async (adopted: FieldVersions) => {
      versions.current = { ...versions.current, ...adopted };
      const proposalKey = ['Proposal', uuid];
      const checklistKey = proposalChecklistKey(uuid);
      // A read under way may have started before the save.
      await Promise.all([
        queryClient.cancelQueries({ queryKey: proposalKey }),
        queryClient.cancelQueries({ queryKey: checklistKey }),
      ]);
      queryClient.setQueryData(
        proposalKey,
        (data: any) => data && withDetailVersions(data, adopted),
      );
      queryClient.setQueryData(
        checklistKey,
        (data: any) => data && withAnswerVersions(data, adopted),
      );
    },
    [queryClient, uuid],
  );

  /**
   * What a save would send of the form as it is now. Its values and what they
   * started from are read together: an answer that loads, or that someone
   * else saves, after the values were read would otherwise pass for one the
   * user cleared or changed back.
   */
  const collect = useCallback(
    ({ isHeldBack, withSuggestions }: SendOptions = {}): VersionedChanges => {
      const form = formRef.current;
      if (!versions.current || !form) return { fields: [], answers: [] };
      const { values, initialValues: start } = form.getState();
      return collectChanges({
        ...latest.current,
        // A phone number the backend would refuse is left as it was saved.
        values: withoutRefusedPhoneNumbers(
          values,
          start ?? {},
          latest.current.questions,
        ),
        initialValues: start ?? {},
        versions: versions.current,
        withSuggestions,
        isHeldBack: (field) =>
          Boolean(isHeldBack?.(field)) ||
          held.current.some((conflict) => conflict.field === field),
      });
    },
    [formRef],
  );

  const send = useCallback(
    async (options: SendOptions = {}): Promise<VersionedOutcome> => {
      const outcome: VersionedOutcome = { saved: [], failed: [] };

      // Edited into the same text: settled, with nothing to pick.
      const settled = held.current.filter((conflict) =>
        agrees(
          conflict,
          formRef.current?.getState().values ?? {},
          latest.current.questions,
        ),
      );
      if (settled.length) {
        await adopt(
          Object.fromEntries(
            settled.map(({ field, current }) => [field, current]),
          ),
        );
        release(settled.map(({ field }) => field));
      }

      // A refused part saved nothing of itself: what is in conflict is held
      // back and the rest of it sent again.
      const sendPart = async (
        fieldsOf: (changes: VersionedChanges) => string[],
        request: (changes: VersionedChanges) => Promise<FieldVersions>,
        onError: (error: unknown, changes: VersionedChanges) => void,
      ) => {
        for (;;) {
          const changes = collect(options);
          const fields = fieldsOf(changes);
          if (!fields.length) return;
          try {
            await adopt(await request(changes));
            outcome.saved.push(...fields);
            return;
          } catch (error) {
            const found = (conflictsOf(error) ?? []).filter(({ field }) =>
              fields.includes(field),
            );
            if (!found.length) {
              outcome.failed.push(...fields);
              onError(error, changes);
              return;
            }
            holdConflicts([...held.current, ...found]);
          }
        }
      };

      await sendPart(
        ({ details }) =>
          details
            ? Object.keys(details).filter((field) => field !== 'expected')
            : [],
        async ({ details }) => {
          await proposalProposalsUpdateProjectDetails({
            path: { uuid },
            body: details,
          });
          const { expected: _expected, ...sent } = details!;
          return Object.fromEntries(
            Object.entries(sent).map(([field, value]) => [field, { value }]),
          );
        },
        (error) => {
          outcome.detailsError = error;
        },
      );
      await sendPart(
        ({ fields, answers }) =>
          answers.length
            ? fields.filter((field) => field.startsWith('compliance_'))
            : [],
        async ({ answers }) => {
          const { data } = await proposalProposalsSubmitAnswers({
            path: { uuid },
            body: answers,
          });
          return versionsOfAnswers(answers, data?.answers ?? []);
        },
        (error, { answers }) => {
          outcome.answersError = error;
          outcome.answerErrors = isRefusal(error)
            ? complianceErrorsByField(getErrorBody(error), answers)
            : undefined;
        },
      );
      return outcome;
    },
    [uuid, formRef, adopt, collect, release, holdConflicts],
  );

  /** The user's text is to replace the one saved meanwhile: the next save
   * sends it, as changed from that one. */
  const keepMine = useCallback(
    async ({ field, current }: FieldConflict) => {
      await adopt({ [field]: current });
      release([field]);
    },
    [adopt, release],
  );

  const takeTheirs = useCallback(
    async ({ field, current }: FieldConflict) => {
      await adopt({ [field]: current });
      formRef.current?.change(field, current.value);
      release([field]);
    },
    [adopt, release, formRef],
  );

  const keptVersions = useMemo(
    () => ({
      of: (field: string) => versions.current?.[field],
      takeBack: (field: string, version: FieldVersion) => {
        versions.current = { ...versions.current, [field]: version };
      },
    }),
    [],
  );

  // As they are now, for a save that has just ended.
  const hasConflicts = useCallback(() => held.current.length > 0, []);

  return {
    conflicts,
    hasConflicts,
    collect,
    send,
    keepMine,
    takeTheirs,
    keptVersions,
  };
};
