import { translate } from 'waldur-i18n-runtime';
import { Project } from 'waldur-js-client';
import {
  BaseButton,
  Card,
  CardContent,
  EmptyState,
  LoadingSpinner,
} from 'waldur-ui';

import { PageHeader } from '../components';
import { CreateVmForm } from '../CreateVmForm';
import { useTenants } from '../queries';
import { navigate, sectionHref } from '../router';

/** A page of its own for a new VM: `projects/<uuid>/vms/new/`. */
export const NewVmPage = ({ project }: { project: Project }) => {
  const tenants = useTenants(project.uuid);
  const backToList = () => navigate(sectionHref(project.uuid, 'vms'));
  return (
    <div className="flex flex-1 flex-col gap-6 p-6">
      <PageHeader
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
              <EmptyState
                title={translate('No compute quota yet')}
                message={translate(
                  'Virtual machines run on a compute quota, and this project has none. Ask your service provider to add it.',
                )}
                action={
                  <BaseButton
                    variant="secondary"
                    label={translate('All virtual machines')}
                    onClick={backToList}
                  />
                }
              />
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
};
