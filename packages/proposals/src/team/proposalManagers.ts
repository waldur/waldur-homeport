/** What is known of a proposal's managers, reloaded when its team changes. */
export const proposalManagersKey = (proposalUuid: string) => [
  'ProposalManagerCount',
  proposalUuid,
];
