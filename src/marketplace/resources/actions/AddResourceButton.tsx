import { PlusCircleIcon } from '@phosphor-icons/react';

import { BaseButton } from 'waldur-ui';

import { translate } from '@/i18n/translate';
import { OfferingLink } from '@/marketplace/links/OfferingLink';
import { Resource } from '@/resource/types';

import { useSubresourceOffering } from './useSubresourceOffering';

interface AddResourceButtonProps {
  resource: Resource;
  offeringType: string;
}

export const AddResourceButton = (props: AddResourceButtonProps) => {
  const {
    canOrder,
    isLoading: loading,
    offeringUuid: relatedOfferingUuid,
  } = useSubresourceOffering(props.resource, props.offeringType);

  if (!canOrder) {
    return null;
  }

  return loading ? (
    <BaseButton variant="primary" pending onClick={() => {}} size="lg" />
  ) : (
    relatedOfferingUuid && (
      <OfferingLink offering_uuid={relatedOfferingUuid} buttonVariant="primary">
        <PlusCircleIcon size={20} weight="bold" />
        {translate('Add resource')}
      </OfferingLink>
    )
  );
};
