# Install

```sh
npm install @cubicecho/provider-discovery zod
npm install bonjour-service   # for advertising and browsing
```

Node 22 or later, ESM only. `zod` is a peer dependency, so the host's copy is the one in use. `bonjour-service` is an
optional peer: only the mDNS functions load it, when they are first called.

| Entry point | For | Needs bonjour-service |
| --- | --- | --- |
| `@cubicecho/provider-discovery` | Reading what an endpoint offers ([Discovering](discovering.md)), and the errors | No |
| `@cubicecho/provider-discovery/mdns` | Advertising and finding endpoints ([mDNS](mdns.md)) | Yes, when a function is called |

The design is in
[`_agents/specs.md`](https://github.com/cubicecho/provider-discovery/blob/main/_agents/specs.md).
