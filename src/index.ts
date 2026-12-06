/**
 * Advertise and discover OpenAI-compatible providers on the LAN.
 *
 * mDNS says a provider endpoint is there (the separate `@cubicecho/provider-discovery/mdns` export), and the endpoint
 * says what it offers: `discoverProvider` reads its model list, marking the entries that are agents, bounded in time
 * and size. The errors and fetch settings come from `@cubicecho/discovery-core` and are re-exported, so an app that
 * also uses mcp-discovery sees the same classes.
 *
 * @packageDocumentation
 */

export {
  DiscoveryError,
  DocumentFetchError,
  FETCH_DEFAULTS,
  type FetchSettings,
  hostSlug,
  InvalidDocumentError,
} from '@cubicecho/discovery-core';

export {
  AGENT_CORE_FIELD,
  type DiscoveredProvider,
  type DiscoverProviderOptions,
  discoverProvider,
  isCredentialsRefusal,
  type ModelEntry,
  modelEntrySchema,
  modelsUrl,
  type ProviderModel,
} from './client/discover-provider.ts';
