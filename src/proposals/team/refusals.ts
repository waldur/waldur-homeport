import { getErrorBody } from '@/core/ErrorMessageFormatter';

/**
 * The backend's own sentences of a refused change (a 400 with field errors),
 * without the status line and field names the generic error formatter adds:
 * "Marie Curie cannot be given Round reviewer on Round 1: …" reads better
 * than "400: Bad Request. team_scope: …". Empty for any other error, which is
 * then reported the usual way.
 */
export const getRefusals = (error): string[] => {
  const status = error?.status ?? error?.response?.status;
  const data =
    status === 400 ? (getErrorBody(error) ?? error?.response?.data) : null;
  if (!data || typeof data !== 'object') {
    return [];
  }
  return Object.values(data)
    .flat()
    .filter((reason): reason is string => typeof reason === 'string');
};
