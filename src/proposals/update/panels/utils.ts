import { CallPanel } from 'waldur-js-client';

/** The domains and sub-domains a panel covers, by code and name. */
export const formatPanelDomains = (
  panel: Pick<
    CallPanel,
    'science_domain_details' | 'science_sub_domain_details'
  >,
): string =>
  [...panel.science_domain_details, ...panel.science_sub_domain_details]
    .map((domain) =>
      domain.code ? `${domain.code} ${domain.name}` : domain.name,
    )
    .join(', ');

/** The panel's chair for one round, by uuid, or null when it names none. */
export const roundChairOf = (
  panel: Pick<CallPanel, 'round_chairs'>,
  roundUuid: string,
): string | null =>
  panel.round_chairs?.find((seat) => seat.round_uuid === roundUuid)
    ?.chair_uuid ?? null;

/**
 * Who chairs the panel: its chair for every round, or on a call whose team
 * is per round each round's chair, as "Round: Name".
 */
export const panelChairLines = (
  panel: Pick<CallPanel, 'chair_name' | 'round_chairs'>,
  perRound: boolean,
): string[] =>
  perRound
    ? (panel.round_chairs ?? []).map(
        (seat) => `${seat.round_name}: ${seat.chair_name}`,
      )
    : panel.chair_name
      ? [panel.chair_name]
      : [];

export const formatPanelChairs = (
  panel: Pick<CallPanel, 'chair_name' | 'round_chairs'>,
  perRound: boolean,
): string => panelChairLines(panel, perRound).join(', ');

export type PanelRowAction = 'export' | 'edit' | 'delete';

/**
 * What a panel's row offers: its sheets to those who may export the call's
 * evaluations, whatever state the call is in, and editing while the call
 * can still change.
 */
export const getPanelRowActions = ({
  canExport,
  isReadOnly,
}: {
  canExport: boolean;
  isReadOnly?: boolean;
}): PanelRowAction[] => [
  ...(canExport ? (['export'] as const) : []),
  ...(isReadOnly ? [] : (['edit', 'delete'] as const)),
];
