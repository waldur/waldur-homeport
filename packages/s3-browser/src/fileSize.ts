const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];

/** A size in bytes in the largest unit that keeps it readable: "1.5 MB".
 * A negative size is the backend's "no limit" (-1), as the portal's own
 * formatter showed it: "∞". */
export const formatFileSize = (bytes?: number | null): string | null => {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) {
    return null;
  }
  if (bytes < 0) {
    return '∞';
  }
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${unit === 0 ? value : Math.floor(value * 10) / 10} ${UNITS[unit]}`;
};
