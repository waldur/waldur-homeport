import { FlowArrowIcon } from '@phosphor-icons/react';
import { FC, useState } from 'react';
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

/**
 * Adds a connection between two components by hand, or changes the type,
 * criticality and port of one. A depends-on connection that would close a
 * cycle is refused, and the cycle is named here.
 */
export const DependencyDialog: FC<DependencyDialogProps> = ({
  resolve: { components, dependency, refetch },
}) => {
  const { showErrorResponse } = useNotify();
  const [from, setFrom] = useState(dependency?.from_component || '');
  const [to, setTo] = useState(dependency?.to_component || '');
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
            pending={mutation.isPending}
            disabled={Boolean(reason)}
            disabledReason={reason}
            onClick={() => {
              setCycleError(undefined);
              mutation.mutate();
            }}
          />
        </>
      }
    >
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
              <FormField key={id} controlId={`dependency-${id}`}>
                <FormLabel>{label}</FormLabel>
                <NativeSelect
                  id={`dependency-${id}`}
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
        <FormField controlId="dependency-port" className="sm:max-w-40">
          <FormLabel>{translate('Port')}</FormLabel>
          <Input
            id="dependency-port"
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
    </ModalDialog>
  );
};
