import type { Advertisement } from '@cubicecho/discovery-core/mdns';
import { describe, expect, it, vi } from 'vitest';
import type { AdvertiseOptions } from '../../src/mdns/advertise.ts';
import { createAdvertiser } from '../../src/mdns/advertiser.ts';

describe('createAdvertiser', () => {
  it('announces what options() says while wanted, and stops when not', async () => {
    let isWanted = true;
    const stop = vi.fn(async () => undefined);
    const start = vi.fn(async (_options: AdvertiseOptions): Promise<Advertisement> => ({ stop }));
    const options = { name: 'Agents on nas', port: 4000, kind: 'agents' } as const;
    const advertiser = createAdvertiser({
      isWanted: () => isWanted,
      options: () => options,
      log: () => undefined,
      start,
    });

    await advertiser.sync();
    expect(start).toHaveBeenCalledWith(expect.objectContaining(options));

    isWanted = false;
    await advertiser.sync();
    expect(stop).toHaveBeenCalledOnce();
  });
});
