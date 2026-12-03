import React from 'react';

import { AlertItem } from 'waldur-ui';

import { translate } from '@/i18n';

import { K8sEgressPolicy, K8sEgressRule } from './k8sEgressRules';
import { K8sEgressRulesSection } from './K8sEgressRulesSection';
import { K8sFormSection } from './K8sFormSection';
import K8sSecurityRulesField from './K8sSecurityRulesField';

// Default meta object for security rules fields
const DEFAULT_FIELD_META = {
  touched: false,
  error: undefined,
  warning: undefined,
  autofilled: false,
  asyncValidating: false,
  dirty: false,
  form: 'k8s-config',
  initial: undefined,
  invalid: false,
  pristine: true,
  submitting: false,
  submitFailed: false,
  valid: true,
  visited: false,
};

interface K8sSecurityConfigSectionProps {
  publicAccessRules: any[];
  onPublicAccessRulesChange: (rules: any[]) => void;
  administrativeAccessRules: any[];
  onAdministrativeAccessRulesChange: (rules: any[]) => void;
  egressPolicy?: K8sEgressPolicy;
  egressRules: K8sEgressRule[];
  onEgressRulesChange: (rules: K8sEgressRule[]) => void;
  // Kinds of inbound rules the offering turned off are not asked for.
  publicAccessRulesEnabled?: boolean;
  administrativeAccessRulesEnabled?: boolean;
}

export const K8sSecurityConfigSection: React.FC<
  K8sSecurityConfigSectionProps
> = ({
  publicAccessRules,
  onPublicAccessRulesChange,
  administrativeAccessRules,
  onAdministrativeAccessRulesChange,
  egressPolicy,
  egressRules,
  onEgressRulesChange,
  publicAccessRulesEnabled = true,
  administrativeAccessRulesEnabled = true,
}) => {
  const showEgress =
    egressPolicy?.egress_rules_enabled || egressRules.length > 0;
  // A kind the offering turned off is still shown while the value has rules
  // of it, so that they can be seen and removed rather than lost unseen.
  const showPublic = publicAccessRulesEnabled || publicAccessRules.length > 0;
  const showAdministrative =
    administrativeAccessRulesEnabled || administrativeAccessRules.length > 0;
  if (!showPublic && !showAdministrative && !showEgress) {
    return null;
  }
  const refusedNotice = (title: string) => (
    <AlertItem
      type="floating"
      variant="warning"
      className="mb-2"
      title={title}
    />
  );
  return (
    <K8sFormSection
      title={translate('Security configuration')}
      subtitle={translate(
        'Configure network security rules for cluster access and administration',
      )}
      topSeparator
    >
      {!publicAccessRulesEnabled &&
        publicAccessRules.length > 0 &&
        refusedNotice(
          translate(
            'This offering no longer accepts public access rules. Remove them to save the cluster.',
          ),
        )}
      {showPublic && (
        <K8sSecurityRulesField
          field={{
            label: translate('Public access rules'),
            help_text: translate(
              'Network rules for public-facing ingress and exposed services',
            ),
            required: false,
            rule_type: 'public_access',
          }}
          input={{
            value: publicAccessRules,
            onChange: onPublicAccessRulesChange,
            onBlur: () => {},
            onFocus: () => {},
            name: 'public_access_rules',
          }}
          meta={DEFAULT_FIELD_META}
          className="mb-4"
        />
      )}

      {!administrativeAccessRulesEnabled &&
        administrativeAccessRules.length > 0 &&
        refusedNotice(
          translate(
            'This offering no longer accepts administrative access rules. Remove them to save the cluster.',
          ),
        )}
      {showAdministrative && (
        <K8sSecurityRulesField
          field={{
            label: translate('Administrative access rules'),
            help_text: translate(
              'Network rules for cluster administration and monitoring',
            ),
            required: false,
            rule_type: 'administrative_access',
          }}
          input={{
            value: administrativeAccessRules,
            onChange: onAdministrativeAccessRulesChange as any,
            onBlur: () => {},
            onFocus: () => {},
            name: 'administrative_access_rules',
          }}
          meta={DEFAULT_FIELD_META}
        />
      )}

      {/* Also shown when the offering stopped taking egress rules but the
          value still has some, so that they can be removed. */}
      {showEgress && (
        <K8sEgressRulesSection
          policy={egressPolicy || {}}
          rules={egressRules}
          onChange={onEgressRulesChange}
          className="mt-4"
        />
      )}
    </K8sFormSection>
  );
};
