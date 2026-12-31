import { FileArrowDownIcon } from '@phosphor-icons/react';
import { ReactNode, useState } from 'react';
import { get } from 'waldur-auth-core';
import { translate } from 'waldur-i18n-runtime';
import { useNotify } from 'waldur-notifications';
import { LoadingSpinner, saveFile } from 'waldur-ui';

import { resolveFileUrl } from './resolveFileUrl';

export const downloadFile = async (
  url: string,
  name: string,
  signal?: AbortSignal,
) => {
  const blob = await get<Blob>(resolveFileUrl(url), signal);
  saveFile(blob, name);
};

interface FileDownloaderProps {
  url: string;
  name: string;
  size?: number;
  children?: ReactNode;
  className?: string;
}

export const FileDownloader = ({
  url,
  name,
  size = 20,
  children,
  className,
}: FileDownloaderProps) => {
  const { showErrorResponse } = useNotify();
  const [loading, setLoading] = useState(false);

  const handleDownload = async () => {
    setLoading(true);

    try {
      await downloadFile(url, name);
    } catch (error) {
      showErrorResponse(error, translate('File download failed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      type="button"
      className={
        className ??
        `bg-transparent border-0 p-0 m-0 cursor-pointer text-quaternary hover:text-brand inline-flex items-center${children ? '' : ` w-${size}px`}`
      }
      onClick={handleDownload}
      disabled={loading}
      title={translate('Download')}
    >
      {loading ? (
        <LoadingSpinner size={size} className="text-brand" />
      ) : children ? (
        children
      ) : (
        <FileArrowDownIcon weight="bold" size={size} />
      )}
    </button>
  );
};
