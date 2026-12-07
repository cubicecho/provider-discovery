import { createServer } from 'node:http';
import { describe, expect, it } from 'vitest';
import { advertise } from '../../src/mdns/advertise.ts';
import { findProviderEndpoints, type ProviderEndpoint, watchProviderEndpoints } from '../../src/mdns/browse.ts';
import type { LanProvider } from '../../src/mdns/provider-tracker.ts';
import { watchProviders } from '../../src/mdns/watch-providers.ts';

// Real multicast on this machine's network. Hosted CI runners don't reliably route it, so it runs locally only.
const isCi = process.env.CI === 'true';

/**
 * A promise and the function that settles it.
 *
 * @typeParam T - What the promise resolves to.
 * @returns The promise and its `resolve`.
 */
function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

/**
 * An agent host on every interface that lists one agent at `/v1/models` to a caller with the right key.
 *
 * @param key - The bearer key it takes.
 * @returns Its port, and how to close it.
 */
async function startAgentHost(key: string) {
  const server = createServer((request, response) => {
    const isAuthorized = request.headers.authorization === `Bearer ${key}`;
    if (!isAuthorized) {
      response.writeHead(401).end();
      return;
    }
    const body = { object: 'list', data: [{ id: 'helper', object: 'model', agent_core: { kind: 'agent' } }] };
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(body));
  });
  await new Promise<void>((listening) => server.listen(0, '0.0.0.0', listening));
  const address = server.address();
  const isListeningOnPort = typeof address === 'object' && address !== null;
  if (!isListeningOnPort) {
    throw new Error(`The agent host should listen on a TCP port, but its address is ${String(address)}`);
  }
  const { port } = address;
  return { port, close: () => new Promise<void>((closed) => server.close(() => closed())) };
}

describe.skipIf(isCi)('advertise and browse over real mDNS', () => {
  const name = `provider-discovery-test-${process.pid}`;

  it('finds an advertised provider in a timed browse', async () => {
    const advertisement = await advertise({ name, port: 45_223, kind: 'agents', requiredHeaders: ['Authorization'] });
    try {
      const found = (await findProviderEndpoints({ browseMs: 1500 })).find((endpoint) => endpoint.name === name);
      expect(found).toMatchObject({ port: 45_223, txt: { kind: 'agents', requiredHeaders: ['Authorization'] } });
      expect(found?.url).toMatch(/:45223\/v1$/);
    } finally {
      await advertisement.stop();
    }
  }, 15_000);

  it('reports a watched provider coming up and saying goodbye', async () => {
    const up = deferred<ProviderEndpoint>();
    const down = deferred<ProviderEndpoint>();
    const watch = await watchProviderEndpoints({
      onUp: (endpoint) => endpoint.name === name && up.resolve(endpoint),
      onDown: (endpoint) => endpoint.name === name && down.resolve(endpoint),
    });
    try {
      const advertisement = await advertise({ name, port: 45_224 });
      await expect(up.promise).resolves.toMatchObject({ port: 45_224, txt: { kind: 'models' } });
      await advertisement.stop();
      await expect(down.promise).resolves.toMatchObject({ name });
    } finally {
      await watch.stop();
    }
  }, 15_000);

  it('finds an agent host end to end: advertised over mDNS, listed with the key it needs', async () => {
    const host = await startAgentHost('k');
    const advertisement = await advertise({
      name: `${name}-agents`,
      port: host.port,
      kind: 'agents',
      requiredHeaders: ['Authorization'],
    });
    const up = deferred<LanProvider>();
    const watch = await watchProviders(
      { onUp: (provider) => provider.key === `${name}-agents` && up.resolve(provider) },
      {},
      {},
      { headersFor: (endpoint) => (endpoint.txt.kind === 'agents' ? { Authorization: 'Bearer k' } : undefined) },
    );
    try {
      const provider = await up.promise;
      expect(provider.connection).toMatchObject({ kind: 'agents', requiredHeaders: ['Authorization'] });
      expect(provider.discovered?.models).toMatchObject([{ id: 'helper', isAgent: true }]);
    } finally {
      await watch.stop();
      await advertisement.stop();
      await host.close();
    }
  }, 15_000);
});
