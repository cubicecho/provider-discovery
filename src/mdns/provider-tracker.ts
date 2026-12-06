/**
 * Turning endpoints that come and go into providers that come and go, by reading each endpoint's model list.
 *
 * Kept apart from mDNS so it can be driven, and tested, by anything that reports endpoints.
 */

import { isCredentialsRefusal, type MdnsSettings } from '@cubicecho/discovery-core';
import {
  createEntryTracker,
  type EntrySource,
  type EntryWatchHandlers,
  type HostRead,
} from '@cubicecho/discovery-core/mdns';
import type { DiscoveredProvider } from '../client/discover-provider.ts';
import type { ProviderEndpoint } from './browse.ts';
import type { ProviderKind } from './txt-record.ts';

/** How to call a provider. */
export interface ProviderConnection {
  /** The API's base URL, for an OpenAI client's `baseURL`. */
  url: string;
  /** Whether its model ids are models or agents, from its announcement. */
  kind: ProviderKind;
  /** Names of headers it needs, such as `Authorization`, from its announcement. Empty when none. */
  requiredHeaders: string[];
}

/** A provider found on the network. */
export interface LanProvider {
  /** Unique on the network: the instance name it is advertised under. */
  key: string;
  /** Its announcement. */
  endpoint: ProviderEndpoint;
  /** What it offers, or null when it wants credentials before listing (it answered 401 or 403). */
  discovered: DiscoveredProvider | null;
  /** How to call it. */
  connection: ProviderConnection;
}

/** What a provider watch tells its caller. */
export type ProviderWatchHandlers = EntryWatchHandlers<LanProvider>;

/** Reads an endpoint's model list; `discoverProvider` with the caller's fetch settings and headers. */
export type ProviderReader = (endpoint: ProviderEndpoint) => Promise<DiscoveredProvider>;

/** Tracks the providers behind a set of endpoints. */
export interface ProviderTracker {
  /** An endpoint appeared or changed; its list is read, and the differences reported. */
  hostUp: (endpoint: ProviderEndpoint) => Promise<void>;
  /** An endpoint left; its provider is reported down. */
  hostDown: (endpoint: ProviderEndpoint) => void;
  /** Reads every known endpoint again. */
  refresh: () => Promise<void>;
  /** The providers currently known. */
  providers: () => LanProvider[];
  /** Stops reporting; reads still in flight are dropped. */
  close: () => void;
}

/**
 * The provider behind an endpoint, as a watch reports it.
 *
 * @param endpoint - Its announcement.
 * @param discovered - What it offers, or null.
 * @returns The provider.
 */
function lanProvider(endpoint: ProviderEndpoint, discovered: DiscoveredProvider | null): LanProvider {
  const { kind, requiredHeaders } = endpoint.txt;
  return { key: endpoint.name, endpoint, discovered, connection: { url: endpoint.url, kind, requiredHeaders } };
}

/**
 * How the entry tracker reads a provider endpoint: one provider, keyed by its instance name.
 *
 * @param readProvider - Reads an endpoint's model list.
 * @returns The source.
 *
 * @remarks
 * An endpoint that can't be read keeps its provider known until it fails `entryFailureLimit` reads in a row. One
 * that wants credentials is reported with `discovered: null`, since it is there and only a person can supply them.
 * A provider is reported again when its models, its address or how to call it change.
 */
export function providerSource(readProvider: ProviderReader): EntrySource<ProviderEndpoint, LanProvider> {
  return {
    readHost: async (endpoint): Promise<HostRead<LanProvider>> => {
      try {
        return { entries: [lanProvider(endpoint, await readProvider(endpoint))], failures: [] };
      } catch (error) {
        if (isCredentialsRefusal(error)) {
          return { entries: [lanProvider(endpoint, null)], failures: [] };
        }
        const failure = error instanceof Error ? error : new Error(String(error));
        return { entries: [], failures: [failure], isFailed: () => true };
      }
    },
    keyOf: (provider) => provider.key,
    fingerprint: ({ discovered, endpoint, connection }) =>
      JSON.stringify([discovered?.models.map((model) => model.entry) ?? null, endpoint.origin, connection]),
  };
}

/**
 * A tracker that reports providers through `handlers`.
 *
 * @param handlers - Told about providers coming, changing and going, and about errors.
 * @param readProvider - Reads an endpoint's model list.
 * @param [overrides] - mDNS settings to change; `entryFailureLimit` is how many failed reads in a row a provider
 * survives.
 * @returns The tracker.
 */
export function createProviderTracker(
  handlers: ProviderWatchHandlers,
  readProvider: ProviderReader,
  overrides: Partial<MdnsSettings> = {},
): ProviderTracker {
  const { entries, ...tracker } = createEntryTracker(handlers, providerSource(readProvider), overrides);
  return { ...tracker, providers: entries };
}
