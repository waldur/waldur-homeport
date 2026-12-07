/**
 * The resource's release targets, read by the action (to say why it is
 * disabled) and by the dialog: a submitted change refreshes both.
 */
export const getReleaseTargetsQueryKey = (resourceUuid: string) => [
  'resource-release-targets',
  resourceUuid,
];
