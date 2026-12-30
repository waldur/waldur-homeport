import { QueryClient, useQueries } from '@tanstack/react-query';
import { useMemo, useRef } from 'react';
import { getErrorBody } from 'waldur-auth-core';
import {
  proposalProposalsResourceChecklistRetrieve,
  proposalProposalsResourceCompletionStatusRetrieve,
  proposalPublicCallsOfferingRequestChecklistRetrieve,
} from 'waldur-js-client';
import { CHECKLIST_NO_CONFIGURED_MSG } from 'waldur-projects';

import { getMissingComplianceAnswers } from '../stepForm/answers';

/**
 * The questions a call offering asks of each resource request
 * (`requested_offering.request_checklist`) are answered per request, and kept
 * by the request: these helpers read them and tell whether they are done.
 */

interface RequestLike {
  uuid?: string;
  requested_offering?: { request_checklist?: string | null } | null;
}

/** Whether the request's call offering asks questions of each request. */
export const asksRequestQuestions = (row: RequestLike | null | undefined) =>
  Boolean(row?.requested_offering?.request_checklist);

/** Everything cached about the answers of a proposal's requests. */
const requestAnswersRoot = (proposalUuid: string) =>
  ['ProposalRequestAnswers', proposalUuid] as const;

/** A request's questions, with every question and its saved answer. */
export const requestChecklistKey = (
  proposalUuid: string,
  requestUuid: string,
) => [...requestAnswersRoot(proposalUuid), requestUuid, 'checklist'] as const;

/** Whether a request has answered its required questions. */
export const requestCompletionKey = (
  proposalUuid: string,
  requestUuid: string,
) => [...requestAnswersRoot(proposalUuid), requestUuid, 'completion'] as const;

/** Reload what is known of the answers of every request of the proposal. */
export const invalidateRequestAnswers = (
  queryClient: QueryClient,
  proposalUuid: string,
) =>
  queryClient.invalidateQueries({
    queryKey: requestAnswersRoot(proposalUuid),
  });

/** No questions configured: the offering's form was taken away since. */
const isNotConfigured = (error: unknown) =>
  getErrorBody(error)?.detail === CHECKLIST_NO_CONFIGURED_MSG;

/**
 * The request's questions, hidden ones included (for the form's dependency
 * rules), each with its saved answer; null when the offering asks nothing.
 */
export const fetchRequestChecklist = (
  proposalUuid: string,
  requestUuid: string,
) =>
  proposalProposalsResourceChecklistRetrieve({
    path: { uuid: proposalUuid, obj_uuid: requestUuid },
    query: { include_all: true },
  })
    .then((response) => response.data)
    .catch((error) => {
      if (isNotConfigured(error)) return null;
      throw error;
    });

// A request may be removed while its row is still on screen: its answers are
// then not found, which is no reason for the portal to leave the page.
const REMOVED_REQUEST_META = { handlesErrorStatuses: [404] };

/** The query of a request's questions and answers. */
export const requestChecklistQuery = (
  proposalUuid: string,
  requestUuid: string,
) => ({
  queryKey: requestChecklistKey(proposalUuid, requestUuid),
  queryFn: () => fetchRequestChecklist(proposalUuid, requestUuid),
  refetchOnWindowFocus: false,
  meta: REMOVED_REQUEST_META,
});

/** A call offering's request form, before any request answers it. */
export const offeringRequestFormKey = (
  callUuid: string,
  requestedOfferingUuid: string,
) => ['CallOfferingRequestForm', callUuid, requestedOfferingUuid] as const;

/**
 * The questions a call offering asks of each request, hidden ones included,
 * read before the request is made (no answers); null when it asks nothing.
 */
export const fetchOfferingRequestForm = (
  callUuid: string,
  requestedOfferingUuid: string,
) =>
  proposalPublicCallsOfferingRequestChecklistRetrieve({
    path: { uuid: callUuid, obj_uuid: requestedOfferingUuid },
    query: { include_all: true },
  })
    .then((response) => response.data)
    .catch((error) => {
      if (isNotConfigured(error)) return null;
      throw error;
    });

interface FormQuestion {
  uuid: string;
  question_type: string;
  description?: string;
  required?: boolean;
}

const isBlank = (value: unknown) =>
  value === null || value === undefined || value === '';

/**
 * The answers to send for a request: the form's answer fields
 * (`compliance_<uuid>`) of the questions `questions` holds, and a removal for
 * each answer saved before (`initialValues`) that the form now leaves blank.
 * An answer left from another offering's form, chosen before, is not sent.
 */
