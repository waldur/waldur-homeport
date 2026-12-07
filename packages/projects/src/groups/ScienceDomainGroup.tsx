import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-final-form';
import { FormGroup, SelectField, SelectGroup } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { scienceDomainsList, scienceSubDomainsList } from 'waldur-js-client';

import {
  isFeatureOn,
  PROJECT_FEATURES,
  useProjectCreateOptions,
} from '../config';

interface ScienceDomainGroupProps {
  // Preselects the parent domain when the form already holds a sub-domain, so
  // an edit form opens with its sub-domain list loaded rather than disabled.
  initialDomain?: { uuid: string; name: string } | null;
  // Marks the sub-domain as mandatory. The parent domain is a navigation aid
  // for picking one, so only the sub-domain carries the asterisk.
  required?: boolean;
  // Shows the choice without letting it change.
  disabled?: boolean;
  // Whether to show the selector, for a caller that decides it itself (the
  // portal, from its feature flags; the proposal form, for a call that
  // requires a science domain). Without it, the project.science_domain
  // feature of the wizard's configuration decides.
  shown?: boolean;
}

export const ScienceDomainGroup = ({
  initialDomain = null,
  required = false,
  disabled = false,
  shown: shownProp,
}: ScienceDomainGroupProps = {}) => {
  const { config } = useProjectCreateOptions();
  const form = useForm();
  const [domains, setDomains] = useState([]);
  const [subDomains, setSubDomains] = useState([]);
  const [selectedDomain, setSelectedDomain] = useState(initialDomain);
  const [loadingDomains, setLoadingDomains] = useState(true);
  const [loadingSubDomains, setLoadingSubDomains] = useState(false);

  const shown =
    shownProp ?? isFeatureOn(config, PROJECT_FEATURES.scienceDomain);

  useEffect(() => {
    if (!shown) {
      setLoadingDomains(false);
      return;
    }
    let cancelled = false;
    scienceDomainsList({ query: { page_size: 100 } })
      .then(({ data }) => {
        if (!cancelled) {
          setDomains(data);
        }
      })
      .catch(() => {
        // As for sub-domains below: an empty select, not an unhandled
        // rejection and a spinner that never stops.
        if (!cancelled) {
          setDomains([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingDomains(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [shown]);

  // Loading is keyed on the selected domain rather than done inside the change
  // handler, so a domain preselected from an existing value loads its
  // sub-domains on mount too.
  useEffect(() => {
    if (!shown || !selectedDomain) {
      setSubDomains([]);
      return;
    }
    let cancelled = false;
    setLoadingSubDomains(true);
    scienceSubDomainsList({
      query: { domain_uuid: selectedDomain.uuid, page_size: 100 },
    })
      .then(({ data }) => {
        if (!cancelled) {
          setSubDomains(data);
        }
      })
      .catch(() => {
        // A failed lookup leaves the sub-domain select empty rather than
        // rejecting unhandled; the domain stays selected so the user can retry
        // by reselecting it.
        if (!cancelled) {
          setSubDomains([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingSubDomains(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [shown, selectedDomain]);

  const handleDomainChange = useCallback(
    (option) => {
      setSelectedDomain(option);
      form.change('science_sub_domain', null);
    },
    [form],
  );

  if (!shown) {
    return null;
  }

  return (
    <>
      <FormGroup label={translate('Science domain')}>
        <SelectField
          input={{
            value: selectedDomain,
            onChange: handleDomainChange,
            onBlur: () => {},
            name: '_science_domain',
          }}
          meta={{}}
          options={domains}
          getOptionValue={(option) => option.uuid}
          getOptionLabel={(option) => option.name}
          isClearable={true}
          isLoading={loadingDomains}
          isDisabled={disabled}
          placeholder={translate('Select science domain...')}
        />
      </FormGroup>
      <SelectGroup
        name="science_sub_domain"
        options={subDomains}
        getOptionValue={(option) => option.uuid}
        getOptionLabel={(option) => option.name}
        isClearable={true}
        isLoading={loadingSubDomains}
        isDisabled={disabled || !selectedDomain}
        placeholder={
          selectedDomain
            ? translate('Select sub-domain...')
            : translate('Select a domain first')
        }
        label={translate('Science sub-domain')}
        required={required}
      />
    </>
  );
};
