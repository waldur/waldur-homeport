import { useMemo, useState } from 'react';
import { Field, Form } from 'react-final-form';
import {
  PatTemplateTarget,
  personalAccessTokensTemplateTargetsList,
  ServiceAccountToken,
  serviceAccountTokensAddTarget,
} from 'waldur-js-client';

import { FormText } from 'waldur-ui';

import { required } from '@/core/validators';
import { FormGroup } from '@/form';
import { AsyncSelect, createLoadOptions } from '@/form/select';
import { SubmitButton } from '@/form/SubmitButton';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { AGENT_CONFIG_PATH } from '@/site-agent/constants';
import { SiteAgentConfigView } from '@/site-agent/SiteAgentConfigPreview';
import {
  buildSiteAgentOfferingEntry,
  getAbsoluteApiUrl,
} from '@/site-agent/siteAgentTokenConfig';
import { useNotify } from '@/store/notify';
import { SITE_AGENT_TEMPLATE } from '@/user/personal-access-tokens/wizard/tokenPayload';

/** Stands in for the secret, which cannot be shown again. */
export const EXISTING_TOKEN_PLACEHOLDER = '<YOUR_API_TOKEN_HERE>';

interface FormValues {
  target?: PatTemplateTarget;
}

interface AddAgentTokenTargetDialogProps {
  resolve: { row: ServiceAccountToken; refetch?: () => void };
}

/**
 * Lets an agent user's token serve one more offering: the user becomes its
 * manager and the token is bound there too, with the same secret. The agent's
 * configuration then needs an entry for that offering, shown afterwards.
 */
export const AddAgentTokenTargetDialog = ({
  resolve: { row, refetch },
}: AddAgentTokenTargetDialogProps) => {
  const { showErrorResponse, showSuccess } = useNotify();
  const [added, setAdded] = useState<PatTemplateTarget>();

  const bound = useMemo(
    () =>
      new Set(
        (row.allowed_scopes ?? [])
          .filter((binding) => binding.type === 'offering' && binding.uuid)
          .map((binding) => binding.uuid!.replace(/-/g, '')),
      ),
    [row.allowed_scopes],
  );

  const loadOptions = useMemo(() => {
    const load = createLoadOptions(
      personalAccessTokensTemplateTargetsList,
      'name',
      { template: SITE_AGENT_TEMPLATE },
    );
    return async (...args: Parameters<typeof load>) => {
      const result = await load(...args);
      return {
        ...result,
        options: (result.options as PatTemplateTarget[]).filter(
          (option) =>
            option.type === 'offering' &&
            !bound.has(option.uuid.replace(/-/g, '')),
        ),
      };
    };
  }, [bound]);

  const processRequest = async (values: FormValues) => {
    try {
      await serviceAccountTokensAddTarget({
        path: { uuid: row.uuid },
        body: {
          template: SITE_AGENT_TEMPLATE,
          target_type: 'offering',
          target_uuid: values.target!.uuid,
        },
      });
      showSuccess(translate('The token now also serves this offering.'));
      setAdded(values.target);
      refetch?.();
    } catch (e) {
      showErrorResponse(e, translate('Unable to add the offering.'));
    }
  };

  if (added) {
    const config = buildSiteAgentOfferingEntry({
      token: EXISTING_TOKEN_PLACEHOLDER,
      apiUrl: getAbsoluteApiUrl(),
      offering: { uuid: added.uuid.replace(/-/g, ''), name: added.name },
    });
    return (
      <ModalDialog
        title={translate('Add the offering to the agent')}
        subtitle={row.name}
        footer={<CloseDialogButton label={translate('Done')} />}
      >
        <SiteAgentConfigView
          config={config}
          height={140}
          nextSteps={[
            translate(
              "Add this entry to the list under offerings: in the agent's existing configuration file, {path}, next to the offerings it already serves.",
              { path: AGENT_CONFIG_PATH },
            ),
            translate(
              'Set waldur_api_token to the token the agent already uses for them.',
            ),
            translate(
              'Copy backend_settings and backend_components for this offering from its "Generate Site Agent Config".',
            ),
            translate('Restart the waldur-site-agent service.'),
          ]}
        />
      </ModalDialog>
    );
  }

  return (
    <Form<FormValues>
      onSubmit={processRequest}
      render={({ handleSubmit, submitting }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Add to another offering')}
            subtitle={row.name}
            footer={
              <SubmitButton
                submitting={submitting}
                label={translate('Add')}
                variant="primary"
              />
            }
          >
            <FormText as="p" className="mb-3">
              {translate(
                'The user {username} becomes the manager of the offering, and this token works there too. Its secret does not change.',
                { username: row.username },
              )}
            </FormText>
            <Field<PatTemplateTarget> name="target" validate={required}>
              {({ input, meta }) => (
                <FormGroup label={translate('Offering')} required meta={meta}>
                  <AsyncSelect
                    aria-label={translate('Offering')}
                    value={input.value || null}
                    onChange={(selected: PatTemplateTarget | null) =>
                      input.onChange(selected ?? undefined)
                    }
                    loadOptions={loadOptions}
                    defaultOptions
                    getOptionValue={(option: PatTemplateTarget) => option.uuid}
                    getOptionLabel={(option: PatTemplateTarget) =>
                      option.context
                        ? `${option.name} (${option.context})`
                        : option.name
                    }
                    placeholder={translate('Search...')}
                    noOptionsMessage={() => translate('No matches')}
                  />
                </FormGroup>
              )}
            </Field>
          </ModalDialog>
        </form>
      )}
    />
  );
};
