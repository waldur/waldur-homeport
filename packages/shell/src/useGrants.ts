import { useQuery } from '@tanstack/react-query';
import { fetchGrants } from 'waldur-api-client';

/**
 * The signed-in user's roles and what each allows (waldur-api-client's
 * `fetchGrants`), read once and shared by every check in the app.
 */
export const useGrants = () =>
  useQuery({
    queryKey: ['waldur-shell', 'grants'],
    queryFn: fetchGrants,
    staleTime: 5 * 60_000,
  });
