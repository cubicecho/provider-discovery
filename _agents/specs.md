# SPECS — @cubicecho/provider-discovery

How an OpenAI-compatible endpoint tells the LAN it exists, and how a client finds it and learns what it offers.
It sits beside [`@cubicecho/mcp-discovery`](https://github.com/cubicecho/mcp-discovery), which does the same for MCP
servers, and [`@cubicecho/graphql-mdns-discovery`](https://github.com/cubicecho/graphql-mdns-discovery). All three are
built on [`@cubicecho/discovery-core`](https://github.com/cubicecho/discovery-core), which owns the mDNS plumbing.

The first users are llm-router (a provider of models) and agent-router (whose `/v1` is a provider of agents).
When this was written that `/v1` was ai-router's; it moved to agent-router when ai-router became a UI over the routers.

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
- `agents`: its model ids are agents, each run whole on the server (agent-router's `/v1`).

## mDNS convention (version 1)

- Service type `_llm._tcp` (decision 5), one service per endpoint, instance name = the endpoint's display
  name, port = the HTTP port.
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
3. Read which entries are agents (decision 6), and refresh on a timer and when the record changes.

## Locked decisions

1. **Same tooling and rules as mcp-discovery:** Node ≥ 22, ESM only, strict TypeScript, Biome, Vitest,
   semantic-release with npm trusted publishing, a generated `llms.txt`, loose zod schemas, every fetch bounded through
   core's `fetchText`.
2. **mDNS says where; the endpoint says what.** The TXT record never carries a model list or a header value.
3. **The library never decides what is public.** A host chooses what its endpoint lists, and to whom.
4. **What to use stays the watcher's policy.** Anything on a LAN can advertise; a watcher skips its own instance names.
5. **The service type is `_llm._tcp`** (2026-12-05): short, and names what is found rather than one vendor's API, whose
   style goes in the TXT `api` key. `llm` is not in IANA's service name registry (checked 2026-12-05); register it
   if others come to rely on it.
6. **Agents are marked on `<base>/models`, not listed at a path of their own** (2026-12-05). An entry is an agent when
   it carries `agent_core: { kind: "agent" }`, the field agent-router writes (ai-router did, when this was decided)
   and agent-core's slim apps read.
   `/v1/agents` is not used: OpenAI's Agents API, Mistral, Letta, xAI and LiteLLM each give it another meaning (the
   research is under "Agents and `/v1/agents`"). Revisit with a vendor path outside `/v1` if an agent ever needs
   more than a model entry carries.

## Agents and `/v1/agents` (research, 2026-12-05)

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

Options weighed:

- **(a) Mark agents on `/v1/models` (chosen, decision 6).** Every client already reads that list, and agents already are
  model ids there. ai-router does this today: each entry carries `agent_core: { kind: "agent", prompt }`. The library
  reads a namespaced field and documents it; the TXT `kind` says up front which kind a provider is.
- **(b) A vendor path outside `/v1`**, such as `/cubicecho/v1/agents`, with its path named in the TXT record. Only
  worth it if an agent needs more than a model entry can carry.
- **(c) A2A Agent Cards** listed from `/.well-known/ai-catalog.json`. The standard route for agent discovery, but A2A
  can't list several agents itself and the AI Catalog is an early draft. Out of scope unless asked for.

## Work list

- [x] Repo scaffold, copied from mcp-discovery (2026-12-05)
- [x] Settle the service type and how agents are marked (decisions 5 and 6)
- [x] TXT record: build and parse
- [x] `advertise` / `createAdvertiser`, `findProviderEndpoints` / `watchProviderEndpoints`, over core
- [x] `discoverProvider(url)`: read the model list, and which entries are agents
- [x] `watchProviders`: providers up, changed and down, with a periodic refresh, and `headersFor` for keys
- [x] First publish of 0.1.0 (manual, 2026-12-07), then `npm trust` for the release workflow
- [ ] server-kit's `createLanAdvertiser` announces `_llm._tcp` (cubicecho/server-kit#81)
- [ ] llm-router announces `/v1` as `models` and offers providers it finds (cubicecho/llm-router#37)
- [ ] agent-router announces `/v1` as `agents` (cubicecho/agent-router#35)
- [ ] ai-router shows the providers llm-router finds (cubicecho/ai-router#109)
