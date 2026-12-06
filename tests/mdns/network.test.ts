import { describe, expect, it } from 'vitest';
import { advertise } from '../../src/mdns/advertise.ts';
import { findProviderEndpoints, type ProviderEndpoint, watchProviderEndpoints } from '../../src/mdns/browse.ts';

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
});
