/**
 * Watching the local network for providers: mDNS finds the endpoints, and each one's model list says what it offers.
 */

import type { FetchSettings, MdnsSettings } from '@cubicecho/discovery-core';
import { watchEntries } from '@cubicecho/discovery-core/mdns';
import { discoverProvider } from '../client/discover-provider.ts';
import { PROVIDER_BROWSE, type ProviderEndpoint } from './browse.ts';
import { type LanProvider, type ProviderWatchHandlers, providerSource } from './provider-tracker.ts';

/** A running provider watch. */
export interface ProviderWatch {
  /** The providers currently known. */
  providers: () => LanProvider[];
  /** Reads every known endpoint again now, instead of waiting for the next refresh. */
  refresh: () => Promise<void>;
  /** Stops browsing and refreshing. */
  stop: () => Promise<void>;
}

/** What `watchProviders` accepts besides its settings. */
export interface ProviderWatchOptions {
  /**
   * The headers to read an endpoint's list with, such as a key the user gave for it; read on every read, so a key
   * entered later is used on the next refresh. Without one, an endpoint that needs a key is reported with
   * `discovered: null`.
   */
  headersFor?: (endpoint: ProviderEndpoint) => Readonly<Record<string, string>> | undefined;
}

/**
 * Watches the network for providers, reporting each as it appears, changes and goes.
 *
 * @param handlers - Told about providers and errors.
 * @param [overrides] - mDNS settings to change; `refreshMs` is how often every endpoint is read again.
 * @param [fetchOverrides] - Fetch settings for reading the endpoints.
 * @param [options] - The headers to read each endpoint with.
 * @returns The watch, to stop when done.
 * @throws If bonjour-service is not installed.
 *
 * @remarks
 * Anything on the LAN can advertise, and what a provider lists is unauthenticated: decide what to use by policy,
 * not by a name alone. A process that also advertises sees itself; skip its own instance names.
 */
export async function watchProviders(
  handlers: ProviderWatchHandlers,
  overrides: Partial<MdnsSettings> = {},
  fetchOverrides: Partial<FetchSettings> = {},
  options: ProviderWatchOptions = {},
): Promise<ProviderWatch> {
  const source = providerSource((endpoint) =>
    discoverProvider(endpoint.url, fetchOverrides, { headers: options.headersFor?.(endpoint) }),
  );
  const { entries, ...watch } = await watchEntries(PROVIDER_BROWSE, source, handlers, overrides);
  return { ...watch, providers: entries };
}
