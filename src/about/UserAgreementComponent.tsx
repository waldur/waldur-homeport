import { useQuery } from '@tanstack/react-query';
import { FunctionComponent } from 'react';
import { userAgreementsList, AgreementTypeEnum } from 'waldur-js-client';

import { Card, CardContent } from 'waldur-ui';

import { SafeMarkdown } from '@/core/SafeMarkdown';
import { LanguageUtilsService } from '@/i18n/LanguageUtilsService';

import { LoadingSpinner } from '../core/LoadingSpinner';
import { translate } from '../i18n';

interface TemplateComponentProps {
  agreement_type: AgreementTypeEnum;
  title: string;
}

export const UserAgreementComponent: FunctionComponent<
  TemplateComponentProps
> = (props) => {
  const currentLanguage = LanguageUtilsService.getCurrentLanguage()?.code || '';

  const {
    isLoading: loading,
    error,
    data: option,
  } = useQuery({
    queryKey: ['userAgreementData', props.agreement_type, currentLanguage],

    queryFn: async () => {
      const response = await userAgreementsList({
        query: {
          agreement_type: props.agreement_type,
          language: currentLanguage,
        },
      });
      // React Query treats undefined as a failed query.
      return response.data[0] ?? null;
    },
  });
  if (loading) {
    return <LoadingSpinner />;
  }
  if (error) {
    return <>{translate('Unable to load page')}</>;
  }

  if (!option?.content?.trim()) {
    return (
      <h2>
        {props.title} {translate('is not defined.')}
      </h2>
    );
  }

  return (
    <div>
      <Card bordered className="mb-5">
        <CardContent>
          <SafeMarkdown text={option.content} />
        </CardContent>
      </Card>
    </div>
  );
};
