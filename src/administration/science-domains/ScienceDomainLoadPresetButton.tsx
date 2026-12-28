import { DownloadSimpleIcon } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { Form } from 'react-final-form';
import {
  ScienceDomainPreset,
  scienceDomainsLoadPreset,
  scienceDomainsPresetsList,
} from 'waldur-js-client';

import { BaseButton } from 'waldur-ui';

import { required } from '@/core/validators';
import { SelectGroup, SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { useNotify } from '@/store/notify';

import { ScienceDomainPresetConflictsDialog } from './ScienceDomainPresetConflictsDialog';

const LoadPresetDialog = ({ resolve }) => {
  const { showSuccess } = useNotify();
  const { openDialog, closeDialog } = useModal();

  const [presets, setPresets] = useState<ScienceDomainPreset[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    scienceDomainsPresetsList()
      .then((response) => setPresets(response.data))
      .finally(() => setLoading(false));
  }, []);

  const loadPresetMutation = useManagedMutation<
    any,
    any,
    { preset: ScienceDomainPreset }
  >({
    mutationFn: (values) =>
      scienceDomainsLoadPreset({
        body: { preset: values.preset.name as 'cscs' | 'oecd_fos_2007' },
      }),
    errorMessage: translate('Unable to load science domain preset.'),
    refetch: resolve.refetch,
    // The conflicts replace this dialog while it is still open: opened after
    // it closed, they could not return the focus to the button behind it.
    closeModal: false,
    onSuccess: (response) => {
      const summary = translate(
        'Created {domains} domains and {subdomains} sub-domains, skipped {skippedDomains} domains and {skippedSubdomains} sub-domains.',
        {
          domains: response.data.created_domains,
          subdomains: response.data.created_subdomains,
          skippedDomains: response.data.skipped_domains,
          skippedSubdomains: response.data.skipped_subdomains,
        },
      );
      if (response.data.conflicts.length) {
        openDialog(ScienceDomainPresetConflictsDialog, {
          resolve: {
            summary,
            alreadyLoaded: response.data.already_loaded,
            conflicts: response.data.conflicts,
          },
          size: 'lg',
        });
      } else {
        closeDialog();
        showSuccess(
          response.data.created_domains || response.data.created_subdomains
            ? summary
            : translate(
                'This preset is already loaded, no new domains were added.',
              ),
        );
      }
    },
  });

  return (
    <Form<{ preset: ScienceDomainPreset }>
      onSubmit={(values) =>
        loadPresetMutation.mutateAsync(values).catch(() => {
          // Error is handled by useManagedMutation
        })
      }
      render={({ handleSubmit, submitting, invalid, values }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            iconNode={<DownloadSimpleIcon weight="bold" />}
            iconColor="info"
            title={translate('Load science domain preset')}
            footer={
              <SubmitButton
                disabled={invalid || submitting}
                submitting={submitting}
                label={translate('Load')}
              />
            }
          >
            <SelectGroup
              name="preset"
              label={translate('Preset')}
              required
              validate={required}
              options={presets}
              getOptionValue={(option) => option.name}
              getOptionLabel={(option) => option.label}
              isLoading={loading}
              isClearable
              placeholder={translate('Select a preset...')}
            />
            {values.preset && (
              <p className="text-quaternary mb-0">
                {values.preset.description}
              </p>
            )}
          </ModalDialog>
        </form>
      )}
    />
  );
};

export const ScienceDomainLoadPresetButton = ({ refetch }) => {
  const { openDialog } = useModal();

  return (
    <BaseButton
      label={translate('Load preset')}
      iconNode={<DownloadSimpleIcon weight="bold" />}
      onClick={() => {
        openDialog(LoadPresetDialog, {
          resolve: { refetch },
        });
      }}
      variant="tertiary"
    />
  );
};
