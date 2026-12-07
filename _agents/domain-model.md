# Domain model

What `@cubicecho/provider-discovery` is made of: its concepts, who may change them, and what always holds. This file
describes the code **as it is on this branch**. Proposed changes are `M` items in `_agents/coding-standards-todos.md`
and in the pull request that makes them. Use these terms, and only these, in code, tests, docs and reviews. The locked
decisions behind them are in [`specs.md`](specs.md).

## Purpose

Lets an OpenAI-compatible endpoint say on the local network that it is there, and lets a client find such endpoints
and learn what each offers, models or agents, by asking the endpoint itself.

## Flow

```
Advertisement (_llm._tcp, one per Provider Endpoint) ──→ Provider Endpoint (watchProviderEndpoints) ──→ LAN Provider
                                                                 │                                        ↑
                                                                 └──→ discoverProvider ──→ Discovered Provider
```

- **Advertise:** a host announces each endpoint it serves as `_llm._tcp`, with a TXT Record that says the API's base
  path, whether it uses HTTPS, the API styles it speaks, its Kind and the names of the headers it needs (`advertise`,
  `createAdvertiser`).
- **Discover:** a client reads an endpoint's model list, `GET <base>/models`, and marks the entries that are agents
  (`discoverProvider`). This works for any known base URL, with or without mDNS.
- **Watch:** a client browses for endpoints, reads each one's list, and is told as providers come, change and go
  (`watchProviders`).

`client/` builds only on discovery-core's `.` entry. `mdns/` builds on `client/` and on `@cubicecho/discovery-core/mdns`,
and nothing outside `mdns/` imports it, so the `.` entry loads without bonjour-service (linted in `biome.json`).

## Actors

| Actor | Is | Reaches the system through | May change |
| --- | --- | --- | --- |
| Host | A process that serves an OpenAI-compatible API, such as llm-router or agent-router | `advertise`, `createAdvertiser`; its own `/models` answers the reads | Its own advertisements, and what its list shows to whom |
| Client | A process that looks for providers, such as a chat app choosing models | `discoverProvider`, `watchProviders`, `createProviderTracker` | Nothing on the host. Only what it keeps for itself, and which headers it reads a list with |
| The LAN | Anything else on the network | mDNS announcements and HTTP answers | Whatever it announces. Nothing it says is trusted: every record and answer is validated and every fetch is bounded |

## Lifecycles

### LAN Provider (as a watch reports it)

```
(unknown) --list read, or answers 401/403--> up --models, address or connection change--> up (reported again)
up --endpoint leaves--> down
up --a read fails--> failing --read succeeds--> up
failing --fails entryFailureLimit reads in a row--> down
```

A provider that answers 401 or 403 is up with `discovered: null`. A periodic refresh (`refreshMs`) reads every known
endpoint again. The diffing is discovery-core's `createEntryTracker`; `providerSource` says how an endpoint is read.

### Advertiser (per endpoint)

```
off --sync, while wanted--> announced --sync, while not wanted / close / endpoint removed--> off
announced --sync, the endpoint's announced fields changed--> announced (stopped, then announced again)
off --sync, the announcement fails--> off (logged; the next sync tries again)
```

What counts as a change is `fingerprintOf`: the port, the host, and the TXT Record with defaults filled in
(`announcedRecord`) and lists sorted. The queueing and logging are discovery-core's `createEndpointsAdvertiser`.

## Invariants

| Invariant | Enforced by |
| --- | --- |
| Unknown fields on a model entry are kept | `modelEntrySchema` and `modelListSchema` are `z.looseObject` |
| An entry without a string `id` is left out, not fatal | `toModel` in `discover-provider.ts` |
| Every fetch is bounded in time and size | discovery-core's `fetchJson` / `fetchText`, which `discoverProvider` goes through |
| A TXT Record advertises only an absolute local path, at least one valid API style and valid header names, and never a header's value or a model list | `buildTxtRecord` (`assertLocalPaths`, `assertTxtNames`, `assertHeaderNames`); values and lists have no field |
| An unsafe or unknown value read from the network falls back to its default | `parseTxtRecord` (`readTxtPath`, `readTxtList`, `readKind`) |
| An instance name fits one DNS label | `assertInstanceName` in `advertise` |
| A LAN Provider's key is unique on the network: its instance name | `lanProvider` in `provider-tracker.ts` |
| The `.` entry never loads bonjour-service | `noRestrictedImports` overrides in `biome.json` |

