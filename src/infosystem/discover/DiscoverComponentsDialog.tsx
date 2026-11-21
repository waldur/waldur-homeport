import { MagnifyingGlassIcon } from '@phosphor-icons/react';
import { FC, useEffect, useState } from 'react';
import { Infosystem } from 'waldur-js-client';

import { BaseButton } from 'waldur-ui';

import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useNotify } from '@/store/notify';

import { CreationProgress } from './CreationProgress';
import {
  ComponentResult,
  createSuggestedComponents,
  getSelectedRows,
  SuggestionRow,
  toSuggestionRows,
} from './discovery';
import { SuggestionsPicker } from './SuggestionsPicker';
import { useInfosystemDiscovery } from './useDiscovery';

/**
 * The Discover step of the create wizard, for an infosystem that exists:
 * suggests components from the resources no infosystem holds yet.
 */
export const DiscoverComponentsDialog: FC<{
  resolve: { infosystem: Infosystem; refetch?(): void };
}> = ({ resolve: { infosystem, refetch } }) => {
  const { closeDialog } = useModal();
  const { showSuccess } = useNotify();
  const {
    data,
    isLoading,
    isError,
    refetch: rediscover,
  } = useInfosystemDiscovery(infosystem.uuid);
  const [rows, setRows] = useState<SuggestionRow[]>([]);
  const [results, setResults] = useState<ComponentResult[]>();
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (data) setRows(toSuggestionRows(data));
  }, [data]);

  const selected = getSelectedRows(rows);

  const addSelected = async () => {
    setAdding(true);
    const outcome = await createSuggestedComponents(
      infosystem.uuid,
      selected,
      setResults,
    );
    setAdding(false);
    refetch?.();
    if (outcome.every((result) => result.status === 'done')) {
      showSuccess(translate('Components have been added.'));
      closeDialog();
    }
  };

  return (
    <ModalDialog
      title={translate('Discover components')}
      subtitle={infosystem.name}
      iconNode={<MagnifyingGlassIcon weight="bold" />}
      iconColor="success"
      footer={
        <>
          <CloseDialogButton label={results ? translate('Close') : undefined} />
          {!results && (
            <BaseButton
              variant="primary"
              size="lg"
              label={translate('Add selected')}
              onClick={addSelected}
              disabled={!selected.length || adding}
              disabledReason={
                adding
                  ? translate('Adding components...')
                  : translate('Choose at least one suggestion.')
              }
            />
          )}
        </>
      }
    >
      {results ? (
        <CreationProgress results={results} />
      ) : isLoading ? (
        <LoadingSpinner />
      ) : isError || !data ? (
        <LoadingErred
          loadData={rediscover}
          message={translate('Unable to discover resources.')}
        />
      ) : (
        <SuggestionsPicker rows={rows} held={data.held} onChange={setRows} />
      )}
    </ModalDialog>
  );
};
