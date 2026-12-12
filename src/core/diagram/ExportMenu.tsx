import {
  DownloadSimpleIcon,
  FilePngIcon,
  FileSvgIcon,
} from '@phosphor-icons/react';
import { FC, ReactNode } from 'react';

import { ButtonSize, Menu } from 'waldur-ui';

import { translate } from '@/i18n';
import { useNotify } from '@/store/notify';

import { downloadPng, downloadSvg } from './exportSvg';

/**
 * One Export menu for a drawing: a PNG of it, or the SVG as drawn, and any
 * other export of the page after them. The lg control height, as a page's
 * other Export buttons are; a Select beside it takes `size="lg"`.
 */
export const ExportMenu: FC<{
  getSvg: () => SVGSVGElement | null;
  name: string;
  size?: ButtonSize;
  /** More `Menu.Item`s, after the drawing's. */
  children?: ReactNode;
}> = ({ getSvg, name, size = 'lg', children }) => {
  const { showError } = useNotify();
  return (
    <Menu>
      <Menu.TriggerButton
        size={size}
        className="w-auto"
        icon={<DownloadSimpleIcon weight="bold" />}
      >
        {translate('Export')}
      </Menu.TriggerButton>
      <Menu.Content look="actions" side="bottom" align="end">
        <Menu.Item
          icon={<FilePngIcon weight="bold" />}
          onSelect={() => {
            const svg = getSvg();
            if (svg) {
              downloadPng(svg, name).catch((error) => showError(error.message));
            }
          }}
        >
          {translate('PNG')}
        </Menu.Item>
        <Menu.Item
          icon={<FileSvgIcon weight="bold" />}
          onSelect={() => {
            const svg = getSvg();
            if (svg) downloadSvg(svg, name);
          }}
        >
          {translate('SVG')}
        </Menu.Item>
        {children}
      </Menu.Content>
    </Menu>
  );
};
