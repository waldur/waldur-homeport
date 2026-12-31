import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  Proposal,
  proposalProposalsChecklistRetrieve,
  QuestionWithAnswer,
} from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';
import {
  CHECKLIST_NO_CONFIGURED_MSG,
  ChecklistQuestion,
  DependencyCheck,
  isDisplayOnlyQuestionType,
} from 'waldur-projects';
import { AccordionCard, LoadingSpinner } from 'waldur-ui';

import { proposalHasCompliance } from '../draft/formAnswers';

import { getAnsweredForm } from './answeredForm';
import { ComplianceAnswers } from './ComplianceAnswers';
import {
  COMPLIANCE_STEP,
  getComplianceParts,
  titleComplianceParts,
} from './complianceCards';
import { sectionOpenProps, useSectionOpenState } from './sectionOpen';

/**
 * The applicant's compliance answers. Resolves to null when the call has no
 * checklist or the viewer may not read the answers, so a caller can leave the
 * section out. Shared by the section and the page that lists it in its
 * navigation, which then issue one request between them.
 */
const useProposalComplianceChecklist = (
  proposalUuid: string | undefined,
  enabled = true,
) => {
  const { showErrorResponse } = useNotify();

  return useQuery({
    queryKey: ['ProposalChecklistSummary', proposalUuid, 'include_all'],
    queryFn: () =>
      // The whole form, as the applicant's form loads it: what the answers
      // hide is worked out here, so the form splits into the same parts.
      proposalProposalsChecklistRetrieve({
        path: { uuid: proposalUuid },
        query: { include_all: true },
      })
        .then((response) => response.data)
        .catch((err) => {
          const status = err.response?.status;
          if (
            (status === 400 &&
              err.response?.data?.detail === CHECKLIST_NO_CONFIGURED_MSG) ||
            status === 401 ||
            status === 403
          ) {
            // Not configured, or the viewer isn't permitted to see the
            // compliance answers — hide the section silently rather than
            // firing (and, via React Query's default retry, repeating) an
            // error toast on a read-only preview.
            return null;
          }
          showErrorResponse(
            err,
            translate('Unable to load the application form.'),
          );
          throw err;
        }),
    enabled: enabled && !!proposalUuid,
    refetchOnWindowFocus: false,
    staleTime: 60_000,
  });
};

type ComplianceProposal = Pick<
  Proposal,
  'uuid' | 'compliance_status' | 'reads_own_offerings_only'
>;

// A provider reading only its own offerings' part is never given the
// applicant's compliance answers: not asked for them either.
const mayHaveCompliance = (proposal: ComplianceProposal | undefined) =>
  proposalHasCompliance(proposal) && !proposal?.reads_own_offerings_only;

/**
 * Whether a page lists the compliance section for the current viewer: the
 * proposal was submitted under a checklist and the viewer may read the
 * answers. Listed while the answers load, so the navigation does not jump;
 * dropped once they turn out to be unavailable, since the section then
 * renders nothing for the navigation to point at.
 */
export const useShowsComplianceSection = (
  proposal: ComplianceProposal | undefined,
): boolean => {
  const enabled = mayHaveCompliance(proposal);
  const { data, error } = useProposalComplianceChecklist(
    proposal?.uuid,
    enabled,
  );
  return enabled && data !== null && !error;
};

const answersSubtitle = (callVocabulary: boolean) =>
  callVocabulary
    ? translate('Questions answered during proposal submission.')
    : translate('Questions answered when the request was submitted.');

/** A part of a form with sections, read as a box of the form's card. */
interface AnswerBox {
  id: string;
  title: string;
  subtitle?: string;
  questions: QuestionWithAnswer[];
}

/**
 * The questions the saved answers show, and for a form with sections the
 * parts with answers to show, split and titled as on the applicant's form
 * (see titleComplianceParts): parts come from the whole form, so a hidden
 * section still ends the part before it.
 */
const getFormAnswers = (
  questions: QuestionWithAnswer[],
  formName: string,
): {
  shown: QuestionWithAnswer[];
  boxes: AnswerBox[];
  meetsDependencies: DependencyCheck;
} => {
  const { questions: shown, meetsDependencies } = getAnsweredForm(questions);
  const parts = getComplianceParts(questions);
  if (!parts) return { shown, boxes: [], meetsDependencies };
  const visible = new Set<unknown>(shown);
  const hasAnswers = ({ items }: { items: ChecklistQuestion[] }) =>
    items.some(
      (item) =>
        visible.has(item) && !isDisplayOnlyQuestionType(item.question_type),
    );
  // Left out before titling, so no box is "(continued)" from one not shown.
  const boxes = titleComplianceParts(
    parts.filter(hasAnswers),
    (question) => visible.has(question),
    formName,
  ).map(({ id, title, subtitle, items }) => ({
    id,
    title,
    subtitle,
    questions: items as QuestionWithAnswer[],
  }));
  return { shown, boxes, meetsDependencies };
};

/** The form's answers: a box per part of a form with sections, else a list. */
const FormAnswers: FC<{
  questions: QuestionWithAnswer[];
  formName: string;
}> = ({ questions, formName }) => {
  const { shown, boxes, meetsDependencies } = useMemo(
    () => getFormAnswers(questions, formName),
    [questions, formName],
  );
  if (!boxes.length) {
    return (
      <ComplianceAnswers
        questions={shown}
        meetsDependencies={meetsDependencies}
      />
    );
  }
  return (
    <div className="flex flex-col gap-4" data-testid="application-form-boxes">
      {boxes.map((box) => (
        <section
          key={box.id}
          aria-label={box.title}
          className="border border-secondary rounded-lg p-4 flex flex-col gap-2.5 wrap-anywhere"
        >
          <div>
            <h5 className="mb-1">{box.title}</h5>
            {box.subtitle && (
              <div className="text-quaternary text-xs">{box.subtitle}</div>
            )}
          </div>
          <ComplianceAnswers
            questions={box.questions}
            nested
            meetsDependencies={meetsDependencies}
          />
        </section>
      ))}
    </div>
  );
};

interface ComplianceSummaryProps {
  proposal: ComplianceProposal;
  /** Whether the deployment names calls and proposals to its users. */
  callVocabulary?: boolean;
  /** Anchor for in-page navigation, set while loading too so a link to the
   *  section lands on it from the start. */
  id?: string;
}

/**
 * The application form's answers as one card. A form with sections shows
 * them as boxes inside it. Nothing when the viewer may not read the answers.
 */
export const ComplianceSummary: FC<ComplianceSummaryProps> = ({
  proposal,
  callVocabulary = true,
  id = COMPLIANCE_STEP,
}) => {
  const openState = useSectionOpenState();
  const { data, isLoading, error } = useProposalComplianceChecklist(
    proposal.uuid,
  );
  if (!isLoading && (error || !data)) return null;
  return (
    <AccordionCard
      id={id}
      title={translate('Application form')}
      subtitle={answersSubtitle(callVocabulary)}
      {...sectionOpenProps(openState, COMPLIANCE_STEP, false)}
    >
      {data ? (
        <FormAnswers
          questions={data.questions}
          formName={data.checklist?.name || translate('Application form')}
        />
      ) : (
        <h1 className="mb-4 text-center">
          <LoadingSpinner className="text-brand" />
        </h1>
      )}
    </AccordionCard>
  );
};
