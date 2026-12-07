import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  marketplaceProviderOfferingsList,
  microAppSettingsPartialUpdate,
} from 'waldur-js-client';

import {
  MicroAppSettingDeclaration,
  MicroAppSettingValue,
  resolveMicroAppConfig,
} from 'waldur-shell';

import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import {
  AsyncSelectGroup,
  BooleanGroup,
  CreatableSelectGroup,
  NumberGroup,
  SelectGroup,
  StringGroup,
  SubmitButton,
} from '@/form';
import { translate } from '@/i18n';
import { providerOfferingsAutocomplete } from '@/marketplace/common/autocompletes';
import { getOfferingTypeFilterOptions } from '@/marketplace/common/registry';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';

import { MICRO_APP_SETTINGS_QUERY_KEY, MicroAppRow } from './utils';

interface OfferingRef {
  uuid: string;
  name?: string;
}

interface TagOption {
  label: string;
  value: string;
}

/** The form's value of each setting: offerings as options to show by name. */
type FormValues = Record<string, MicroAppSettingValue | OfferingRef[]>;

// The tag inputs edit a string list; react-select works with option objects.
const formatTags = (value: string[] | undefined): TagOption[] =>
  (value ?? []).map((item) => ({ label: item, value: item }));

const parseTags = (options: TagOption[] | null): string[] =>
  (options ?? []).map((option) => option.value.trim()).filter(Boolean);

const sameValue = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

/**
 * The config to save: the values that differ from the app's defaults, so a
 * setting left at its default follows a new default in a later release.
 */
export const toConfig = (
  declared: MicroAppSettingDeclaration[],
  values: FormValues,
): Record<string, MicroAppSettingValue> =>
  Object.fromEntries(
    declared
      .map((setting) => {
        const raw = values[setting.key];
        const value: MicroAppSettingValue =
          setting.type === 'offering_list'
            ? ((raw as OfferingRef[]) ?? []).map((offering) => offering.uuid)
            : (raw as MicroAppSettingValue);
        return [setting.key, value] as const;
      })
      .filter(
        ([key, value]) =>
          value !== undefined &&
          !sameValue(value, resolveMicroAppConfig(declared, {})[key as string]),
      ),
  );

/** The offerings named in the config, by name, to show in the form. */
const useNamedOfferings = (uuids: string[]) =>
  useQuery({
    queryKey: ['MicroAppSettingOfferings', uuids],
    queryFn: async () => {
      if (!uuids.length) return [];
      const { data } = await marketplaceProviderOfferingsList({
        query: { uuid_list: uuids.join(','), page_size: uuids.length },
      });
      const names = new Map(data.map((offering) => [offering.uuid, offering]));
      // One that is gone still shows, by its uuid, so it can be removed.
      return uuids.map((uuid) => ({
        uuid,
        name: names.get(uuid)?.name ?? uuid,
      }));
    },
  });

const SettingField: FC<{
  setting: MicroAppSettingDeclaration;
  disabled: boolean;
}> = ({ setting, disabled }) => {
  // The app declares these in its package.json, which yarn i18n:extract
  // reads, so they are in the template like any literal.
  const common = {
    name: setting.key,
    // eslint-disable-next-line waldur-custom/no-template-in-translate
    label: translate(setting.label),
    description: setting.description
      ? // eslint-disable-next-line waldur-custom/no-template-in-translate
        translate(setting.description)
      : undefined,
  };
  const loadOfferings = useMemo(() => providerOfferingsAutocomplete(), []);
  switch (setting.type) {
    case 'boolean':
      return <BooleanGroup {...common} disabled={disabled} />;
    case 'number':
      return <NumberGroup {...common} disabled={disabled} />;
    case 'offering_type_list':
      return (
        <SelectGroup
          {...common}
          options={getOfferingTypeFilterOptions()}
          isMulti
          simpleValue
          isDisabled={disabled}
        />
      );
    case 'offering_list':
      return (
        <AsyncSelectGroup
          {...common}
          loadOptions={loadOfferings}
          isMulti
          getOptionValue={(option: OfferingRef) => option.uuid}
          getOptionLabel={(option: OfferingRef) => option.name || option.uuid}
          noOptionsMessage={() => translate('No offerings')}
          isDisabled={disabled}
        />
      );
    case 'string_list':
      return (
        <CreatableSelectGroup
          {...common}
          isMulti
          isClearable
          options={[]}
          format={formatTags}
          parse={parseTags}
          formatCreateLabel={(input: string) =>
            translate('Add "{value}"', { value: input })
          }
          noOptionsMessage={() => translate('Type a value and press Enter')}
          isDisabled={disabled}
        />
      );
    default:
      return <StringGroup {...common} disabled={disabled} />;
  }
};

interface MicroAppSettingsDialogProps {
  resolve: { row: MicroAppRow; refetch?: () => void };
}

/** The operator's values for the settings an app declares. */
export const MicroAppSettingsDialog: FC<MicroAppSettingsDialogProps> = ({
  resolve: { row, refetch },
}) => {
  const declared = row.settings;
  const current = useMemo(
    () => resolveMicroAppConfig(declared, row.setting?.config),
    [declared, row.setting],
  );
  const offeringUuids = useMemo(
    () =>
      declared
        .filter((setting) => setting.type === 'offering_list')
        .flatMap((setting) => current[setting.key] as string[]),
    [declared, current],
  );
  const offerings = useNamedOfferings(offeringUuids);
  const initialValues = useMemo<FormValues | undefined>(() => {
    if (!offerings.data) return undefined;
    const byUuid = new Map(offerings.data.map((item) => [item.uuid, item]));
    return Object.fromEntries(
      declared.map((setting) => [
        setting.key,
        setting.type === 'offering_list'
          ? (current[setting.key] as string[]).map((uuid) => byUuid.get(uuid))
          : current[setting.key],
      ]),
    );
  }, [declared, current, offerings.data]);

  const save = useManagedMutation<unknown, unknown, FormValues>({
    mutationFn: (values) =>
      microAppSettingsPartialUpdate({
        path: { uuid: row.setting.uuid },
        body: { config: toConfig(declared, values) },
      }),
    successMessage: translate('Micro-app settings have been saved.'),
    errorMessage: translate('Unable to save the micro-app settings.'),
    refetch,
    invalidateQueries: [{ queryKey: MICRO_APP_SETTINGS_QUERY_KEY }],
  });

  if (offerings.isLoading) {
    return <LoadingSpinner />;
  }
  if (offerings.isError) {
    return <LoadingErred loadData={offerings.refetch} />;
  }

  return (
    <Form<FormValues>
      onSubmit={(values) => save.mutateAsync(values)}
      initialValues={initialValues}
      render={({ handleSubmit, submitting, pristine }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Settings of {app}', { app: row.title })}
            subtitle={translate(
              "What the app works with. A setting left at its default follows the app as it is updated. The app's users can read these values, so do not enter secrets.",
            )}
            footer={
              <>
                <CloseDialogButton />
                <SubmitButton
                  submitting={submitting}
                  disabled={pristine}
                  label={translate('Save')}
                  variant="primary"
                />
              </>
            }
          >
            {declared.map((setting) => (
              <SettingField
                key={setting.key}
                setting={setting}
                disabled={submitting}
              />
            ))}
          </ModalDialog>
        </form>
      )}
    />
  );
};
