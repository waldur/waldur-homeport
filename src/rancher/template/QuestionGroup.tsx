import React from 'react';

import { StepCard } from 'waldur-ui';

import { translate } from '@/i18n';

import { QuestionItem } from './QuestionItem';
import { Question } from './types';

export const QuestionGroup: React.FC<{
  title: string;
  questions: Question[];
  parentName?: string;
}> = ({ title, questions, parentName }) => (
  <StepCard title={title || translate('Configuration options')}>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
      {questions.map((question) => (
        <QuestionItem
          key={question.variable}
          question={question}
          parentName={parentName}
        />
      ))}
    </div>
  </StepCard>
);
