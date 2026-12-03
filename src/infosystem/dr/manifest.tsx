import { DownloadSimpleIcon, FileCodeIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { dump } from 'js-yaml';
import { FC, useMemo } from 'react';
import {
  InfosystemEnvironment,
  infosystemEnvironmentsDrManifestRetrieve,
} from 'waldur-js-client';

import { AlertItem, BaseButton, CopyButton } from 'waldur-ui';

import { ScrollRegion } from '@/core/diagram/ScrollRegion';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { saveFile } from '@/core/saveFile';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { ScopeSubtitle } from '@/modal/ScopeSubtitle';

import { DR_QUERY_KEY } from './labels';

/** The manifest as YAML, the way the DRIM spec writes manifests. */
export const manifestToYaml = (manifest: Record<string, unknown>) =>
  dump(manifest, { noRefs: true, lineWidth: 120, sortKeys: false });

/**
 * What a backup would freeze now: the DRIM manifest of the infosystem as
 * the API derives it, exactly as it comes, with the reasons it cannot be
 * derived when it cannot.
 */
export const ManifestDialog: FC<{
  resolve: { infosystem: InfosystemEnvironment };
}> = ({ resolve: { infosystem } }) => {
  const query = useQuery({
    queryKey: [DR_QUERY_KEY, 'manifest', infosystem.uuid],
    queryFn: () =>
      infosystemEnvironmentsDrManifestRetrieve({
        path: { uuid: infosystem.uuid },
      }).then((response) => response.data),
  });
  const manifest = query.data?.manifest;
  const text = useMemo(
    () => (manifest ? manifestToYaml(manifest) : ''),
    [manifest],
  );
  const fileName = `${infosystem.name || infosystem.uuid}-drim-manifest.yaml`;
  return (
    <ModalDialog
      title={translate('DRIM manifest')}
      subtitle={
        <ScopeSubtitle label={translate('Infosystem')} name={infosystem.name} />
      }
      iconNode={<FileCodeIcon weight="bold" />}
      footer={
        <>
          {text && (
            <>
              <CopyButton
                value={text}
                name={translate('manifest')}
                label={translate('Copy')}
                copiedLabel={translate('Copied')}
              />
              <BaseButton
                variant="secondary"
                label={translate('Download')}
                iconNode={<DownloadSimpleIcon weight="bold" />}
                onClick={() =>
                  saveFile(
                    new Blob([text], { type: 'application/yaml' }),
                    fileName,
                  )
                }
              />
            </>
          )}
          <CloseDialogButton label={translate('Close')} />
        </>
      }
    >
      {query.isLoading ? (
        <LoadingSpinner />
      ) : query.error ? (
        <LoadingErred loadData={query.refetch} />
      ) : (
        <div className="flex flex-col gap-4" data-testid="dr-manifest">
          <p className="mb-0 text-sm text-tertiary">
            {translate(
              'What a backup would freeze now: the components, their disks, networks, boot order, checks and gates. It names secrets but never holds their values.',
            )}
          </p>
          {(query.data?.errors || []).map((error) => (
            <AlertItem
              key={error}
              variant="error"
              data-testid="dr-manifest-error"
              title={error}
            />
          ))}
          {text && (
            <ScrollRegion
              className="max-h-[60vh] overflow-auto rounded-md border border-secondary bg-secondary p-4"
              label={translate('DRIM manifest')}
            >
              <pre
                className="mb-0 font-mono text-xs text-primary"
                data-testid="dr-manifest-yaml"
              >
                {text}
              </pre>
            </ScrollRegion>
          )}
        </div>
      )}
    </ModalDialog>
  );
};
