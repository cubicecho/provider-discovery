# SPECS — @cubicecho/provider-discovery

How an OpenAI-compatible endpoint tells the LAN it exists, and how a client finds it and learns what it offers.
It sits beside [`@cubicecho/mcp-discovery`](https://github.com/cubicecho/mcp-discovery), which does the same for MCP
servers, and [`@cubicecho/graphql-mdns-discovery`](https://github.com/cubicecho/graphql-mdns-discovery). All three are
built on [`@cubicecho/discovery-core`](https://github.com/cubicecho/discovery-core), which owns the mDNS plumbing.

The first users are llm-router (a provider of models) and ai-router (whose `/v1` is a provider of agents).

## Why its own package (decided 2026-12-05)

mcp-discovery issue #3 planned to rename that package to `ai-discovery` and grow it to cover providers and agents. It
was split out instead:

- The established pattern is core plus one thin package per protocol (graphql-mdns-discovery is the other).
- MCP and providers share no protocol: a different service type, first request (`server/discover` vs `GET /models`),
  TXT fields and refusals. What they do share, the mDNS plumbing, is already in core.
- About ten repos depend on mcp-discovery. None of them move, and a host that only serves MCP never installs provider
  code.
- Agents are a kind of provider (an endpoint whose model ids are agents), so they need no third package. A2A Agent
  Cards, if ever wanted, are a different thing and stay out of scope.

## What a provider is

An HTTP endpoint that speaks an OpenAI-compatible API: at least `GET <base>/models` and
`POST <base>/chat/completions`, where `<base>` usually ends in `/v1`. No standard describes how one announces itself,
so the announcement is ours, like mcp-discovery's TXT layout.

A provider has a **kind**:

- `models`: its model ids are models (llm-router).
- `agents`: its model ids are agents, each run whole on the server (ai-router's `/v1`).

## mDNS convention (draft, not locked)

- One service per endpoint, port = the HTTP port. Service type: to decide (open question 1).
- TXT keys:

| Key | Example | Meaning |
| --- | --- | --- |
| `txtvers` | `1` | Version of this TXT layout |
| `path` | `/v1` | The API's base path; `/v1` when missing |
| `tls` | `1` | Present when the endpoint is HTTPS |
| `api` | `openai-chat` | The API style; a comma-separated list once there is more than one |
| `kind` | `agents` | `models` or `agents`; `models` when missing |
| `headers` | `Authorization` | Comma-separated names of headers the endpoint needs; never values |

- No model list in the TXT record or in any other public document: a host's models come from the live endpoint, with
  a key when it needs one.

## What a client does

1. Browse the service type. Each instance gives a base URL, its kind and its required header names.
2. `GET <base>/models`, with headers when the caller has them. A 401 or 403 reports the provider with its list
   unknown, as mcp-discovery reports `discovered: null`.
3. Read which entries are agents (open question 2), and refresh on a timer and when the record changes.

## Locked decisions

1. **Same tooling and rules as mcp-discovery:** Node ≥ 22, ESM only, strict TypeScript, Biome, Vitest,
   semantic-release with npm trusted publishing, a generated `llms.txt`, loose zod schemas, every fetch bounded through
   core's `fetchText`.
2. **mDNS says where; the endpoint says what.** The TXT record never carries a model list or a header value.
3. **The library never decides what is public.** A host chooses what its endpoint lists, and to whom.
4. **What to use stays the watcher's policy.** Anything on a LAN can advertise; a watcher skips its own instance names.

## Open questions

### 1. The service type

DNS-SD service names are at most 15 characters, and should be registered with IANA if they are to be relied on.
Candidates: `_ai-provider._tcp`, `_llm._tcp`, `_openai-api._tcp`. Naming the API style (openai) ties the type to
one protocol; naming the role (provider) leaves room for others, with the style in `api`.

### 2. How a provider says which model ids are agents

The first idea was a vendor endpoint, `GET /v1/agents`. Research on 2026-12-05 found that the path is already taken,
with a different meaning:

- **OpenAI** defined `/v1/agents` in its Agents API beta (announced 2026-09-10, `OpenAI-Beta: agents=v1`): `listAgents`
  returns `{ object: "list", data: [Agent], first_id, last_id, has_more }`. Its agent is a stored configuration run
  through sessions, not a model id passed to chat completions.
- **Mistral, Letta and xAI** each have a `/v1/agents` list of their own shape, and **LiteLLM**'s proxy lists A2A
  agents there. Anthropic has a beta "List Agents" too (seen in search results, not read).
- No spec forbids it: no standard reserves paths under `/v1`, and RFC 9205 §4.4 leaves a server's URI space to its
  owner. The risk is de facto: an OpenAI SDK pointed at the base URL (`client.beta.agents.list`) would expect OpenAI's
  schema, and that API will keep growing.
- Precedent for vendor extras is a separate top-level segment, not `/v1`: Ollama `/api/*`, LM Studio `/api/v1/*`,
  OpenRouter `/api/v1/*`, vLLM and llama.cpp at the root. Open Responses allows extra optional fields, and wants
  added item types prefixed with an implementor slug.

Options:

- **(a) Mark agents on `/v1/models` (recommended).** Every client already reads that list, and agents already are
  model ids there. ai-router does this today: each entry carries `agent_core: { kind: "agent", prompt }`. The library
  reads a namespaced field and documents it; the TXT `kind` says up front which kind a provider is.
- **(b) A vendor path outside `/v1`**, such as `/cubicecho/v1/agents`, with its path named in the TXT record. Only
  worth it if an agent needs more than a model entry can carry.
- **(c) A2A Agent Cards** listed from `/.well-known/ai-catalog.json`. The standard route for agent discovery, but A2A
  can't list several agents itself and the AI Catalog is an early draft. Out of scope unless asked for.

## Work list

- [x] Repo scaffold, copied from mcp-discovery (2026-12-05)
- [ ] Settle open questions 1 and 2
- [ ] TXT record: build and parse
- [ ] `advertise` / `createAdvertiser`, `findProviders` / `watchProviderEndpoints`, over core
- [ ] `discoverProvider(url)`: read the model list, and which entries are agents
- [ ] `watchProviders`: providers up, changed and down, with a periodic refresh
- [ ] First publish (manual), then `npm trust` for the release workflow
- [ ] llm-router and ai-router advertise; ai-router watches
