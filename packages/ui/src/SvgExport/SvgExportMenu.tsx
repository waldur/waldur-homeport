import {
  DownloadSimpleIcon,
  FilePngIcon,
  FileSvgIcon,
} from '@phosphor-icons/react';
import { FC, ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';

import type { ButtonSize } from '../Button';
import { Menu } from '../Menu';

import { downloadPng, downloadSvg } from './exportSvg';

export interface SvgExportMenuProps {
  /** The drawing, read when an item is chosen: a ref's current element. */
  getSvg: () => SVGSVGElement | null;
  /** The file's name, without its extension. */
  name: string;
  /** lg by default, the height of a page's other Export buttons; a Select
   * beside it takes `size="lg"` too. */
  size?: ButtonSize;
  /** A PNG the browser could not draw. The app reports it its own way
   * (Homeport's toasts live in waldur-notifications, which this package does
   * not depend on). */
  onError?: (error: Error) => void;
  /** More `Menu.Item`s, after the drawing's. */
  children?: ReactNode;
}

/**
 * One Export menu for a drawing: a PNG of it, or the SVG as drawn, and any
 * other export of the page after them.
 */
export const SvgExportMenu: FC<SvgExportMenuProps> = ({
  getSvg,
  name,
  size = 'lg',
  onError,
  children,
}) => (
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
          if (svg) downloadPng(svg, name).catch((error) => onError?.(error));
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
