/**
 * Finding OpenAI-compatible endpoints on the local network, by browsing for `_llm._tcp` services.
 */

import type { MdnsSettings } from '@cubicecho/discovery-core';
import {
  type FoundHost,
  type FoundService,
  findServices,
  type ServiceBrowse,
  type ServiceWatch,
  type ServiceWatchHandlers,
  toFoundHost,
  watchServices,
} from '@cubicecho/discovery-core/mdns';
import { PROVIDER_SERVICE_TYPE, type ProviderTxtRecord, parseTxtRecord } from './txt-record.ts';

/** A provider endpoint found on the network: one advertised instance. */
export interface ProviderEndpoint extends FoundHost<ProviderTxtRecord> {
  /** The API's base URL, such as `http://192.168.1.20:4000/v1`: what an OpenAI client takes as `baseURL`. */
  url: string;
}

/** What `watchProviderEndpoints` tells its caller. */
export type ProviderEndpointWatchHandlers = ServiceWatchHandlers<ProviderEndpoint>;

/** A running watch. */
export type ProviderEndpointWatch = ServiceWatch<ProviderEndpoint>;

/**
 * Turns a found `_llm._tcp` service into the endpoint a client calls.
 *
 * @param service - A service from a bonjour-service browser.
 * @returns The endpoint.
 */
export function toProviderEndpoint(service: FoundService): ProviderEndpoint {
  const found = toFoundHost(service, parseTxtRecord);
  return { ...found, url: new URL(found.txt.path, found.origin).href };
}

/** What to browse for: `_llm._tcp`, read as provider endpoints. */
export const PROVIDER_BROWSE: Readonly<ServiceBrowse<ProviderEndpoint>> = Object.freeze({
  type: PROVIDER_SERVICE_TYPE,
  toHost: toProviderEndpoint,
});

/**
 * Browses for provider endpoints until stopped, reporting each as it comes and goes.
 *
 * @param handlers - Called as endpoints appear and disappear.
 * @returns The watch, to stop when done.
 * @throws If bonjour-service is not installed.
 */
export function watchProviderEndpoints(handlers: ProviderEndpointWatchHandlers): Promise<ProviderEndpointWatch> {
  return watchServices(PROVIDER_BROWSE, handlers);
}

/**
 * Listens for provider endpoints for a while, then lists what answered.
 *
 * @param [overrides] - mDNS settings to change; `browseMs` is how long to listen.
 * @returns The endpoints, one per advertised instance.
 * @throws If bonjour-service is not installed.
 */
export function findProviderEndpoints(overrides: Partial<MdnsSettings> = {}): Promise<ProviderEndpoint[]> {
  return findServices(PROVIDER_BROWSE, overrides);
}
