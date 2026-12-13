import { translate } from '@/i18n';

// The policy writes no TRES limit to SLURM; enforcement relies on QoS actions.
export const LIMIT_TYPE_NONE = 'none';

export const getLimitTypeOptions = () => [
  { value: 'GrpTRESMins', label: translate('Group TRES Minutes') },
  { value: 'MaxTRESMins', label: translate('Max TRES Minutes') },
  { value: 'GrpTRES', label: translate('Group TRES (concurrent)') },
  { value: LIMIT_TYPE_NONE, label: translate('None (policy sets no limit)') },
];

export const getSlurmActionOptions = () => [
  {
    value: 'notify_organization_owners',
    label: translate('Notify organization owners'),
  },
  {
    value: 'notify_external_user',
    label: translate('Notify external user'),
  },
  {
    value: 'block_creation_of_new_resources',
    label: translate('Block creation of new resources'),
  },
  {
    value: 'request_slurm_resource_downscaling',
    label: translate('Request SLURM resource downscaling (slowdown QoS)'),
  },
  {
    value: 'request_slurm_resource_pausing',
    label: translate('Request SLURM resource pausing (blocked QoS)'),
  },
];
