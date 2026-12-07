import { ENV } from '@/core/config';

interface SiteAgentOffering {
  uuid: string;
  name: string;
}

interface SiteAgentTokenConfigOptions {
  token: string;
  apiUrl: string;
  /** Every offering the token is bound to: one agent serves them all. */
  offerings: SiteAgentOffering[];
}

/**
 * The API's absolute URL. ENV.apiEndpoint is relative ("" or "/") when the
 * API is served from the frontend's own host, and a site agent or a curl
 * command run elsewhere cannot use a relative URL.
 */
export const getAbsoluteApiUrl = (): string =>
  new URL(`${ENV.apiEndpoint}api/`, window.location.origin).href;

// JSON strings are valid YAML double-quoted scalars, so names with colons or
// quotes stay intact.
const quote = (value: string) => JSON.stringify(value);

/**
 * The connection part of a waldur-site-agent configuration for a token,
 * with one entry per offering it serves. Backend settings and components come
 * from "Generate Site Agent Config"; this fills in what only the token's
 * creator knows.
 */
export const buildSiteAgentTokenConfig = ({
  token,
  apiUrl,
  offerings,
}: SiteAgentTokenConfigOptions): string =>
  [
    offerings.length === 1
      ? '# Waldur Site Agent: connection settings for this offering.'
      : '# Waldur Site Agent: connection settings for these offerings.',
    '# Add backend_settings and backend_components from',
    '# "Generate Site Agent Config" in each offering\'s integration settings.',
    'offerings:',
    ...offerings.flatMap((offering) => [
      `  - name: ${quote(offering.name)}`,
      `    waldur_api_url: ${quote(apiUrl)}`,
      `    waldur_api_token: ${quote(token)}`,
      `    waldur_offering_uuid: ${quote(offering.uuid)}`,
    ]),
    '',
  ].join('\n');

/** One offering's entry, to add under the offerings: of an agent's existing
 * configuration. */
export const buildSiteAgentOfferingEntry = ({
  token,
  apiUrl,
  offering,
}: {
  token: string;
  apiUrl: string;
  offering: SiteAgentOffering;
}): string =>
  [
    // Indented as in buildSiteAgentTokenConfig, so it pastes under offerings:.
    `  - name: ${quote(offering.name)}`,
    `    waldur_api_url: ${quote(apiUrl)}`,
    `    waldur_api_token: ${quote(token)}`,
    `    waldur_offering_uuid: ${quote(offering.uuid)}`,
    '',
  ].join('\n');

/** The offerings among a token's bindings, as the agent addresses them. */
export const getBoundOfferings = (
  bindings: { type: string; uuid?: string | null; name?: string }[],
): SiteAgentOffering[] =>
  bindings
    .filter((binding) => binding.type === 'offering' && binding.uuid)
    .map((binding) => ({
      // Offerings are addressed by their plain UUID elsewhere in Waldur.
      uuid: binding.uuid!.replace(/-/g, ''),
      name: binding.name ?? '',
    }));
