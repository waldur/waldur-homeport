import { PencilIcon, PlusCircleIcon } from '@phosphor-icons/react';
import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  marketplaceOfferingReleasesCreate,
  marketplaceOfferingReleasesPartialUpdate,
  OfferingRelease,
  OfferingReleaseStatusEnum,
} from 'waldur-js-client';

import { required } from '@/core/validators';
import {
  DateTimeGroup,
  MarkdownGroup,
  SelectGroup,
  StringGroup,
  SubmitButton,
} from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';

interface ReleaseFormValues {
  version: string;
  status: OfferingReleaseStatusEnum;
  released_at?: string | null;
  min_upgrade_from?: string;
  changelog?: string;
}

interface ReleaseFormDialogProps {
  resolve: {
    offering: { url: string };
    /** The release to edit; a new one is added when left out. */
    release?: OfferingRelease;
    refetch?(): void;
  };
}

const getStatusOptions = () => [
  { value: 'available', label: translate('Available') },
  { value: 'deprecated', label: translate('Deprecated') },
];

export const ReleaseFormDialog: FC<ReleaseFormDialogProps> = ({
  resolve: { offering, release, refetch },
}) => {
  const statusOptions = useMemo(() => getStatusOptions(), []);
  const mutation = useManagedMutation<any, any, ReleaseFormValues>({
    mutationFn: (values) => {
      const body = {
        status: values.status,
        released_at: values.released_at || null,
        min_upgrade_from: values.min_upgrade_from?.trim() || '',
        changelog: values.changelog || '',
      };
      return release
        ? marketplaceOfferingReleasesPartialUpdate({
            path: { uuid: release.uuid },
            body,
          })
        : marketplaceOfferingReleasesCreate({
            body: {
              ...body,
              offering: offering.url,
              version: values.version.trim(),
            },
          });
    },
    successMessage: release
      ? translate('Release has been updated.')
      : translate('Release has been added.'),
    errorMessage: release
      ? translate('Unable to update release.')
      : translate('Unable to add release.'),
    refetch,
  });

  const initialValues = useMemo<ReleaseFormValues>(
    () => ({
      version: release?.version ?? '',
      status: release?.status ?? 'available',
      released_at: release?.released_at ?? null,
      min_upgrade_from: release?.min_upgrade_from ?? '',
      changelog: release?.changelog ?? '',
    }),
    [release],
  );

  return (
    <Form<ReleaseFormValues>
      onSubmit={(values) =>
        mutation.mutateAsync(values).catch(() => {
          /* error handled by useManagedMutation */
        })
      }
      initialValues={initialValues}
      render={({ handleSubmit, submitting, invalid }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={
              release
                ? translate('Edit release {version}', {
                    version: release.version,
                  })
                : translate('Add release')
            }
            iconNode={
              release ? (
                <PencilIcon weight="bold" />
              ) : (
                <PlusCircleIcon weight="bold" />
              )
            }
            footer={
              <div className="flex gap-2.5 justify-end mt-3">
                <CloseDialogButton />
                <SubmitButton
                  variant="primary"
                  disabled={invalid}
                  submitting={submitting}
                  label={release ? translate('Update') : translate('Add')}
                />
              </div>
            }
          >
            <StringGroup
              name="version"
              label={translate('Version')}
              required={!release}
              validate={release ? undefined : required}
              disabled={Boolean(release)}
              placeholder="1.2.0"
              description={
                release
                  ? translate('The version cannot be changed once added.')
                  : translate(
                      'A SemVer version, such as 1.2.0 or 1.3.0-rc.1. Its pre-release part sets the stability.',
                    )
              }
            />
            <SelectGroup
              name="status"
              label={translate('Status')}
              options={statusOptions}
              simpleValue
              required
              description={translate(
                'A deprecated release can no longer be ordered or moved to; resources running it keep it.',
              )}
            />
            <DateTimeGroup
              name="released_at"
              label={translate('Released at')}
            />
            <StringGroup
              name="min_upgrade_from"
              label={translate('Minimum version to upgrade from')}
              placeholder="1.0.0"
              description={translate(
                'The earliest version a resource may move to this release from. Any version when empty.',
              )}
            />
            <MarkdownGroup name="changelog" label={translate('Changelog')} />
          </ModalDialog>
        </form>
      )}
    />
  );
};
