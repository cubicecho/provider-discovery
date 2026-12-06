/**
 * Asking an OpenAI-compatible endpoint what it offers: its model list, and which entries are agents.
 */

import {
  DocumentFetchError,
  type FetchOptions,
  type FetchSettings,
  fetchJson,
  parseDocument,
} from '@cubicecho/discovery-core';
import { z } from 'zod';

/** The field an agent's model entry carries, as ai-router writes it and agent-core's slim apps read it. */
export const AGENT_CORE_FIELD = 'agent_core';

/** The `kind` under `agent_core` that marks an entry as an agent. */
const AGENT_KIND = 'agent';

/** What the model list is asked for as. */
const JSON_ACCEPT = 'application/json';

/** The model list's path, relative to the base URL. */
const MODELS_PATH = 'models';

/** HTTP 401 Unauthorized. */
const HTTP_UNAUTHORIZED = 401;

/** HTTP 403 Forbidden. */
const HTTP_FORBIDDEN = 403;

/** HTTP statuses with which an endpoint says it wants credentials before it lists anything. */
const CREDENTIALS_STATUSES: ReadonlySet<number> = new Set([HTTP_UNAUTHORIZED, HTTP_FORBIDDEN]);

/** One entry on an OpenAI model list; only the fields read here are checked, and every other field is kept. */
export const modelEntrySchema = z.looseObject({
  id: z.string().min(1),
  owned_by: z.string().optional(),
  context_length: z.number().int().positive().optional(),
  [AGENT_CORE_FIELD]: z.unknown().optional(),
});

/** An OpenAI model list: `{ object: "list", data: [...] }`, with each entry checked on its own. */
const modelListSchema = z.looseObject({ data: z.array(z.unknown()) });

/** What marks an entry as an agent: `agent_core: { kind: "agent" }`, with anything else kept. */
const agentMarkSchema = z.looseObject({ kind: z.literal(AGENT_KIND) });

/** One entry on an OpenAI model list, as sent. */
export type ModelEntry = z.infer<typeof modelEntrySchema>;

/** A model id an endpoint offers, and what its entry says about it. */
export interface ProviderModel {
  /** The id to send as `model`. */
  id: string;
  /** The entry marks it as an agent, run whole on the server (`agent_core: { kind: "agent" }`). */
  isAgent: boolean;
  /** Who it belongs to, or null when the entry didn't say. */
  ownedBy: string | null;
  /** How many tokens it reads, or null when the entry didn't say. */
  contextLength: number | null;
  /** The entry as sent, every field kept. */
  entry: ModelEntry;
}

/** What an endpoint said it offers. */
export interface DiscoveredProvider {
  /** The base URL that was asked. */
  url: string;
  /** Its model ids, in the order listed. An entry without a string `id` is left out. */
  models: ProviderModel[];
}

/** What `discoverProvider` accepts besides its fetch settings. */
export type DiscoverProviderOptions = Pick<FetchOptions, 'headers' | 'signal' | 'fetch'>;

/**
 * The model list's URL under a base URL, with or without its trailing slash.
 *
 * @param baseUrl - The API's base URL, such as `http://nas.local:4000/v1`.
 * @returns `<base>/models`.
 */
export function modelsUrl(baseUrl: string): string {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return new URL(MODELS_PATH, base).href;
}

/**
 * Reads one entry of the list.
 *
 * @param value - The entry as sent.
 * @returns The model, or null when the entry has no string `id`.
 */
function toModel(value: unknown): ProviderModel | null {
  const parsed = modelEntrySchema.safeParse(value);
  if (parsed.success === false) {
    return null;
  }
  const entry = parsed.data;
  return {
    id: entry.id,
    isAgent: agentMarkSchema.safeParse(entry[AGENT_CORE_FIELD]).success,
    ownedBy: entry.owned_by ?? null,
    contextLength: entry.context_length ?? null,
    entry,
  };
}

/**
 * Asks an OpenAI-compatible endpoint for its model list (`GET <base>/models`), bounded in time and size.
 *
 * @param baseUrl - The API's base URL, such as an mDNS endpoint's `url`.
 * @param [overrides] - Fetch settings to change.
 * @param [options] - Headers to send (a key, when the endpoint needs one), abort signal and fetch implementation.
 * @returns Its models, each marked when it is an agent.
 * @throws {@link DocumentFetchError} On a network failure, timeout, oversized body or error status; a 401 or 403
 * means it wants credentials (`isCredentialsRefusal`).
 * @throws {@link InvalidDocumentError} If the answer is not JSON or has no `data` array.
 *
 * @remarks
 * Usable without mDNS, for an endpoint whose URL is known. The list is the caller's: fetched with the caller's
 * headers, it may hold what a key may see and nobody else.
 */
export async function discoverProvider(
  baseUrl: string,
  overrides: Partial<FetchSettings> = {},
  options: DiscoverProviderOptions = {},
): Promise<DiscoveredProvider> {
  const url = modelsUrl(baseUrl);
  const body = await fetchJson(url, JSON_ACCEPT, overrides, options);
  const list = parseDocument(modelListSchema, body, 'model list', url);
  const models = list.data.map(toModel).filter((model) => model !== null);
  return { url: baseUrl, models };
}

/**
 * Whether `discoverProvider` failed because the endpoint wants credentials before it lists anything.
 *
 * @param error - What `discoverProvider` threw.
 * @returns True for a `DocumentFetchError` with status 401 or 403.
 */
export function isCredentialsRefusal(error: unknown): boolean {
  return error instanceof DocumentFetchError && CREDENTIALS_STATUSES.has(error.status ?? 0);
}
