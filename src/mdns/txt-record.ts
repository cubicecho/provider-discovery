/**
 * The TXT record an `_llm._tcp` service carries: where on the host its API is, which API it speaks, whether its model
 * ids are models or agents, and which headers it needs.
 *
 * No standard describes how an OpenAI-compatible endpoint announces itself; the layout is this package's, versioned by
 * `txtvers`. A record from someone else's `_llm._tcp` service still parses, with defaults for whatever it leaves out.
 */

import {
  assertHeaderNames,
  assertLocalPaths,
  assertTxtNames,
  FLAG_ON,
  HEADER_NAME_PATTERN,
  readTxtFlag,
  readTxtList,
  readTxtPath,
  TXT_LIST_SEPARATOR,
  TXT_TLS_KEY,
  TXT_VERSION_KEY,
} from '@cubicecho/discovery-core/mdns';

/** The DNS-SD service type, which bonjour-service turns into `_llm._tcp`. */
export const PROVIDER_SERVICE_TYPE = 'llm';

/** The TXT layout version this package writes. */
const TXT_VERSION = '1';

/** The API's base path assumed when a record names none, and advertised when none is given. */
export const DEFAULT_BASE_PATH = '/v1';

/** The OpenAI chat completions API, with `GET <base>/models` beside it. */
export const API_OPENAI_CHAT = 'openai-chat' as const;

/** The model ids are models. */
export const KIND_MODELS = 'models' as const;

/** The model ids are agents, each run whole on the server. */
export const KIND_AGENTS = 'agents' as const;

/** What a provider's model ids are. */
export type ProviderKind = typeof KIND_MODELS | typeof KIND_AGENTS;

/** An API style's name: lowercase words joined by dashes or dots, such as `openai-chat`. */
const API_NAME = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/;

/** The keys of the TXT record. */
const TxtKey = {
  Version: TXT_VERSION_KEY,
  Path: 'path',
  Tls: TXT_TLS_KEY,
  Api: 'api',
  Kind: 'kind',
  Headers: 'headers',
} as const;

/** Where on an advertised host its API is, what it speaks and holds, and what it needs. */
export interface ProviderTxtRecord {
  /** The API's base path, such as `/v1`. */
  path: string;
  /** The host speaks HTTPS. */
  tls: boolean;
  /** The API styles it speaks, such as `openai-chat`; never empty. Unknown styles are kept. */
  apis: string[];
  /** Whether its model ids are models or agents. */
  kind: ProviderKind;
  /** Names of headers a client must send, such as `Authorization`; never their values. Empty when none. */
  requiredHeaders: string[];
}

/**
 * The TXT record for an advertised provider.
 *
 * @param record - Where the API is, what it speaks and holds, and what it needs.
 * @returns Key-value pairs for bonjour-service's `txt`.
 * @throws If the path is not absolute, since a client would resolve it against the wrong place, `apis` is empty, or
 * an API style or header name is not a valid name.
 */
export function buildTxtRecord(record: ProviderTxtRecord): Record<string, string> {
  assertLocalPaths([record.path]);
  if (record.apis.length === 0) {
    throw new Error('A provider speaks at least one API style');
  }
  assertTxtNames(record.apis, API_NAME, 'an API style name');
  assertHeaderNames(record.requiredHeaders);
  const txt: Record<string, string> = {
    [TxtKey.Version]: TXT_VERSION,
    [TxtKey.Path]: record.path,
    [TxtKey.Api]: record.apis.join(TXT_LIST_SEPARATOR),
    [TxtKey.Kind]: record.kind,
  };
  if (record.tls) {
    txt[TxtKey.Tls] = FLAG_ON;
  }
  if (record.requiredHeaders.length > 0) {
    txt[TxtKey.Headers] = record.requiredHeaders.join(TXT_LIST_SEPARATOR);
  }
  return txt;
}

/**
 * The kind a record states.
 *
 * @param txt - The decoded record.
 * @returns `KIND_AGENTS` when it says so, otherwise `KIND_MODELS`, including for a kind this version doesn't know.
 */
function readKind(txt: Readonly<Record<string, unknown>> | undefined): ProviderKind {
  return txt?.[TxtKey.Kind] === KIND_AGENTS ? KIND_AGENTS : KIND_MODELS;
}

/**
 * Reads a TXT record from the network, falling back to defaults for missing or unsafe values.
 *
 * @param txt - The decoded record, or undefined when the service had none.
 * @returns Where the API is and what it speaks, holds and needs; `DEFAULT_BASE_PATH`, `openai-chat`, models and no
 * headers when unstated.
 */
export function parseTxtRecord(txt: Readonly<Record<string, unknown>> | undefined): ProviderTxtRecord {
  const apis = readTxtList(txt, TxtKey.Api, API_NAME);
  return {
    path: readTxtPath(txt, TxtKey.Path, DEFAULT_BASE_PATH),
    tls: readTxtFlag(txt, TxtKey.Tls),
    apis: apis.length > 0 ? apis : [API_OPENAI_CHAT],
    kind: readKind(txt),
    requiredHeaders: readTxtList(txt, TxtKey.Headers, HEADER_NAME_PATTERN),
  };
}
