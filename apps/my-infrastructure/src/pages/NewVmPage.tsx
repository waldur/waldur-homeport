import { GaugeIcon } from '@phosphor-icons/react';
import { translate } from 'waldur-i18n-runtime';
import { Project } from 'waldur-js-client';
import { Page } from 'waldur-layout';
import {
  BaseButton,
  Card,
  CardContent,
  LoadingSpinner,
  NoResult,
} from 'waldur-ui';

import { ProjectPageHeader } from '../components';
import { CreateVmForm } from '../CreateVmForm';
import { useTenants } from '../queries';
import { navigate, sectionHref } from '../router';

/** A page of its own for a new VM: `projects/<uuid>/vms/new/`. */
export const NewVmPage = ({ project }: { project: Project }) => {
  const tenants = useTenants(project.uuid);
  const backToList = () => navigate(sectionHref(project.uuid, 'vms'));
  return (
    <Page>
      <ProjectPageHeader
        project={project}
        parent={{ section: 'vms', text: translate('Virtual machines') }}
        title={translate('New virtual machine')}
        description={translate(
          'It runs on one of {project}’s compute quotas and is billed as part of it.',
          { project: project.name },
        )}
      />
      {/* A form reads best at a line length, not the page's full width. */}
      <div className="w-full max-w-200">
        {tenants.isLoading ? (
          <LoadingSpinner />
        ) : tenants.data?.length ? (
          <CreateVmForm
            project={project}
            tenants={tenants.data}
            onCancel={backToList}
          />
        ) : (
          <Card>
            <CardContent>
              <NoResult
                icon={<GaugeIcon weight="bold" size={24} />}
                title={translate('No compute quota yet')}
                message={translate(
                  'Virtual machines run on a compute quota, and this project has none. Ask your service provider to add it.',
                )}
                actions={
                  <BaseButton
                    variant="tertiary"
                    label={translate('All virtual machines')}
                    size="lg"
                    onClick={backToList}
                  />
                }
              />
            </CardContent>
          </Card>
        )}
      </div>
    </Page>
  );
};
