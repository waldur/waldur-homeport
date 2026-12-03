import { translate } from 'waldur-i18n-runtime';
import { Project, ResourceApiKeyStatus } from 'waldur-js-client';
import { Page, SectionCard } from 'waldur-layout';
import { Column, SimpleTable } from 'waldur-table';
import { Code } from 'waldur-ui';

import { ProjectPageHeader } from '../components';
import { ServicesState } from '../PageStatus';
import { sectionHref } from '../router';
import { keyName, mayCall } from '../services';
import { InferenceService, useInferenceData } from '../useInferenceData';

interface ModelRow {
  name: string;
  keys: ResourceApiKeyStatus[];
}

const columns: Column<ModelRow>[] = [
  {
    title: translate('Model'),
    render: ({ row }) => <Code>{row.name}</Code>,
  },
  {
    title: translate('Your keys that may call it'),
    render: ({ row }) =>
      row.keys.length ? (
        <>{row.keys.map(keyName).join(', ')}</>
      ) : (
        <>{translate('None of your keys')}</>
      ),
  },
];

const ServiceModels = ({
  service,
  userUuid,
}: {
  service: InferenceService;
  userUuid?: string;
}) => {
  const myKeys = service.keys.filter((key) => key.user_uuid === userUuid);
  return (
    <SectionCard
      title={service.resource.offering_name}
      description={
        service.models
          ? `${service.resource.provider_name} · ${translate('{count} models', {
              count: service.models.length,
            })}`
          : service.resource.provider_name
      }
    >
      {service.models ? (
        <SimpleTable
          columns={columns}
          rowKey="name"
          rows={service.models.map((name) => ({
            name,
            keys: myKeys.filter((key) => mayCall(key, name)),
          }))}
        />
      ) : (
        <p className="mb-0 text-sm">
          {translate(
            'This service does not list its models here. Your key lists them at the endpoint’s /models.',
          )}
        </p>
      )}
    </SectionCard>
  );
};

export const ModelsPage = ({ project }: { project: Project }) => {
  const data = useInferenceData(project);
  return (
    <Page>
      <ProjectPageHeader
        project={project}
        title={translate('Models')}
        description={translate(
          'The models each service lists for this project, and which of your keys may call them.',
        )}
      />
      <ServicesState data={data} addHref={sectionHref(project.uuid, 'add')}>
        {() =>
          data.services.map((service) => (
            <ServiceModels
              key={service.resource.uuid}
              service={service}
              userUuid={data.me?.uuid}
            />
          ))
        }
      </ServicesState>
    </Page>
  );
};
