/**
 * LAN advertising and browsing for OpenAI-compatible endpoints over mDNS / DNS-SD, as `_llm._tcp` services.
 *
 * A separate entry point, `@cubicecho/provider-discovery/mdns`, because it needs the optional peer dependency
 * bonjour-service. mDNS only says where an endpoint is, what API it speaks and whether it holds models or agents; the
 * endpoint's own model list says what it offers. Every advertisement and browse shares the process's one responder
 * with any other package built on `@cubicecho/discovery-core`.
 */

export { MDNS_DEFAULTS, type MdnsSettings } from '@cubicecho/discovery-core';
export {
  AdvertiseError,
  type Advertisement,
  type Advertiser,
  assertInstanceName,
  type DecodedTxt,
  type FoundService,
  fitInstanceName,
} from '@cubicecho/discovery-core/mdns';
export { type AdvertiseOptions, advertise } from './mdns/advertise.ts';
export { type AdvertiserDeps, createAdvertiser } from './mdns/advertiser.ts';
export {
  findProviderEndpoints,
  PROVIDER_BROWSE,
  type ProviderEndpoint,
  type ProviderEndpointWatch,
  type ProviderEndpointWatchHandlers,
  toProviderEndpoint,
  watchProviderEndpoints,
} from './mdns/browse.ts';
export {
  createProviderTracker,
  type LanProvider,
  type ProviderConnection,
  type ProviderReader,
  type ProviderTracker,
  type ProviderWatchHandlers,
} from './mdns/provider-tracker.ts';
export {
  API_OPENAI_CHAT,
  buildTxtRecord,
  DEFAULT_BASE_PATH,
  KIND_AGENTS,
  KIND_MODELS,
  PROVIDER_SERVICE_TYPE,
  type ProviderKind,
  type ProviderTxtRecord,
  parseTxtRecord,
} from './mdns/txt-record.ts';
export { type ProviderWatch, type ProviderWatchOptions, watchProviders } from './mdns/watch-providers.ts';
