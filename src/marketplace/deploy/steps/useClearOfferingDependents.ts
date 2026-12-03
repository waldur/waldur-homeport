import { useCallback } from 'react';
import { useForm } from 'react-final-form';

const TENANT_ATTRIBUTES = [
  'flavor',
  'image',
  'security_groups',
  'networks',
  'server_group',
  'system_volume_type',
  'data_volume_type',
  'type',
];

/**
 * Clears what belongs to the offering being switched away from, for the
 * steps that switch the offering in place (the Cloud region step).
 */
export const useClearOfferingDependents = () => {
  const form = useForm();
  return useCallback(
    (value) => {
      if (value) {
        // Everything that names a resource of the tenant switched away from:
        // left in place, the order would send tenant A's networks or volume
        // types to tenant B (the steps only seed these when they are empty).
        for (const name of TENANT_ATTRIBUTES) {
          form.change(`attributes.${name}`, undefined);
        }
        // The limits belong to the offering that was left behind, and this is
        // the only place an offering is switched without remounting the form.
        // Clearing them here -- on the event, before the new offering's effects
        // run -- lets BaseDeployPage seed the new defaults into an empty object
        // while a step that owns limits still writes after it.
        form.change('limits', undefined);
        // The plan belongs to it too, and for the same reason it goes here
        // rather than in an effect: useOrderPrices reads the held plan's own
        // prices and components, so a plan left in place for one commit prices
        // the offering switched away from against the one switched to.
        // useDefaultPlan refills the default, or leaves the choice to the user.
        form.change('plan', undefined);
      }
    },
    [form.change],
  );
};