## Glossary

### Discovering

- **Provider:** something on the network that serves an OpenAI-compatible API: a model list and chat completions
  under one base URL. Owner: the concept of the package; `DiscoveredProvider`, `LanProvider`.
- **Discovered Provider:** what an endpoint's model list said it offers, in the order listed. It is the provider's own
  word, and may differ by the key it was read with. Owner: `src/client/discover-provider.ts`, `DiscoveredProvider`,
  `discoverProvider()`.
- **Provider Model:** one id a provider offers, with who owns it, how many tokens it reads, and whether it is an agent.
  Owner: `ProviderModel`; the entry as sent is `ModelEntry`.
- **Agent:** a model id that runs a whole agent on the server, marked on its list entry by `agent_core: { kind:
  "agent" }`. Owner: `ProviderModel.isAgent`, `AGENT_CORE_FIELD`.

### The local network

- **Provider Endpoint:** one provider's address on the network, as one advertisement announces it: a base URL, and
  what its TXT Record says. Owner: `src/mdns/browse.ts`, `ProviderEndpoint`.
- **Advertisement:** a host's announcement of one endpoint on the LAN as `_llm._tcp`. Owner: `advertise()`; the
  announcement type is discovery-core's `Advertisement`.
- **TXT Record:** the few values an advertisement carries: base path, HTTPS, API styles, Kind and required header
  names. Owner: `src/mdns/txt-record.ts`, `ProviderTxtRecord`; as it comes off the network, discovery-core's
  `DecodedTxt`.
- **Kind (models, agents):** whether an endpoint's model ids are models or agents. Owner: `ProviderKind`,
  `KIND_MODELS`, `KIND_AGENTS`.
- **API Style:** which API an endpoint speaks, such as `openai-chat`. Owner: `ProviderTxtRecord.apis`,
  `API_OPENAI_CHAT`.
- **Required Headers:** the names of headers a client must send, such as `Authorization`, which only a person can
  supply. Owner: `ProviderTxtRecord.requiredHeaders`.
- **LAN Provider:** the provider behind an advertised endpoint, with what it offers (or nothing, when it wants
  credentials first) and how to call it. Owner: `src/mdns/provider-tracker.ts`, `LanProvider`.
- **Connection:** how to call a provider: its base URL, its Kind and its Required Headers. Owner:
  `ProviderConnection`.
- **Watch:** browsing the LAN and reporting providers as they come, change and go, until stopped. Owner:
  `watchProviders()`, `ProviderWatch`.
- **Advertiser:** one advertisement per endpoint, kept in step with a setting and the host's list of endpoints. Owner:
  `createAdvertiser()`.

### Internals

- **Provider Tracker:** turns endpoints coming and going into LAN Providers coming and going, with no network of its
  own, so tests can drive it. Owner: `createProviderTracker()`, `providerSource()`.
- **Announced Record:** an endpoint's TXT Record with defaults filled in for what its options leave out. Owner:
  `announcedRecord()` in `src/mdns/advertise.ts`.
- **discovery-core:** the shared package that holds everything here that is not about providers: errors, bounded
  fetching, the mDNS responder, the TXT helpers, the advertiser queue and the entry tracker. Owner:
  `@cubicecho/discovery-core`.

## Explain test

A host makes an Advertisement for each Provider Endpoint it serves, whose TXT Record says the base path, the API
Styles, the Kind and the Required Headers. A client reads a Provider Endpoint's model list and gets a Discovered
Provider, whose Provider Models are each marked when they are Agents. A Watch browses for Provider Endpoints, reads
each one through the Provider Tracker, and reports LAN Providers as they come, change and go; one that wants
credentials is reported with nothing discovered, and its Connection names the headers a person must supply.
