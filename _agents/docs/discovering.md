# Discovering what a provider offers

`discoverProvider` is in the main entry, `@cubicecho/provider-discovery`, and needs no mDNS. Given an
OpenAI-compatible base URL, it reads `GET <base>/models` and returns each model id, marking the ones that are agents.
The fetch is bounded in time and size (`FETCH_DEFAULTS`), because a LAN host is nobody you vetted.

```ts
import { discoverProvider } from '@cubicecho/provider-discovery';

const { models } = await discoverProvider('http://nas.local:4000/v1', {}, {
  headers: { Authorization: `Bearer ${key}` }, // only when the endpoint needs one
});
const agents = models.filter((model) => model.isAgent).map((model) => model.id);
```

Each `ProviderModel` has:

| Field | From the entry |
| --- | --- |
| `id` | `id`: what to send as `model` |
| `isAgent` | `agent_core: { kind: "agent" }`, the mark agent-router writes |
| `ownedBy` | `owned_by`, or null |
| `contextLength` | `context_length`, or null |
| `entry` | the whole entry, every field kept |

An entry without a string `id` is left out; the rest of the list still reads.

## Agents are marked, not listed apart

An agent host such as agent-router lists its agents on `/models`, because they are model ids a chat completion takes.
There is no `/v1/agents`: OpenAI, Mistral, Letta, xAI and LiteLLM already use that path for something else. An mDNS
announcement's `kind` says ahead of the fetch whether an endpoint holds agents.

## When it wants a key

A 401 or 403 rejects with `DocumentFetchError`. `isCredentialsRefusal` tells it apart from a server that is down:

```ts
import { discoverProvider, isCredentialsRefusal } from '@cubicecho/provider-discovery';

try {
  await discoverProvider(url);
} catch (error) {
  if (isCredentialsRefusal(error)) {
    // Found, but needs a key: ask the user for one, using the announcement's txt.requiredHeaders.
  }
}
```

An answer that isn't JSON, or has no `data` array, rejects with `InvalidDocumentError`.

## From mDNS

An mDNS endpoint's `url` is the base URL to pass:

```ts
import { discoverProvider } from '@cubicecho/provider-discovery';
import { findProviderEndpoints } from '@cubicecho/provider-discovery/mdns';

for (const endpoint of await findProviderEndpoints()) {
  const { models } = await discoverProvider(endpoint.url);
}
```