export const requestAnswersToSend = (
  values: Record<string, unknown>,
  questions: ReadonlyArray<FormQuestion> | null | undefined,
  initialValues: Record<string, unknown> = {},
): Array<{ question_uuid: string; answer_data: unknown }> => {
  const byUuid = new Map((questions ?? []).map((q) => [q.uuid, q]));
  const removals = Object.keys(initialValues)
    .filter(
      (key) =>
        key.startsWith('compliance_') &&
        byUuid.has(key.slice('compliance_'.length)) &&
        !isBlank(initialValues[key]) &&
        isBlank(values[key]),
    )
    .map((key) => ({
      question_uuid: key.slice('compliance_'.length),
      answer_data: null,
    }));
  const given = Object.entries(values)
    .filter(([key, value]) => {
      if (!key.startsWith('compliance_')) return false;
      if (isBlank(value)) return false;
      return byUuid.has(key.slice('compliance_'.length));
    })
    .map(([key, value]) => {
      const question = byUuid.get(key.slice('compliance_'.length));
      // A single select is kept as ["uuid"].
      const answer_data =
        question.question_type === 'single_select' && typeof value === 'string'
          ? [value]
          : value;
      return { question_uuid: question.uuid, answer_data };
    });
  return [...given, ...removals];
};

/**
 * The questions shown for the answers given that keep a request from being
 * saved: a required one left unanswered, or one whose rows break its rules.
 */
export const missingRequestAnswers = <Q extends FormQuestion>(
  questions: Q[] | null | undefined,
  values: Record<string, unknown>,
) => getMissingComplianceAnswers(questions ?? [], values ?? {});

/**
 * Whether the request has answered the required questions its offering asks;
 * true once the offering asks nothing any more.
 */
export const fetchRequestCompleted = (
  proposalUuid: string,
  requestUuid: string,
): Promise<boolean> =>
  proposalProposalsResourceCompletionStatusRetrieve({
    path: { uuid: proposalUuid, obj_uuid: requestUuid },
  })
    .then((response) => response.data.is_completed)
    .catch((error) => {
      if (isNotConfigured(error)) return true;
      throw error;
    });

/** The query of whether a request has answered its required questions. */
export const requestCompletionQuery = (
  proposalUuid: string,
  requestUuid: string,
) => ({
  queryKey: requestCompletionKey(proposalUuid, requestUuid),
  queryFn: () => fetchRequestCompleted(proposalUuid, requestUuid),
  refetchOnWindowFocus: false,
  meta: REMOVED_REQUEST_META,
});

/**
 * Whether every request whose offering asks questions has answered the
 * required ones (`completedByUuid`, from the requests' completion status). A
 * request whose status is not known yet counts as not answered: the step is
 * not ticked before the answers are read.
 */
export const areRequestAnswersComplete = (
  rows: ReadonlyArray<RequestLike> | null | undefined,
  completedByUuid: Readonly<Record<string, boolean>>,
): boolean =>
  (rows ?? []).every(
    (row) => !asksRequestQuestions(row) || completedByUuid[row.uuid] === true,
  );

/**
 * Whether each request whose offering asks questions has answered the
 * required ones, by request UUID. Requests that ask nothing are left out.
 */
export const useRequestAnswersCompletion = (
  proposalUuid: string | undefined,
  rows: ReadonlyArray<RequestLike> | null | undefined,
): Record<string, boolean> => {
  const asking = useMemo(
    () =>
      (rows ?? [])
        .filter(asksRequestQuestions)
        .map((row) => row.uuid)
        .filter(Boolean),
    [rows],
  );
  const results = useQueries({
    queries: asking.map((requestUuid) => ({
      ...requestCompletionQuery(proposalUuid, requestUuid),
      enabled: Boolean(proposalUuid),
    })),
  });
  // useQueries returns a new array on every render: the map is rebuilt only
  // when an answer lands, or the requests asked about change.
  const updatedAtKey = results.map((r) => r.dataUpdatedAt ?? 0).join('|');
  const resultsRef = useRef(results);
  resultsRef.current = results;
  return useMemo(
    () =>
      Object.fromEntries(
        asking.map((uuid, index) => [
          uuid,
          resultsRef.current[index]?.data === true,
        ]),
      ),
    [asking, updatedAtKey],
  );
};
