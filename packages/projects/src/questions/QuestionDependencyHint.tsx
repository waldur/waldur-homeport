import { ArrowBendDownRightIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import type { DependencyLogicOperatorEnum } from 'waldur-js-client';

import { DependencyCondition, readsAnotherForm } from './questionDependencies';

interface QuestionDependencyInfo {
  logic: DependencyLogicOperatorEnum;
  conditions: DependencyCondition[];
}

interface QuestionDependencyHintProps {
  dependencyInfo: QuestionDependencyInfo;
}

export const QuestionDependencyHint: FC<QuestionDependencyHintProps> = ({
  dependencyInfo,
}) => {
  const { logic } = dependencyInfo;
  // Whoever fills in this form may not be one to read the other: what was
  // asked there is not named.
  const conditions = dependencyInfo.conditions?.filter(
    (condition) => !readsAnotherForm(condition),
  );

  if (!conditions?.length) return null;

  // Format question names (truncate only if very long)
  const formatQuestion = (desc: string) => {
    const maxLength = 80;
    return desc.length > maxLength
      ? `${desc.substring(0, maxLength)}...`
      : desc;
  };

  // Build the dependency text
  const questionNames = conditions.map(
    (c) => `"${formatQuestion(c.question_description)}"`,
  );
  const connector = logic === 'or' ? translate('or') : translate('and');

  let dependencyText: string;
  if (questionNames.length === 1) {
    dependencyText = questionNames[0];
  } else if (questionNames.length === 2) {
    dependencyText = `${questionNames[0]} ${connector} ${questionNames[1]}`;
  } else {
    const lastQuestion = questionNames.pop();
    dependencyText = `${questionNames.join(', ')}, ${connector} ${lastQuestion}`;
  }

  return (
    <div className="flex items-center gap-1 text-quaternary small mb-1.5">
      <ArrowBendDownRightIcon size={14} weight="bold" />
      <span>
        {translate('Shown based on: {questions}', {
          questions: dependencyText,
        })}
      </span>
    </div>
  );
};
