import {
  ArrowLeftIcon,
  CheckCircleIcon,
  CopySimpleIcon,
  DownloadSimpleIcon,
} from '@phosphor-icons/react';
import { FC, useCallback, useState } from 'react';

import { AlertItem } from 'waldur-ui';
import { BaseButton } from 'waldur-ui';

import { saveFile } from '@/core/saveFile';
import { MonacoEditor } from '@/form/MonacoEditor';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';

import { AGENT_CONFIG_PATH, AGENT_RESTART_COMMAND } from './constants';

interface SiteAgentConfigPreviewProps {
  config: string;
  onBack: () => void;
  onClose: () => void;
}

export const SiteAgentConfigPreview: FC<SiteAgentConfigPreviewProps> = ({
  config,
  onBack,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(config);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Silently handle copy failure
    }
  }, [config]);

  const handleDownload = useCallback(() => {
    const blob = new Blob([config], { type: 'text/yaml' });
    saveFile(blob, 'waldur-site-agent-config.yaml');
  }, [config]);

  return (
    <ModalDialog
      title={translate('Site Agent Configuration')}
      footer={
        <div className="flex justify-between w-full">
          <BaseButton
            variant="tertiary"
            onClick={onBack}
            iconNode={<ArrowLeftIcon weight="bold" />}
            label={translate('Back')}
            size="lg"
          />
          <div className="flex gap-1.5">
            <BaseButton
              variant="tertiary"
              onClick={handleCopy}
              iconNode={
                copied ? (
                  <CheckCircleIcon weight="fill" />
                ) : (
                  <CopySimpleIcon weight="bold" />
                )
              }
              label={
                copied ? translate('Copied!') : translate('Copy to Clipboard')
              }
              size="lg"
            />
            <CloseDialogButton label={translate('Close')} onClick={onClose} />
            <BaseButton
              variant="primary"
              onClick={handleDownload}
              iconNode={<DownloadSimpleIcon weight="bold" />}
              label={translate('Download YAML')}
              size="lg"
            />
          </div>
        </div>
      }
    >
      <SiteAgentConfigView config={config} />
    </ModalDialog>
  );
};

interface SiteAgentConfigViewProps {
  config: string;
  /** What the editor shows, when it differs from the config: a masked token. */
  displayedConfig?: string;
  /** Steps for a part of a configuration, in place of saving a whole file. */
  nextSteps?: string[];
  height?: number;
}

/** The configuration in a read-only editor, with what is left to do. */
export const SiteAgentConfigView: FC<SiteAgentConfigViewProps> = ({
  config,
  displayedConfig,
  nextSteps,
  height = 400,
}) => {
  // Check if config contains placeholder secrets
  const hasPlaceholders =
    config.includes('<YOUR_API_TOKEN_HERE>') ||
    config.includes('<YOUR_') ||
    config.includes('PLACEHOLDER');

  return (
    <>
      {hasPlaceholders && (
        <AlertItem
          type="floating"
          variant="warning"
          title={translate('Action Required:')}
          body={translate(
            'This configuration contains placeholder values (e.g., <YOUR_API_TOKEN_HERE>) that need to be replaced with actual values before use.',
          )}
        />
      )}

      <div className="border border-secondary rounded-lg overflow-hidden">
        <MonacoEditor
          value={displayedConfig ?? config}
          onChange={() => {}}
          language="yaml"
          theme="vs-dark"
          height={height}
          readOnly
        />
      </div>

      <div className="mt-2.5 text-quaternary small">
        <p className="mb-1">
          <strong>{translate('Next steps:')}</strong>
        </p>
        <ol className="mb-0 ps-2.5">
          {nextSteps ? (
            nextSteps.map((step) => <li key={step}>{step}</li>)
          ) : (
            <>
              {hasPlaceholders && (
                <li>
                  {translate(
                    'Replace placeholder values with actual credentials and settings.',
                  )}
                </li>
              )}
              <li>
                {translate(
                  'Save this file on the agent host as {path}, the file the agent reads.',
                  { path: AGENT_CONFIG_PATH },
                )}
              </li>
              <li>
                {translate(
                  "Restart the agent's services to apply it, on a systemd host with {command}.",
                  { command: AGENT_RESTART_COMMAND },
                )}
              </li>
            </>
          )}
        </ol>
      </div>
    </>
  );
};
