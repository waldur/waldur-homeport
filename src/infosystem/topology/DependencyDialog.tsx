import { FlowArrowIcon } from '@phosphor-icons/react';
import { FC, useId, useState } from 'react';
import {
  Component,
  Dependency,
  infosystemDependenciesCreate,
  infosystemDependenciesPartialUpdate,
} from 'waldur-js-client';

import {
  AlertItem,
  BaseButton,
  FormField,
  FormLabel,
  Input,
  NativeSelect,
  RadioGroup,
} from 'waldur-ui';

import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { useNotify } from '@/store/notify';

import type { Criticality, DependencyType } from '../create/model';

import { getCriticalityOptions, getTypeOptions } from './labels';
import { describeDependency, getCycleMessage } from './queries';

interface DependencyDialogProps {
  resolve: {
    components: Component[];
    /** The connection to edit; without one, a new connection is added. */
    dependency?: Dependency;
    refetch(): void;
  };
}

const parsePort = (port: string) => (port ? Number(port) : null);

const isValidPort = (port: number | null) =>
  port === null || (Number.isInteger(port) && port > 0 && port < 65536);

interface DependencyEditorOptions {
  components: Component[];
  /** The connection to edit; without one, a new connection is added. */
  dependency?: Dependency;
  /** The ends a new connection starts with. */
  initialFrom?: string;
  initialTo?: string;
  refetch(): void;
  /** Close the open dialog once saved: false for an editor inside one. */
  closeModal?: boolean;
  onSaved?(): void;
}

/**
 * The form of a connection: its two ends (for a new one), port, type and
 * criticality, and the save. A depends-on connection that would close a
 * cycle is refused, and the cycle is named above the fields.
 */
const useDependencyEditor = ({
  components,
  dependency,
  initialFrom,
  initialTo,
  refetch,
  closeModal = true,
  onSaved,
}: DependencyEditorOptions) => {
  const { showErrorResponse } = useNotify();
  const [from, setFrom] = useState(
    dependency?.from_component || initialFrom || '',
  );
  const [to, setTo] = useState(dependency?.to_component || initialTo || '');
  const [port, setPort] = useState(
    dependency?.port ? String(dependency.port) : '',
  );
  const [type, setType] = useState<DependencyType>(
    dependency?.type === 'connects_to' ? 'connects_to' : 'depends_on',
  );
  const [criticality, setCriticality] = useState<Criticality>(
    dependency?.criticality === 'soft' ? 'soft' : 'hard',
  );
  const [cycleError, setCycleError] = useState<string>();
  const idPrefix = useId();

  const mutation = useManagedMutation<unknown, unknown, void>({
    mutationFn: () => {
      const portNumber = parsePort(port);
      const fields = {
        type,
        criticality,
        port: portNumber,
        protocol: portNumber ? dependency?.protocol || 'tcp' : '',
      };
      return dependency
        ? infosystemDependenciesPartialUpdate({
            path: { uuid: dependency.uuid },
            body: fields,
          })
        : infosystemDependenciesCreate({
            body: {
              ...fields,
              from_component: from,
              to_component: to,
              confirmed: true,
            },
          });
    },
    successMessage: dependency
      ? translate('The connection has been updated.')
      : translate('The connection has been added.'),
    refetch,
    closeModal,
    onSuccess: () => onSaved?.(),
    onError: (error) => {
      const cycle = getCycleMessage(error);
      if (cycle) {
        setCycleError(cycle);
      } else {
        setCycleError(undefined);
        showErrorResponse(error, translate('Unable to save the connection.'));
      }
    },
  });

  const portNumber = parsePort(port);
  const reason =
    !from || !to
      ? translate('Choose both components.')
      : from === to
        ? translate('A component cannot depend on itself.')
        : !isValidPort(portNumber)
          ? translate('The port is a number from 1 to 65535.')
          : undefined;

  const fields = (
    <div className="flex flex-col gap-4" data-testid="dependency-dialog">
      {cycleError && (
        <AlertItem
          variant="error"
          iconSize="sm"
          title={cycleError}
          role="alert"
        />
      )}
      {!dependency && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
          {(
            [
              ['from', translate('From'), from, setFrom],
              ['to', translate('To'), to, setTo],
            ] as const
          ).map(([id, label, value, setValue]) => (
            <FormField key={id} controlId={`${idPrefix}-${id}`}>
              <FormLabel>{label}</FormLabel>
              <NativeSelect
                id={`${idPrefix}-${id}`}
                value={value}
                onChange={(event) => setValue(event.target.value)}
              >
                <option value="">{translate('Select a component')}</option>
                {components.map((component) => (
                  <option key={component.uuid} value={component.uuid}>
                    {component.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          ))}
        </div>
      )}
      <FormField controlId={`${idPrefix}-port`} className="sm:max-w-40">
        <FormLabel>{translate('Port')}</FormLabel>
        <Input
          id={`${idPrefix}-port`}
          inputMode="numeric"
          value={port}
          onChange={(event) => setPort(event.target.value.trim())}
        />
      </FormField>
      <RadioGroup<DependencyType>
        label={translate('Dependency type')}
        options={getTypeOptions()}
        value={type}
        onValueChange={setType}
      />
      <RadioGroup<Criticality>
        label={translate('Criticality')}
        options={getCriticalityOptions()}
        value={criticality}
        onValueChange={setCriticality}
      />
    </div>
  );

  return {
    fields,
    reason,
    pending: mutation.isPending,
    save: () => {
      setCycleError(undefined);
      mutation.mutate();
    },
  };
};

/**
 * Adds a connection between two components by hand, or changes the type,
 * criticality and port of one.
 */
export const DependencyDialog: FC<DependencyDialogProps> = ({
  resolve: { components, dependency, refetch },
}) => {
  const editor = useDependencyEditor({ components, dependency, refetch });
  return (
    <ModalDialog
      title={
        dependency ? translate('Edit connection') : translate('Add connection')
      }
      subtitle={dependency ? describeDependency(dependency) : undefined}
      iconNode={<FlowArrowIcon weight="bold" />}
      footer={
        <>
          <CloseDialogButton />
          <BaseButton
            variant="primary"
            label={translate('Save')}
            pending={editor.pending}
            disabled={Boolean(editor.reason)}
            disabledReason={editor.reason}
            onClick={editor.save}
          />
        </>
      }
    >
      {editor.fields}
    </ModalDialog>
  );
};

/**
 * The same form in place, for a dialog that lists connections: another
 * dialog would replace it.
 */
export const DependencyEditor: FC<
  Omit<DependencyEditorOptions, 'closeModal'> & { onCancel(): void }
> = ({ onCancel, ...options }) => {
  const editor = useDependencyEditor({ ...options, closeModal: false });
  const titleId = useId();
  return (
    <section
      className="rounded-lg border border-secondary p-4 flex flex-col gap-4"
      aria-labelledby={titleId}
      data-testid="dependency-editor"
    >
      <h5 id={titleId} className="mb-0 text-sm font-semibold">
        {options.dependency
          ? translate('Edit connection {connection}', {
              connection: describeDependency(options.dependency),
            })
          : translate('Add connection')}
      </h5>
      {editor.fields}
      <div className="flex justify-end gap-2">
        <BaseButton
          variant="tertiary"
          label={translate('Cancel')}
          onClick={onCancel}
        />
        <BaseButton
          variant="primary"
          label={translate('Save connection')}
          pending={editor.pending}
          disabled={Boolean(editor.reason)}
          disabledReason={editor.reason}
          onClick={editor.save}
        />
      </div>
    </section>
  );
};
