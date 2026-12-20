import { ComponentProps, FC, PropsWithChildren } from 'react';

import {
  AnswerComponentsContext,
  ChecklistQuestionInput as SharedChecklistQuestionInput,
} from 'waldur-projects';

import { PortalRichTextAnswer } from '@/marketplace-checklist/QuestionAnswerField';

const PORTAL_COMPONENTS = { rich_text: PortalRichTextAnswer };

/** Around shared question inputs: images in their rich text where the
 * portal's features show them. */
export const PortalAnswerComponents: FC<PropsWithChildren> = ({ children }) => (
  <AnswerComponentsContext.Provider value={PORTAL_COMPONENTS}>
    {children}
  </AnswerComponentsContext.Provider>
);

/** waldur-projects' question input (the form applicants fill in), with
 * images in rich text where the portal's features show them. */
export const ChecklistQuestionInput = (
  props: ComponentProps<typeof SharedChecklistQuestionInput>,
) => (
  <PortalAnswerComponents>
    <SharedChecklistQuestionInput {...props} />
  </PortalAnswerComponents>
);
