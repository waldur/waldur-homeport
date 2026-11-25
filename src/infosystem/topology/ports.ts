/** A port typed into a field: a number, or null for none. */
export const parsePort = (port: string) => (port ? Number(port) : null);

/** No port, or a whole number from 1 to 65535. */
export const isValidPort = (port: number | null) =>
  port === null || (Number.isInteger(port) && port > 0 && port < 65536);
