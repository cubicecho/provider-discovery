/**
 * Advertising an OpenAI-compatible endpoint on the local network as an `_llm._tcp` service.
 */

import type { MdnsSettings } from '@cubicecho/discovery-core';
import { type Advertisement, advertiseService, assertInstanceName } from '@cubicecho/discovery-core/mdns';
import {
  API_OPENAI_CHAT,
  buildTxtRecord,
  DEFAULT_BASE_PATH,
  KIND_MODELS,
  PROVIDER_SERVICE_TYPE,
  type ProviderKind,
  type ProviderTxtRecord,
} from './txt-record.ts';

/** What to advertise. */
export interface AdvertiseOptions {
  /**
   * The instance name people see when browsing, e.g. `Models on nas`. Unique on the network, and at most 63 bytes
   * in UTF-8; `fitInstanceName` shortens a longer one.
   */
  name: string;
  /** The HTTP port the host listens on. */
  port: number;
  /**
   * The API's base path.
   *
   * @defaultValue `DEFAULT_BASE_PATH`
   */
  path?: string;
  /**
   * The host speaks HTTPS.
   *
   * @defaultValue `false`
   */
  tls?: boolean;
  /**
   * The API styles the endpoint speaks.
   *
   * @defaultValue `[API_OPENAI_CHAT]`
   */
  apis?: string[];
  /**
   * Whether the endpoint's model ids are models or agents.
   *
   * @defaultValue `KIND_MODELS`
   */
  kind?: ProviderKind;
  /**
   * Names of headers a client must send to use the endpoint, such as `Authorization`. Never their values: the
   * announcement is public.
   *
   * @defaultValue `[]`
   */
  requiredHeaders?: string[];
  /** The mDNS hostname to advertise; the machine's own name plus `.local` when unset. */
  host?: string;
  /** Told about socket errors after the announcement; they are emitted as process warnings when unset. */
  onError?: (error: Error) => void;
}

/**
 * What an endpoint's TXT record holds, with defaults filled in for whatever its options leave out.
 *
 * @param options - The endpoint's options.
 * @returns Its base path, TLS flag, API styles, kind and required header names.
 */
export function announcedRecord(options: AdvertiseOptions): ProviderTxtRecord {
  const {
    path = DEFAULT_BASE_PATH,
    tls = false,
    apis = [API_OPENAI_CHAT],
    kind = KIND_MODELS,
    requiredHeaders = [],
  } = options;
  return { path, tls, apis, kind, requiredHeaders };
}

/**
 * Advertises an OpenAI-compatible endpoint as `_llm._tcp`, resolving once the announcement has gone out.
 *
 * @param options - The instance name, port, base path, API styles, kind and required headers.
 * @param [overrides] - mDNS settings to change.
 * @returns The advertisement, to stop on shutdown.
 * @throws {@link AdvertiseError} If the announcement does not go out in time or the socket fails first.
 * @throws If the name is empty or over 63 bytes, the path is not absolute, an API style or header name is invalid,
 * or bonjour-service is not installed.
 *
 * @remarks
 * It shares the process's one mDNS responder with any other discovery package (mcp-discovery, say), so a host that
 * serves MCP and a model API can announce both, and stopping one leaves the other resolvable.
 */
export async function advertise(
  options: AdvertiseOptions,
  overrides: Partial<MdnsSettings> = {},
): Promise<Advertisement> {
  const { name, port, host, onError } = options;
  assertInstanceName(name);
  const txt = buildTxtRecord(announcedRecord(options));
  return advertiseService({ type: PROVIDER_SERVICE_TYPE, name, port, txt, host, onError }, overrides);
}
