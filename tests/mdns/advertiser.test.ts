import type { Advertisement } from '@cubicecho/discovery-core/mdns';
import { describe, expect, it, vi } from 'vitest';
import type { AdvertiseOptions } from '../../src/mdns/advertise.ts';
import { createAdvertiser } from '../../src/mdns/advertiser.ts';

// How the advertiser queues, retries and logs is discovery-core's (createEndpointsAdvertiser), tested there. These
// cover what this package adds: which option changes restart an endpoint.

/**
 * An advertiser over a fake announcer, announcing one endpoint the test can change.
 *
 * @param first - The endpoint's options at the start.
 * @returns The advertiser, a setter for the endpoint, and the fake announcer.
 */
function setup(first: AdvertiseOptions) {
  let endpoint = first;
  const start = vi.fn(async (_options: AdvertiseOptions): Promise<Advertisement> => ({ stop: async () => undefined }));
  const advertiser = createAdvertiser({ isWanted: () => true, endpoints: () => [endpoint], log: vi.fn(), start });
  const change = (next: AdvertiseOptions) => {
    endpoint = next;
  };
  return { advertiser, change, start };
}

describe('createAdvertiser', () => {
  it('announces with the endpoint’s options', async () => {
    const { advertiser, start } = setup({ name: 'Agents on nas', port: 4000, kind: 'agents' });
    await advertiser.sync();
    expect(start).toHaveBeenCalledWith(expect.objectContaining({ name: 'Agents on nas', kind: 'agents' }));
  });

  it('does not restart an endpoint whose options only changed order or spelled out a default', async () => {
    const { advertiser, change, start } = setup({ name: 'A', port: 1, requiredHeaders: ['X-A', 'X-B'] });
    await advertiser.sync();
    change({ requiredHeaders: ['X-B', 'X-A'], port: 1, name: 'A', path: '/v1', kind: 'models', apis: ['openai-chat'] });
    await advertiser.sync();
    expect(start).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['port', { port: 2 }],
    ['path', { path: '/api/v1' }],
    ['tls', { tls: true }],
    ['API styles', { apis: ['openai-chat', 'openai-responses'] }],
    ['kind', { kind: 'agents' as const }],
    ['required headers', { requiredHeaders: ['Authorization'] }],
    ['host', { host: 'other.local' }],
  ])('restarts an endpoint whose %s changed', async (_what, difference) => {
    const { advertiser, change, start } = setup({ name: 'A', port: 1 });
    await advertiser.sync();
    change({ name: 'A', port: 1, ...difference });
    await advertiser.sync();
    expect(start).toHaveBeenCalledTimes(2);
  });
});
