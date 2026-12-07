import { ArrowDownIcon, ArrowUpIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import {
  marketplaceProviderOfferingsRetrieve,
  marketplaceProviderOfferingsUpdateOptions,
  marketplaceProviderOfferingsUpdateResourceOptions,
} from 'waldur-js-client';

import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';

import { getMoveResult, MoveDirection, OptionsType } from './optionOrder';

// The move of each offering still being saved, if any. Moves of one offering
// run one after another: each reads the offering only once the previous move
// is saved, so two quick clicks make two moves instead of saving one twice.
const movesInFlight = new Map<string, Promise<void>>();

const afterPreviousMove = (uuid: string, move: () => Promise<void>) => {
  const run = (movesInFlight.get(uuid) ?? Promise.resolve())
    // A failed move is reported by its own click; the next one still runs.
    .catch(() => undefined)
    .then(move);
  movesInFlight.set(uuid, run);
  return run.finally(() => {
    if (movesInFlight.get(uuid) === run) {
      movesInFlight.delete(uuid);
    }
  });
};

/**
 * Moves an option one row up or down in the offering's options editor. Only
 * `order` changes: every option is sent back as it is. The move is worked out
 * again from the offering as saved, after any earlier move of the same
 * offering is saved, so a move made before the page has refreshed builds on
 * the previous one instead of undoing it.
 */
export const MoveOptionAction: FC<{
  offering;
  optionKey: string;
  type: OptionsType;
  direction: MoveDirection;
  refetch;
}> = ({ offering, optionKey, type, direction, refetch }) => {
  const data = offering[type];
  const result = getMoveResult(data, type, optionKey, direction);
  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () =>
      afterPreviousMove(offering.uuid, async () => {
        const { data: saved } = await marketplaceProviderOfferingsRetrieve({
          path: { uuid: offering.uuid },
          query: { field: [type] },
        });
        const current = saved[type];
        const move = getMoveResult(current, type, optionKey, direction);
        if (!move.order) {
          throw new Error(move.reason);
        }
        const newOptions = { order: move.order, options: current.options };
        if (type === 'options') {
          await marketplaceProviderOfferingsUpdateOptions({
            path: { uuid: offering.uuid },
            body: { options: newOptions },
          });
        } else {
          await marketplaceProviderOfferingsUpdateResourceOptions({
            path: { uuid: offering.uuid },
            body: { resource_options: newOptions },
          });
        }
      }),
    errorMessage: translate('Unable to move option.'),
    closeModal: false,
    refetch,
  });
  return (
    <ActionItem
      title={direction === 'up' ? translate('Move up') : translate('Move down')}
      action={() => {
        if (result.order) mutate();
      }}
      iconNode={
        direction === 'up' ? (
          <ArrowUpIcon weight="bold" />
        ) : (
          <ArrowDownIcon weight="bold" />
        )
      }
      disabled={isPending || !result.order}
      tooltip={isPending ? translate('Processing') : result.reason}
    />
  );
};
