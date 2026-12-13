import { useState, useEffect } from 'react';

import { Avatar } from 'waldur-ui';

import { get } from '@/core/api';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';

import { resolveFileUrl } from './resolveFileUrl';

export const ImageFetcher = ({ url, name, thumb = false, iconSize = 20 }) => {
  const [imageUrl, setImageUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchImage = async () => {
      setLoading(true);
      setError(null);

      try {
        const blob = await get<Blob>(resolveFileUrl(url));

        // Convert blob to a URL and set it to state
        const imageUrl = URL.createObjectURL(blob);
        setImageUrl(imageUrl);
      } catch {
        setError(translate('Failed to load image'));
      } finally {
        setLoading(false);
      }
    };

    fetchImage();

    // Release resources
    return () => {
      if (imageUrl) {
        URL.revokeObjectURL(imageUrl);
      }
    };
  }, []);

  return (
    <div
      className={
        !thumb && imageUrl
          ? 'text-center bg-tertiary dark:bg-quaternary'
          : undefined
      }
    >
      {loading ? (
        <LoadingSpinner />
      ) : error ? (
        <p>{error}</p>
      ) : imageUrl ? (
        thumb ? (
          // One thin border: the avatar's double frame fills a picture this small.
          <Avatar
            src={imageUrl}
            size={iconSize}
            shape="square"
            bordered={false}
            className="rounded-sm border border-secondary"
          />
        ) : (
          <img src={imageUrl} alt={name} className="max-w-full h-auto" />
        )
      ) : (
        translate('Failed to load image')
      )}
    </div>
  );
};
