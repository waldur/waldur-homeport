import { useQuery } from '@tanstack/react-query';
import { SelectGroup } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { projectTypesList } from 'waldur-js-client';
import { LoadingSpinner } from 'waldur-ui';

import {
  isFeatureOn,
  PROJECT_FEATURES,
  useProjectCreateOptions,
} from '../config';

const ProjectTypeSelect = () => {
  const {
    isLoading: loading,
    error,
    data: projectTypes,
  } = useQuery({
    queryKey: ['projectTypes'],
    queryFn: async () => (await projectTypesList()).data,
    staleTime: 5 * 60_000,
  });
  return loading ? (
    <LoadingSpinner />
  ) : error ? (
    <h3 className="text-center">
      {translate('Unable to load project types.')}
    </h3>
  ) : projectTypes.length >= 1 ? (
    <SelectGroup
      name="type"
      options={projectTypes}
      getOptionValue={(option) => option.url}
      getOptionLabel={(option) => option.name}
      isClearable={true}
      label={translate('Project type')}
    />
  ) : null;
};

export const TypeGroup = () => {
  const { config } = useProjectCreateOptions();
  return isFeatureOn(config, PROJECT_FEATURES.showType) ? (
    <ProjectTypeSelect />
  ) : null;
};
