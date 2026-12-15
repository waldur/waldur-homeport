import { ComponentProps } from 'react';

import {
  AnswerComponentsContext,
  ChecklistQuestionInput as SharedChecklistQuestionInput,
} from 'waldur-projects';

import { PortalRichTextAnswer } from '@/marketplace-checklist/QuestionAnswerField';

export type { ChecklistQuestion } from 'waldur-projects';

const PORTAL_COMPONENTS = { rich_text: PortalRichTextAnswer };

/** waldur-projects' question input (the form applicants fill in), with
 * images in rich text where the portal's features show them. */
export const ChecklistQuestionInput = (
  props: ComponentProps<typeof SharedChecklistQuestionInput>,
) => (
  <AnswerComponentsContext.Provider value={PORTAL_COMPONENTS}>
    <SharedChecklistQuestionInput {...props} />
  </AnswerComponentsContext.Provider>
);
