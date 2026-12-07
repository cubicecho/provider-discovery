# Watching providers on the LAN

`watchProviders`, in `@cubicecho/provider-discovery/mdns`, does mDNS and `discoverProvider` together. It browses
`_llm._tcp`, reads each endpoint's model list, and reports each provider as it appears, changes and goes, reading every
endpoint again each `refreshMs` (5 minutes by default).

```ts
import { type LanProvider, watchProviders } from '@cubicecho/provider-discovery/mdns';

const watch = await watchProviders(
  {
    onUp: (provider: LanProvider) => {
      // New, or changed: its models, its address, or how to call it.
      console.info(provider.key, provider.connection.url, provider.discovered?.models.map((model) => model.id));
    },
    onDown: (provider) => console.info('gone', provider.key),
    onError: (error) => console.warn(error.message),
  },
  {}, // mDNS settings: refreshMs, entryFailureLimit
  {}, // fetch settings for reading each list
  { headersFor: (endpoint) => keys.get(endpoint.name) }, // a key the user gave for that endpoint, if any
);

// later
await watch.stop();
```

A `LanProvider` has:

| Field | |
| --- | --- |
| `key` | its mDNS instance name, unique on the network |
| `endpoint` | the announcement (`txt.kind`, `txt.requiredHeaders`, `addresses`, ...) |
| `discovered` | what `discoverProvider` read, or **null** when it answered 401 or 403 |
| `connection` | `{ url, kind, requiredHeaders }`: the base URL, models or agents, and the header names it needs |

## Keys

An endpoint that needs a key (every agent-router `/v1` does) answers 401 to a read without one. It is still reported,
with `discovered: null`, so a UI can show it as "found, needs a key" and name the headers from
`connection.requiredHeaders`. Once the user gives one, return it from `headersFor`: it is asked on every read, so the
next refresh (or `watch.refresh()`) lists the provider's models and reports it again.

## Failures

A provider that can't be read (down, timing out, not answering JSON) stays known until it fails `entryFailureLimit`
reads in a row, then is reported down. Each failure goes to `onError`.

## Policy is yours

Anything on the LAN can advertise, and a model list is unauthenticated: choose what to use by policy, not by a name.
A process that advertises and watches sees its own announcement; skip its own instance names.

`createProviderTracker` is the same logic without mDNS, for tests or for endpoints found some other way: feed it
`hostUp` and `hostDown`.
