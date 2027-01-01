import { useCallback, useEffect, useRef } from 'react';

import { complianceQuestionAnchorId } from '../applicationForm/complianceCards';

// An AccordionCard's body slides open over 250 ms: a question in a section
// just opened is reached once it is laid out.
const SLIDE_MS = 300;

// Where the focus goes, in order of preference: the answer's own input, not
// whatever comes first in the question (a rich text editor's toolbar, a
// repeating group's Add row), and a button only when there is nothing else.
const FOCUS_ORDER = [
  '[contenteditable="true"]',
  [
    'input:not([type="hidden"]):not([disabled])',
    'textarea:not([disabled])',
    'select:not([disabled])',
  ].join(', '),
  'button:not([disabled])',
];

/** The element of a question the focus should go to, or undefined. */
const getQuestionFocusTarget = (
  question: ParentNode,
): HTMLElement | undefined => {
  for (const selector of FOCUS_ORDER) {
    const target = question.querySelector<HTMLElement>(selector);
    if (target) return target;
  }
  return undefined;
};

/**
 * Takes the applicant to a compliance question: opens the section it is in
 * (`stepOf`) when that is closed, brings the question into view and puts the
 * focus on its input.
 */
export const useGoToComplianceQuestion = (
  isOpen: (id: string) => boolean,
  open: (id: string) => void,
  stepOf: (uuid: string) => string,
) => {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return useCallback(
    (uuid: string) => {
      // A later pick wins.
      clearTimeout(timer.current);
      const reveal = () => {
        const question = document.getElementById(
          complianceQuestionAnchorId(uuid),
        );
        if (!question) return;
        question.scrollIntoView?.({ block: 'center' });
        getQuestionFocusTarget(question)?.focus({ preventScroll: true });
      };
      const step = stepOf(uuid);
      if (isOpen(step)) {
        reveal();
        return;
      }
      open(step);
      timer.current = setTimeout(reveal, SLIDE_MS);
    },
    [isOpen, open, stepOf],
  );
};
