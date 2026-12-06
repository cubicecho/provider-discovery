<!-- AI agents: read llms.txt and _agents/docs/ for the full, version-matched API. -->

# @cubicecho/provider-discovery

Find the OpenAI-compatible endpoints on your network: model routers such as llm-router, and agent hosts such as
ai-router. Each endpoint announces itself over mDNS, and a client reads what it offers from the endpoint itself.

**Work in progress:** advertising and finding endpoints work; reading what they offer is next. The design is in
[`_agents/specs.md`](https://github.com/cubicecho/provider-discovery/blob/main/_agents/specs.md).

## Install

```sh
npm install @cubicecho/provider-discovery zod
npm install bonjour-service   # for advertising and browsing
```

## For agents

- [Install](https://github.com/cubicecho/provider-discovery/blob/main/_agents/docs/01-install.md)
- [mDNS](https://github.com/cubicecho/provider-discovery/blob/main/_agents/docs/mdns.md): advertising and finding endpoints
- [Every export](https://cdn.jsdelivr.net/npm/@cubicecho/provider-discovery/llms.txt), as `llms.txt`
- [Design decisions](https://github.com/cubicecho/provider-discovery/blob/main/_agents/specs.md)

Its sibling for MCP servers is [`@cubicecho/mcp-discovery`](https://github.com/cubicecho/mcp-discovery).

## License

[MIT](https://github.com/cubicecho/provider-discovery/blob/main/LICENSE)
