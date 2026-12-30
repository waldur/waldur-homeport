import { Field } from 'react-final-form';

import { validateIPv4CIDR, validateIPv6CIDR } from 'waldur-marketplace';

import { EthernetType } from '@/openstack/types';

import { FormField } from './FormField';

export { validateIPv4CIDR, validateIPv6CIDR };

export const getCIDRPlaceholder = (ethertype: EthernetType) => {
  if (ethertype === 'IPv4') {
    return '0.0.0.0/0';
  } else if (ethertype === 'IPv6') {
    return '::/0';
  }
};

export const CIDRField = ({
  name,
  ethertype,
  component = FormField,
}: {
  name: string;
  ethertype: EthernetType;
  component?: any;
}) => (
  <Field
    name={name}
    component={component}
    validate={ethertype === 'IPv4' ? validateIPv4CIDR : validateIPv6CIDR}
    placeholder={getCIDRPlaceholder(ethertype)}
  />
);
