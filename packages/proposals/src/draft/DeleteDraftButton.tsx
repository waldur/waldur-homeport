import { TrashIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { proposalProposalsDestroy } from 'waldur-js-client';
import { useManagedMutation } from 'waldur-shell';
import { BaseButton } from 'waldur-ui';

import { useRequestPresentation } from '../requests/requestPresentation';

interface DeleteDraftButtonProps {
  proposal: { uuid: string; name: string };
  /** Why the draft cannot be deleted now, if it cannot. */
  disabledReason?: string;
  /** Leaves the page: the draft it shows is gone. */
  onDeleted(): void;
}

/**
 * A draft its managers no longer want: deleted outright, as the backend
 * allows only while the proposal is a draft. Once submitted, withdrawing it
 * is the way out instead.
 */
export const DeleteDraftButton: FC<DeleteDraftButtonProps> = ({
  proposal,
  disabledReason,
  onDeleted,
}) => {
  const { callVocabulary } = useRequestPresentation();
  const remove = useManagedMutation<any, any, void>({
    mutationFn: () =>
      proposalProposalsDestroy({ path: { uuid: proposal.uuid } }),
    confirmation: {
      title: translate('Delete draft'),
      body: translate(
        'Delete the draft "{name}"? Everything it holds is lost; this cannot be undone.',
        { name: proposal.name },
      ),
    },
    successMessage: translate('Draft deleted.'),
    errorMessage: callVocabulary
      ? translate('Unable to delete the proposal.')
      : translate('Unable to delete the request.'),
    onSuccess: onDeleted,
  });
  return (
    <BaseButton
      onClick={() => remove.mutate()}
      disabled={Boolean(disabledReason)}
      disabledReason={disabledReason}
      label={translate('Delete draft')}
      iconNode={<TrashIcon weight="bold" />}
      variant="text-danger"
      className="w-full mt-1.5"
      pending={remove.isPending}
      size="lg"
    />
  );
};
