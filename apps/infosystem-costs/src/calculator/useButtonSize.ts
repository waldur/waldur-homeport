import { usePageBreakpointDown } from 'waldur-ui';

/**
 * The size of every button but the one that ends the form, which is larger:
 * as high as the inputs, and large enough to tap on a phone.
 */
export const useButtonSize = () => (usePageBreakpointDown('sm') ? 'lg' : 'md');
