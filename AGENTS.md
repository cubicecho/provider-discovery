# AGENTS.md

`@cubicecho/provider-discovery`: advertise and discover OpenAI-compatible providers (of models or agents) on the LAN.
mDNS announces each endpoint, and a client reads its model list from the endpoint itself. It serves nothing over HTTP.

**Status:** advertising and finding (`./mdns`), reading an endpoint's model list (`discoverProvider`) and watching
providers (`watchProviders`) are in, and 0.1.0 is on npm; releases publish from `release.yml` by trusted publishing. Next:
llm-router and agent-router announce their `/v1`, through server-kit (cubicecho/server-kit#81). Service type `_llm._tcp`; agents are marked on `/models` (specs, decisions 5 and
6).

## Commands

| | |
| --- | --- |
| `npm ci` | installs exactly what the lockfile says |
| `npm run check` | `check:biome`, then `check:types` |
| `npm run check:biome` | biome, writing its fixes; CI runs `npx biome ci .`, which writes none |
| `npm run check:types` | `tsc --noEmit` over src and tests |
| `npm test` | vitest, one pass |
| `npm run build` | emits `dist/` |
| `npm run llms` | writes `llms.txt` from `_agents/docs/` and the exports; gitignored |
| `npm run docs:check` | page sizes, links, the README pointer, and what ships; run `llms` first |

`prepack` runs `build` and `llms`. `tsconfig.json` checks everything and emits nothing; `tsconfig.build.json` is the
only config that emits.

`tests/mdns/network.test.ts` uses real multicast. It runs locally and is skipped when `CI=true`.

## Stack

Node >= 22, ESM only, strict TypeScript, Biome, Vitest. `zod` is a peer dependency, and `bonjour-service` is an
optional one.

## Layout

`src/` has one folder per concept, and `tests/` mirrors it (`src/mdns/browse.ts` is tested in
`tests/mdns/browse.test.ts`). There are two entry points, and they are the only files that re-export: `src/index.ts`
(`.`) and `src/mdns.ts` (`./mdns`). `_agents/docs` holds the pages for agents using the
package; they ship with it.

What isn't about providers lives in [`@cubicecho/discovery-core`](https://github.com/cubicecho/discovery-core): defaults,
errors, bounded fetching (`fetchText`) and all the mDNS plumbing. Its sibling for MCP servers is
[`@cubicecho/mcp-discovery`](https://github.com/cubicecho/mcp-discovery); follow its shape.

## Always

- Run `npm run check` and `npm test` before a commit, and `npm run llms` and `npm run docs:check` after a docs change.
- Update `_agents/docs/` with an API change. The README keeps only the pitch, the install and one quick start.
- Make the first sentence of a doc comment stand alone; `agent-docs llms` uses it as the index entry.
- Keep every object schema loose, and bound every fetch through core's `fetchText`.
- Import another module by its full path (`../core/consts.ts`).
- Change shared behaviour in discovery-core, not here.

## Ask first

- A new dependency, a public API change, or a change to a locked decision in `_agents/specs.md`.

## Never

- Import bonjour-service, or `@cubicecho/discovery-core/mdns`, from anything reachable without calling an mDNS
  function: it is an optional peer dependency.
- Put a header's value, or a model list, in a TXT record. An announcement is public.
- Commit `llms.txt` or `_agents/docs/exports/`, or edit the version or `CHANGELOG.md`; releases write those.

## Pointers

**Read [`_agents/specs.md`](_agents/specs.md) before changing behaviour.** The concepts and their names are in
[`_agents/domain-model.md`](_agents/domain-model.md); keep it current with any change to them. The generic rules are in the
`cubicecho_typescript`, `coding-standards` and `agent-docs-standards` skills.
