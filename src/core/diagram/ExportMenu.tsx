import { FC } from 'react';

import { SvgExportMenu, SvgExportMenuProps } from 'waldur-ui';

import { useNotify } from '@/store/notify';

/** waldur-ui's `SvgExportMenu`, reporting a PNG that cannot be drawn in a
 * toast. */
export const ExportMenu: FC<Omit<SvgExportMenuProps, 'onError'>> = (props) => {
  const { showError } = useNotify();
  return (
    <SvgExportMenu {...props} onError={(error) => showError(error.message)} />
  );
};
