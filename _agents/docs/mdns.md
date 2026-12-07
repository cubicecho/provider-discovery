# mDNS: advertising and finding providers

Everything here is in `@cubicecho/provider-discovery/mdns`, which needs `bonjour-service` installed. Each
OpenAI-compatible endpoint is announced as its own `_llm._tcp` service. The announcement says where the API is, which
API style it speaks, whether its model ids are **models** or **agents**, and which headers it needs. It never carries a
model list or a header's value: an announcement is public.

## Advertise an endpoint

Call it after the server is listening on the LAN (not only `127.0.0.1`), and stop it on shutdown so browsers drop the
endpoint at once.

```ts
import { advertise, KIND_AGENTS } from '@cubicecho/provider-discovery/mdns';

const advertisement = await advertise({
  name: 'Agents on nas', // unique on the network, at most 63 bytes; fitInstanceName shortens a longer one
  port: 4000,
  path: '/v1', // the default
  kind: KIND_AGENTS, // the default is KIND_MODELS
  requiredHeaders: ['Authorization'], // names only, never values
});

process.on('SIGTERM', () => advertisement.stop());
```

`apis` defaults to `['openai-chat']`. A name that is already taken, or a socket that fails, rejects with
`AdvertiseError`.

### Behind a setting

`createAdvertiser` keeps one announcement per endpoint in step with a setting, and with a list of endpoints, that can
change while the process runs. An endpoint whose options change is announced again; the others are left alone. Call
`sync()` after either changes and `close()` on shutdown.

```ts
import { createAdvertiser } from '@cubicecho/provider-discovery/mdns';

const advertiser = createAdvertiser({
  isWanted: () => settings.lanDiscovery,
  endpoints: () => [{ name: 'Models on nas', port: settings.port }],
  log: console.info,
});
await advertiser.sync();
```

## Find endpoints

`findProviderEndpoints` listens for `browseMs` and lists what answered. `watchProviderEndpoints` reports each endpoint
as it comes and goes, until stopped. Each endpoint's `url` is the API's base URL, ready for an OpenAI client's
`baseURL`.

```ts
import { findProviderEndpoints, KIND_AGENTS, watchProviderEndpoints } from '@cubicecho/provider-discovery/mdns';

const agentHosts = (await findProviderEndpoints()).filter((endpoint) => endpoint.txt.kind === KIND_AGENTS);

const watch = await watchProviderEndpoints({
  onUp: (endpoint) => console.info(endpoint.name, endpoint.url, endpoint.txt.requiredHeaders),
  onDown: (endpoint) => console.info('gone', endpoint.name),
});
```

Anything on the LAN can advertise: which endpoints to use is the caller's decision. A host that advertises and
browses should skip its own instance names.

## The TXT record

| Key | Example | Meaning |
| --- | --- | --- |
| `txtvers` | `1` | Version of this layout |
| `path` | `/v1` | The API's base path; `/v1` when missing |
| `tls` | `1` | Present when the endpoint is HTTPS |
| `api` | `openai-chat` | API styles, comma-separated; `openai-chat` when missing |
| `kind` | `agents` | `models` or `agents`; `models` when missing or unknown |
| `headers` | `Authorization` | Comma-separated names of headers the endpoint needs |

`buildTxtRecord` and `parseTxtRecord` read and write it, for a host that announces through another responder.
`parseTxtRecord` takes a `DecodedTxt`, the record as bonjour-service decodes it, with every value unchecked.
